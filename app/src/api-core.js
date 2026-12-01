// AJ NOUN CBT INTELLIGENCE — API part 1: auth, profile, courses, materials, question banks
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db, UPLOAD_DIR, audit, notify, getSetting, setSetting } from './db.js';
import { uuid, now, str, intIn, json, httpError, fileKindFor, MAX_UPLOAD_BYTES, rateLimit, sha256, clampPercent, normText } from './util.js';
import { err, readBody, clientIp, limitOr429 } from './http.js';
import { registerUser, authenticate, createSession, destroySession, changePassword, requestPasswordReset, resetPassword, verifyEmail, requireUser, requireAdmin, requireFullAdmin, currentUser } from './auth.js';
import { extractDocument, chunkDocument, analyzeDocument } from './extract.js';
import { aiConfig, generateQuestionsAi, generateQuestionsFallback, AiUnavailable } from './ai.js';

const emailDeliveryEnabled = () => Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL);

async function sendEmail(to, subject, text) {
  if (process.env.RESEND_API_KEY) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: process.env.MAIL_FROM || 'AJ CBT <onboarding@resend.dev>', to: [to], subject, text }),
      });
      return true;
    } catch (e) { console.error('[mail]', e.message); }
  }
  return false;
}

export function registerApiRoutes(r) {
  // ------------------------------------------------ AUTH
  r.post('/api/auth/register', async (ctx) => {
    limitOr429(ctx, `reg:${clientIp(ctx)}`, Number(process.env.AJCBT_LIMIT_REG || 10), 3600_000);
    const b = await readBody(ctx);
    const { id, email, verifyToken } = registerUser({ email: str(b.email, 254), password: b.password, full_name: str(b.full_name, 120) }, clientIp(ctx));
    createSession(ctx, id);
    const base = publicBase(ctx);
    let emailed = false;
    if (emailDeliveryEnabled()) emailed = await sendEmail(email, 'Verify your AJ NOUN CBT INTELLIGENCE account', `Verify: ${base}/verify?token=${verifyToken}`);
    return json({
      ok: true,
      user_id: id,
      email_verified: false,
      verify_url: emailed ? null : `${base}/verify?token=${verifyToken}`,
      notice: emailed
        ? 'Account created. We sent a verification link to your email.'
        : 'Account created. Email delivery is not configured on this deployment, so use the verification link returned here (it is shown only at registration). Administrators can also see it in the admin dashboard.',
    }, 201);
  });

  r.post('/api/auth/verify', async (ctx) => {
    const b = await readBody(ctx);
    const ok = verifyEmail(str(b.token, 200));
    if (!ok) err(400, 'bad_token', 'This verification link is invalid or has already been used.');
    return json({ ok: true, message: 'Email verified. You now have full access.' });
  });

  r.post('/api/auth/login', async (ctx) => {
    limitOr429(ctx, `login:${clientIp(ctx)}`, 12, 10 * 60_000);
    const b = await readBody(ctx);
    const user = authenticate(str(b.email, 254), String(b.password || ''), clientIp(ctx));
    createSession(ctx, user.id);
    return json({ ok: true, role: user.role });
  });

  r.post('/api/auth/logout', async (ctx) => {
    destroySession(ctx);
    return json({ ok: true });
  });

  r.post('/api/auth/forgot', async (ctx) => {
    const b = await readBody(ctx);
    const email = str(b.email, 254);
    const token = requestPasswordReset(email, clientIp(ctx));
    if (emailDeliveryEnabled() && token) {
      const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      await sendEmail(email, 'Reset your AJ CBT password', `Reset link (valid 1 hour): ${publicBase(ctx)}/reset?token=${token}`);
      return json({ ok: true, message: 'If that email exists, a reset link has been sent.' });
    }
    if (token) {
      const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      notify(row.id, 'Password reset requested', 'An administrator must hand you your reset link: email delivery is not configured on this deployment. Your request is visible in the admin dashboard.');
      notify(null, `Password reset requested by ${email}`, `Reset link (valid 1h): /reset?token=${token}`);
      audit(null, 'reset_link_issued_admin_queue', email, clientIp(ctx));
    }
    // Always the same response to prevent account enumeration.
    return json({ ok: true, message: 'If that email exists, a reset request has been created. Email delivery is not configured here, so an administrator will hand you the one-hour reset link.' });
  });

  r.post('/api/auth/reset', async (ctx) => {
    limitOr429(ctx, `reset:${clientIp(ctx)}`, 10, 3600_000);
    const b = await readBody(ctx);
    resetPassword(str(b.token, 200), String(b.password || ''));
    return json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  });

  r.get('/api/me', async (ctx) => {
    const u = requireUser(ctx);
    const stats = userStats(u.id);
    return json({ user: publicUser(u), stats, ai: { enabled: aiConfig().enabled, credits: u.ai_credits } });
  });

  r.post('/api/auth/change-password', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    changePassword(u.id, String(b.current_password || ''), String(b.new_password || ''));
    audit(u.id, 'password_changed_self');
    return json({ ok: true });
  });

  // ------------------------------------------------ PROFILE
  r.put('/api/profile', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const fields = {
      full_name: str(b.full_name, 120), matric_no: str(b.matric_no, 40), faculty: str(b.faculty, 120),
      department: str(b.department, 120), programme: str(b.programme, 120), level: str(b.level, 30),
      study_centre: str(b.study_centre, 120),
      target_score: intIn(b.target_score ?? 70, 0, 100, 70),
      daily_target_min: intIn(b.daily_target_min ?? 45, 5, 720, 45),
      text_scale: ['small', 'normal', 'large', 'xlarge'].includes(b.text_scale) ? b.text_scale : 'normal',
      high_contrast: b.high_contrast ? 1 : 0,
    };
    db.prepare(`UPDATE user_profiles SET full_name=@full_name, matric_no=@matric_no, faculty=@faculty, department=@department,
      programme=@programme, level=@level, study_centre=@study_centre, target_score=@target_score,
      daily_target_min=@daily_target_min, text_scale=@text_scale, high_contrast=@high_contrast, updated_at=@ts WHERE user_id=@id`)
      .run({ ...fields, ts: now(), id: u.id });
    return json({ ok: true });
  });

  r.post('/api/profile/avatar', async (ctx) => {
    const u = requireUser(ctx);
    const { files } = await readBody(ctx);
    const f = files?.[0];
    if (!f) err(400, 'no_file', 'Choose an image to upload.');
    if (!/^image\/(png|jpeg|webp)$/.test(f.mime)) err(415, 'bad_type', 'Avatar must be a PNG, JPG or WebP image.');
    if (f.data.length > 2 * 1024 * 1024) err(413, 'too_large', 'Avatar must be under 2 MB.');
    db.prepare('UPDATE user_profiles SET avatar_mime = ?, avatar_updated_at = ? WHERE user_id = ?').run(f.mime, now(), u.id);
    await fs.writeFile(avatarPath(u.id), f.data);
    return json({ ok: true });
  });

  r.get('/api/profile/avatar/:userId', async (ctx) => {
    const data = await fs.readFile(avatarPath(ctx.params.userId)).catch(() => null);
    if (!data) err(404, 'not_found', 'No avatar.');
    ctx.res.writeHead(200, { 'content-type': db.prepare('SELECT avatar_mime FROM user_profiles WHERE user_id = ?').get(ctx.params.userId)?.avatar_mime || 'image/png', 'cache-control': 'private, max-age=300' });
    ctx.res.end(data);
    return { raw: true };
  });

  r.get('/api/sessions', async (ctx) => {
    const u = requireUser(ctx);
    const rows = db.prepare("SELECT token, created_at, last_seen, ip, user_agent FROM sessions WHERE user_id = ? ORDER BY last_seen DESC").all(u.id);
    const active = parseCookiesSafe(ctx);
    return json({ sessions: rows.map((s) => ({ ...s, token: s.token.slice(0, 8) + '…', current: active === s.token })) });
  });

  r.delete('/api/sessions/:prefix', async (ctx) => {
    const u = requireUser(ctx);
    const rows = db.prepare('SELECT token FROM sessions WHERE user_id = ?').all(u.id).filter((s) => s.token.startsWith(ctx.params.prefix.replace('…', '')));
    if (!rows.length) err(404, 'not_found', 'Session not found.');
    db.prepare('DELETE FROM sessions WHERE token = ?').run(rows[0].token);
    return json({ ok: true });
  });

  r.delete('/api/account', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    if (!authenticate(u.email, String(b.password || ''), clientIp(ctx))) err(400, 'wrong_password', 'Password confirmation failed.');
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    destroySession(ctx);
    audit(null, 'account_deleted', u.email, clientIp(ctx));
    return json({ ok: true, message: 'Your account and all personal data have been permanently deleted.' });
  });

  // ------------------------------------------------ COURSES
  r.get('/api/courses', async (ctx) => {
    const u = requireUser(ctx);
    const scope = ctx.query.get('scope') || 'mine';
    const q = str(ctx.query.get('q'), 100).toLowerCase();
    let rows;
    if (scope === 'catalog') {
      rows = db.prepare(`SELECT c.*, p.full_name AS creator FROM courses c LEFT JOIN users u ON u.id = c.created_by
        LEFT JOIN user_profiles p ON p.user_id = c.created_by
        WHERE c.visibility = 'public' AND c.owner_id IS NULL ORDER BY c.code`).all();
    } else {
      rows = db.prepare(`SELECT c.* FROM courses c JOIN student_courses sc ON sc.course_id = c.id AND sc.user_id = ?
        WHERE c.owner_id = ? OR c.owner_id IS NULL ORDER BY c.code`).all(u.id, u.id);
    }
    if (q) rows = rows.filter((c) => `${c.code} ${c.title} ${c.department}`.toLowerCase().includes(q));
    const counts = db.prepare(`SELECT course_id, COUNT(*) n FROM student_courses GROUP BY course_id`).all();
    const map = Object.fromEntries(counts.map((x) => [x.course_id, x.n]));
    const materials = db.prepare('SELECT course_id, COUNT(*) n FROM course_materials GROUP BY course_id').all();
    const mmap = Object.fromEntries(materials.map((x) => [x.course_id, x.n]));
    const qs = db.prepare(`SELECT b.course_id, COUNT(q.id) n FROM question_banks b JOIN questions q ON q.bank_id = b.id WHERE q.status='active' GROUP BY b.course_id`).all();
    const qmap = Object.fromEntries(qs.map((x) => [x.course_id, x.n]));
    return json({
      courses: rows.map((c) => ({ ...c, enrolled: Boolean(db.prepare('SELECT 1 FROM student_courses WHERE user_id=? AND course_id=?').get(u.id, c.id)), student_count: map[c.id] || 0, material_count: mmap[c.id] || 0, question_count: qmap[c.id] || 0 })),
    });
  });

  r.post('/api/courses', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const code = str(b.code, 40).toUpperCase();
    const title = str(b.title, 200);
    if (!/^[A-Z0-9 /()-]{3,40}$/.test(code)) err(400, 'bad_code', 'Course code looks invalid (e.g. CIT 202).');
    if (title.length < 3) err(400, 'bad_title', 'Enter the course title.');
    const id = uuid();
    db.prepare(`INSERT INTO courses (id, owner_id, code, title, description, faculty, department, level, semester, visibility, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, u.id, code, title, str(b.description, 1000), str(b.faculty, 120), str(b.department, 120), str(b.level, 30), str(b.semester, 30), 'private', u.id, now());
    db.prepare('INSERT INTO student_courses (user_id, course_id, added_at) VALUES (?, ?, ?)').run(u.id, id, now());
    audit(u.id, 'course_created', code);
    return json({ ok: true, id }, 201);
  });

  r.get('/api/courses/:id', async (ctx) => {
    const u = requireUser(ctx);
    const c = getCourseFor(ctx.params.id, u);
    const materials = db.prepare('SELECT id, filename, status, pages, char_count, size_bytes, uploaded_at, processed_at, error, mime FROM course_materials WHERE course_id = ? AND (owner_id = ? OR ? IN (\'admin\',\'superadmin\',\'moderator\')) ORDER BY uploaded_at DESC').all(c.id, u.id, u.role);
    const banks = db.prepare(`SELECT b.*, (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id AND q.status='active') question_count
      FROM question_banks b WHERE b.course_id = ? AND (b.owner_id IS NULL OR b.owner_id = ?) ORDER BY b.created_at DESC`).all(c.id, u.id);
    const enrolled = db.prepare('SELECT 1 FROM student_courses WHERE user_id = ? AND course_id = ?').get(u.id, c.id);
    const examCount = db.prepare('SELECT COUNT(*) n FROM examination_results WHERE user_id = ? AND course_id = ?').get(u.id, c.id).n;
    return json({ course: c, materials, banks, enrolled: Boolean(enrolled), my_exams: examCount });
  });

  r.put('/api/courses/:id', async (ctx) => {
    const u = requireUser(ctx);
    const c = getCourseFor(ctx.params.id, u);
    if (c.owner_id !== u.id && !['admin', 'superadmin'].includes(u.role)) err(403, 'forbidden', 'Only the course owner or an administrator can edit this course.');
    const b = await readBody(ctx);
    const set = ['title', 'description', 'faculty', 'department', 'level', 'semester'].map((k) => [k, str(b[k], k === 'description' ? 1000 : 200)]);
    if (b.code !== undefined) {
      const code = str(b.code, 40).toUpperCase();
      if (!/^[A-Z0-9 /()-]{3,40}$/.test(code)) err(400, 'bad_code', 'Course code looks invalid.');
      set.push(['code', code]);
    }
    const assign = Object.fromEntries(set);
    assign.id = c.id;
    db.prepare(`UPDATE courses SET ${set.map(([k]) => `${k} = @${k}`).join(', ')} WHERE id = @id`).run(assign);
    return json({ ok: true });
  });

  r.delete('/api/courses/:id', async (ctx) => {
    const u = requireUser(ctx);
    const c = getCourseFor(ctx.params.id, u);
    if (c.owner_id !== u.id && !['admin', 'superadmin'].includes(u.role)) err(403, 'forbidden', 'Only the course owner or an administrator can delete this course.');
    db.prepare('DELETE FROM courses WHERE id = ?').run(c.id);
    audit(u.id, 'course_deleted', c.code);
    return json({ ok: true });
  });

  r.post('/api/courses/:id/enroll', async (ctx) => {
    const u = requireUser(ctx);
    const c = getCourseFor(ctx.params.id, u);
    db.prepare('INSERT INTO student_courses (user_id, course_id, added_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').run(u.id, c.id, now());
    return json({ ok: true });
  });
  r.delete('/api/courses/:id/enroll', async (ctx) => {
    const u = requireUser(ctx);
    db.prepare('DELETE FROM student_courses WHERE user_id = ? AND course_id = ?').run(u.id, ctx.params.id);
    return json({ ok: true });
  });

  // ------------------------------------------------ MATERIALS (upload + processing)
  r.post('/api/materials', async (ctx) => {
    const u = requireUser(ctx);
    const { fields, files } = await readBody(ctx);
    const course = getCourseFor(str(fields.course_id, 64), u);
    if (!files?.length) err(400, 'no_file', 'Choose at least one file to upload.');
    if (db.prepare('SELECT COUNT(*) n FROM course_materials WHERE owner_id = ?').get(u.id).n + files.length > 200) {
      err(429, 'material_limit', 'Upload limit reached (200 materials). Delete old materials or upgrade.');
    }
    const created = [];
    for (const f of files) {
      const kind = fileKindFor(f.mime, f.filename);
      if (!kind) { created.push({ filename: f.filename, error: 'Unsupported file type. Upload PDF, DOCX or TXT.' }); continue; }
      if (f.data.length === 0) { created.push({ filename: f.filename, error: 'File is empty.' }); continue; }
      if (f.data.length > MAX_UPLOAD_BYTES) { created.push({ filename: f.filename, error: 'File exceeds the 25 MB limit.' }); continue; }
      const id = uuid();
      const hash = sha256(f.data);
      const key = `${u.id}/${id}.${kind}`;
      await fs.mkdir(path.dirname(`${UPLOAD_DIR}/${key}`), { recursive: true });
      await fs.writeFile(`${UPLOAD_DIR}/${key}`, f.data);
      db.prepare(`INSERT INTO course_materials (id, course_id, owner_id, filename, mime, kind, size_bytes, sha256, storage_key, status, uploaded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
        .run(id, course.id, u.id, f.filename, f.mime, kind, f.data.length, hash, key, now());
      created.push({ id, filename: f.filename, status: 'pending' });
      processMaterial(id).catch((e) => console.error('[material]', id, e));
    }
    audit(u.id, 'materials_uploaded', `${created.length} file(s) → ${course.code}`);
    return json({ ok: true, materials: created }, 201);
  });

  r.get('/api/materials/:id', async (ctx) => {
    const u = requireUser(ctx);
    const m = ownMaterial(ctx.params.id, u);
    const chunkCount = db.prepare('SELECT COUNT(*) n FROM document_chunks WHERE material_id = ?').get(m.id).n;
    return json({ material: { ...m, storage_key: undefined }, chunks: chunkCount });
  });

  r.get('/api/materials/:id/text', async (ctx) => {
    const u = requireUser(ctx);
    const m = ownMaterial(ctx.params.id, u);
    const chunks = db.prepare('SELECT idx, page_start, heading, content FROM document_chunks WHERE material_id = ? ORDER BY idx LIMIT 400').all(m.id);
    return json({ material: { id: m.id, filename: m.filename, pages: m.pages, char_count: m.char_count }, chunks });
  });

  r.post('/api/materials/:id/reprocess', async (ctx) => {
    const u = requireUser(ctx);
    const m = ownMaterial(ctx.params.id, u);
    db.prepare("UPDATE course_materials SET status = 'pending', error = NULL WHERE id = ?").run(m.id);
    processMaterial(m.id).catch((e) => console.error('[material]', m.id, e));
    return json({ ok: true, status: 'pending' });
  });

  r.delete('/api/materials/:id', async (ctx) => {
    const u = requireUser(ctx);
    const m = ownMaterial(ctx.params.id, u);
    await fs.rm(`${UPLOAD_DIR}/${m.storage_key}`, { force: true });
    db.prepare('DELETE FROM course_materials WHERE id = ?').run(m.id);
    return json({ ok: true });
  });

  // Signed, expiring download links (spec: signed download URLs)
  r.post('/api/materials/:id/link', async (ctx) => {
    const u = requireUser(ctx);
    const m = ownMaterial(ctx.params.id, u);
    const exp = Date.now() + 10 * 60_000;
    const sig = signDownload(`${m.id}.${u.id}.${exp}`);
    return json({ url: `/api/files/${m.id}?uid=${u.id}&exp=${exp}&sig=${sig}`, expires_in: 600 });
  });
  r.get('/api/files/:id', async (ctx) => {
    const uid = str(ctx.query.get('uid'), 64);
    const exp = Number(ctx.query.get('exp') || 0);
    const sig = str(ctx.query.get('sig'), 128);
    const u = currentUser(ctx);
    if (!u || u.id !== uid) err(403, 'forbidden', 'This download link belongs to another user.');
    if (Date.now() > exp) err(410, 'expired', 'This download link has expired.');
    if (signDownload(`${ctx.params.id}.${uid}.${exp}`) !== sig) err(403, 'bad_sig', 'Invalid download signature.');
    const m = db.prepare('SELECT * FROM course_materials WHERE id = ?').get(ctx.params.id);
    if (!m || m.owner_id !== uid) err(404, 'not_found', 'Material not found.');
    const data = await fs.readFile(`${UPLOAD_DIR}/${m.storage_key}`).catch(() => null);
    if (!data) err(404, 'gone', 'Stored file is missing.');
    ctx.res.writeHead(200, { 'content-type': m.mime, 'content-disposition': `attachment; filename="${m.filename.replace(/["\\]/g, '')}"` });
    ctx.res.end(data);
    return { raw: true };
  });

  // ------------------------------------------------ QUESTION GENERATION + BANKS
  r.post('/api/generate', async (ctx) => {
    const u = requireUser(ctx);
    limitOr429(ctx, `gen:${u.id}`, u.plan === 'premium' ? 60 : 12, 3600_000);
    const b = await readBody(ctx);
    const course = getCourseFor(str(b.course_id, 64), u);
    const count = intIn(b.count, 5, 100, 20);
    const allowed = [10, 20, 30, 40, 50, 60, 100];
    const n = allowed.includes(count) ? count : 20;
    if (!aiConfig().enabled && u.ai_credits <= 0 && b.use_ai !== false) {
      err(402, 'no_credits', 'AI credits exhausted. Configure an AI key (admin) or use the offline generator.');
    }
    let chunks;
    let sourceName;
    if (b.material_id) {
      const m = ownMaterial(str(b.material_id, 64), u);
      if (m.status !== 'ready') err(409, 'not_ready', `This material is ${m.status}. Wait for processing to finish.`);
      chunks = db.prepare('SELECT idx, page_start, page_end, heading, content FROM document_chunks WHERE material_id = ? ORDER BY idx').all(m.id);
      sourceName = m.filename;
    } else {
      chunks = db.prepare(`SELECT c.idx, c.page_start, c.page_end, c.heading, c.content FROM document_chunks c
        JOIN course_materials m ON m.id = c.material_id WHERE m.course_id = ? AND m.owner_id = ? ORDER BY m.uploaded_at DESC, c.idx LIMIT 60`).all(course.id, u.id);
      sourceName = `materials for ${course.code}`;
    }
    if (!chunks.length) err(409, 'no_source', 'No processed course material available for this course yet. Upload a PDF first.');
    const analyzeResult = analyzeDocument(chunks);
    const difficulty = ['easy', 'intermediate', 'difficult', 'mixed'].includes(b.difficulty) ? b.difficulty : 'intermediate';
    const qtypes = Array.isArray(b.qtypes) && b.qtypes.length ? b.qtypes.map((t) => String(t).slice(0, 40)) : ['mcq', 'conceptual'];
    const topics = Array.isArray(b.topics) ? b.topics.map((t) => String(t).slice(0, 120)).slice(0, 10) : [];

    let questions;
    let engine = 'offline';
    if (b.use_ai !== false && aiConfig().enabled) {
      try {
        questions = await generateQuestionsAi({ chunks: chunks.slice(0, 40), sourceName, count: n, difficulty, qtypes, topics });
        engine = 'ai';
      } catch (e) {
        if (!(e instanceof AiUnavailable)) console.error('[generate]', e);
        if (b.fallback !== true) {
          return json({ error: 'ai_unavailable', message: `AI generation failed: ${e.message}. Retry with the offline source-grounded generator?`, can_fallback: true }, 503);
        }
      }
    }
    if (!questions) questions = generateQuestionsFallback({ chunks, count: n, difficulty, qtypes, topics, analyzeResult });
    if (!questions.length) err(422, 'no_questions', 'Could not produce valid questions from this material.');

    const bankId = uuid();
    db.prepare(`INSERT INTO question_banks (id, owner_id, course_id, name, kind, source_material_id, created_at) VALUES (?, ?, ?, ?, 'ai', ?, ?)`)
      .run(bankId, u.id, course.id, str(b.bank_name, 120) || `${course.code} · AI set · ${new Date().toLocaleDateString('en-GB')}`, b.material_id ? str(b.material_id, 64) : null, now());
    const saved = [];
    let dupes = 0;
    for (const q of questions) {
      const h = hashQuestion(q.text);
      const dup = db.prepare('SELECT 1 FROM questions WHERE content_hash = ? AND (owner_id = ? OR owner_id IS NULL) LIMIT 1').get(h, u.id);
      if (dup) { dupes++; continue; }
      const qid = uuid();
      db.prepare(`INSERT INTO questions (id, bank_id, owner_id, course_id, topic, difficulty, qtype, text, correct_idx, explanation, source_material_id, source_page, source_quote, content_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(qid, bankId, u.id, course.id, q.topic || 'General', q.difficulty, q.qtype, q.text, q.correct_idx, q.explanation, b.material_id ? str(b.material_id, 64) : null, q.page || null, q.quote || '', h, now());
      q.options.forEach((opt, i) => db.prepare('INSERT INTO question_options (id, question_id, idx, text) VALUES (?, ?, ?, ?)').run(uuid(), qid, i, opt));
      if (q.page || q.quote) db.prepare('INSERT INTO question_sources (id, question_id, material_id, page_start, quote) VALUES (?, ?, ?, ?, ?)').run(uuid(), qid, b.material_id ? str(b.material_id, 64) : null, q.page || null, q.quote || '');
      saved.push({ id: qid, ...q, options: q.options });
    }
    if (aiConfig().enabled) db.prepare('UPDATE users SET ai_credits = MAX(0, ai_credits - 1) WHERE id = ?').run(u.id);
    if (!saved.length) {
      db.prepare('DELETE FROM question_banks WHERE id = ?').run(bankId);
      audit(u.id, 'questions_generated', `0 new (${dupes} duplicates) → ${course.code}`);
      return json({ ok: true, engine, count: 0, duplicates: dupes, questions: [], message: `All ${dupes} generated questions already exist in your banks for this course. Try different focus topics, another material, or a different difficulty.` });
    }
    audit(u.id, 'questions_generated', `${saved.length} (${engine}) → ${course.code}`);
    return json({ ok: true, engine, bank_id: bankId, count: saved.length, questions: saved }, 201);
  });

  r.get('/api/banks', async (ctx) => {
    const u = requireUser(ctx);
    const courseId = str(ctx.query.get('course_id'), 64);
    const rows = db.prepare(`SELECT b.*, c.code, (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id AND q.status='active') question_count
      FROM question_banks b LEFT JOIN courses c ON c.id = b.course_id
      WHERE (b.owner_id = ? OR b.owner_id IS NULL) ${courseId ? 'AND b.course_id = ?' : ''} ORDER BY b.created_at DESC LIMIT 100`)
      .all(...(courseId ? [u.id, courseId] : [u.id]));
    return json({ banks: rows });
  });

  r.get('/api/banks/:id', async (ctx) => {
    const u = requireUser(ctx);
    const bank = db.prepare('SELECT * FROM question_banks WHERE id = ?').get(ctx.params.id);
    if (!bank || (bank.owner_id && bank.owner_id !== u.id)) err(404, 'not_found', 'Question bank not found.');
    const offset = intIn(ctx.query.get('offset'), 0, 1e9, 0);
    const rows = db.prepare(`SELECT q.*, (SELECT json_group_array(json_object('idx', idx, 'text', text)) FROM question_options o WHERE o.question_id = q.id ORDER BY idx) options
      FROM questions q WHERE q.bank_id = ? AND q.status = 'active' ORDER BY q.created_at LIMIT 50 OFFSET ?`).all(bank.id, offset);
    return json({ bank, questions: rows.map((q) => ({ ...q, options: JSON.parse(q.options) })) });
  });

  r.delete('/api/banks/:id', async (ctx) => {
    const u = requireUser(ctx);
    const bank = db.prepare('SELECT * FROM question_banks WHERE id = ?').get(ctx.params.id);
    if (!bank || (bank.owner_id && bank.owner_id !== u.id)) err(404, 'not_found', 'Bank not found.');
    db.prepare('DELETE FROM question_banks WHERE id = ?').run(bank.id);
    return json({ ok: true });
  });

  r.post('/api/questions/:id/report', async (ctx) => {
    const u = requireUser(ctx);
    limitOr429(ctx, `report:${u.id}`, 20, 3600_000);
    const q = db.prepare('SELECT id FROM questions WHERE id = ?').get(ctx.params.id);
    if (!q) err(404, 'not_found', 'Question not found.');
    const b = await readBody(ctx);
    db.prepare('INSERT INTO reports (id, question_id, user_id, reason, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uuid(), q.id, u.id, str(b.reason, 500) || 'No reason given', now());
    db.prepare("UPDATE questions SET status = 'reported' WHERE id = ?").run(q.id);
    return json({ ok: true, message: 'Thank you. A moderator will review this question.' });
  });

  // ------------------------------------------------ PAST QUESTIONS LIBRARY
  r.post('/api/past-questions', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readBody(ctx);
    const course = getCourseFor(str(b.course_id, 64), u);
    const list = Array.isArray(b.questions) ? b.questions : [];
    if (!list.length) err(400, 'no_questions', 'Paste at least one question.');
    const bankId = uuid();
    db.prepare(`INSERT INTO question_banks (id, owner_id, course_id, name, kind, verified, created_at) VALUES (?, ?, ?, ?, 'past', 0, ?)`)
      .run(bankId, u.id, course.id, str(b.title, 150) || `${course.code} past questions ${str(b.session, 20)}`, now());
    let savedCount = 0;
    for (const q of list.slice(0, 200)) {
      const v = validateImportQuestion(q);
      if (!v) continue;
      const qid = uuid();
      const h = hashQuestion(v.text);
      if (db.prepare('SELECT 1 FROM questions WHERE content_hash = ? AND course_id = ?').get(h, course.id)) continue;
      db.prepare(`INSERT INTO questions (id, bank_id, owner_id, course_id, topic, difficulty, qtype, text, correct_idx, explanation, source_quote, content_hash, created_at)
        VALUES (?, ?, ?, ?, ?, 'intermediate', 'past', ?, ?, ?, ?, ?, ?)`)
        .run(qid, bankId, u.id, course.id, str(v.topic, 120) || 'Past question', v.text, v.correct_idx, str(v.explanation, 1000), `Past paper entry by ${u.email} · ${str(b.session, 20)}`, h, now());
      v.options.forEach((opt, i) => db.prepare('INSERT INTO question_options (id, question_id, idx, text) VALUES (?, ?, ?, ?)').run(uuid(), qid, i, opt));
      savedCount++;
    }
    if (!savedCount) { db.prepare('DELETE FROM question_banks WHERE id = ?').run(bankId); err(422, 'invalid_questions', 'None of the pasted questions were valid.'); }
    audit(u.id, 'past_questions_added', `${savedCount} → ${course.code}`);
    return json({ ok: true, bank_id: bankId, count: savedCount }, 201);
  });

  r.get('/api/past-questions', async (ctx) => {
    const u = requireUser(ctx);
    const q = str(ctx.query.get('q'), 100).toLowerCase();
    const courseId = str(ctx.query.get('course_id'), 64);
    const rows = db.prepare(`SELECT b.*, c.code, c.title, (SELECT COUNT(*) FROM questions x WHERE x.bank_id = b.id AND x.status='active') question_count
      FROM question_banks b LEFT JOIN courses c ON c.id = b.course_id
      WHERE b.kind = 'past' AND (b.owner_id = ? OR b.owner_id IS NULL) ${courseId ? 'AND b.course_id = ?' : ''} ORDER BY b.created_at DESC LIMIT 200`)
      .all(...(courseId ? [u.id, courseId] : [u.id]));
    const filtered = q ? rows.filter((b) => `${b.name} ${b.code}`.toLowerCase().includes(q)) : rows;
    return json({ banks: filtered, notice: 'Unverified past questions are user-submitted and clearly labelled; they are never presented as official NOUN questions.' });
  });

  // ------------------------------------------------ TOPICS (for filters)
  r.get('/api/courses/:id/topics', async (ctx) => {
    const u = requireUser(ctx);
    const c = getCourseFor(ctx.params.id, u);
    const fromQuestions = db.prepare("SELECT DISTINCT topic FROM questions WHERE course_id = ? AND status = 'active' AND topic != '' LIMIT 60").all(c.id).map((x) => x.topic);
    const fromChunks = db.prepare(`SELECT DISTINCT c.heading h FROM document_chunks c JOIN course_materials m ON m.id = c.material_id
      WHERE m.course_id = ? AND m.owner_id = ? AND c.heading != '' LIMIT 40`).all(c.id, u.id).map((x) => x.h);
    return json({ topics: [...new Set([...fromQuestions, ...fromChunks])].slice(0, 60) });
  });
}

// =====================================================================
// shared helpers
// =====================================================================
export function publicBase(ctx) {
  const proto = ctx.req.headers['x-forwarded-proto'] || 'http';
  const host = ctx.req.headers['x-forwarded-host'] || ctx.req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

export function getCourseFor(courseId, user) {
  const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(String(courseId || ''));
  if (!c) err(404, 'not_found', 'Course not found.');
  const enrolled = db.prepare('SELECT 1 FROM student_courses WHERE user_id = ? AND course_id = ?').get(user.id, c.id);
  const canSee = c.visibility === 'public' || c.owner_id === user.id || enrolled || ['admin', 'superadmin', 'moderator'].includes(user.role);
  if (!canSee) err(404, 'not_found', 'Course not found.'); // do not leak existence
  return c;
}

export function ownMaterial(materialId, user) {
  const m = db.prepare('SELECT * FROM course_materials WHERE id = ?').get(String(materialId || ''));
  if (!m || m.owner_id !== user.id) err(404, 'not_found', 'Material not found.');
  return m;
}

export function hashQuestion(text) {
  return sha256(normText(text).replace(/[^a-z0-9 ]/g, '').slice(0, 180));
}

function validateImportQuestion(q) {
  const text = String(q?.text || q?.question || '').trim();
  const opts = (Array.isArray(q?.options) ? q.options : []).map((o) => String(o ?? '').trim());
  if (text.length < 8 || opts.length !== 4 || opts.some((o) => !o)) return null;
  let correct = Number.isInteger(q.correct) ? q.correct : 'ABCD'.indexOf(String(q.correct ?? q.answer ?? '').trim().toUpperCase()[0]);
  if (!Number.isInteger(correct) || correct < 0 || correct > 3) return null;
  return { text: text.slice(0, 1200), options: opts.map((o) => o.slice(0, 500)), correct_idx: correct, explanation: str(q.explanation, 1000), topic: str(q.topic, 120) };
}

function avatarPath(userId) {
  return `${UPLOAD_DIR}/avatar-${userId}.bin`;
}

function signDownload(payload) {
  const secret = getSetting('secret') || (() => { const s = crypto.randomBytes(32).toString('hex'); setSetting('secret', s); return s; })();
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function parseCookiesSafe(ctx) {
  const raw = ctx.req.headers.cookie || '';
  const m = /(?:^|;\s*)session=([^;]+)/.exec(raw);
  return m ? decodeURIComponent(m[1]) : '';
}

// Fire-and-forget material processing pipeline
export async function processMaterial(id) {
  const m = db.prepare('SELECT * FROM course_materials WHERE id = ?').get(id);
  if (!m) return;
  db.prepare("UPDATE course_materials SET status = 'processing' WHERE id = ?").run(id);
  try {
    const buf = await fs.readFile(`${UPLOAD_DIR}/${m.storage_key}`);
    const { text, pages } = await extractDocument(buf, m.kind, m.filename);
    const chunks = chunkDocument(text, pages);
    if (!chunks.length) throw new Error('No usable content after chunking.');
    db.prepare('DELETE FROM document_chunks WHERE material_id = ?').run(id);
    for (const c of chunks) {
      db.prepare('INSERT INTO document_chunks (id, material_id, owner_id, idx, page_start, page_end, heading, content, tokens) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(uuid(), id, m.owner_id, c.idx, c.page_start, c.page_end, c.heading || '', c.content, c.tokens);
    }
    db.prepare("UPDATE course_materials SET status = 'ready', pages = ?, char_count = ?, processed_at = ?, error = NULL WHERE id = ?")
      .run(pages ?? null, text.length, now(), id);
    notify(m.owner_id, 'Material processed', `${m.filename} is ready: ${chunks.length} sections extracted (${text.length.toLocaleString()} characters). You can now generate questions.`);
  } catch (e) {
    db.prepare("UPDATE course_materials SET status = 'failed', error = ? WHERE id = ?").run(String(e.message || e).slice(0, 500), id);
    notify(m.owner_id, 'Material processing failed', `${m.filename}: ${String(e.message || e).slice(0, 300)}`);
  }
}

export function userStats(userId) {
  const res = db.prepare('SELECT percent, course_id, topic_breakdown, submitted_at FROM examination_results WHERE user_id = ? ORDER BY submitted_at').all(userId);
  const answeredRow = db.prepare(`SELECT COUNT(*) n FROM exam_answers a JOIN exams e ON e.id = a.exam_id WHERE e.user_id = ? AND a.selected_idx IS NOT NULL`).get(userId);
  const answered = answeredRow.n;
  const correctCount = db.prepare(`SELECT COUNT(*) n FROM exam_answers a JOIN exams e ON e.id = a.exam_id JOIN questions q ON q.id = a.question_id
    WHERE e.user_id = ? AND a.selected_idx = q.correct_idx`).get(userId).n;
  const courses = db.prepare('SELECT COUNT(*) n FROM student_courses WHERE user_id = ?').get(userId).n;
  const mistakes = db.prepare('SELECT COUNT(*) n FROM mistake_bank WHERE user_id = ? AND mastered = 0').get(userId).n;
  const streak = computeStreak(userId);
  const avg = res.length ? clampPercent(res.reduce((s, r) => s + r.percent, 0) / res.length) : 0;
  const best = res.length ? Math.max(...res.map((r) => r.percent)) : 0;
  const topicAgg = aggregateTopics(res);
  return {
    courses, exams: res.length, avg, best, answered, accuracy: answered ? clampPercent((correctCount / answered) * 100) : 0, mistakes,
    streak, strong: topicAgg.strong.slice(0, 5), weak: topicAgg.weak.slice(0, 5),
  };
}

function computeStreak(userId) {
  const days = db.prepare(`SELECT DISTINCT substr(submitted_at, 1, 10) d FROM examination_results WHERE user_id = ?
    UNION SELECT DISTINCT substr(done_at, 1, 10) FROM study_sessions WHERE user_id = ? AND done = 1 AND done_at IS NOT NULL`).all(userId, userId).map((r) => r.d);
  const set = new Set(days);
  let streak = 0;
  const d = new Date();
  for (;;) {
    const key = d.toISOString().slice(0, 10);
    if (set.has(key)) { streak++; d.setUTCDate(d.getUTCDate() - 1); } else if (streak === 0 && key === new Date().toISOString().slice(0, 10)) { d.setUTCDate(d.getUTCDate() - 1); } else break;
    if (streak > 400) break;
  }
  return streak;
}

export function aggregateTopics(results) {
  const t = new Map();
  for (const r of results) {
    for (const row of JSON.parse(r.topic_breakdown || '[]')) {
      const key = row.topic || 'General';
      const cur = t.get(key) || { topic: key, correct: 0, total: 0 };
      cur.correct += row.correct; cur.total += row.total;
      t.set(key, cur);
    }
  }
  const list = [...t.values()].map((x) => ({ topic: x.topic, correct: x.correct, total: x.total, percent: x.total ? Math.round((x.correct / x.total) * 100) : 0 }));
  list.sort((a, b) => a.percent - b.percent);
  const meaningful = list.filter((x) => x.total >= 3);
  return { weak: meaningful.slice(0, 8), strong: [...meaningful].reverse().slice(0, 8), all: list };
}

function publicUser(u) {
  return {
    id: u.id, email: u.email, role: u.role, plan: u.plan, email_verified: !!u.email_verified,
    full_name: u.full_name || '', faculty: u.faculty || '', department: u.department || '', programme: u.programme || '',
    level: u.level || '', study_centre: u.study_centre || '', matric_no: u.matric_no || '',
    avatar: u.avatar_mime ? `/api/profile/avatar/${u.id}` : null,
    target_score: u.target_score ?? 70, daily_target_min: u.daily_target_min ?? 45,
    text_scale: u.text_scale || 'normal', high_contrast: !!u.high_contrast,
    created_at: u.created_at,
  };
}
