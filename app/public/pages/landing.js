import { escapeHtml } from '../app.js';

export default async function (root) {
  const signedIn = window.__BOOT.user;
  root.innerHTML = `
  <section>
    <div class="hero">
      <span class="tag info">For NOUN students · Independent platform</span>
      <h1>Turn your course PDFs into <span class="grad">real CBT practice</span>, then walk into your exam ready.</h1>
      <p>Upload your NOUN course materials, generate source-grounded exam questions, practise with a realistic timed CBT simulator, drill flashcards, and track your readiness — all from your Android phone.</p>
      <div class="btn-row" style="justify-content:center">
        ${signedIn ? '<a class="btn" href="/dashboard">Open my dashboard</a><a class="btn ghost" href="/cbt">Start a CBT</a>'
      : '<a class="btn" href="/register">Create free account</a><a class="btn ghost" href="/login">Sign in</a>'}
      </div>
    </div>
    <div class="grid c3">
      ${[
        ['📄', 'PDF → Exam questions', 'Upload course materials (PDF, DOCX, TXT). The engine extracts, sections and indexes your material, then generates questions with explanations and page references.'],
        ['⏱️', 'Realistic CBT simulator', 'Countdown timer on the server, question palette, mark-for-review, auto-save, auto-submit, and instant marking with detailed explanations.'],
        ['🤖', 'AI tutor & flashcards', 'Ask questions about your own material with page citations. Generate flashcards with spaced repetition so difficult cards come back more often.'],
        ['🎯', 'Readiness estimate', 'A transparent 0–100 preparation score built from your real exam performance, coverage, accuracy and consistency.'],
        ['🧠', 'Mistake bank', 'Every wrong answer is saved with the correct option and explanation. Re-drill them until they are mastered.'],
        ['📈', 'Analytics & planner', 'Score trends, topic mastery, time studied, weekly study plans prioritised by your weakest topics.'],
      ].map(([i, t, d]) => `<div class="card feature"><div class="fic">${i}</div><div><h3>${t}</h3><p class="muted small">${d}</p></div></div>`).join('')}
    </div>
    <div class="notice">AJ NOUN CBT INTELLIGENCE is an <strong>independent study platform</strong>. It is not an official NOUN website, and it is not endorsed by or connected to the National Open University of Nigeria. Generated questions are practice material derived from <em>your own uploaded documents</em> — never real “leaked” exam questions.</div>
    <div class="notice blue">No AI key? The platform still works: an offline source-grounded generator builds questions, definitions and flashcards directly from your uploaded text, and the tutor answers with quoted material excerpts.</div>
  </section>`;
}
