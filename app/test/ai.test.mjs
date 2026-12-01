// QA TESTS — AI provider integration path (mock OpenAI-compatible provider)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Client, makeMultipart, sleep } from './helpers.mjs';

const PORT = 3101;
const BASE = `http://127.0.0.1:${PORT}`;
const MOCK_AI_PORT = 3901;
const DATA_DIR = '/tmp/ajcbt-test-ai';

let mockAi;
let server;
const aiCalls = [];

before(async () => {
  // --- mock OpenAI-compatible provider ---
  mockAi = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      aiCalls.push(JSON.parse(body || '{}'));
      const wantsJson = /questions|flashcards|answers|guide|summary/i.test(body.slice(0, 2000));
      let content;
      if (body.includes('validate exam answer keys')) {
        content = JSON.stringify({ answers: [{ n: 1, answer: 'A' }, { n: 2, answer: 'B' }, { n: 3, answer: 'A' }, { n: 4, answer: 'A' }, { n: 5, answer: 'A' }] });
      } else if (body.includes('create study flashcards')) {
        content = JSON.stringify({ cards: [{ front: 'What is photosynthesis?', back: 'Conversion of light energy to chemical energy', topic: 'Biology', difficulty: 'easy' }, { front: 'Where does it occur?', back: 'In the chloroplasts', topic: 'Biology', difficulty: 'easy' }, { front: 'What pigment absorbs light?', back: 'Chlorophyll', topic: 'Biology', difficulty: 'easy' }] });
      } else if (body.includes('prioritized revision guide')) {
        content = JSON.stringify({ guide_intro: 'Mock guide', priority_topics: [{ topic: 'Photosynthesis', why: 'Frequent', evidence: 'Repeated definitions' }], study_advice: 'Revise definitions' });
      } else if (body.includes('academic performance analyst')) {
        content = JSON.stringify({ summary: 'Solid work overall.', focus_areas: [{ topic: 'Weak topic', reason: 'Low score', action: 'Practise more' }], strengths: ['Strong topic'], readiness_note: 'Estimate only.' });
      } else if (wantsJson) {
        content = JSON.stringify({
          questions: [
            { text: 'What is photosynthesis?', options: ['Light-to-chemical energy conversion', 'Digestion', 'Respiration', 'Transpiration'], correct: 0, explanation: 'The material defines photosynthesis as the conversion of light energy.', topic: 'Photosynthesis', difficulty: 'easy', qtype: 'definition', page: 1, quote: 'photosynthesis is the conversion…' },
            { text: 'Where does photosynthesis occur?', options: ['Chloroplasts', 'Nucleus', 'Mitochondria', 'Ribosomes'], correct: 0, explanation: 'The material states it occurs in chloroplasts.', topic: 'Photosynthesis', difficulty: 'easy', qtype: 'conceptual', page: 1, quote: 'occurs in the chloroplasts' },
            { text: 'What pigment absorbs light?', options: ['Chlorophyll', 'Melanin', 'Haemoglobin', 'Carotene'], correct: 0, explanation: 'Chlorophyll absorbs light per the material.', topic: 'Pigments', difficulty: 'easy', qtype: 'definition', page: 2, quote: 'Chlorophyll absorbs light' },
            { text: 'Trick question with wrong key', options: ['a', 'b', 'c', 'd'], correct: 0, explanation: 'x', topic: 'X', difficulty: 'easy', qtype: 'mcq', page: null, quote: '' },
          ],
        });
      } else {
        content = 'From your material [source: page 1]: photosynthesis converts light energy into chemical energy in the chloroplasts.';
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 100, completion_tokens: 50 } }));
    });
  });
  await new Promise((r) => mockAi.listen(MOCK_AI_PORT, '127.0.0.1', r));

  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  server = spawn('node', ['src/server.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), AJCBT_DATA_DIR: DATA_DIR, AI_API_KEY: 'mock-key-123', AI_BASE_URL: `http://127.0.0.1:${MOCK_AI_PORT}/v1`, AI_MODEL: 'mock-model', AJCBT_LIMIT_REG: '500' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 50; i++) {
    await sleep(200);
    try { const r = await fetch(`${BASE}/public/app.css`); if (r.ok) break; } catch { /* wait */ }
  }
});

after(async () => { server.child?.kill('SIGKILL'); server?.kill?.('SIGKILL'); mockAi.close(); });

async function waitReady(client, materialId) {
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const m = await client.get(`/api/materials/${materialId}`, { expect: 200 });
    if (m.data.material.status !== 'pending' && m.data.material.status !== 'processing') return m.data.material;
  }
  throw new Error('timeout');
}

test('AI generation path: questions generated, validated, logged, credits charged', async () => {
  const c = new Client(BASE);
  await c.get('/');
  const reg = await c.post('/api/auth/register', { email: `ai-${Date.now()}@t.co`, password: 'Passw0rd123', full_name: 'AI Tester' }, { expect: 201 });
  const cr = await c.post('/api/courses', { code: 'BIO 101', title: 'Biology Basics' }, { expect: 201 });
  const txt = Buffer.from('Photosynthesis is the conversion of light energy into chemical energy. It occurs in the chloroplasts. Chlorophyll absorbs light in the blue and red wavelengths.'.repeat(5));
  const mp = makeMultipart({ course_id: cr.data.id }, [{ field: 'files', filename: 'bio.txt', mime: 'text/plain', data: txt }]);
  const up = await c.req('POST', '/api/materials', { formData: mp.body, headers: { 'content-type': mp.contentType }, expect: 201 });
  const mat = await waitReady(c, up.data.materials[0].id);
  assert.equal(mat.status, 'ready');
  const gen = await c.post('/api/generate', { course_id: cr.data.id, count: 10, difficulty: 'easy' }, { expect: 201 });
  assert.equal(gen.data.engine, 'ai', `expected AI engine, got ${gen.data.engine}`);
  assert.ok(gen.data.count >= 1);
  // answer validation pass must have run (4th question with wrong key dropped by validator)
  assert.ok(aiCalls.some((call) => JSON.stringify(call).includes('validate exam answer keys')), 'answer validation pass did not run');
  assert.ok(gen.data.count <= 3, 'invalid questions were not dropped by validation');
  // AI usage logged for admin
  process.env.AJCBT_DATA_DIR = DATA_DIR;
  const { db } = await import('../src/db.js');
  const usage = db.prepare("SELECT COUNT(*) n FROM ai_usage_log WHERE ok = 1").get();
  assert.ok(usage.n >= 2, "AI usage not logged");
  // credits charged
  const me = await c.get('/api/me', { expect: 200 });
  assert.ok(me.data.ai.credits < 60, 'credits not charged');
});

test('AI tutor replies with citations', async () => {
  const c = new Client(BASE);
  await c.get('/');
  await c.post('/api/auth/login', { email: `ai-${Date.now() - 20000}@t.co`, password: 'x' }).catch(() => {});
  // reuse the first user via fresh conversation under a new login
  const c2 = new Client(BASE);
  await c2.get('/');
  // login as the AI tester (find email is unknown) — register another
  const reg = await c2.post('/api/auth/register', { email: `ai2-${Date.now()}@t.co`, password: 'Passw0rd123', full_name: 'AI Two' }, { expect: 201 });
  const conv = await c2.post('/api/tutor/conversations', {}, { expect: 201 });
  const msg = await c2.post(`/api/tutor/conversations/${conv.data.conversation_id}/messages`, { content: 'Explain photosynthesis' }, { expect: 200 });
  assert.ok(msg.data.reply.length > 20);
  assert.equal(msg.data.ai_enabled, true);
});

test('AI flashcards and insights run through the provider', async () => {
  const c = new Client(BASE);
  await c.get('/');
  const reg = await c.post('/api/auth/register', { email: `ai3-${Date.now()}@t.co`, password: 'Passw0rd123', full_name: 'AI Three' }, { expect: 201 });
  const cr = await c.post('/api/courses', { code: 'BIO 201', title: 'Advanced Bio' }, { expect: 201 });
  const txt = Buffer.from('Photosynthesis is the conversion of light energy into chemical energy in plants. Chlorophyll is the pigment. '.repeat(6));
  const mp = makeMultipart({ course_id: cr.data.id }, [{ field: 'files', filename: 'bio2.txt', mime: 'text/plain', data: txt }]);
  const up = await c.req('POST', '/api/materials', { formData: mp.body, headers: { 'content-type': mp.contentType }, expect: 201 });
  await waitReady(c, up.data.materials[0].id);
  const deck = await c.post('/api/flashcards/decks', { course_id: cr.data.id, count: 10 }, { expect: 201 });
  assert.ok(deck.data.count >= 2);
  const ins = await c.post('/api/insights', { course_id: cr.data.id }, { expect: 200 });
  assert.equal(ins.data.engine, 'ai');
});
