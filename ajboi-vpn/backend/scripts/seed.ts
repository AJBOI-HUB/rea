/**
 * Local development seed: one admin (password printed once) and no fake servers.
 *
 * Deliberately does NOT invent exit servers — a server row is only created by an operator
 * registering a real one (dashboard or scripts/dev-server.sh).
 */
import { openDatabase } from "../src/db.ts";
import { createAdmin } from "../src/services/auth.ts";
import { generateAdminPassword } from "../src/crypto.ts";
import { loadConfig } from "../src/config.ts";
import fs from "node:fs";
import path from "node:path";

const config = loadConfig();
if (config.databasePath !== ":memory:")
  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
const db = openDatabase(config.databasePath);

const email = process.env.AJBOI_SEED_EMAIL ?? "admin@localhost";
const password = process.env.AJBOI_SEED_PASSWORD ?? generateAdminPassword();

try {
  const admin = await createAdmin(
    db,
    { email, password, role: "owner" },
    "seed",
  );
  console.log(`seeded admin: ${admin.email}`);
  console.log(`password (shown once): ${password}`);
} catch (err) {
  console.log(`admin not created: ${(err as Error).message}`);
}
console.log(`database: ${config.databasePath}`);
console.log("Next: start the API, open /admin/, register a real exit server.");
db.close();
