import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  hashPassword,
  verifyPassword,
  createSessionTokenWithSecret,
  verifySessionTokenWithSecret,
  isLoginLocked,
  recordLoginFailure,
  clearLoginFailures,
} from "@/lib/auth-core";

describe("password hashing", () => {
  it("round-trips a password", () => {
    const stored = hashPassword("correct-horse-battery");
    expect(stored).toMatch(/^[0-9a-f]+:[0-9a-f]+$/);
    expect(verifyPassword("correct-horse-battery", stored)).toBe(true);
    expect(verifyPassword("wrong-password", stored)).toBe(false);
  });

  it("produces a unique salt per hash", () => {
    expect(hashPassword("same")).not.toBe(hashPassword("same"));
  });

  it("rejects malformed stored hashes", () => {
    expect(verifyPassword("x", "garbage")).toBe(false);
    expect(verifyPassword("x", "")).toBe(false);
  });
});

describe("session tokens", () => {
  const secret = "a".repeat(64);

  it("signs and verifies", () => {
    const token = createSessionTokenWithSecret("admin", secret);
    expect(verifySessionTokenWithSecret(token, secret)).toBe("admin");
  });

  it("rejects tampered payloads", () => {
    const token = createSessionTokenWithSecret("admin", secret);
    const tampered = token.replace(/^([^.]*)\./, (m, p) => `${Buffer.from("hacker").toString("base64url")}.`);
    expect(verifySessionTokenWithSecret(tampered, secret)).toBeNull();
  });

  it("rejects wrong secrets", () => {
    const token = createSessionTokenWithSecret("admin", secret);
    expect(verifySessionTokenWithSecret(token, "b".repeat(64))).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createSessionTokenWithSecret("admin", secret, Date.now() - 8 * 86400000);
    expect(verifySessionTokenWithSecret(token, secret)).toBeNull();
  });

  it("rejects garbage", () => {
    expect(verifySessionTokenWithSecret(null, secret)).toBeNull();
    expect(verifySessionTokenWithSecret("", secret)).toBeNull();
    expect(verifySessionTokenWithSecret("no-signature", secret)).toBeNull();
    expect(verifySessionTokenWithSecret("abc.def.ghi", secret)).toBeNull();
  });
});

describe("login rate limiting", () => {
  it("locks after 5 consecutive failures and unlocks on success clearing", () => {
    const key = `test-${Date.now()}`;
    expect(isLoginLocked(key)).toBe(0);
    for (let i = 0; i < 5; i++) recordLoginFailure(key);
    const lockedFor = isLoginLocked(key);
    expect(lockedFor).toBeGreaterThan(0);
    clearLoginFailures(key);
    expect(isLoginLocked(key)).toBe(0);
  });

  it("does not lock before 5 failures", () => {
    const key = `test-b-${Date.now()}`;
    recordLoginFailure(key);
    recordLoginFailure(key);
    recordLoginFailure(key);
    recordLoginFailure(key);
    expect(isLoginLocked(key)).toBe(0);
  });
});

describe("store (JSON persistence)", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "ajtools-store-"));
    process.env.DATA_DIR = dataDir;
  });

  afterEach(() => {
    delete process.env.DATA_DIR;
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("writes and reads JSON atomically", async () => {
    const { writeJson, readJson } = await import("@/lib/store");
    await writeJson("test.json", { hello: "world", n: 42 });
    const value = await readJson<{ hello: string; n: number }>("test.json", { hello: "", n: 0 });
    expect(value.hello).toBe("world");
    expect(value.n).toBe(42);
  });

  it("returns the fallback for missing files", async () => {
    const { readJson } = await import("@/lib/store");
    const value = await readJson<{ a: number }>("missing.json", { a: 1 });
    expect(value.a).toBe(1);
  });
});
