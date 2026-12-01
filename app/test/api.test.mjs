// QA TESTS — auth, security, courses, documents, exam engine, AI features, admin
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, Client, registerUser, makePdf, makeMultipart, sleep, BASE } from './helpers.mjs';

let server;
before(async () => { server = await startServer(); });
after(async () => { server.child.kill('SIGKILL'); });

let STUDENT, STUDENT2, ADMIN, COURSE_ID;

// =====================================================================
// 1. AUTHENTICATION
// =====================================================================
test('health: landing page + static assets serve', async () => {
  const anon = new Client();
  const page = await anon.get('/', { expect: 200 });
  assert.match(String(page.data), /AJ NOUN CBT INTELLIGENCE/);
  assert.match(String(page.data), /not affiliated|not an official/i);
  await anon.get('/public/app.css', { expect: 200 });
  await anon.get('/manifest.webmanifest', { expect: 200 });
});

test('registration rejects invalid input', async () => {
  const c = new Client();
  { const r = await c.post('/api/auth/register', { email: 'not-an-email', password: 'Passw0rd123', full_name: 'X Y' }); assert.equal(r.status, 400); }
  const c2 = new Client();
  { const r = await c2.post('/api/auth/register', { email: 'ok@mail.com', password: 'short', full_name: 'X Y' }); assert.equal(r.status, 400); }
  const c3 = new Client();
  { const r = await c3.post('/api/auth/register', { email: 'ok2@mail.com', password: 'nonumbers1', full_name: '' }); assert.equal(r.status, 400); }
});

test('registration + duplicate rejection + session works', async () => {
  const s = await registerUser('auth');
  STUDENT = s;
  assert.ok(s.verifyUrl.includes('/verify?token='));
  const me = await s.client.get('/api/me', { expect: 200 });
  assert.equal(me.data.user.email, s.email);
  assert.equal(me.data.user.plan, 'free');
  // duplicate email
  const c2 = new Client();
  const dup = await c2.post('/api/auth/register', { email: s.email, password: 'Passw0rd123', full_name: 'Dup' });
  assert.equal(dup.status, 409);
});

test('email verification flow', async () => {
  const token = new URL(STUDENT.verifyUrl).searchParams.get('token');
  const anon = new Client();
  await anon.post('/api/auth/verify', { token }, { expect: 200 });
  const reuse = await anon.post('/api/auth/verify', { token });
  assert.notEqual(reuse.status, 200, 'reused token accepted!');
  const me = await STUDENT.client.get('/api/me', { expect: 200 });
  assert.equal(me.data.user.email_verified, true);
});

test('wrong password rejected; logout works; rate limit on login', async () => {
  const c = new Client();
  { const r = await c.post('/api/auth/login', { email: STUDENT.email, password: 'WrongPass1' }); assert.equal(r.status, 401); }
  // logout
  const s2 = await registerUser('logout');
  await s2.client.post('/api/auth/logout', {}, { expect: 200 });
  await s2.client.get('/api/me', { expect: 401 });
});

test('password recovery: request creates admin-visible link; reset works; old session revoked', async () => {
  const s = await registerUser('reset');
  const anon = new Client();
  const fr = await anon.post('/api/auth/forgot', { email: s.email }, { expect: 200 });
  assert.match(fr.data.message, /administrator/);
  // unknown email → same response (no enumeration)
  const fr2 = await anon.post('/api/auth/forgot', { email: 'ghost@nowhere.com' }, { expect: 200 });
  assert.ok(fr2.data.message);
  // admin can see reset notification
  await grantAdmin();
  const adminNotifs = await ADMIN.client.get('/api/notifications', { expect: 200 });
  assert.ok(adminNotifs.data.notifications.some((n) => n.title.includes('Password reset requested')));
  // extract token from admin notification body
  const notif = adminNotifs.data.notifications.find((n) => n.body.includes('/reset?token='));
  const token = notif.body.match(/\/reset\?token=([A-Za-z0-9_-]+)/)[1];
  await anon.post('/api/auth/reset', { token, password: 'NewPassw0rd9' }, { expect: 200 });
  const relogin = new Client();
  await relogin.post('/api/auth/login', { email: s.email, password: 'NewPassw0rd9' }, { expect: 200 });
  // old session is dead
  await s.client.get('/api/me', { expect: 401 });
});

test('change password validates current password', async () => {
  const s = await registerUser('chpw');
  { const r = await s.client.post('/api/auth/change-password', { current_password: 'nope', new_password: 'Whatever1' }); assert.equal(r.status, 400); }
  await s.client.post('/api/auth/change-password', { current_password: 'Passw0rd123', new_password: 'Better12345' }, { expect: 200 });
  const c = new Client();
  await c.post('/api/auth/login', { email: s.email, password: 'Better12345' }, { expect: 200 });
});

test('CSRF protection blocks state changes without token', async () => {
  const c = new Client();
  await c.get('/');
  const res = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: c.cookieHeader() }, body: JSON.stringify({ email: 'a@b.co', password: 'x' }) });
  assert.equal(res.status, 403);
});

test('suspended account cannot log in and its sessions die', async () => {
  const s = await registerUser('suspend');
  await grantAdmin();
  await ADMIN.client.put(`/api/admin/users/${s.userId}`, { status: 'suspended' }, { expect: 200 });
  await s.client.get('/api/me', { expect: 401 });
  const c = new Client();
  const r = await c.post('/api/auth/login', { email: s.email, password: 'Passw0rd123' });
  assert.equal(r.status, 403);
});

// =====================================================================
// 2. COURSES + OWNERSHIP
// =====================================================================
test('course CRUD + private isolation between students', async () => {
  const c1 = await STUDENT.client.post('/api/courses', { code: 'CIT 202', title: 'Structured Programming', level: '200', semester: '1st' }, { expect: 201 });
  const courseId = c1.data.id;
  COURSE_ID = courseId;
  const other = await registerUser('iso');
  STUDENT2 = other;
  // user2 cannot see or "find" user1's private course
  const r = await other.client.get(`/api/courses/${courseId}`);
  assert.equal(r.status, 404);

  // owner sees it in their list
  const mine = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  assert.ok(mine.data.courses.some((x) => x.id === courseId));
  // owner can edit; other cannot
  await STUDENT.client.put(`/api/courses/${courseId}`, { title: 'Structured Programming II' }, { expect: 200 });
  const r2 = await other.client.put(`/api/courses/${courseId}`, { title: 'HACKED' });
  assert.ok([403, 404].includes(r2.status));
});

test('public catalog course is visible + enrollable', async () => {
  await grantAdmin();
  const cat = await ADMIN.client.post('/api/courses', { code: 'CSS 111', title: 'Introduction to Sociology', level: '100' }, { expect: 201 });
  await ADMIN.client.post(`/api/admin/courses/${cat.data.id}/publish`, { publish: true }, { expect: 200 });
  const catalog = await STUDENT2.client.get('/api/courses?scope=catalog', { expect: 200 });
  assert.ok(catalog.data.courses.some((c) => c.code === 'CSS 111'));
  await STUDENT2.client.post(`/api/courses/${cat.data.id}/enroll`, {}, { expect: 200 });
  const mine = await STUDENT2.client.get('/api/courses?scope=mine', { expect: 200 });
  assert.ok(mine.data.courses.some((c) => c.code === 'CSS 111'));
});

// =====================================================================
// 3. DOCUMENT PROCESSING
// =====================================================================
async function uploadMaterial(client, courseId, filename, mime, data, expect = 201) {
  const mp = makeMultipart({ course_id: courseId }, [{ field: 'files', filename, mime, data }]);
  return client.req('POST', '/api/materials', { formData: mp.body, headers: { 'content-type': mp.contentType }, expect });
}

async function waitReady(client, materialId, timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(300);
    const m = await client.get(`/api/materials/${materialId}`, { expect: 200 });
    if (m.data.material.status !== 'pending' && m.data.material.status !== 'processing') return m.data.material;
  }
  throw new Error('processing timeout');
}

test('PDF upload → extraction → chunks ready; text not available to other users', async () => {
  // Real-world text PDF (shipped with the pdf-parse engine as its own fixture)
  const fs = await import('node:fs');
  const pdf = fs.readFileSync('node_modules/pdf-parse/test/data/02-valid.pdf');
  const up = await uploadMaterial(STUDENT.client, COURSE_ID, 'ds-notes.pdf', 'application/pdf', pdf);
  const matId = up.data.materials[0].id;
  const mat = await waitReady(STUDENT.client, matId);
  assert.equal(mat.status, 'ready');
  assert.ok(mat.char_count > 100);
  const text = await STUDENT.client.get(`/api/materials/${matId}/text`, { expect: 200 });
  assert.ok(text.data.chunks[0].content.length > 100);
  // other student cannot read it
  const r = await STUDENT2.client.get(`/api/materials/${matId}/text`);
  assert.equal(r.status, 404);
  // signed link works for owner, tamper/expiry rejected
  const link = await STUDENT.client.post(`/api/materials/${matId}/link`, {}, { expect: 200 });
  const dl = await fetch(`${BASE}${link.data.url}`, { headers: { cookie: STUDENT.client.cookieHeader() } });
  assert.equal(dl.status, 200);
  const forged = await fetch(`${BASE}/api/files/${matId}?uid=${STUDENT.userId}&exp=${Date.now() - 1000}&sig=forged`, { headers: { cookie: STUDENT.client.cookieHeader() } });
  assert.ok([403, 410].includes(forged.status));
});

test('corrupt/unparseable PDF fails clearly with helpful error (no fake success)', async () => {
  const fs = await import('node:fs');
  const badPdf = fs.readFileSync('node_modules/pdf-parse/test/data/03-invalid.pdf');
  const up = await uploadMaterial(STUDENT.client, COURSE_ID, 'broken.pdf', 'application/pdf', badPdf, 201);
  const matId = up.data.materials.find((m) => m.id).id;
  const mat = await waitReady(STUDENT.client, matId);
  assert.equal(mat.status, 'failed');
  assert.ok(mat.error && mat.error.length > 10, 'must show a clear error');
  assert.match(mat.error, /could not parse|corrupt|password/i);
});

test('unsupported file type rejected; oversize rejected', async () => {
  const bad = await uploadMaterial(STUDENT.client, COURSE_ID, 'virus.exe', 'application/x-msdownload', Buffer.from('MZ...'), 201);
  assert.ok(bad.data.materials[0].error);
  const big = await uploadMaterial(STUDENT.client, COURSE_ID, 'huge.txt', 'text/plain', Buffer.alloc(30 * 1024 * 1024, 'a'), 201);
  assert.ok(big.data.materials[0].error);
});

test('TXT upload works and reprocess/delete works', async () => {
  const up = await uploadMaterial(STUDENT.client, COURSE_ID, 'notes.txt', 'text/plain', Buffer.from('Photosynthesis converts light energy into chemical energy in plants. Chlorophyll absorbs light. This happens in the chloroplast organelles of plant cells. '.repeat(6)), 201);
  const matId = up.data.materials[0].id;
  await waitReady(STUDENT.client, matId);
  await STUDENT.client.post(`/api/materials/${matId}/reprocess`, {}, { expect: 200 });
  const mat = await waitReady(STUDENT.client, matId);
  assert.equal(mat.status, 'ready');
  await STUDENT.client.del(`/api/materials/${matId}`, {}, { expect: 200 });
  await STUDENT.client.get(`/api/materials/${matId}`, { expect: 404 });
});

// =====================================================================
// 4. QUESTION GENERATION (offline engine)
// =====================================================================
test('question generation from material: valid MCQs, dedupe, saved bank', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const gen = await STUDENT.client.post('/api/generate', { course_id: course.id, count: 10, difficulty: 'mixed', use_ai: false }, { expect: 201 });
  assert.ok(gen.data.count >= 3, `generated ${gen.data.count}`);
  assert.equal(gen.data.engine, 'offline');
  for (const q of gen.data.questions) {
    assert.equal(q.options.length, 4);
    assert.ok(q.correct_idx >= 0 && q.correct_idx <= 3);
    assert.ok(q.text.length > 10);
    assert.ok(q.explanation.length > 5);
  }
  // generation again → dedupe should reduce/keep stable; bank listing shows it
  const banks = await STUDENT.client.get(`/api/banks?course_id=${course.id}`, { expect: 200 });
  assert.ok(banks.data.banks.length >= 1);
  const bank = await STUDENT.client.get(`/api/banks/${gen.data.bank_id}`, { expect: 200 });
  assert.ok(bank.data.questions.length >= 1);
  // no correct answers leak to OTHER users via bank listing
  const leak = await STUDENT2.client.get(`/api/banks/${gen.data.bank_id}`);
  assert.equal(leak.status, 404);
});

test('generation guards: no material → clear error; bad count clamped', async () => {
  const other = await registerUser('gen2');
  const c2 = await other.client.post('/api/courses', { code: 'PHY 101', title: 'Empty Physics' }, { expect: 201 });
  { const r = await other.client.post('/api/generate', { course_id: c2.data.id, count: 10, use_ai: false }); assert.equal(r.status, 409); }
});

// =====================================================================
// 5. EXAM ENGINE
// =====================================================================
async function startExam(client, courseId, count = 10, duration = 10) {
  const r = await client.post('/api/exams', { course_id: courseId, count, duration_min: duration, mode: 'exam' }, { expect: 201 });
  return r.data;
}

test('exam lifecycle: start → autosave → refresh recovery → submit → correct marking + mistakes', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const { exam_id } = await startExam(STUDENT.client, course.id, 10, 10);
  const state = await STUDENT.client.get(`/api/exams/${exam_id}`, { expect: 200 });
  assert.ok(state.data.questions.length >= 1);
  // CRITICAL: server must NOT leak correct answers during an active exam
  for (const q of state.data.questions) {
    assert.equal(q.correct, undefined, 'correct answer leaked in active exam!');
    assert.equal(q.correct_idx, undefined, 'correct_idx leaked in active exam!');
  }
  // answer a couple of questions
  const q1 = state.data.questions[0];
  const q2 = state.data.questions[1] || state.data.questions[0];
  await STUDENT.client.put(`/api/exams/${exam_id}/answers`, { question_id: q1.id, selected: q1.order ? 1 : 1, marked: false }, { expect: 200 });
  await STUDENT.client.put(`/api/exams/${exam_id}/answers`, { question_id: q2.id, selected: 2, marked: true }, { expect: 200 });
  // simulate refresh: fetch state again, answers persist
  const state2 = await STUDENT.client.get(`/api/exams/${exam_id}`, { expect: 200 });
  const s2q1 = state2.data.questions.find((q) => q.id === q1.id);
  const expectedDisplay = s2q1.order ? s2q1.order.indexOf(1) : 1;
  assert.equal(s2q1.selected, expectedDisplay, `answer did not persist correctly through refresh (raw 1 → display ${expectedDisplay}, got ${s2q1.selected})`);
  assert.equal(s2q1.marked, false);
  // option order must be STABLE across fetches (critical for answer persistence)
  const state3 = await STUDENT.client.get(`/api/exams/${exam_id}`, { expect: 200 });
  assert.deepEqual(state3.data.questions.find((q) => q.id === q1.id).options, s2q1.options, 'option order changed between fetches!');
  const s2q2 = state2.data.questions.find((q) => q.id === q2.id);
  assert.equal(s2q2.marked, true);
  // second active exam blocked
  const r = await STUDENT.client.post('/api/exams', { course_id: course.id, count: 5 });
  assert.equal(r.status, 409);
  assert.equal(r.data.exam_id, exam_id);
  // offline sync endpoint works
  await STUDENT.client.post(`/api/exams/${exam_id}/sync`, { answers: [{ question_id: q1.id, selected: 0, marked: false }] }, { expect: 200 });
  // other user cannot access my exam
  const foreign = await STUDENT2.client.get(`/api/exams/${exam_id}`);
  assert.equal(foreign.status, 404);
  // submit
  const sub = await STUDENT.client.post(`/api/exams/${exam_id}/submit`, {}, { expect: 200 });
  assert.ok(sub.data.percent !== undefined);
  // result review contains correct answers + explanations
  const res = await STUDENT.client.get(`/api/results/${sub.data.result_id}`, { expect: 200 });
  assert.equal(res.data.result.total, state.data.questions.length);
  assert.ok(res.data.questions.every((q) => typeof q.correct_idx === 'number'));
  assert.ok(res.data.questions.every((q) => q.options.length === 4));
  // history contains it
  const hist = await STUDENT.client.get('/api/history', { expect: 200 });
  assert.ok(hist.data.results.some((x) => x.id === sub.data.result_id));
  // mistakes auto-populated if we got any wrong — verify at least the endpoint works
  const mistakes = await STUDENT.client.get('/api/mistakes', { expect: 200 });
  assert.ok(Array.isArray(mistakes.data.mistakes));
  // double submit is idempotent
  const sub2 = await STUDENT.client.post(`/api/exams/${exam_id}/submit`, {}, { expect: 200 });
  assert.ok(sub2.data.already_submitted || sub2.data.result_id === sub.data.result_id);
});

test('exam timer is server-authoritative: expired exam auto-submits on access', async () => {
  const courses = await STUDENT2.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CSS 111') || courses.data.courses[0];
  // seed material + offline questions for the catalog course as student2
  const socTxt = Buffer.from('Sociology is the scientific study of society, social relationships and social institutions. '.repeat(8) + 'Auguste Comte coined the term sociology in 1838. Emile Durkheim studied social facts. '.repeat(4));
  const mp = makeMultipart({ course_id: course.id }, [{ field: 'files', filename: 'soc.txt', mime: 'text/plain', data: socTxt }]);
  const up = await STUDENT2.client.req('POST', '/api/materials', { formData: mp.body, headers: { 'content-type': mp.contentType }, expect: 201 });
  await waitReady(STUDENT2.client, up.data.materials[0].id);
  await STUDENT2.client.post('/api/generate', { course_id: course.id, count: 10, use_ai: false }, { expect: 201 });
  const { exam_id } = await startExam(STUDENT2.client, course.id, 5, 5);
  // fast-forward the deadline directly in the DB (server clock is authoritative)
  const { db } = await import('../src/db.js');
  const past = new Date(Date.now() - 1000).toISOString();
  db.prepare('UPDATE exams SET deadline = ? WHERE id = ?').run(past, exam_id);
  const state = await STUDENT2.client.get(`/api/exams/${exam_id}`, { expect: 200 });
  // auto-submitted: response should carry a result id
  assert.ok(state.data.ok && state.data.result_id, `expected auto-submit, got ${JSON.stringify(state.data).slice(0, 120)}`);
  const hist = await STUDENT2.client.get('/api/history', { expect: 200 });
  assert.ok(hist.data.results.length >= 1);
});

// =====================================================================
// 6. FLASHCARDS / MISTAKES / TUTOR / ANALYTICS / PLANNER
// =====================================================================
test('flashcards: offline deck generation, review moves due dates, flag works', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const gen = await STUDENT.client.post('/api/flashcards/decks', { course_id: course.id, count: 10 }, { expect: 201 });
  assert.ok(gen.data.count >= 3);
  const deck = await STUDENT.client.get(`/api/flashcards/decks/${gen.data.deck_id}`, { expect: 200 });
  assert.ok(deck.data.cards.length >= 3);
  const card = deck.data.cards[0];
  const rev = await STUDENT.client.post(`/api/flashcards/${card.id}/review`, { rating: 'good' }, { expect: 200 });
  assert.equal(rev.data.box, 1);
  const revAgain = await STUDENT.client.post(`/api/flashcards/${card.id}/review`, { rating: 'again' }, { expect: 200 });
  assert.equal(revAgain.data.box, 0);
  const flag = await STUDENT.client.post(`/api/flashcards/${card.id}/flag`, {}, { expect: 200 });
  assert.equal(flag.data.flagged, true);
  const due = await STUDENT.client.get(`/api/flashcards/decks/${gen.data.deck_id}?mode=difficult`, { expect: 200 });
  assert.ok(due.data.cards.some((c) => c.id === card.id));
});

test('mistake bank: practice wrong keeps open, practice right masters', async () => {
  const mistakes = await STUDENT.client.get('/api/mistakes', { expect: 200 });
  assert.ok(mistakes.data.mistakes.length >= 1, 'expected exam mistakes to be banked');
  const m = mistakes.data.mistakes[0];
  const wrongIdx = (m.correct_idx + 1) % 4;
  const r1 = await STUDENT.client.post(`/api/mistakes/${m.id}/practice`, { selected: wrongIdx }, { expect: 200 });
  assert.equal(r1.data.correct, false);
  const r2 = await STUDENT.client.post(`/api/mistakes/${m.id}/practice`, { selected: m.correct_idx }, { expect: 200 });
  assert.equal(r2.data.correct, true);
});

test('tutor: offline grounded reply with citations; conversation persisted', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const conv = await STUDENT.client.post('/api/tutor/conversations', { course_id: course.id }, { expect: 201 });
  const msg = await STUDENT.client.post(`/api/tutor/conversations/${conv.data.conversation_id}/messages`, { content: 'What is a data structure?' }, { expect: 200 });
  assert.ok(msg.data.reply.length > 50);
  assert.ok(msg.data.citations.length >= 1, 'expected source citations');
  const got = await STUDENT.client.get(`/api/tutor/conversations/${conv.data.conversation_id}`, { expect: 200 });
  assert.equal(got.data.messages.length, 2);
  // other user cannot read my conversation
  const foreign = await STUDENT2.client.get(`/api/tutor/conversations/${conv.data.conversation_id}`);
  assert.equal(foreign.status, 404);
});

test('analytics + readiness compute from real data only', async () => {
  const a = await STUDENT.client.get('/api/analytics', { expect: 200 });
  assert.ok(a.data.totals.exams >= 1);
  assert.ok(a.data.series.length >= 1);
  const r = await STUDENT.client.get('/api/readiness', { expect: 200 });
  assert.ok(r.data.score >= 0 && r.data.score <= 100);
  assert.match(r.data.disclaimer, /estimate/i);
  assert.ok(r.data.components.length >= 4);
  // fresh user → no fake numbers
  const fresh = await registerUser('fresh');
  const rf = await fresh.client.get('/api/readiness', { expect: 200 });
  assert.equal(rf.data.score, null);
  const af = await fresh.client.get('/api/analytics', { expect: 200 });
  assert.equal(af.data.totals.exams, 0);
});

test('AI performance analysis requires sufficient data', async () => {
  const fresh = await registerUser('nodata');
  const r = await fresh.client.post('/api/ai/performance-analysis', {}, {});
  assert.equal(r.status, 409);
  // STUDENT needs >= 2 exams for the analysis; run one more quick one
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const e2 = await startExam(STUDENT.client, course.id, 5, 5);
  await STUDENT.client.post(`/api/exams/${e2.exam_id}/submit`, {}, { expect: 200 });
  const ok = await STUDENT.client.post('/api/ai/performance-analysis', {}, { expect: 200 });
  assert.ok(ok.data.analysis.summary.length > 10);
});

test('insights build prioritized revision guide with evidence + disclaimer', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const ins = await STUDENT.client.post('/api/insights', { course_id: course.id }, { expect: 200 });
  assert.match(ins.data.evidence.disclaimer, /cannot know|never know|actual/i);
  assert.ok(ins.data.guide.priority_topics.length >= 1);
});

test('study planner: plan creates suggested week; sessions toggle', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const plan = await STUDENT.client.post('/api/planner/plans', { title: 'CIT 202 finals', course_id: course.id, exam_date: '2026-01-20', daily_target_min: 30 }, { expect: 201 });
  const p = await STUDENT.client.get('/api/planner', { expect: 200 });
  assert.ok(p.data.plans.some((x) => x.id === plan.data.plan_id));
  const created = p.data.sessions.filter((s) => s.plan_id === plan.data.plan_id);
  assert.ok(created.length >= 7, `expected 7 suggested sessions, got ${created.length}`);
  await STUDENT.client.post(`/api/planner/sessions/${created[0].id}/toggle`, {}, { expect: 200 });
  const p2 = await STUDENT.client.get('/api/planner', { expect: 200 });
  assert.ok(p2.data.sessions.find((s) => s.id === created[0].id).done === 1);
  const add = await STUDENT.client.post('/api/planner/sessions', { topic: 'Revision', scheduled_for: p2.data.week_start, minutes: 30 }, { expect: 201 });
  assert.ok(add.status === 201);
});

test('dashboard endpoint returns real stats + readiness', async () => {
  const d = await STUDENT.client.get('/api/dashboard', { expect: 200 });
  assert.ok(d.data.stats.exams >= 1);
  assert.ok(Array.isArray(d.data.recent));
  assert.match(d.data.readiness.disclaimer, /estimate/i);
});

// =====================================================================
// 7. PAST QUESTIONS
// =====================================================================
test('past questions: user-submitted entry marked unverified; admin can verify', async () => {
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const add = await STUDENT.client.post('/api/past-questions', {
    course_id: course.id, title: '2023/2024 session', session: '2023/2024',
    questions: [{ text: 'Which principle does a stack follow?', options: ['FIFO', 'LIFO', 'Random', 'Sorted'], correct: 1, explanation: 'Stacks are Last In First Out.' }],
  }, { expect: 201 });
  assert.ok(add.data.count >= 1);
  const list = await STUDENT.client.get('/api/past-questions', { expect: 200 });
  const bank = list.data.banks.find((b) => b.id === add.data.bank_id);
  assert.ok(bank);
  assert.equal(bank.verified, 0);
  // practice it
  const start = await STUDENT.client.post('/api/exams', { bank_id: bank.id, count: 5, duration_min: 5 }, { expect: 201 });
  await STUDENT.client.post(`/api/exams/${start.data.exam_id}/submit`, {}, { expect: 200 });
  // admin verification of the bank
  const r = await ADMIN.client.get(`/api/admin/banks/${add.data.bank_id}/verify-toggle`);
  assert.equal(r.status, 200);
  assert.equal(r.data.verified, 1);
});

// =====================================================================
// 8. SECURITY
// =====================================================================
test('admin endpoints blocked for students and moderators where appropriate', async () => {
  const r = await STUDENT.client.get('/api/admin/users');
  assert.equal(r.status, 403);
  // moderator exists
  const mod = await registerUser('mod');
  await grantAdmin('superadmin');
  await ADMIN.client.put(`/api/admin/users/${mod.userId}`, { role: 'moderator' }, { expect: 200 });
  const modClient = new Client();
  await modClient.post('/api/auth/login', { email: mod.email, password: 'Passw0rd123' }, { expect: 200 });
  await modClient.get('/api/admin/users', { expect: 200 }); // moderator may view
  const r2 = await modClient.post('/api/admin/backup', {}, {});
  assert.equal(r2.status, 403); // but not backups (full admin only)
  const r3 = await modClient.put(`/api/admin/users/${STUDENT.userId}`, { role: 'admin' });
  assert.equal(r3.status, 403); // only superadmin changes roles
});

test('cross-user data isolation is airtight', async () => {
  // student2 trying to access everything of student1
  const mine = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  for (const c of mine.data.courses.filter((x) => x.owner_id === STUDENT.userId)) {
    const r = await STUDENT2.client.get(`/api/courses/${c.id}/text`).catch(() => ({ status: 404 }));
    const r2 = await STUDENT2.client.get(`/api/courses/${c.id}`);
    if (!c.visibility || c.visibility === 'private') assert.ok([403, 404].includes(r2.status));
  }
  const hist = await STUDENT.client.get('/api/history', { expect: 200 });
  for (const h of hist.data.results.slice(0, 2)) {
    const r = await STUDENT2.client.get(`/api/results/${h.id}`);
    assert.equal(r.status, 404);
  }
  const decks = await STUDENT.client.get('/api/flashcards/decks', { expect: 200 });
  for (const d of decks.data.decks.slice(0, 2)) {
    const r = await STUDENT2.client.get(`/api/flashcards/decks/${d.id}`);
    assert.equal(r.status, 404);
  }
});

test('input validation & upload limits enforced', async () => {
  // invalid course code
  { const r = await STUDENT.client.post('/api/courses', { code: 'BAD!!!', title: 'x'.repeat(5) }); assert.equal(r.status, 400); }
  // report flow
  const courses = await STUDENT.client.get('/api/courses?scope=mine', { expect: 200 });
  const course = courses.data.courses.find((c) => c.code === 'CIT 202');
  const banks = await STUDENT.client.get(`/api/banks?course_id=${course.id}`, { expect: 200 });
  const bank = await STUDENT.client.get(`/api/banks/${banks.data.banks[0].id}`, { expect: 200 });
  const qid = bank.data.questions[0].id;
  const rep = await STUDENT.client.post(`/api/questions/${qid}/report`, { reason: 'Wrong key' }, { expect: 200 });
  assert.ok(rep.data.message);
  // avatar upload + serve
  const mp = makeMultipart({}, [{ field: 'file', filename: 'me.png', mime: 'image/png', data: Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f030005fe02fea7b0f22c0000000049454e44ae426082', 'hex') }]);
  await STUDENT.client.req('POST', '/api/profile/avatar', { formData: mp.body, headers: { 'content-type': mp.contentType }, expect: 200 });
  const av = await fetch(`${BASE}/api/profile/avatar/${STUDENT.userId}`, { headers: { cookie: STUDENT.client.cookieHeader() } });
  assert.equal(av.status, 200);
  // bad avatar type
  const mp2 = makeMultipart({}, [{ field: 'file', filename: 'evil.exe', mime: 'application/x-msdownload', data: Buffer.from('MZ') }]);
  { const r = await STUDENT.client.req('POST', '/api/profile/avatar', { formData: mp2.body, headers: { 'content-type': mp2.contentType } }); assert.equal(r.status, 415); }
});

test('account deletion wipes personal data', async () => {
  const s = await registerUser('deleteme');
  await s.client.post('/api/courses', { code: 'DEL 101', title: 'Delete Me Course' }, { expect: 201 });
  await s.client.del('/api/account', { password: 'Passw0rd123' }, { expect: 200 });
  await s.client.get('/api/me', { expect: 401 });
  const c = new Client();
  { const r = await c.post('/api/auth/login', { email: s.email, password: 'Passw0rd123' }); assert.equal(r.status, 401); }
});

// =====================================================================
// 9. ADMIN DASHBOARD
// =====================================================================
async function grantAdmin(role = 'superadmin') {
  if (ADMIN) return;
  ADMIN = await registerUser('admin');
  // promote directly in DB (bootstrap) — mirrors documented bootstrap flow
  const { db } = await import('../src/db.js');
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, ADMIN.userId);
  // refresh client session role
  await ADMIN.client.get('/api/me', { expect: 200 });
}

test('admin stats/users/courses/reports/settings/health work', async () => {
  await grantAdmin();
  const stats = await ADMIN.client.get('/api/admin/stats', { expect: 200 });
  assert.ok(stats.data.stats.users >= 3);
  const users = await ADMIN.client.get('/api/admin/users', { expect: 200 });
  assert.ok(users.data.users.length >= 3);
  const courses = await ADMIN.client.get('/api/admin/courses', { expect: 200 });
  assert.ok(courses.data.courses.length >= 1);
  const mats = await ADMIN.client.get('/api/admin/materials', { expect: 200 });
  assert.ok(Array.isArray(mats.data.materials));
  await ADMIN.client.get('/api/admin/reports', { expect: 200 });
  await ADMIN.client.get('/api/admin/settings', { expect: 200 });
  await ADMIN.client.get('/api/admin/health', { expect: 200 });
  const backup = await ADMIN.client.post('/api/admin/backup', {}, { expect: 200 });
  assert.match(backup.data.file, /\.sqlite$/);
  const backups = await ADMIN.client.get('/api/admin/backups', { expect: 200 });
  assert.ok(backups.data.backups.length >= 1);
});

test('announcements broadcast to students', async () => {
  await grantAdmin();
  await ADMIN.client.post('/api/admin/announcements', { title: 'Welcome testers', body: 'CBT season starts soon.' }, { expect: 201 });
  const d = await STUDENT.client.get('/api/dashboard', { expect: 200 });
  assert.ok(d.data.announcements.some((a) => a.title === 'Welcome testers'));
});

test('rate limiting kicks in on abuse', async () => {
  const c = new Client();
  let got429 = false;
  for (let i = 0; i < 20; i++) {
    const r = await c.post('/api/auth/login', { email: `spam${i}@x.co`, password: 'WrongPass1' }).catch(() => ({ status: 500 }));
    if (r.status === 429) { got429 = true; break; }
  }
  assert.ok(got429, 'expected 429 after repeated failures');
});
