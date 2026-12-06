#!/usr/bin/env node
/**
 * CLI helper: create the administrator account without visiting /admin/setup.
 *
 *   npm run admin:create -- <username> <password>
 *
 * Writes data/auth.json (username + scrypt hash + session secret) using the
 * same format the app expects. Passwords are never stored in plain text.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const [, , usernameArg, passwordArg] = process.argv;

if (!usernameArg || !passwordArg) {
  console.error("Usage: npm run admin:create -- <username> <password>");
  process.exit(1);
}

if (passwordArg.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const dataDir = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : join(process.cwd(), "data");
const authFile = join(dataDir, "auth.json");

mkdirSync(dataDir, { recursive: true });

let auth = {};
try {
  auth = JSON.parse(readFileSync(authFile, "utf8"));
} catch {
  // fresh install
}

if (auth.admin) {
  console.error("An administrator account already exists in", authFile);
  process.exit(1);
}

const salt = randomBytes(16).toString("hex");
const hash = scryptSync(passwordArg, salt, 64).toString("hex");

auth.admin = {
  username: usernameArg,
  passwordHash: `${salt}:${hash}`,
  createdAt: new Date().toISOString(),
};

if (!auth.secret) {
  auth.secret = randomBytes(32).toString("hex");
}

writeFileSync(authFile, JSON.stringify(auth, null, 2) + "\n", { mode: 0o600 });
console.log(`✔ Administrator "${usernameArg}" created.`);
console.log(`  Credentials file: ${authFile}`);
console.log("  Sign in at /admin/login");
