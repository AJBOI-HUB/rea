// AJ NOUN CBT INTELLIGENCE — document extraction & chunking engine
// PDF: pdf-parse (pure JS). DOCX: fflate unzip + XML text extraction. TXT: direct.
// Scanned/image PDFs are DETECTED and REPORTED as failures — never silently "processed".
import { unzipSync, strFromU8 } from 'fflate';
import { sentenceSplit, normText } from './util.js';

export async function extractDocument(buffer, kind, filename) {
  if (kind === 'pdf') return extractPdf(buffer, filename);
  if (kind === 'txt') return extractTxt(buffer);
  if (kind === 'docx') return extractDocx(buffer, filename);
  throw new Error(`Unsupported file type: ${kind}`);
}

async function extractPdf(buffer, filename) {
  let mod;
  try { mod = await import('pdf-parse/lib/pdf-parse.js'); } catch (e) { throw new Error('PDF engine unavailable.'); }
  const pdfParse = mod.default || mod;
  let data;
  try {
    data = await pdfParse(buffer);
  } catch (e) {
    throw new Error(`Could not parse this PDF (${e.message}). The file may be corrupted or password-protected.`);
  }
  const text = String(data.text || '').replace(/\u0000/g, '');
  const pages = Number.isFinite(data.numpages) ? data.numpages : null;
  if (text.replace(/\s+/g, '').length < 120) {
    throw new Error(
      `No readable text found in "${filename}" (${pages ?? '?'} pages). ` +
      'This file is likely a scanned/image-only PDF. OCR is not available on this deployment — ' +
      'please upload a text-based PDF, DOCX or TXT version of the material.'
    );
  }
  return { text: cleanText(text), pages, meta: data.info || {} };
}

function extractTxt(buffer) {
  const text = buffer.toString('utf8');
  if (text.replace(/\s+/g, '').length < 40) throw new Error('The text file is empty or too short to process.');
  return { text: cleanText(text), pages: estimatePages(text), meta: {} };
}

function extractDocx(buffer, filename) {
  let entries;
  try { entries = unzipSync(new Uint8Array(buffer)); }
  catch { throw new Error(`Could not read "${filename}" as a DOCX archive.`); }
  const xml = entries['word/document.xml'];
  if (!xml) throw new Error('This file does not look like a valid DOCX document (missing word/document.xml).');
  const raw = strFromU8(xml);
  // Split on paragraph closes so newlines are preserved, then strip all tags.
  const paras = raw
    .replace(/<w:p[ >]/g, '\n<w:p ')
    .replace(/<\/w:p>/g, '</w:p>\n')
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<[^>]+>/g, '');
  const text = paras
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/[ \t]+/g, ' ');
  if (text.replace(/\s+/g, '').length < 120) throw new Error('The DOCX contains too little text to process.');
  return { text: cleanText(text), pages: estimatePages(text), meta: {} };
}

function estimatePages(text) { return Math.max(1, Math.ceil(text.length / 2600)); }

export function cleanText(t) {
  return String(t)
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/-\n(?=[a-z])/g, '')   // de-hyphenate line breaks
    .trim();
}

// ---------- chunking: page-aware, ~900 chars, heading detection ----------
const HEADING_RE = /^(unit|module|chapter|lecture|week|session|topic|introduction|conclusion|summary|overview|section|appendix)\b/i;

export function chunkDocument(text, pageCount) {
  // Split into pages when the source has explicit page markers; otherwise slice by paragraphs
  // and estimate page numbers proportionally (never fabricate precise fake pages).
  const perPage = text.length / Math.max(1, pageCount || 1);
  const chunks = [];
  const paragraphs = text.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  let cur = { content: [], chars: 0, startChar: 0 };
  let startChar = 0;
  const flush = () => {
    if (!cur.content.length) return;
    const content = cur.content.join('\n').trim();
    if (content.length < 40) { cur = { content: [], chars: 0 }; return; }
    const firstLine = cur.content[0].slice(0, 90);
    const heading = HEADING_RE.test(firstLine) ? firstLine : '';
    const pageStart = Math.max(1, Math.floor(startChar / perPage) + 1);
    const pageEnd = Math.max(pageStart, Math.floor((startChar + content.length) / perPage) + (pageCount ? 0 : 0));
    chunks.push({
      idx: chunks.length,
      heading,
      content,
      page_start: pageCount ? Math.min(pageStart, pageCount) : null,
      page_end: pageCount ? Math.min(Math.max(pageStart, pageEnd), pageCount) : null,
      tokens: Math.ceil(content.length / 4),
    });
    cur = { content: [], chars: 0 };
    startChar += content.length + 1;
  };
  for (const p of paragraphs) {
    if (cur.chars + p.length > 900 && cur.chars > 200) flush();
    cur.content.push(p);
    cur.chars += p.length;
  }
  flush();
  return chunks;
}

// ---------- document intelligence: topics, definitions, concepts ----------
const STOP = new Set(('the a an and or but if then else of to in on for with as by at from is are was were be been being it its this that these those their his her our your not no can could should would may might will shall must have has had do does did than which who whom what when where why how all any each few more most other some such only own same so too very s t just don now i we you he she they them us into over under about after before between during through above below up down out off again further once here there also however therefore thus hence per etc via due'.split(' ')));

export function analyzeDocument(chunks) {
  const full = chunks.map((c) => c.content).join('\n');
  const freq = new Map();
  for (const m of full.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []) {
    if (STOP.has(m) || m.length < 4) continue;
    freq.set(m, (freq.get(m) || 0) + 1);
  }
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([w]) => w);

  const topics = new Map();
  const definitions = [];
  const dates = [];
  const theories = [];
  for (const c of chunks) {
    for (const s of sentenceSplit(c.content)) {
      const topicM = new RegExp(`^([A-Z][A-Za-z0-9 ()'&/-]{3,70})\\s+(?:is|are|refers to|means|can be defined as|describes)\\s+(.{20,240})`).exec(s);
      if (topicM) {
        const key = topicM[1].trim();
        topics.set(key, (topics.get(key) || 0) + 1);
        if (definitions.length < 60) definitions.push({ term: key, definition: topicM[2].trim(), page: c.page_start, chunk: c.idx });
      }
      const theoryM = /\b(theory|principle|law|model|hypothesis|theorem|approach|framework)\b/i.exec(s);
      if (theoryM && s.length > 60 && theories.length < 40) theories.push({ sentence: s.slice(0, 300), page: c.page_start, chunk: c.idx });
      const dateM = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(s);
      if (dateM && s.length > 50 && dates.length < 30) dates.push({ sentence: s.slice(0, 300), year: dateM[1], page: c.page_start });
    }
  }
  const topicList = [...topics.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([name]) => name);
  return { keywords, topics: topicList, definitions, theories, dates };
}

// ---------- retrieval: keyword-overlap scoring (semantic-ready interface) ----------
export function retrieveChunks(chunks, query, k = 6) {
  const qTerms = (normText(query).split(' ').filter((t) => t.length > 2 && !STOP.has(t)));
  if (!qTerms.length) return chunks.slice(0, k);
  const scored = chunks.map((c) => {
    const text = normText(c.content + ' ' + (c.heading || ''));
    let score = 0;
    for (const t of qTerms) {
      const hits = text.split(t).length - 1;
      score += hits * (t.length > 5 ? 2 : 1);
    }
    return { c, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, k).map((s) => s.c);
  return top.length ? top : chunks.slice(0, k);
}
