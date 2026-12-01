// AJ NOUN CBT INTELLIGENCE — SQLite persistence layer (node:sqlite, WAL mode)
// Normalized schema with UUID primary keys, FK constraints and indexes.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uuid, now } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.AJCBT_DATA_DIR || path.join(__dirname, '..', 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'ajcbt.sqlite'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

const MIGRATIONS = [
  {
    id: '001_initial',
    sql: `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','moderator','admin','superadmin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  verify_token TEXT,
  reset_token TEXT,
  reset_expires TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','premium')),
  plan_expires TEXT,
  ai_credits INTEGER NOT NULL DEFAULT 60,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE TABLE user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  matric_no TEXT DEFAULT '',
  faculty TEXT DEFAULT '',
  department TEXT DEFAULT '',
  programme TEXT DEFAULT '',
  level TEXT DEFAULT '',
  study_centre TEXT DEFAULT '',
  avatar_mime TEXT,
  avatar_updated_at TEXT,
  target_score INTEGER DEFAULT 70,
  daily_target_min INTEGER DEFAULT 45,
  text_scale TEXT DEFAULT 'normal',
  high_contrast INTEGER DEFAULT 0,
  updated_at TEXT
);
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT, user_agent TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE courses (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,   -- NULL = public catalogue (admin-managed)
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  faculty TEXT DEFAULT '', department TEXT DEFAULT '',
  level TEXT DEFAULT '', semester TEXT DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public','private')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (code, owner_id)
);
CREATE INDEX idx_courses_owner ON courses(owner_id);
CREATE INDEX idx_courses_visibility ON courses(visibility);
CREATE TABLE student_courses (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL,
  PRIMARY KEY (user_id, course_id)
);

CREATE TABLE course_materials (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  kind TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  pages INTEGER,
  char_count INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','failed')),
  status_detail TEXT DEFAULT '',
  error TEXT,
  uploaded_at TEXT NOT NULL,
  processed_at TEXT
);
CREATE INDEX idx_materials_owner ON course_materials(owner_id);
CREATE INDEX idx_materials_course ON course_materials(course_id);

CREATE TABLE document_chunks (
  id TEXT PRIMARY KEY,
  material_id TEXT NOT NULL REFERENCES course_materials(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  page_start INTEGER, page_end INTEGER,
  heading TEXT DEFAULT '',
  content TEXT NOT NULL,
  tokens INTEGER NOT NULL
);
CREATE INDEX idx_chunks_material ON document_chunks(material_id);
CREATE INDEX idx_chunks_owner ON document_chunks(owner_id);

CREATE TABLE topics (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (course_id, name)
);

CREATE TABLE question_banks (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = shared/public
  course_id TEXT REFERENCES courses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ai' CHECK (kind IN ('ai','past','catalog','generated')),
  source_material_id TEXT REFERENCES course_materials(id) ON DELETE SET NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_banks_course ON question_banks(course_id);
CREATE INDEX idx_banks_owner ON question_banks(owner_id);

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  bank_id TEXT REFERENCES question_banks(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = shared
  course_id TEXT REFERENCES courses(id) ON DELETE CASCADE,
  topic TEXT DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('easy','intermediate','difficult','mixed')),
  qtype TEXT NOT NULL DEFAULT 'mcq',
  text TEXT NOT NULL,
  correct_idx INTEGER NOT NULL CHECK (correct_idx BETWEEN 0 AND 3),
  explanation TEXT DEFAULT '',
  source_material_id TEXT REFERENCES course_materials(id) ON DELETE SET NULL,
  source_page INTEGER,
  source_quote TEXT DEFAULT '',
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reported','disabled')),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_questions_bank ON questions(bank_id);
CREATE INDEX idx_questions_course ON questions(course_id);
CREATE INDEX idx_questions_hash ON questions(content_hash);
CREATE TABLE question_options (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL CHECK (idx BETWEEN 0 AND 3),
  text TEXT NOT NULL,
  UNIQUE (question_id, idx)
);
CREATE TABLE question_sources (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  material_id TEXT REFERENCES course_materials(id) ON DELETE SET NULL,
  page_start INTEGER, page_end INTEGER, quote TEXT DEFAULT ''
);

CREATE TABLE exams (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'exam' CHECK (mode IN ('practice','exam')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','submitted','expired')),
  config TEXT NOT NULL DEFAULT '{}',
  question_ids TEXT NOT NULL DEFAULT '[]',
  duration_sec INTEGER NOT NULL,
  shuffle_questions INTEGER DEFAULT 1,
  shuffle_options INTEGER DEFAULT 1,
  started_at TEXT NOT NULL,
  deadline TEXT NOT NULL,
  submitted_at TEXT
);
CREATE INDEX idx_exams_user ON exams(user_id);
CREATE INDEX idx_exams_course ON exams(course_id);

CREATE TABLE exam_answers (
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_idx INTEGER,
  marked INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (exam_id, question_id)
);

CREATE TABLE examination_results (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL UNIQUE REFERENCES exams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  score INTEGER NOT NULL, total INTEGER NOT NULL,
  percent REAL NOT NULL, correct INTEGER NOT NULL, wrong INTEGER NOT NULL, unanswered INTEGER NOT NULL,
  time_spent_sec INTEGER NOT NULL,
  topic_breakdown TEXT NOT NULL DEFAULT '[]',
  auto_submitted INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL
);
CREATE INDEX idx_results_user ON examination_results(user_id);
CREATE INDEX idx_results_course ON examination_results(course_id);

CREATE TABLE flashcard_decks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  material_id TEXT REFERENCES course_materials(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE flashcards (
  id TEXT PRIMARY KEY,
  deck_id TEXT NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  front TEXT NOT NULL, back TEXT NOT NULL,
  topic TEXT DEFAULT '',
  difficulty TEXT DEFAULT 'intermediate',
  flagged INTEGER NOT NULL DEFAULT 0,
  mastered INTEGER NOT NULL DEFAULT 0,
  box INTEGER NOT NULL DEFAULT 0,           -- Leitner box 0..5
  due_at TEXT NOT NULL,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_cards_deck ON flashcards(deck_id);
CREATE INDEX idx_cards_user_due ON flashcards(user_id, due_at);
CREATE TABLE flashcard_reviews (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating TEXT NOT NULL,
  reviewed_at TEXT NOT NULL
);

CREATE TABLE mistake_bank (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
  exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  topic TEXT DEFAULT '',
  question_text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_idx INTEGER NOT NULL,
  explanation TEXT DEFAULT '',
  source_note TEXT DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 1,
  last_wrong_idx INTEGER,
  mastered INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, question_id)
);
CREATE INDEX idx_mistakes_user ON mistake_bank(user_id);

CREATE TABLE study_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  exam_date TEXT,
  daily_target_min INTEGER DEFAULT 45,
  created_at TEXT NOT NULL
);
CREATE TABLE study_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT REFERENCES study_plans(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  topic TEXT DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 30,
  done INTEGER NOT NULL DEFAULT 0,
  scheduled_for TEXT NOT NULL,
  done_at TEXT
);
CREATE INDEX idx_study_sessions_user ON study_sessions(user_id, scheduled_for);

CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT DEFAULT 'New conversation',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  citations TEXT DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_messages_conv ON ai_messages(conversation_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = broadcast
  title TEXT NOT NULL, body TEXT DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE announcements (
  id TEXT PRIMARY KEY,
  admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL, body TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  detail TEXT DEFAULT '',
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_action ON audit_logs(action);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at TEXT NOT NULL
);
CREATE TABLE ai_usage_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  feature TEXT NOT NULL,
  provider TEXT DEFAULT '',
  model TEXT DEFAULT '',
  prompt_tokens INTEGER DEFAULT 0,
  completion_tokens INTEGER DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_ai_usage_feature ON ai_usage_log(feature);
CREATE TABLE platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`,
  },
];

export function migrate() {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);');
  const applied = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (applied.has(m.id)) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)').run(m.id, now());
      db.exec('COMMIT');
      console.log(`[db] applied migration ${m.id}`);
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}
migrate();

// ---------- settings helpers ----------
export function getSetting(key, dflt = null) {
  const row = db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key);
  return row ? row.value : dflt;
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

// ---------- audit ----------
export function audit(userId, action, detail = '', ip = '') {
  db.prepare('INSERT INTO audit_logs (id, user_id, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uuid(), userId || null, action, String(detail).slice(0, 500), ip || '', now());
}

// ---------- notifications ----------
export function notify(userId, title, body = '') {
  db.prepare('INSERT INTO notifications (id, user_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(uuid(), userId, title, body, now());
}

export function backupDatabase(label = 'manual') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(BACKUP_DIR, `ajcbt-${label}-${stamp}.sqlite`);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}
