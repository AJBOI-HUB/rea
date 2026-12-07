/**
 * Create an admin account (bootstrap or additional operator).
 *
 *   AJBOI_BOOTSTRAP_EMAIL=you@example.com \
 *   AJBOI_BOOTSTRAP_PASSWORD='a long random password' \
 *   node --experimental-strip-types scripts/create-admin.ts
 *
 * Never hardcode credentials, never ship them in the app. For the first production admin,
 * generate a password with `openssl rand -base64 24` and store it in a password manager.
 */
import { openDatabase } from "../src/db.ts";
import { createAdmin } from "../src/services/auth.ts";
import { loadConfig } from "../src/config.ts";

const config = loadConfig();
const email = process.env.AJBOI_BOOTSTRAP_EMAIL;
const password = process.env.AJBOI_BOOTSTRAP_PASSWORD;
const role = (process.env.AJBOI_BOOTSTRAP_ROLE ?? "owner") as
  | "owner"
  | "operator"
  | "readonly";

if (!email || !password) {
  console.error(
    "AJBOI_BOOTSTRAP_EMAIL and AJBOI_BOOTSTRAP_PASSWORD are required",
  );
  process.exit(1);
}

const db = openDatabase(config.databasePath);
try {
  const admin = await createAdmin(db, { email, password, role }, "cli");
  console.log(
    `created admin ${admin.email} (${admin.role}) in ${config.databasePath}`,
  );
} catch (err) {
  console.error("failed:", (err as Error).message);
  process.exitCode = 1;
} finally {
  db.close();
}
