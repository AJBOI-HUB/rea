// Seed the platform: bootstrap admin + public course catalogue.
// Usage: node scripts/seed.mjs [adminEmail] [adminPassword]
// Safe to re-run (idempotent). Never overwrites an existing admin.
import { db } from '../src/db.js';
import { hashPassword, randomToken } from '../src/util.js';
import { uuid, now } from '../src/util.js';

const email = (process.argv[2] || process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const password = process.argv[3] || process.env.ADMIN_PASSWORD || '';

if (!email || !password) {
  console.error('Usage: node scripts/seed.mjs <admin-email> <admin-password>');
  console.error('Or set ADMIN_EMAIL and ADMIN_PASSWORD environment variables.');
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('Invalid email.'); process.exit(1); }
if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
  console.error('Password must be 8+ characters with letters and numbers.');
  process.exit(1);
}

const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email);
if (existing) {
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run('superadmin', existing.id);
  console.log(`Existing user ${email} promoted to superadmin.`);
} else {
  const id = uuid();
  db.prepare('INSERT INTO users (id, email, password_hash, role, email_verified, ai_credits, created_at) VALUES (?, ?, ?, ?, 1, 500, ?)')
    .run(id, email, hashPassword(password), 'superadmin', now());
  db.prepare('INSERT INTO user_profiles (user_id, full_name, updated_at) VALUES (?, ?, ?)').run(id, 'Platform Administrator', now());
  console.log(`Superadmin created: ${email}`);
}

// Public catalogue courses (visible to all students; no questions — banks are added per deployment)
const CATALOG = [
  ['CIT 102', 'Introduction to Digital Computer Concepts', 'Science', 'Computer Science', '100', '1st'],
  ['CIT 202', 'Structured Programming', 'Science', 'Computer Science', '200', '1st'],
  ['CIT 305', 'Data Structures and Algorithms', 'Science', 'Computer Science', '300', '2nd'],
  ['CIT 307', 'Introduction to Database Management Systems', 'Science', 'Computer Science', '300', '2nd'],
  ['CIT 381', 'Computer Networks', 'Science', 'Computer Science', '300', '1st'],
  ['CSS 111', 'Introduction to Sociology', 'Social Sciences', 'Sociology', '100', '1st'],
  ['ECO 121', 'Principles of Economics I', 'Social Sciences', 'Economics', '100', '1st'],
  ['EDU 112', 'Philosophy of Education', 'Education', 'Education Foundations', '100', '1st'],
  ['MTH 101', 'General Mathematics I', 'Science', 'Mathematics', '100', '1st'],
  ['PHY 101', 'General Physics I', 'Science', 'Physics', '100', '1st'],
  ['BUS 105', 'Introduction to Business', 'Management Sciences', 'Business Administration', '100', '1st'],
  ['LAW 111', 'Nigerian Legal System', 'Law', 'Law', '100', '1st'],
];
let added = 0;
for (const [code, title, faculty, dept, level, semester] of CATALOG) {
  const exists = db.prepare("SELECT id FROM courses WHERE code = ? AND owner_id IS NULL").get(code);
  if (exists) continue;
  db.prepare(`INSERT INTO courses (id, owner_id, code, title, description, faculty, department, level, semester, visibility, created_at)
    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 'public', ?)`)
    .run(uuid(), code, title, `${title} — NOUN ${level}-level course outline placeholder. Add materials and banks via the admin dashboard.`, faculty, dept, level, semester, now());
  added++;
}
console.log(`Catalogue ensured (${added} new, ${CATALOG.length - added} existing).`);
console.log('Done. Sign in at /login with the admin credentials, then open /admin.');
