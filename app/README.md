# AJ NOUN CBT INTELLIGENCE

AI-powered Computer-Based Testing and academic learning platform for National Open University of Nigeria (NOUN) students.

> **Independent study platform.** AJ NOUN CBT INTELLIGENCE is not an official NOUN website and is not endorsed by, or affiliated with, the National Open University of Nigeria. All questions are practice material generated from documents that students themselves upload — never real examination questions.

## Features

- **Accounts & security** — registration, email verification, password reset, scrypt password hashing, server-side sessions, CSRF protection, rate limiting, audit log, role-based access (student / moderator / admin / superadmin).
- **Course library** — private courses, shared public catalogue, enrollment, per-course materials/banks/history.
- **Document intelligence** — PDF (text-based), DOCX and TXT upload with background extraction, sectioning, topic/definition detection, page-aware chunks, OCR-absence reported honestly (scanned PDFs fail with a clear message), signed expiring download links.
- **AI question generation** — source-grounded MCQs from YOUR material with an independent answer-validation pass, duplicate detection, explanations, topics, difficulty, page references. Works with any OpenAI-compatible provider (Groq, OpenAI, OpenRouter, local). **Offline fallback generator** keeps the platform fully usable without an AI key.
- **Realistic CBT simulator** — server-authoritative countdown (refresh/offline-proof), question palette, mark-for-review, autosave with offline queue + replay, auto-submit on expiry, transactional marking, per-topic breakdown, full review with explanations and sources.
- **AI tutor** — course-aware RAG tutor with page citations, strict "from your material vs general knowledge" separation, saved conversations; offline mode quotes your material directly.
- **Flashcards** — AI or offline generation, Leitner spaced repetition, difficult/mastered marking, due queue.
- **Mistake bank** — auto-captured wrong answers with explanations, re-practice loop, mastery tracking.
- **Analytics & readiness** — score trends, topic mastery, course progress, AI performance analysis, transparent 0–100 readiness *estimate* (clearly labelled as not a prediction).
- **Study planner** — plans with exam dates, AI-prioritized weekly sessions, daily targets.
- **Past questions** — user-submitted banks clearly labelled unverified until a moderator verifies them; never presented as official NOUN papers.
- **Admin dashboard** — users/roles/suspension, course publishing, report moderation, processing-failure monitor, AI usage/cost log, announcements, settings, DB backups, health.
- **PWA** — installable on Android home screens, offline shell with honest feature labelling.

## Stack

- **Runtime:** Node.js ≥ 22.11 (uses built-in `node:sqlite`)
- **Storage:** SQLite (WAL) + filesystem object storage for uploads — no native deps
- **Frontend:** server-rendered shell + vanilla ES modules, mobile-first CSS (no framework)
- **AI:** configurable OpenAI-compatible Chat Completions provider

## Quick start

```bash
cd app
npm install
npm start            # serves on 0.0.0.0:3000
```

Create the first administrator:

```bash
node scripts/seed.mjs admin@example.com 'StrongPass123'
```

Students register at `/register`. Admins manage the platform at `/admin`.

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `AJCBT_DATA_DIR` | Data directory (DB, uploads, backups) | `app/data` |
| `AI_API_KEY` | API key for the AI provider (server-side only) | — (offline generators used) |
| `AI_BASE_URL` | OpenAI-compatible base URL | `https://api.groq.com/openai/v1` |
| `AI_MODEL` | Model name | `llama-3.3-70b-versatile` |
| `RESEND_API_KEY` | Email delivery for verification/reset links (Resend API) | — (links surfaced in-app/admin) |
| `MAIL_FROM` | From address for emails | `AJ CBT <onboarding@resend.dev>` |
| `AJCBT_SECURE_COOKIES` | Set to `1` behind HTTPS (enables Secure cookies + HSTS) | — |
| `AJCBT_LIMIT_REG` | Registrations per IP per hour | `10` |

Without `AI_API_KEY` every AI feature falls back to a deterministic, source-grounded engine — the platform never breaks, it just tells the user AI is offline.

Without an email provider, registration returns a one-time verification link at registration time, and password resets create a request that an administrator hands over (visible in admin notifications) — reset links expire after 1 hour and are never exposed to unauthenticated callers.

## Data protection

- Users see only their own courses/materials/results/conversations; every query is ownership-scoped and tested (`test/api.test.mjs`).
- Active exams never include correct answers in any API response; marking happens only server-side in a transaction.
- Uploaded files are stored under per-user folders and served only via HMAC-signed, 10-minute links to the owner.
- Account deletion erases the user and all personal data (FK cascade).

## Tests

```bash
npm test   # 39 tests: auth, security isolation, documents, exam engine, AI paths, admin, rate limits
```

`test/api.test.mjs` covers the full platform against a live server; `test/ai.test.mjs` runs the AI path against a mock OpenAI-compatible provider (generation, answer validation, tutor, flashcards, insights, usage logging).

## Backups

`POST /api/admin/backup` (superadmin) creates a `VACUUM INTO` snapshot in `data/backups/`; the server also takes a daily automatic backup (14 retained). Copy `data/` (or the snapshots) to persistent storage in production.
