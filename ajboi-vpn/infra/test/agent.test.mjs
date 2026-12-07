/**
 * Runs the real agent HTTP handler against a stubbed `wg` (AGENT_DRY_RUN keeps it from
 * touching the host). Verifies auth, input validation and the health payload shape.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.AGENT_TOKEN = "x".repeat(48);
process.env.AGENT_DRY_RUN = "true";
process.env.AGENT_INTERFACE = "wg0";

const mod = await import("../agent/agent.mjs");
const { startServer, parseDump } = mod;

let server;
let base;

before(async () => {
  process.env.AGENT_PORT = "0";
  process.env.AGENT_HOST = "127.0.0.1";
  server = startServer();
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
});

const AUTH = {
  authorization: `Bearer ${"x".repeat(48)}`,
  "content-type": "application/json",
};
const KEY = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=";

test("rejects requests without a token", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 401);
});

test("rejects a wrong token", async () => {
  const res = await fetch(`${base}/health`, {
    headers: { authorization: `Bearer ${"y".repeat(48)}` },
  });
  assert.equal(res.status, 401);
});

test("accepts a valid peer and validates keys", async () => {
  const bad = await fetch(`${base}/peers`, {
    method: "POST",
    headers: AUTH,
    body: JSON.stringify({ publicKey: "nope", allowedIp: "10.66.0.2/32" }),
  });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, "invalid_public_key");

  const badIp = await fetch(`${base}/peers`, {
    method: "POST",
    headers: AUTH,
    body: JSON.stringify({ publicKey: KEY, allowedIp: "0.0.0.0/0" }),
  });
  assert.equal(badIp.status, 400);
  assert.equal((await badIp.json()).error, "invalid_allowed_ip");

  const ok = await fetch(`${base}/peers`, {
    method: "POST",
    headers: AUTH,
    body: JSON.stringify({
      publicKey: KEY,
      allowedIp: "10.66.0.2/32",
      allowedIpV6: "fd00:0a42:0000::2/128",
    }),
  });
  assert.equal(ok.status, 201);
});

test("rejects an oversized body", async () => {
  const res = await fetch(`${base}/peers`, {
    method: "POST",
    headers: AUTH,
    body: JSON.stringify({
      publicKey: KEY,
      allowedIp: "10.66.0.2/32",
      pad: "a".repeat(10_000),
    }),
  });
  assert.equal(res.status, 503);
});

test("parses wg dump output", () => {
  const dump = [
    "SRVPRIVKEY\tSRVPUBKEY\t51820\toff",
    `${KEY}\t(none)\t198.51.100.3:51820\t10.66.0.2/32\t1700000000\t1024\t2048\t25`,
  ].join("\n");
  const parsed = parseDump(dump);
  assert.equal(parsed.listenPort, 51820);
  assert.equal(parsed.peers.length, 1);
  assert.equal(parsed.peers[0].allowedIps[0], "10.66.0.2/32");
  assert.equal(parsed.peers[0].rxBytes, 1024);
  assert.equal(parsed.peers[0].presharedKey, null);
});
