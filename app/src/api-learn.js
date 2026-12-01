// AJ NOUN CBT INTELLIGENCE — API part 2: exam engine, flashcards, tutor, mistakes,
// analytics, readiness, planner, past-question practice, insights, admin.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { db, backupDatabase, BACKUP_DIR, audit, notify, getSetting } from './db.js';
import { uuid, now, str, intIn, json, clampPercent } from './util.js';
import { err, readBody, limitOr429 } from './http.js';
import { requireUser, requireRole, requireAdmin, requireFullAdmin } from './auth.js';
import { getCourseFor, ownMaterial, hashQuestion, processMaterial, userStats, aggregateTopics, publicBase } from './api-core.js';
import { aiConfig, tutorReply, generateFlashcardsAi, generateFlashcardsFallback, performanceInsightsAi, examInsightsAi, AiUnavailable } from './ai.js';
import { retrieveChunks, analyzeDocument } from './extract.js';

const EXAM_DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180]; // minutes

export function registerLearnRoutes(r) {
  // ================================================ EXAMS
  r.post('/api/exams', async (ctx) => {
    const u = requireUser(ctx);
    limitOr429(ctx, `exam:${u.id}`, 30, 3600_000);
    const b = await readBody(ctx);
    // Close out any stale active exam whose deadline passed (server clock is authoritative).
    autoExpireExams(u.id);
    const active = db.prepare("SELECT id FROM exams WHERE user_id = ? AND status = 'active'").get(u.id);
    if (active) err(409, 'exam_active', 'You already have an exam in progress. Resume or submit it first.', { exam_id: active.id });
    const course = b.course_id ? getCourseFor(str(b.course_id, 64), u) : null;
    const bankId = b.bank_id ? str(b.bank_id, 64) : null;
    const count = intIn(b.count, 5, 100, 20);
    const durationMin = intIn(b.duration_min, 5, 180, 30);
    const difficulty = ['easy', 'intermediate', 'difficult', 'mixed'].includes(b.difficulty) ? b.difficulty : 'mixed';
    const mode = b.mode === 'practice' ? 'practice' : 'exam';
    const topics = Array.isArray(b.topics) ? b.topics.map((t) => String(t).slice(0, 120)).slice(0, 8) : [];

    let rows;
    if (bankId) {
      const bank = db.prepare('SELECT * FROM question_banks WHERE id = ?').get(bankId);
      if (!bank || (bank.owner_id && bank.owner_id !== u.id)) err(404, 'not_found', 'Question bank not found.');
      rows = db.prepare("SELECT id, difficulty, topic FROM questions WHERE bank_id = ? AND status = 'active'").all(bankId);
    } else {
      // Course scope: shared catalog banks + the student's own banks for this course.
      rows = db.prepare(`SELECT q.id, q.difficulty, q.topic FROM questions q
        JOIN question_banks b ON b.id = q.bank_id
        WHERE q.course_id = ? AND q.status = 'active' AND (b.owner_id IS NULL OR b.owner_id = ?)`).all(course?.id, u.id);
    }
    if (difficulty !== 'mixed') rows = rows.filter((x) => x.difficulty === difficulty || x.difficulty === 'mixed');
    if (topics.length) rows = rows.filter((x) => topics.some((t) => x.topic.toLowerCase().includes(t.toLowerCase())));
    // Cap questions per source bank so a single upload cannot dominate (coverage + variety)
    const perBank = db.prepare('SELECT bank_id FROM questions WHERE id = ?');
    const byBank = new Map();
    for (const row of rows) {
      const bid = perBank.get(row.id).bank_id;
      byBank.set(bid, (byBank.get(bid) || 0) + 1);
    }
    if (!rows.length) err(409, 'no_questions', 'No questions available for this selection yet. Generate questions from your uploaded material first.');
    const n = Math.min(count, rows.length);
    // round-robin across banks for coverage
    const grouped = new Map();
    for (const row of rows) {
      const bid = perBank.get(row.id).bank_id;
      if (!grouped.has(bid)) grouped.set(bid, []);
      grouped.get(bid).push(row);
    }
    const queues = [...grouped.values()].map((g) => shuffle(g));
    const picked = [];
    while (picked.length < n) {
      let progressed = false;
      for (const q2 of queues) {
        if (picked.length >= n) break;
        const next = q2.shift();
        if (next) { picked.push(next); progressed = true; }
      }
      if (!progressed) break;
    }
    shuffle(picked);
    const id = uuid();
    const started = new Date();
    const deadline = new Date(started.getTime() + durationMin * 60_000);
    // Option order is FIXED at exam creation so display<->raw mapping stays stable across refreshes
    const optionOrders = {};
    if (b.shuffle_options !== false) {
      for (const p of picked) {
        const cnt = db.prepare('SELECT COUNT(*) n FROM question_options WHERE question_id = ?').get(p.id).n;
        optionOrders[p.id] = shuffle([...Array(cnt).keys()]);
      }
    }
    db.prepare(`INSERT INTO exams (id, user_id, course_id, title, mode, config, question_ids, duration_sec, shuffle_questions, shuffle_options, started_at, deadline)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, u.id, course?.id || null, str(b.title, 150) || (course ? `${course.code} CBT` : 'Practice CBT'), mode,
        JSON.stringify({ count: n, durationMin, difficulty, topics, mode, immediate_feedback: mode === 'practice', option_orders: optionOrders }),
        JSON.stringify(picked.map((p) => p.id)), durationMin * 60, b.shuffle_questions === false ? 0 : 1, b.shuffle_options === false ? 0 : 1,
        started.toISOString(), deadline.toISOString());
    audit(u.id, 'exam_started', `${course?.code || 'general'} n=${n} ${durationMin}min`);
    return json({ ok: true, exam_id: id, count: picked.length, deadline: deadline.toISOString() }, 201);
  });

  r.get('/api/exams/:id', async (ctx) => {
    const u = requireUser(ctx);
    autoExpireExams(u.id);
    const e = ownExam(ctx.params.id, u);
    const ids = JSON.parse(e.question_ids);
    const serverNow = new Date();
    const remainingSec = Math.max(0, Math.floor((new Date(e.deadline) - serverNow) / 1000));
    if (remainingSec === 0 && e.status === 'active') { submitExam(e, u, true); return getExamState(e.id, u, true); }
    const answers = db.prepare('SELECT question_id, selected_idx, marked, updated_at FROM exam_answers WHERE exam_id = ?').all(e.id);
    const examConfig = JSON.parse(e.config || '{}');
    const storedOrders = examConfig.option_orders || {};
    const qrows = ids.map((qid, i) => {
      const q = db.prepare(`SELECT q.id, q.text, q.topic, q.difficulty, q.qtype, q.source_page, (SELECT json_group_array(text) FROM question_options o WHERE o.question_id = q.id ORDER BY o.idx) options FROM questions q WHERE q.id = ?`).get(qid);
      if (!q) return null;
      let options = JSON.parse(q.options);
      let order = options.map((_, i2) => i2);
      if (e.shuffle_options && storedOrders[qid]) { order = storedOrders[qid]; options = order.map((i2) => options[i2]); }
      const saved = answers.find((a) => a.question_id === qid);
      return {
        n: i + 1, id: q.id, text: q.text, options, order: e.shuffle_options ? order : null, topic: q.topic, difficulty: q.difficulty,
        marked: !!(saved?.marked), selected: saved?.selected_idx == null ? null : (e.shuffle_options ? order.indexOf(saved.selected_idx) : saved.selected_idx),
      };
    }).filter(Boolean);
    const existingResult = db.prepare('SELECT id FROM examination_results WHERE exam_id = ?').get(e.id);
    return json({
      ok: true,
      result_id: existingResult?.id || null,
      exam: { id: e.id, title: e.title, mode: e.mode, status: e.status, duration_sec: e.duration_sec, deadline: e.deadline, server_now: serverNow.toISOString(), remaining_sec: remainingSec, count: ids.length, config: JSON.parse(e.config) },
      questions: qrows,
      answered_count: answers.filter((a) => a.selected_idx != null).length,
    });
  });

  r.put('/api/exams/:id/answers', async (ctx) => {
    const u = requireUser(ctx);
    const e = ownExam(ctx.params.id, u);
    if (e.status !== 'active') err(409, 'exam_closed', 'This exam is no longer active.');
    const remaining = (new Date(e.deadline) - new Date()) / 1000;
    if (remaining <= 0) { submitExam(e, u, true); return json({ ok: true, auto_submitted: true }); }
    const b = await readBody(ctx);
    const ids = new Set(JSON.parse(e.question_ids));
    const qid = str(b.question_id, 64);
    if (!ids.has(qid)) err(400, 'bad_question', 'This question does not belong to the exam.');
    const selected = b.selected === null || b.selected === undefined ? null : intIn(b.selected, 0, 3, 0);
    db.prepare(`INSERT INTO exam_answers (exam_id, question_id, selected_idx, marked, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(exam_id, question_id) DO UPDATE SET selected_idx = COALESCE(?, selected_idx), marked = ?, updated_at = ?`)
      .run(e.id, qid, selected, b.marked ? 1 : 0, now(), selected, b.marked ? 1 : 0, now());
    return json({ ok: true, saved_at: now() });
  });

  // Offline queue replay: multiple answers in one call
  r.post('/api/exams/:id/sync', async (ctx) => {
    const u = requireUser(ctx);
    const e = ownExam(ctx.params.id, u);
    if (e.status !== 'active') err(409, 'exam_closed', 'This exam is no longer active.');
    const b = await readBody(ctx);
    const ids = new Set(JSON.parse(e.question_ids));
    let saved = 0;
    for (const item of (Array.isArray(b.answers) ? b.answers : []).slice(0, 120)) {
      if (!ids.has(str(item.question_id, 64))) continue;
      const selected = item.selected == null ? null : intIn(item.selected, 0, 3, 0);
      db.prepare(`INSERT INTO exam_answers (exam_id, question_id, selected_idx, marked, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(exam_id, question_id) DO UPDATE SET selected_idx = COALESCE(?, selected_idx), marked = ?, updated_at = ?`)
        .run(e.id, str(item.question_id, 64), selected, item.marked ? 1 : 0, now(), selected, item.marked ? 1 : 0, now());
      saved++;
    }
    return json({ ok: true, saved });
  });

  r.post('/api/exams/:id/submit', async (ctx) => {
    const u = requireUser(ctx);
    const e = ownExam(ctx.params.id, u);
    if (e.status !== 'active') {
      const r2 = db.prepare('SELECT id FROM examination_results WHERE exam_id = ?').get(e.id);
      return json({ ok: true, result_id: r2?.id, already_submitted: true });
    }
    const b = await readBody(ctx).catch(() => ({}));
    const result = submitExam(e, u, false);
    return json({ ok: true, result_id: result.id, ...result.summary }, 200);
  });

  r.get('/api/results/:id', async (ctx) => {
    const u = requireUser(ctx);
    const res = db.prepare('SELECT * FROM examination_results WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!res) err(404, 'not_found', 'Result not found.');
    const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(res.exam_id);
    const ids = JSON.parse(exam.question_ids);
    const answers = db.prepare('SELECT * FROM exam_answers WHERE exam_id = ?').all(exam.id);
    const breakdown = JSON.parse(res.topic_breakdown);
    const questions = ids.map((qid, i) => {
      const q = db.prepare(`SELECT q.id, q.text, q.topic, q.correct_idx, q.explanation, q.source_page, q.source_quote, q.qtype,
        (SELECT json_group_array(text) FROM question_options o WHERE o.question_id = q.id ORDER BY o.idx) options,
        (SELECT filename FROM course_materials m WHERE m.id = q.source_material_id) source_doc
        FROM questions q WHERE q.id = ?`).get(qid);
      if (!q) return null;
      const a = answers.find((x) => x.question_id === qid);
      return {
        n: i + 1, id: q.id, text: q.text, options: JSON.parse(q.options), correct_idx: q.correct_idx,
        selected_idx: a?.selected_idx ?? null, marked: !!(a?.marked), topic: q.topic, qtype: q.qtype,
        explanation: q.explanation, source_page: q.source_page, source_quote: q.source_quote, source_doc: q.source_doc || null,
      };
    }).filter(Boolean);
    const course = exam.course_id ? db.prepare('SELECT code, title FROM courses WHERE id = ?').get(exam.course_id) : null;
    return json({
      result: { id: res.id, score: res.score, total: res.total, percent: res.percent, correct: res.correct, wrong: res.wrong, unanswered: res.unanswered, time_spent_sec: res.time_spent_sec, auto_submitted: !!res.auto_submitted, submitted_at: res.submitted_at, topic_breakdown: breakdown },
      exam: { id: exam.id, title: exam.title, mode: exam.mode, course },
      questions,
    });
  });

  r.get('/api/history', async (ctx) => {
    const u = requireUser(ctx);
    const courseId = str(ctx.query.get('course_id'), 64);
    const rows = db.prepare(`SELECT r.id, r.percent, r.score, r.total, r.correct, r.wrong, r.unanswered, r.time_spent_sec, r.submitted_at, r.auto_submitted,
      e.title, e.mode, c.code, c.title course_title FROM examination_results r JOIN exams e ON e.id = r.exam_id
      LEFT JOIN courses c ON c.id = r.course_id WHERE r.user_id = ? ${courseId ? 'AND r.course_id = ?' : ''} ORDER BY r.submitted_at DESC LIMIT 200`)
      .all(...(courseId ? [u.id, courseId] : [u.id]));
    return json({ results: rows });
  });

  // ================================================ FLASHCARDS (Leitner spaced repetition)
  r.post('/api/flashcards/decks', async (ctx) => {
    const u = requireUser(ctx);
    limitOr429(ctx, `fc:${u.id}`, aiConfig().enabled ? 40 : 12, 3600_000);
    const b = await readBody(ctx);
    const count = intIn(b.count, 5, 60, 20);
    let sourceName = 'your material';
    let chunks;
    if (b.material_id) {
      const m = ownMaterial(str(b.material_id, 64), u);
      if (m.status !== 'ready') err(409, 'not_ready', `Material is ${m.status}.`);
      chunks = db.prepare('SELECT idx, page_start, heading, content FROM document_chunks WHERE material_id = ? ORDER BY idx').all(m.id);
      sourceName = m.filename;
    } else {
      const course = getCourseFor(str(b.course_id, 64), u);
      chunks = db.prepare(`SELECT c.idx, c.page_start, c.heading, c.content FROM document_chunks c JOIN course_materials m ON m.id = c.material_id
        WHERE m.course_id = ? AND m.owner_id = ? ORDER BY m.uploaded_at DESC, c.idx LIMIT 50`).all(course.id, u.id);
      sourceName = course.code;
    }
    if (!chunks.length) err(409, 'no_source', 'Upload and process material for this course first.');
    const analyzeResult = analyzeDocument(chunks);
    let cards = [];
    if (aiConfig().enabled && b.use_ai !== false) {
      try { cards = await generateFlashcardsAi({ chunks: chunks.slice(0, 30), sourceName, count, analyzeResult }); }
      catch (e) { if (!(e instanceof AiUnavailable)) console.error('[flashcards]', e); }
    }
    if (cards.length < Math.min(5, count)) cards = generateFlashcardsFallback({ chunks, count, analyzeResult });
    if (!cards.length) err(422, 'no_cards', 'Could not build flashcards from this material.');
    const deckId = uuid();
    db.prepare('INSERT INTO flashcard_decks (id, user_id, course_id, material_id, title, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(deckId, u.id, str(b.course_id, 64) || null, b.material_id ? str(b.material_id, 64) : null, str(b.title, 150) || `${sourceName} · ${new Date().toLocaleDateString('en-GB')}`, now());
    for (const c of cards) {
      db.prepare(`INSERT INTO flashcards (id, deck_id, user_id, front, back, topic, difficulty, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(uuid(), deckId, u.id, c.front, c.back, c.topic || '', c.difficulty || 'intermediate', now(), now());
    }
    audit(u.id, 'flashcards_generated', `${cards.length} cards (${aiConfig().enabled ? 'ai' : 'offline'})`);
    return json({ ok: true, deck_id: deckId, count: cards.length }, 201);
  });

  r.get('/api/flashcards/decks', async (ctx) => {
    const u = requireUser(ctx);
    const rows = db.prepare(`SELECT d.*, c.code, (SELECT COUNT(*) FROM flashcards f WHERE f.deck_id = d.id) card_count,
      (SELECT COUNT(*) FROM flashcards f WHERE f.deck_id = d.id AND f.mastered = 1) mastered,
      (SELECT COUNT(*) FROM flashcards f WHERE f.deck_id = d.id AND f.due_at <= ?) due
      FROM flashcard_decks d LEFT JOIN courses c ON c.id = d.course_id WHERE d.user_id = ? ORDER BY d.created_at DESC`).all(now(), u.id);
    return json({ decks: rows });
  });

  r.get('/api/flashcards/decks/:id', async (ctx) => {
    const u = requireUser(ctx);
    const deck = db.prepare('SELECT * FROM flashcard_decks WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!deck) err(404, 'not_found', 'Deck not found.');
    const mode = ctx.query.get('mode');
    let cards;
    if (mode === 'due') cards = db.prepare('SELECT * FROM flashcards WHERE deck_id = ? AND due_at <= ? ORDER BY due_at').all(deck.id, now());
    else if (mode === 'difficult') cards = db.prepare('SELECT * FROM flashcards WHERE deck_id = ? AND flagged = 1 AND mastered = 0 ORDER BY due_at').all(deck.id);
    else cards = db.prepare('SELECT * FROM flashcards WHERE deck_id = ? ORDER BY created_at').all(deck.id);
    return json({ deck, cards });
  });

  r.post('/api/flashcards/:id/review', async (ctx) => {
    const u = requireUser(ctx);
    const card = db.prepare('SELECT * FROM flashcards WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!card) err(404, 'not_found', 'Card not found.');
    const b = await readBody(ctx);
    const rating = ['again', 'hard', 'good', 'easy'].includes(b.rating) ? b.rating : 'good';
    // Leitner boxes: again→0, hard→same, good→+1, easy→+2. Intervals grow with box.
    const boxSteps = { again: 0, hard: 0, good: 1, easy: 2 };
    let box = card.box;
    if (rating === 'again') box = 0; else box = Math.min(5, card.box + boxSteps[rating]);
    const intervalDays = [0, 1, 2, 4, 8, 16][box];
    const due = new Date(Date.now() + Math.max(intervalDays, rating === 'again' ? 0 : 0.02) * 86_400_000);
    db.prepare(`UPDATE flashcards SET box = ?, due_at = ?, reps = reps + 1, lapses = lapses + ?, mastered = ? WHERE id = ?`)
      .run(box, due.toISOString(), rating === 'again' ? 1 : 0, box >= 4 && rating !== 'again' ? 1 : card.mastered, card.id);
    db.prepare('INSERT INTO flashcard_reviews (id, card_id, user_id, rating, reviewed_at) VALUES (?, ?, ?, ?, ?)').run(uuid(), card.id, u.id, rating, now());
    return json({ ok: true, box, due_at: due.toISOString() });
  });

  r.post('/api/flashcards/:id/flag', async (ctx) => {
    const u = requireUser(ctx);
    const card = db.prepare('SELECT id, flagged FROM flashcards WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!card) err(404, 'not_found', 'Card not found.');
    const next = card.flagged ? 0 : 1;
    db.prepare('UPDATE flashcards SET flagged = ? WHERE id = ?').run(next, card.id);
    return json({ ok: true, flagged: next === 1 });
  });

  r.delete('/api/flashcards/decks/:id', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM flashcard_decks WHERE id = ? AND user_id = ?').run(ctx.params.id, u.id);
    return json({ ok: true });
  });

  // ================================================ MISTAKE BANK
  r.get('/api/mistakes', async (ctx) => {
    const u = requireUser(ctx);
    const courseId = str(ctx.query.get('course_id'), 64);
    const topic = str(ctx.query.get('topic'), 120);
    const mastered = ctx.query.get('mastered');
    let rows = db.prepare(`SELECT m.*, c.code FROM mistake_bank m LEFT JOIN courses c ON c.id = m.course_id WHERE m.user_id = ?`).all(u.id);
    if (courseId) rows = rows.filter((x) => x.course_id === courseId);
    if (topic) rows = rows.filter((x) => x.topic.toLowerCase().includes(topic.toLowerCase()));
    if (mastered === '0' || mastered === '1') rows = rows.filter((x) => x.mastered === Number(mastered));
    return json({ mistakes: rows.slice(0, 300).map((m) => ({ ...m, options: JSON.parse(m.options_json) })) });
  });

  r.post('/api/mistakes/:id/practice', async (ctx) => {
    const u = requireUser(ctx);
    const m = db.prepare('SELECT * FROM mistake_bank WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!m) err(404, 'not_found', 'Mistake not found.');
    const b = await readBody(ctx);
    const selected = intIn(b.selected, 0, 3, -1);
    if (selected === m.correct_idx) {
      db.prepare('UPDATE mistake_bank SET attempts = attempts + 1, mastered = 1, updated_at = ? WHERE id = ?').run(now(), m.id);
      return json({ ok: true, correct: true, message: 'Correct! Marked as mastered.' });
    }
    db.prepare('UPDATE mistake_bank SET attempts = attempts + 1, last_wrong_idx = ?, updated_at = ? WHERE id = ?').run(selected, now(), m.id);
    return json({ ok: true, correct: false, correct_idx: m.correct_idx, explanation: m.explanation });
  });

  r.post('/api/mistakes/:id/master', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('UPDATE mistake_bank SET mastered = 1, updated_at = ? WHERE id = ? AND user_id = ?').run(now(), ctx.params.id, u.id);
    return json({ ok: true });
  });

  r.delete('/api/mistakes/:id', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM mistake_bank WHERE id = ? AND user_id = ?').run(ctx.params.id, u.id);
    return json({ ok: true });
  });

  // ================================================ AI TUTOR
  r.post('/api/tutor/conversations', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const id = uuid();
    const course = b.course_id ? getCourseFor(str(b.course_id, 64), u) : null;
    db.prepare('INSERT INTO ai_conversations (id, user_id, course_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, u.id, course?.id || null, str(b.title, 150) || (course ? `${course.code} tutoring` : 'New conversation'), now(), now());
    return json({ ok: true, conversation_id: id }, 201);
  });

  r.get('/api/tutor/conversations', async (ctx) => {
    const u = requireUser(ctx);
    const rows = db.prepare(`SELECT t.*, c.code, (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = t.id) messages
      FROM ai_conversations t LEFT JOIN courses c ON c.id = t.course_id WHERE t.user_id = ? ORDER BY t.updated_at DESC LIMIT 60`).all(u.id);
    return json({ conversations: rows });
  });

  r.get('/api/tutor/conversations/:id', async (ctx) => {
    const u = requireUser(ctx);
    const conv = db.prepare('SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!conv) err(404, 'not_found', 'Conversation not found.');
    const msgs = db.prepare('SELECT id, role, content, citations, created_at FROM ai_messages WHERE conversation_id = ? ORDER BY created_at').all(conv.id);
    const course = conv.course_id ? db.prepare('SELECT id, code, title FROM courses WHERE id = ?').get(conv.course_id) : null;
    return json({ conversation: conv, course, messages: msgs.map((m) => ({ ...m, citations: JSON.parse(m.citations || '[]') })) });
  });

  r.post('/api/tutor/conversations/:id/messages', async (ctx) => {
    const u = requireUser(ctx);
    limitOr429(ctx, `tutor:${u.id}`, aiConfig().enabled ? (u.plan === 'premium' ? 60 : 20) : 5, 3600_000);
    const conv = db.prepare('SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!conv) err(404, 'not_found', 'Conversation not found.');
    const b = await readBody(ctx);
    const question = str(b.content, 4000);
    if (question.length < 2) err(400, 'empty', 'Type a question for the tutor.');
    const history = db.prepare('SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 8').all(conv.id).reverse();
    db.prepare('INSERT INTO ai_messages (id, conversation_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uuid(), conv.id, u.id, 'user', question, now());

    const course = conv.course_id ? db.prepare('SELECT * FROM courses WHERE id = ?').get(conv.course_id) : null;
    const chunks = course
      ? db.prepare(`SELECT c.idx, c.page_start, c.heading, c.content FROM document_chunks c JOIN course_materials m ON m.id = c.material_id
        WHERE m.course_id = ? AND m.owner_id = ? ORDER BY m.uploaded_at DESC, c.idx LIMIT 200`).all(course.id, u.id)
      : db.prepare('SELECT c.idx, c.page_start, c.heading, c.content FROM document_chunks c WHERE c.owner_id = ? LIMIT 200').all(u.id);
    const top = retrieveChunks(chunks, question, 6);
    const hasMaterial = chunks.length > 0;

    let reply; let citations = [];
    if (aiConfig().enabled) {
      try {
        reply = await tutorReply({ question, history, contextChunks: top, courseCode: course?.code });
        citations = top.map((c) => ({ page: c.page_start, heading: c.heading || '', excerpt: c.content.slice(0, 220) }));
      } catch (e) {
        reply = null;
        if (!(e instanceof AiUnavailable)) console.error('[tutor]', e);
      }
    }
    if (!reply) {
      // Deterministic grounded fallback so tutoring still shows material evidence without AI.
      reply = buildOfflineTutorReply(question, top, course);
      citations = top.map((c) => ({ page: c.page_start, heading: c.heading || '', excerpt: c.content.slice(0, 220) }));
    }
    const mid = uuid();
    db.prepare('INSERT INTO ai_messages (id, conversation_id, user_id, role, content, citations, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(mid, conv.id, u.id, 'assistant', reply, JSON.stringify(citations), now());
    db.prepare('UPDATE ai_conversations SET updated_at = ? WHERE id = ?').run(now(), conv.id);
    if (conv.title === 'New conversation') db.prepare('UPDATE ai_conversations SET title = ? WHERE id = ?').run(question.slice(0, 60), conv.id);
    return json({ ok: true, reply_id: mid, reply, citations, ai_enabled: aiConfig().enabled });
  });

  r.delete('/api/tutor/conversations/:id', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM ai_conversations WHERE id = ? AND user_id = ?').run(ctx.params.id, u.id);
    return json({ ok: true });
  });

  // ================================================ ANALYTICS / READINESS / INSIGHTS
  r.get('/api/analytics', async (ctx) => {
    const u = requireUser(ctx);
    const res = db.prepare(`SELECT r.*, e.title, e.mode, c.code FROM examination_results r JOIN exams e ON e.id = r.exam_id
      LEFT JOIN courses c ON c.id = r.course_id WHERE r.user_id = ? ORDER BY r.submitted_at`).all(u.id);
    const topics = aggregateTopics(res);
    const byCourse = new Map();
    for (const r2 of res) {
      if (!r2.course_id) continue;
      const cur = byCourse.get(r2.course_id) || { course_id: r2.course_id, code: r2.code || '', exams: 0, total_percent: 0 };
      cur.exams++; cur.total_percent += r2.percent;
      byCourse.set(r2.course_id, cur);
    }
    const courseRows = db.prepare(`SELECT sc.course_id, c.code, c.title FROM student_courses sc JOIN courses c ON c.id = sc.course_id WHERE sc.user_id = ?`).all(u.id);
    for (const c of courseRows) if (!byCourse.has(c.course_id)) byCourse.set(c.course_id, { course_id: c.course_id, code: c.code, exams: 0, total_percent: 0 });
    const sessionsMin = db.prepare('SELECT COALESCE(SUM(minutes),0) m FROM study_sessions WHERE user_id = ? AND done = 1').get(u.id).m;
    const flashStats = db.prepare('SELECT COUNT(*) reviews, SUM(CASE WHEN rating=\'again\' THEN 1 ELSE 0 END) lapses FROM flashcard_reviews WHERE user_id = ?').get(u.id);
    const stats = userStats(u.id);
    return json({
      series: res.map((r2) => ({ at: r2.submitted_at, percent: r2.percent, title: r2.title, code: r2.code })),
      topics: topics.all,
      weak: topics.weak, strong: topics.strong,
      courses: [...byCourse.values()].map((c) => ({ ...c, avg: c.exams ? clampPercent(c.total_percent / c.exams) : null })),
      totals: { ...stats, study_minutes: sessionsMin, flashcard_reviews: flashStats.reviews || 0, flashcard_lapses: flashStats.lapses || 0 },
    });
  });

  r.get('/api/readiness', async (ctx) => {
    const u = requireUser(ctx);
    const out = computeReadiness(u.id);
    return json(out);
  });

  r.post('/api/insights', async (ctx) => {
    const u = requireUser(ctx);
    const course = getCourseFor(str((await readBody(ctx)).course_id, 64), u);
    const chunks = db.prepare(`SELECT c.idx, c.page_start, c.heading, c.content FROM document_chunks c JOIN course_materials m ON m.id = c.material_id
      WHERE m.course_id = ? AND m.owner_id = ? ORDER BY m.uploaded_at DESC, c.idx LIMIT 60`).all(course.id, u.id);
    if (!chunks.length) err(409, 'no_source', 'Upload material for this course first.');
    const analyzeResult = analyzeDocument(chunks);
    const pastCount = db.prepare(`SELECT COUNT(*) n FROM questions q JOIN question_banks b ON b.id = q.bank_id WHERE q.course_id = ? AND b.kind='past'`).get(course.id).n;
    const myResults = db.prepare(`SELECT r.topic_breakdown FROM examination_results r JOIN exams e ON e.id = r.exam_id WHERE e.user_id = ? AND r.course_id = ? ORDER BY r.submitted_at DESC LIMIT 10`).all(u.id, course.id);
    const myTopics = aggregateTopics(myResults.map((r2) => ({ topic_breakdown: r2.topic_breakdown })));
    let guide = null; let engine = 'offline';
    if (aiConfig().enabled) {
      try {
        guide = await examInsightsAi({ analyzeResult, sourceName: course.code, pastQuestionsCount: pastCount });
        engine = 'ai';
      } catch (e) { if (!(e instanceof AiUnavailable)) console.error('[insights]', e); }
    }
    if (!guide) {
      guide = buildOfflineInsights(analyzeResult, myTopics, pastCount);
    }
    return json({ ok: true, engine, course: { id: course.id, code: course.code, title: course.title }, guide, evidence: { topics_scanned: analyzeResult.topics.length, definitions: analyzeResult.definitions.length, theories: analyzeResult.theories.length, dates: analyzeResult.dates.length, past_questions: pastCount, disclaimer: 'This guide highlights heavily-covered concepts in YOUR material. It cannot know the actual questions in your upcoming NOUN examination.' } });
  });

  r.post('/api/ai/performance-analysis', async (ctx) => {
    const u = requireUser(ctx);
    const stats = userStats(u.id);
    if (stats.exams < 2) err(409, 'insufficient_data', 'Take at least 2 examinations first — the analysis needs real performance data.');
    let out = null; let engine = 'offline';
    if (aiConfig().enabled) {
      try {
        out = await performanceInsightsAi({
          stats, weakTopics: stats.weak.map((w) => `${w.topic} (${w.percent}%)`), strongTopics: stats.strong.map((w) => `${w.topic} (${w.percent}%)`),
          recentResults: db.prepare('SELECT percent, submitted_at FROM examination_results WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 10').all(u.id).map((r2) => ({ percent: r2.percent, at: r2.submitted_at.slice(0, 10) })),
          courseCodes: db.prepare('SELECT c.code FROM student_courses sc JOIN courses c ON c.id = sc.course_id WHERE sc.user_id = ?').all(u.id).map((x) => x.code),
        });
        engine = 'ai';
      } catch (e) { if (!(e instanceof AiUnavailable)) console.error('[perf-analysis]', e); }
    }
    if (!out) {
      out = {
        summary: `Across ${stats.exams} examinations your average is ${stats.avg}% with ${stats.accuracy}% answer accuracy over ${stats.answered} answered questions.`,
        focus_areas: stats.weak.slice(0, 5).map((w) => ({ topic: w.topic, reason: `${w.correct}/${w.total} correct (${w.percent}%) in past exams.`, action: `Generate 10-20 questions on "${w.topic}" and review related flashcards.` })),
        strengths: stats.strong.slice(0, 5).map((s) => `${s.topic} — ${s.percent}%`),
        readiness_note: 'This is a preparation estimate based on your own results, not a prediction or guarantee of your actual NOUN examination outcome.',
      };
    }
    return json({ ok: true, engine, analysis: out });
  });

  // ================================================ STUDY PLANNER
  r.post('/api/planner/plans', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const id = uuid();
    const examDate = /^\d{4}-\d{2}-\d{2}$/.test(str(b.exam_date, 10)) ? str(b.exam_date, 10) : null;
    db.prepare('INSERT INTO study_plans (id, user_id, title, course_id, exam_date, daily_target_min, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, u.id, str(b.title, 150) || 'Exam preparation', b.course_id ? getCourseFor(str(b.course_id, 64), u).id : null, examDate, intIn(b.daily_target_min, 5, 720, 45), now());
    // Auto-create suggested sessions for the coming week, prioritized by weakness & proximity
    const weak = userStats(u.id).weak;
    const course = b.course_id ? db.prepare('SELECT * FROM courses WHERE id = ?').get(str(b.course_id, 64)) : null;
    for (let d = 1; d <= 7; d++) {
      const day = new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
      const topic = weak[d % Math.max(1, weak.length)]?.topic || course?.code || 'General revision';
      db.prepare('INSERT INTO study_sessions (id, user_id, plan_id, course_id, topic, minutes, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(uuid(), u.id, id, course?.id || null, topic, intIn(b.daily_target_min, 5, 720, 45), day);
    }
    audit(u.id, 'plan_created', str(b.title, 150));
    return json({ ok: true, plan_id: id }, 201);
  });

  r.get('/api/planner', async (ctx) => {
    const u = requireUser(ctx);
    const plans = db.prepare(`SELECT p.*, c.code FROM study_plans p LEFT JOIN courses c ON c.id = p.course_id WHERE p.user_id = ? ORDER BY p.created_at DESC`).all(u.id);
    const weekStart = new Date();
    weekStart.setUTCHours(0, 0, 0, 0);
    weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7)); // Monday
    const sessions = db.prepare(`SELECT s.*, c.code FROM study_sessions s LEFT JOIN courses c ON c.id = s.course_id
      WHERE s.user_id = ? AND s.scheduled_for >= ? ORDER BY s.scheduled_for LIMIT 200`).all(u.id, weekStart.toISOString().slice(0, 10));
    return json({ plans, sessions, week_start: weekStart.toISOString().slice(0, 10) });
  });

  r.post('/api/planner/sessions', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const plan = b.plan_id ? db.prepare('SELECT id FROM study_plans WHERE id = ? AND user_id = ?').get(str(b.plan_id, 64), u.id) : null;
    const course = b.course_id ? getCourseFor(str(b.course_id, 64), u) : null;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(str(b.scheduled_for, 10)) ? str(b.scheduled_for, 10) : new Date().toISOString().slice(0, 10);
    db.prepare('INSERT INTO study_sessions (id, user_id, plan_id, course_id, topic, minutes, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(uuid(), u.id, plan?.id || null, course?.id || null, str(b.topic, 150) || 'Study session', intIn(b.minutes, 5, 720, 30), day);
    return json({ ok: true }, 201);
  });

  r.post('/api/planner/sessions/:id/toggle', async (ctx) => {
    const u = requireUser(ctx);
    const s = db.prepare('SELECT * FROM study_sessions WHERE id = ? AND user_id = ?').get(ctx.params.id, u.id);
    if (!s) err(404, 'not_found', 'Session not found.');
    const done = s.done ? 0 : 1;
    db.prepare('UPDATE study_sessions SET done = ?, done_at = ? WHERE id = ?').run(done, done ? now() : null, s.id);
    return json({ ok: true, done });
  });

  r.delete('/api/planner/sessions/:id', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM study_sessions WHERE id = ? AND user_id = ?').run(ctx.params.id, u.id);
    return json({ ok: true });
  });

  r.delete('/api/planner/plans/:id', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM study_plans WHERE id = ? AND user_id = ?').run(ctx.params.id, u.id);
    return json({ ok: true });
  });

  // ================================================ DASHBOARD + NOTIFICATIONS
  r.get('/api/dashboard', async (ctx) => {
    const u = requireUser(ctx);
    const stats = userStats(u.id);
    const recent = db.prepare(`SELECT r.id, r.percent, r.score, r.total, r.submitted_at, e.title, c.code FROM examination_results r
      JOIN exams e ON e.id = r.exam_id LEFT JOIN courses c ON c.id = r.course_id WHERE r.user_id = ? ORDER BY r.submitted_at DESC LIMIT 5`).all(u.id);
    const courses = db.prepare(`SELECT c.id, c.code, c.title FROM student_courses sc JOIN courses c ON c.id = sc.course_id WHERE sc.user_id = ? ORDER BY c.code LIMIT 12`).all(u.id);
    const dueCards = db.prepare('SELECT COUNT(*) n FROM flashcards WHERE user_id = ? AND due_at <= ? AND mastered = 0').get(u.id, now()).n;
    const mistakes = db.prepare('SELECT COUNT(*) n FROM mistake_bank WHERE user_id = ? AND mastered = 0').get(u.id).n;
    const sessions = db.prepare(`SELECT s.*, c.code FROM study_sessions s LEFT JOIN courses c ON c.id = s.course_id WHERE s.user_id = ? AND s.scheduled_for >= ? AND s.done = 0 ORDER BY s.scheduled_for LIMIT 5`).all(u.id, new Date().toISOString().slice(0, 10));
    const announcements = db.prepare('SELECT title, body, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 3').all();
    const readiness = computeReadiness(u.id);
    return json({ stats, recent, courses, due_cards: dueCards, open_mistakes: mistakes, sessions, announcements, readiness: { score: readiness.score, band: readiness.band, disclaimer: readiness.disclaimer } });
  });

  r.get('/api/notifications', async (ctx) => {
    const u = requireUser(ctx);
    const rows = db.prepare('SELECT id, title, body, read, created_at FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 50').all(u.id);
    return json({ notifications: rows });
  });
  r.post('/api/notifications/read', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ? OR user_id IS NULL').run(u.id);
    return json({ ok: true });
  });

  // ================================================ ADMIN
  r.get('/api/admin/stats', async (ctx) => {
    requireAdmin(ctx);
    const users = db.prepare('SELECT COUNT(*) n FROM users').get().n;
    const active = db.prepare("SELECT COUNT(*) n FROM users WHERE status='active'").get().n;
    const courses = db.prepare('SELECT COUNT(*) n FROM courses').get().n;
    const materials = db.prepare('SELECT COUNT(*) n FROM course_materials').get().n;
    const failed = db.prepare("SELECT COUNT(*) n FROM course_materials WHERE status='failed'").get().n;
    const questions = db.prepare('SELECT COUNT(*) n FROM questions WHERE status=\'active\'').get().n;
    const exams = db.prepare('SELECT COUNT(*) n FROM examination_results').get().n;
    const reports = db.prepare("SELECT COUNT(*) n FROM reports WHERE status='open'").get().n;
    const ai = db.prepare('SELECT feature, COUNT(*) calls, SUM(prompt_tokens) pt, SUM(completion_tokens) ct, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) fails FROM ai_usage_log GROUP BY feature').all();
    const recent = db.prepare('SELECT action, detail, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 20').all();
    return json({ stats: { users, active, courses, materials, failed, questions, exams, reports }, ai_usage: ai, recent_audit: recent });
  });

  r.get('/api/admin/users', async (ctx) => {
    requireAdmin(ctx);
    const q = str(ctx.query.get('q'), 100).toLowerCase();
    let rows = db.prepare(`SELECT u.id, u.email, u.role, u.status, u.plan, u.email_verified, u.created_at, u.last_login_at, u.ai_credits,
      p.full_name, p.level, (SELECT COUNT(*) FROM examination_results r WHERE r.user_id = u.id) exams FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id ORDER BY u.created_at DESC LIMIT 300`).all();
    if (q) rows = rows.filter((x) => `${x.email} ${x.full_name}`.toLowerCase().includes(q));
    return json({ users: rows });
  });

  r.put('/api/admin/users/:id', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readBody(ctx);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.params.id);
    if (!target) err(404, 'not_found', 'User not found.');
    if (target.role === 'superadmin' && admin.role !== 'superadmin') err(403, 'forbidden', 'Only a super administrator can modify a super admin.');
    const role = ['student', 'moderator', 'admin', 'superadmin'].includes(b.role) ? b.role : target.role;
    const status = ['active', 'suspended'].includes(b.status) ? b.status : target.status;
    const plan = ['free', 'premium'].includes(b.plan) ? b.plan : target.plan;
    if (role !== target.role && admin.role !== 'superadmin' && admin.role !== 'admin') err(403, 'forbidden', 'Insufficient role.');
    if (role !== target.role && admin.role !== 'superadmin') err(403, 'forbidden', 'Only a super administrator can change roles.');
    db.prepare('UPDATE users SET role = ?, status = ?, plan = ? WHERE id = ?').run(role, status, plan, target.id);
    if (status === 'suspended') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
    audit(admin.id, 'admin_user_updated', `${target.email} role=${role} status=${status} plan=${plan}`);
    return json({ ok: true });
  });

  r.post('/api/admin/users/:id/credits', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readBody(ctx);
    db.prepare('UPDATE users SET ai_credits = ? WHERE id = ?').run(intIn(b.credits, 0, 100000, 60), ctx.params.id);
    audit(admin.id, 'admin_credits_set', `${ctx.params.id} → ${intIn(b.credits, 0, 100000, 60)}`);
    return json({ ok: true });
  });

  r.post('/api/admin/announcements', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readBody(ctx);
    if (!str(b.title, 150)) err(400, 'bad_title', 'Give the announcement a title.');
    db.prepare('INSERT INTO announcements (id, admin_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uuid(), admin.id, str(b.title, 150), str(b.body, 2000), now());
    notify(null, str(b.title, 150), str(b.body, 500));
    audit(admin.id, 'announcement_created', str(b.title, 150));
    return json({ ok: true }, 201);
  });

  r.get('/api/admin/reports', async (ctx) => {
    requireAdmin(ctx);
    const rows = db.prepare(`SELECT r.*, u.email, q.text question_text, q.status q_status FROM reports r
      LEFT JOIN users u ON u.id = r.user_id LEFT JOIN questions q ON q.id = r.question_id ORDER BY r.created_at DESC LIMIT 200`).all();
    return json({ reports: rows });
  });

  r.post('/api/admin/reports/:id', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readBody(ctx);
    const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(ctx.params.id);
    if (!rep) err(404, 'not_found', 'Report not found.');
    const action = ['disable_question', 'dismiss', 'resolve'].includes(b.action) ? b.action : 'resolve';
    if (action === 'disable_question' && rep.question_id) db.prepare("UPDATE questions SET status='disabled' WHERE id = ?").run(rep.question_id);
    db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(action === 'dismiss' ? 'dismissed' : 'resolved', rep.id);
    audit(admin.id, 'admin_report_handled', `${rep.id} ${action}`);
    return json({ ok: true });
  });

  r.get('/api/admin/materials', async (ctx) => {
    requireAdmin(ctx);
    const rows = db.prepare(`SELECT m.id, m.filename, m.status, m.error, m.pages, m.char_count, m.uploaded_at, u.email owner, c.code
      FROM course_materials m JOIN users u ON u.id = m.owner_id LEFT JOIN courses c ON c.id = m.course_id
      ORDER BY CASE m.status WHEN 'failed' THEN 0 ELSE 1 END, m.uploaded_at DESC LIMIT 300`).all();
    return json({ materials: rows });
  });

  r.get('/api/admin/courses', async (ctx) => {
    requireAdmin(ctx);
    const rows = db.prepare(`SELECT c.*, u.email owner_email, (SELECT COUNT(*) FROM questions q WHERE q.course_id = c.id AND q.status='active') question_count
      FROM courses c LEFT JOIN users u ON u.id = c.owner_id ORDER BY c.created_at DESC LIMIT 300`).all();
    return json({ courses: rows });
  });

  r.post('/api/admin/courses/:id/publish', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readBody(ctx);
    const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(ctx.params.id);
    if (!c) err(404, 'not_found', 'Course not found.');
    const publish = b.publish === false ? 'private' : 'public';
    db.prepare('UPDATE courses SET visibility = ?, owner_id = ?, code = ?, title = COALESCE(NULLIF(?, \'\'), title), description = COALESCE(NULLIF(?, \'\'), description), faculty = COALESCE(NULLIF(?, \'\'), faculty), department = COALESCE(NULLIF(?, \'\'), department), level = COALESCE(NULLIF(?, \'\'), level), semester = COALESCE(NULLIF(?, \'\'), semester) WHERE id = ?')
      .run(publish, publish === 'public' ? null : c.owner_id, str(b.code, 40).toUpperCase() || c.code, str(b.title, 200), str(b.description, 1000), str(b.faculty, 120), str(b.department, 120), str(b.level, 30), str(b.semester, 30), c.id);
    audit(admin.id, 'admin_course_published', `${c.code} → ${publish}`);
    return json({ ok: true, visibility: publish });
  });

  r.get('/api/admin/banks/:id/verify-toggle', async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = db.prepare('SELECT * FROM question_banks WHERE id = ?').get(ctx.params.id);
    if (!b) err(404, 'not_found', 'Bank not found.');
    db.prepare('UPDATE question_banks SET verified = ? WHERE id = ?').run(b.verified ? 0 : 1, b.id);
    audit(admin.id, 'admin_bank_verified', `${b.name} → ${b.verified ? 0 : 1}`);
    return json({ ok: true, verified: b.verified ? 0 : 1 });
  });

  r.get('/api/admin/settings', async (ctx) => {
    requireAdmin(ctx);
    return json({
      settings: {
        ai_enabled: aiConfig().enabled, ai_provider: aiConfig().provider, ai_model: aiConfig().model,
        email_delivery: Boolean(process.env.RESEND_API_KEY),
        registration_open: getSetting('registration_open', '1'),
      },
      keys_documentation: 'AI provider: set AI_API_KEY (and optional AI_BASE_URL, AI_MODEL) as server environment variables. Keys are never sent to the browser.',
    });
  });

  r.put('/api/admin/settings', async (ctx) => {
    const admin = requireFullAdmin(ctx);
    const b = await readBody(ctx);
    if (b.registration_open !== undefined) setSetting('registration_open', b.registration_open ? '1' : '0');
    audit(admin.id, 'admin_settings_updated', JSON.stringify(b).slice(0, 200));
    return json({ ok: true });
  });

  r.post('/api/admin/backup', async (ctx) => {
    const admin = requireFullAdmin(ctx);
    const file = backupDatabase('manual');
    audit(admin.id, 'admin_backup', file);
    return json({ ok: true, file: file.split('/').pop() });
  });

  r.get('/api/admin/backups', async (ctx) => {
    requireAdmin(ctx);
    const rows = (await fs.readdir(BACKUP_DIR).catch(() => [])).filter((f) => f.endsWith('.sqlite')).sort().reverse().slice(0, 30);
    return json({ backups: rows });
  });

  r.get('/api/admin/health', async (ctx) => {
    requireAdmin(ctx);
    const integrity = db.prepare('PRAGMA quick_check').get();
    return json({ db: integrity && integrity.quick_check ? integrity.quick_check : 'ok', uptime_sec: Math.round(process.uptime()), memory_mb: Math.round(process.memoryUsage().rss / 1048576), node: process.version });
  });
}

// =====================================================================
// EXAM ENGINE CORE (server-side authoritative)
// =====================================================================
function ownExam(examId, user) {
  const e = db.prepare('SELECT * FROM exams WHERE id = ?').get(String(examId || ''));
  if (!e || e.user_id !== user.id) err(404, 'not_found', 'Examination not found.');
  return e;
}

function autoExpireExams(userId) {
  const stale = db.prepare("SELECT * FROM exams WHERE user_id = ? AND status = 'active' AND deadline <= ?").all(userId, now());
  for (const e of stale) submitExam(e, null, true);
}

function submitExam(e, userOrNull, auto) {
  const ids = JSON.parse(e.question_ids);
  const answers = db.prepare('SELECT * FROM exam_answers WHERE exam_id = ?').all(e.id);
  let correct = 0; let wrong = 0; let unanswered = 0;
  const topics = new Map();
  const questionRows = ids.map((qid) => db.prepare('SELECT id, topic, correct_idx FROM questions WHERE id = ?').get(qid)).filter(Boolean);
  for (const q of questionRows) {
    const a = answers.find((x) => x.question_id === q.id);
    const topic = q.topic || 'General';
    const cur = topics.get(topic) || { topic, correct: 0, total: 0 };
    cur.total++;
    if (!a || a.selected_idx == null) { unanswered++; }
    else if (a.selected_idx === q.correct_idx) { correct++; cur.correct++; }
    else wrong++;
    topics.set(topic, cur);
  }
  const total = questionRows.length || 1;
  const percent = clampPercent((correct / total) * 100);
  const timeSpent = Math.min(e.duration_sec, Math.max(0, Math.floor((Date.now() - new Date(e.started_at).getTime()) / 1000)));
  const resultId = uuid();
  const submittedAt = now();
  db.exec('BEGIN');
  try {
    db.prepare("UPDATE exams SET status = 'submitted', submitted_at = ? WHERE id = ?").run(submittedAt, e.id);
    db.prepare(`INSERT INTO examination_results (id, exam_id, user_id, course_id, score, total, percent, correct, wrong, unanswered, time_spent_sec, topic_breakdown, auto_submitted, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(resultId, e.id, e.user_id, e.course_id, correct, questionRows.length, percent, correct, wrong, unanswered, timeSpent,
        JSON.stringify([...topics.values()]), auto ? 1 : 0, submittedAt);
    db.exec('COMMIT');
  } catch (err2) {
    db.exec('ROLLBACK');
    throw err2;
  }
  // Auto-add mistakes to the mistake bank
  for (const q of questionRows) {
    const a = answers.find((x) => x.question_id === q.id);
    if (a && a.selected_idx != null && a.selected_idx !== q.correct_idx) {
      const qfull = db.prepare('SELECT text, explanation, source_page FROM questions WHERE id = ?').get(q.id);
      const opts = db.prepare('SELECT text FROM question_options WHERE question_id = ? ORDER BY idx').all(q.id).map((o) => o.text);
      db.prepare(`INSERT INTO mistake_bank (id, user_id, question_id, exam_id, course_id, topic, question_text, options_json, correct_idx, explanation, source_note, last_wrong_idx, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, question_id) DO UPDATE SET attempts = attempts + 1, last_wrong_idx = excluded.last_wrong_idx, mastered = 0, updated_at = excluded.updated_at`)
        .run(uuid(), e.user_id, q.id, e.id, e.course_id, q.topic || 'General', qfull.text, JSON.stringify(opts), q.correct_idx, qfull.explanation, qfull.source_page ? `Source page ${qfull.source_page}` : '', a.selected_idx, submittedAt, submittedAt);
    }
  }
  notify(e.user_id, 'Examination marked', `Score: ${correct}/${questionRows.length} (${percent}%). ${auto ? 'Auto-submitted when time expired.' : ''}`);
  audit(e.user_id, 'exam_submitted', `${correct}/${questionRows.length} (${percent}%)${auto ? ' auto' : ''}`);
  return { id: resultId, summary: { score: correct, total: questionRows.length, percent, auto_submitted: auto } };
}

function getExamState(examId, user) {
  const e = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
  const res = db.prepare('SELECT id FROM examination_results WHERE exam_id = ?').get(examId);
  return { ok: true, result_id: res?.id, auto_submitted: true };
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// =====================================================================
// READINESS (transparent preparation estimate 0-100)
// =====================================================================
function computeReadiness(userId) {
  const res = db.prepare('SELECT percent, submitted_at, topic_breakdown FROM examination_results WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 20').all(userId);
  const profile = db.prepare('SELECT target_score FROM user_profiles WHERE user_id = ?').get(userId);
  const target = profile?.target_score ?? 70;
  if (!res.length) {
    return {
      score: null, band: 'Not enough data', target,
      components: [], strong: [], weak: [], activities: ['Take your first CBT practice exam', 'Upload a course material and generate questions'],
      disclaimer: 'Readiness is a preparation estimate — not a prediction or guarantee of actual examination results.',
    };
  }
  const recent = res.slice(0, 5);
  const recentAvg = recent.reduce((s, r) => s + r.percent, 0) / recent.length;
  const coverageTopics = new Set();
  for (const r of res) for (const t of JSON.parse(r.topic_breakdown || '[]')) coverageTopics.add(t.topic || 'General');
  const agg = aggregateTopics(res);
  const weakPct = agg.weak.length ? agg.weak[0].percent : 100;
  const retention = agg.strong.length ? agg.strong[0].percent : recentAvg;
  const consistency = computeStreakDays(userId);
  const comps = [
    { name: 'Recent exam performance', value: Math.round(recentAvg), weight: 40, detail: `Average of last ${recent.length} exams` },
    { name: 'Topic coverage', value: Math.min(100, coverageTopics.size * 10), weight: 20, detail: `${coverageTopics.size} topics assessed` },
    { name: 'Question accuracy', value: Math.round(agg.all.length ? agg.all.reduce((s, t) => s + t.percent, 0) / agg.all.length : 0), weight: 20, detail: 'All-time accuracy across topics' },
    { name: 'Retention of difficult concepts', value: Math.round(weakPct * 0.3 + retention * 0.7), weight: 10, detail: 'Improvement on previously-missed topics' },
    { name: 'Revision consistency', value: Math.min(100, consistency * 12), weight: 10, detail: `${consistency}-day activity streak` },
  ];
  const score = Math.round(comps.reduce((s, c) => s + (c.value * c.weight) / 100, 0));
  const band = score >= 80 ? 'Strong preparation' : score >= 60 ? 'On track' : score >= 40 ? 'Developing' : 'Needs work';
  const activities = [];
  if (agg.weak.length) activities.push(`Revise "${agg.weak[0].topic}" — you scored ${agg.weak[0].percent}% there`);
  if (agg.weak.length > 1) activities.push(`Practice more questions on "${agg.weak[1].topic}"`);
  if (recentAvg < target) activities.push(`Your recent average (${Math.round(recentAvg)}%) is below your ${target}% target — schedule extra CBT sessions`);
  if (consistency < 3) activities.push('Build a study streak — short daily sessions beat cramming');
  if (!activities.length) activities.push('Keep practising to maintain your level');
  return {
    score, band, target, components: comps,
    strong: agg.strong.slice(0, 5), weak: agg.weak.slice(0, 5), activities: activities.slice(0, 4),
    disclaimer: 'This score is a preparation estimate based on your platform activity. It is NOT a prediction or guarantee of your actual NOUN examination results.',
  };
}
function computeStreakDays(userId) {
  const days = db.prepare("SELECT DISTINCT substr(submitted_at,1,10) d FROM examination_results WHERE user_id = ?").all(userId).map((r) => r.d);
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); if (n > 60) break; }
  return n;
}

function buildOfflineTutorReply(question, top, course) {
  const lines = [];
  lines.push(`**Offline tutor mode** (AI provider not configured — answering from your ${course ? course.code : 'uploaded'} material).`);
  if (!top.length) {
    lines.push(`I couldn't find relevant sections in your uploaded material for "${question.slice(0, 120)}". Upload or process material for this course so I can give grounded answers.`);
    return lines.join('\n');
  }
  lines.push(`\n**From your material${course ? ` (${course.code})` : ''}:**`);
  for (const c of top.slice(0, 3)) {
    lines.push(`\n> ${c.page_start ? `[page ${c.page_start}] ` : ''}${c.content.slice(0, 420).replace(/\n+/g, ' ')}…`);
  }
  lines.push(`\nConfigure an AI provider key (AI_API_KEY) to receive full explanations, simplification and step-by-step tutoring on top of this evidence.`);
  return lines.join('\n');
}

function buildOfflineInsights(analyzeResult, myTopics, pastCount) {
  const priorities = (analyzeResult.topics || []).slice(0, 8).map((t) => {
    const mine = myTopics.all.find((x) => x.topic.toLowerCase().includes(t.toLowerCase()));
    return { topic: t, why: 'This concept appears repeatedly across your uploaded material — high likelihood of being examined.', evidence: mine ? `Your exams: ${mine.correct}/${mine.total} correct (${mine.percent}%).` : 'Recurring definition/keyword in your material.' };
  });
  if (myTopics.weak.length) {
    for (const w of myTopics.weak.slice(0, 3)) {
      if (!priorities.some((p) => p.topic === w.topic)) priorities.unshift({ topic: w.topic, why: 'You have scored poorly on this topic in past practice.', evidence: `${w.correct}/${w.total} correct (${w.percent}%).` });
    }
  }
  return {
    guide_intro: `Offline analysis of your material found ${analyzeResult.topics.length} recurring topics, ${analyzeResult.definitions.length} definitions, ${analyzeResult.theories.length} theories and ${analyzeResult.dates.length} dated facts, plus ${pastCount} stored past questions.`,
    priority_topics: priorities.slice(0, 8),
    study_advice: 'Prioritize topics that recur in your material AND appear in your mistake bank. Definitions found here make strong flashcard material.',
  };
}
