// AJ NOUN CBT INTELLIGENCE — AI service layer
// Configurable provider (any OpenAI-compatible API: Groq, OpenAI, OpenRouter, local LLM…).
// Every AI feature has a real deterministic fallback so the platform stays usable without a key.
// API keys live ONLY in server-side environment variables — never sent to the browser.
import { db } from './db.js';
import { uuid, now, normText, sentenceSplit } from './util.js';

export class AiUnavailable extends Error {
  constructor(message) { super(message); this.code = 'ai_unavailable'; }
}

export function aiConfig() {
  return {
    enabled: Boolean(process.env.AI_API_KEY),
    provider: process.env.AI_PROVIDER || (process.env.AI_API_KEY ? 'openai-compatible' : 'none'),
    model: process.env.AI_MODEL || 'llama-3.3-70b-versatile',
    baseUrl: (process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
  };
}

async function chat(messages, { jsonMode = false, maxTokens = 3000, temperature = 0.4, timeoutMs = 90_000 } = {}) {
  const cfg = aiConfig();
  if (!cfg.enabled) throw new AiUnavailable('AI provider is not configured. Ask the administrator to set AI_API_KEY (see README).');
  const payload = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`provider ${res.status}`);
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        const t = await res.text().catch(() => '');
        throw new AiUnavailable(`AI provider error ${res.status}: ${t.slice(0, 200)}`);
      }
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new AiUnavailable('Empty AI response.');
      logUsage(payload.model, data.usage, true, null);
      return content;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (e instanceof AiUnavailable) { logUsage(payload.model, null, false, e.message); throw e; }
      logUsage(payload.model, null, false, String(e.message || e));
      await sleep(1200 * (attempt + 1));
    }
  }
  throw new AiUnavailable(`AI provider unreachable after retries (${lastErr?.message || 'unknown'}).`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function logUsage(model, usage, ok, error) {
  try {
    db.prepare('INSERT INTO ai_usage_log (id, feature, provider, model, prompt_tokens, completion_tokens, ok, error, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(uuid(), 'chat', aiConfig().provider, model, usage?.prompt_tokens ?? 0, usage?.completion_tokens ?? 0, ok ? 1 : 0, error ? String(error).slice(0, 300) : null, now());
  } catch { /* logging must never break requests */ }
}

function extractJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const raw = fenced ? fenced[1] : text;
  const start = raw.search(/[[{]/);
  if (start === -1) throw new AiUnavailable('AI returned non-JSON output.');
  const candidate = raw.slice(start);
  try { return JSON.parse(candidate); }
  catch {
    // tolerate trailing prose: find the matching last bracket
    const end = Math.max(candidate.lastIndexOf(']'), candidate.lastIndexOf('}'));
    if (end > 0) {
      try { return JSON.parse(candidate.slice(0, end + 1)); } catch { /* fallthrough */ }
    }
    throw new AiUnavailable('AI returned malformed JSON.');
  }
}

// =====================================================================
// QUESTION GENERATION (source-grounded) with independent answer validation
// =====================================================================
export async function generateQuestionsAi({ chunks, sourceName, count, difficulty, qtypes, topics }) {
  const context = chunks.map((c, i) =>
    `[CHUNK ${i + 1}${c.page_start ? ` | page ${c.page_start}${c.page_end && c.page_end !== c.page_start ? '-' + c.page_end : ''}` : ''}${c.heading ? ` | ${c.heading}` : ''}]\n${c.content.slice(0, 1600)}`
  ).join('\n\n');

  const sys = `You are an exam-question writer for a Nigerian university (NOUN) CBT platform. You write strictly source-grounded multiple-choice questions. RULES:
1. Use ONLY facts contained in the provided course material chunks. Never invent facts.
2. Each question: exactly 4 options, exactly one correct. Distractors must be plausible but clearly wrong per the source.
3. Include "page" ONLY when the chunk header shows a page number; otherwise use null. NEVER fabricate page numbers.
4. Include a short "quote" from the source supporting the answer.
5. Output STRICT JSON: {"questions":[{"text","options":["A text","B text","C text","D text"],"correct":0,"explanation","topic","difficulty","qtype","page","quote"}]}
6. Vary qtype among the requested types. difficulty must be one of easy/intermediate/difficult.`;

  const user = `COURSE MATERIAL (source: ${sourceName}):
${context.slice(0, 45000)}

Write ${count} exam questions covering these focus topics: ${topics && topics.length ? topics.join(', ') : 'the full material'}.
Difficulty: ${difficulty}. Question types to include: ${qtypes.join(', ')}.
Return only the JSON object.`;

  const raw = await chat([
    { role: 'system', content: sys },
    { role: 'user', content: user },
  ], { jsonMode: true, maxTokens: Math.min(8000, 500 + count * 220), temperature: 0.5 });

  const parsed = extractJson(raw);
  const list = Array.isArray(parsed) ? parsed : parsed.questions || parsed.items || [];
  const valid = [];
  const seen = new Set();
  for (const q of list) {
    const v = validateQuestionShape(q);
    if (!v) continue;
    const h = normText(v.text).slice(0, 160);
    if (seen.has(h)) continue;
    seen.add(h);
    valid.push(v);
    if (valid.length >= count) break;
  }
  // Independent answer validation pass: a fresh model must agree with the claimed key.
  const validated = await validateAnswersAi(valid);
  return validated;
}

function validateQuestionShape(q) {
  if (!q || typeof q.text !== 'string' || q.text.trim().length < 12) return null;
  const opts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()) : [];
  if (opts.length !== 4 || opts.some((o) => o.length < 1)) return null;
  let correct = Number(q.correct);
  if (typeof q.correct === 'string') {
    const letter = 'abcd'.indexOf(q.correct.trim().toLowerCase()[0]);
    if (letter >= 0) correct = letter;
    else correct = opts.findIndex((o) => o.toLowerCase() === q.correct.trim().toLowerCase());
  }
  if (!Number.isInteger(correct) || correct < 0 || correct > 3) return null;
  const diff = ['easy', 'intermediate', 'difficult'].includes(q.difficulty) ? q.difficulty : 'intermediate';
  const qtype = String(q.qtype || 'mcq').slice(0, 40);
  const page = Number.isInteger(q.page) && q.page > 0 ? q.page : null;
  return {
    text: q.text.trim().slice(0, 1200),
    options: opts.map((o) => o.slice(0, 500)),
    correct_idx: correct,
    explanation: String(q.explanation || '').trim().slice(0, 1500),
    topic: String(q.topic || '').trim().slice(0, 120),
    difficulty: diff,
    qtype,
    page,
    quote: String(q.quote || '').trim().slice(0, 500),
  };
}

async function validateAnswersAi(questions) {
  if (!questions.length) return [];
  const listing = questions.map((q, i) => `${i + 1}. ${q.text}\n${q.options.map((o, j) => `${'ABCD'[j]}. ${o}`).join('\n')}`).join('\n\n');
  try {
    const raw = await chat([
      { role: 'system', content: 'You validate exam answer keys. For each question choose the SINGLE best option using strict academic reasoning. Output STRICT JSON: {"answers":[{"n":1,"answer":"A"}]}. Answer letters must be A, B, C or D.' },
      { role: 'user', content: listing.slice(0, 30000) },
    ], { jsonMode: true, maxTokens: 1500, temperature: 0.1 });
    const parsed = extractJson(raw);
    const answers = parsed.answers || [];
    const byN = new Map(answers.map((a) => [Number(a.n), String(a.answer || '').trim().toUpperCase()[0]]));
    return questions.filter((q, i) => {
      const v = byN.get(i + 1);
      return !v || v === 'ABCD'[q.correct_idx]; // if validator disagrees, drop the question
    });
  } catch {
    return questions; // if validation pass itself fails, keep generator output
  }
}

// =====================================================================
// Deterministic fallback generator (no AI key needed) — real, source-grounded
// =====================================================================
export function generateQuestionsFallback({ chunks, count, difficulty, qtypes, topics, analyzeResult }) {
  const defs = analyzeResult.definitions || [];
  const out = [];
  const used = new Set();
  const vocab = (analyzeResult.keywords || []).slice(0, 60);
  const wanted = difficulty === 'mixed' ? ['easy', 'intermediate', 'difficult'] : [difficulty === 'difficult' ? 'difficult' : difficulty === 'easy' ? 'easy' : 'intermediate'];
  let di = 0;
  for (const def of defs) {
    if (out.length >= count) break;
    const stem = `Which of the following best describes "${def.term}" as presented in the course material?`;
    const key = normText(stem);
    if (used.has(key)) continue;
    const distract = defs.filter((d) => d !== def && normText(d.term) !== normText(def.term)).slice(0, 6).map((d) => `The study of ${d.term.toLowerCase()}`);
    const options = [`${cap(def.definition)}`, ...pickDistinct(distract, 3)];
    while (options.length < 4) options.push(`A concept unrelated to ${def.term.toLowerCase()} discussed in this material`);
    const shuffled = shuffleWithKey(options);
    used.add(key);
    out.push({
      text: stem,
      options: shuffled.options,
      correct_idx: shuffled.correctIdx,
      explanation: `The material states that ${def.term} ${def.definition.replace(/\s+/g, ' ').slice(0, 300)}`,
      topic: def.term.slice(0, 100),
      difficulty: wanted[di++ % wanted.length],
      qtype: 'definition',
      page: def.page || null,
      quote: `${def.term} is/are: ${def.definition.slice(0, 200)}`,
    });
  }
  // Fill remaining slots with keyword-sentence cloze questions
  for (const c of chunks) {
    if (out.length >= count) break;
    for (const s of sentenceSplit(c.content)) {
      if (out.length >= count) break;
      const target = (analyzeResult.keywords || []).find((k) => new RegExp(`\\b${escapeRe(k)}\\b`, 'i').test(s) && s.length > 60 && s.length < 320);
      if (!target) continue;
      const cloze = s.replace(new RegExp(`\\b${escapeRe(target)}\\b`, 'i'), '______');
      const stem = `Complete the statement from the course material: "${cloze.trim()}"`;
      const key = normText(stem);
      if (used.has(key)) continue;
      const distract = vocab.filter((v) => v !== target).sort(() => 0.5 - Math.random()).slice(0, 6);
      const shuffled = shuffleWithKey([target, ...pickDistinct(distract, 3)]);
      used.add(key);
      out.push({
        text: stem,
        options: shuffled.options,
        correct_idx: shuffled.correctIdx,
        explanation: `The source material states: "${s.trim().slice(0, 300)}"`,
        topic: c.heading || (topics && topics[0]) || 'General',
        difficulty: wanted[di++ % wanted.length],
        qtype: 'conceptual',
        page: c.page_start || null,
        quote: s.trim().slice(0, 250),
      });
    }
  }
  return out.slice(0, count);
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function pickDistinct(arr, n) {
  const seen = new Set(); const out = [];
  for (const x of arr) { const k = normText(x); if (!k || seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= n) break; }
  return out;
}
function shuffleWithKey(options) {
  const idx = options.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return { options: idx.map((i) => options[i]), correctIdx: idx.indexOf(0) };
}

// =====================================================================
// TUTOR, FLASHCARDS, INSIGHTS, ANALYTICS NARRATIVE
// =====================================================================
export async function tutorReply({ question, history, contextChunks, courseCode }) {
  const ctx = contextChunks.map((c) =>
    `[${c.page_start ? `page ${c.page_start}` : `chunk ${c.idx + 1}`}] ${c.content.slice(0, 1200)}`
  ).join('\n---\n');
  const sys = `You are the AJ NOUN CBT INTELLIGENCE AI tutor for course ${courseCode || 'the student\'s course'}. Rules:
- Ground answers in the provided COURSE MATERIAL excerpts and cite them as [source: page X] or [source: chunk Y].
- Clearly separate "From your material" vs "Additional context (not in your material)".
- If the answer is not in the material, say so plainly, then optionally add general knowledge labelled as such.
- Never invent academic references, page numbers or citations. Be concise, warm and exam-focused.`;
  const msgs = [
    { role: 'system', content: sys },
    ...history.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })),
    { role: 'user', content: `COURSE MATERIAL EXCERPTS:\n${ctx.slice(0, 24000) || '(none available)'}\n\nSTUDENT QUESTION: ${question.slice(0, 2000)}` },
  ];
  return chat(msgs, { maxTokens: 1600, temperature: 0.5 });
}

export async function generateFlashcardsAi({ chunks, sourceName, count, analyzeResult }) {
  const context = chunks.map((c, i) => `[CHUNK ${i + 1}${c.page_start ? ` | page ${c.page_start}` : ''}]\n${c.content.slice(0, 1200)}`).join('\n\n');
  const raw = await chat([
    { role: 'system', content: 'You create study flashcards strictly from provided course material. Output STRICT JSON: {"cards":[{"front","back","topic","difficulty"}]} where difficulty is easy/intermediate/difficult. Fronts are questions or term prompts; backs are accurate answers drawn from the material.' },
    { role: 'user', content: `MATERIAL (${sourceName}):\n${context.slice(0, 30000)}\n\nCreate ${count} flashcards covering the most examinable content. Return only JSON.` },
  ], { jsonMode: true, maxTokens: Math.min(6000, 400 + count * 140), temperature: 0.4 });
  const parsed = extractJson(raw);
  const cards = Array.isArray(parsed) ? parsed : parsed.cards || [];
  return cards
    .filter((c) => c && String(c.front || '').trim().length > 5 && String(c.back || '').trim().length > 3)
    .slice(0, count)
    .map((c) => ({
      front: String(c.front).trim().slice(0, 400),
      back: String(c.back).trim().slice(0, 900),
      topic: String(c.topic || '').trim().slice(0, 120),
      difficulty: ['easy', 'intermediate', 'difficult'].includes(c.difficulty) ? c.difficulty : 'intermediate',
    }));
}

export function generateFlashcardsFallback({ chunks, count, analyzeResult }) {
  const cards = [];
  for (const d of analyzeResult.definitions || []) {
    cards.push({ front: `Define / explain: ${d.term}`, back: d.definition, topic: d.term, difficulty: 'intermediate' });
    if (cards.length >= count) return cards;
  }
  for (const t of analyzeResult.theories || []) {
    cards.push({ front: `Explain this principle from the material: "${t.sentence.slice(0, 160)}..."`, back: t.sentence, topic: 'Theory', difficulty: 'difficult' });
    if (cards.length >= count) return cards;
  }
  return cards.slice(0, count);
}

export async function performanceInsightsAi({ stats, weakTopics, strongTopics, recentResults, courseCodes }) {
  const raw = await chat([
    { role: 'system', content: 'You are an academic performance analyst for a CBT platform. Use ONLY the provided data; never invent scores. Output STRICT JSON: {"summary": string, "focus_areas":[{"topic","reason","action"}], "strengths":[string], "readiness_note": string}. Be encouraging but honest. The readiness_note must clearly state this is a preparation estimate, not a prediction of actual exam results.' },
    { role: 'user', content: `DATA:\nexams_taken=${stats.exams}, avg_score=${stats.avg}%, accuracy=${stats.accuracy}%, questions_answered=${stats.answered}\nstrong_topics=${JSON.stringify(strongTopics)}\nweak_topics=${JSON.stringify(weakTopics)}\nrecent_results=${JSON.stringify(recentResults)}\ncourses=${JSON.stringify(courseCodes)}` },
  ], { jsonMode: true, maxTokens: 1200, temperature: 0.4 });
  return extractJson(raw);
}

export async function examInsightsAi({ analyzeResult, sourceName, pastQuestionsCount }) {
  const raw = await chat([
    { role: 'system', content: 'You analyse course material to build a prioritized revision guide. You MUST NOT claim to know actual upcoming exam questions. Output STRICT JSON: {"guide_intro": string, "priority_topics":[{"topic","why","evidence"}], "study_advice": string}. Evidence must quote or reference the provided material only.' },
    { role: 'user', content: `MATERIAL (${sourceName}) analysis:\nkey topics: ${JSON.stringify((analyzeResult.topics || []).slice(0, 20))}\nfrequent terms: ${JSON.stringify((analyzeResult.keywords || []).slice(0, 30))}\ndefinitions found: ${analyzeResult.definitions.length}\ntheories found: ${analyzeResult.theories.length}\ndates/figures found: ${analyzeResult.dates.length}\navailable past questions: ${pastQuestionsCount}\n\nProduce the prioritized revision guide. Return only JSON.` },
  ], { jsonMode: true, maxTokens: 1500, temperature: 0.4 });
  return extractJson(raw);
}
