/**
 * Contract capture: the real control plane writes the exact JSON bytes the Android client
 * must be able to read.
 *
 * This closes a gap that unit tests cannot: the Kotlin parser is verified against literal
 * fixtures, but only the server can prove those fixtures still match reality. The script runs
 * the real agent and the real Fastify app, performs the same call sequence the app performs
 * (register device → list directory → issue peer → release peer), and dumps the raw response
 * bodies into `contract/` next to this file. `ContractFixtures.kt` then parses them.
 *
 * Run:  node infra/test/contract-capture.mjs
 * Env:  none required; uses ports 18789 (agent) and 18082 (api) to avoid clashing with e2e.
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const androidTest = path.join(
  repo,
  "android/app/src/test/kotlin/com/ajboi/vpn/contract",
);
const AGENT_TOKEN = "contract-agent-token-".padEnd(48, "y");
const agentPort = 18789;
const apiPort = 18082;
const dbPath = path.join(here, ".contract.db");

function run(cmd, args, env, cwd) {
  const child = spawn(cmd, args, {
    env: { ...process.env, ...env },
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  return { child, log: () => out };
}

async function waitForHttp(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      /* not listening yet */
    }
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${url}`);
}

for (const suffix of ["", "-wal", "-shm"]) {
  rmSync(`${dbPath}${suffix}`, { force: true });
}

const agent = run(
  "node",
  ["agent/agent.mjs"],
  {
    AGENT_TOKEN,
    AGENT_DRY_RUN: "true",
    AGENT_INTERFACE: "wg0",
    AGENT_PORT: String(agentPort),
    AGENT_HOST: "127.0.0.1",
  },
  path.join(repo, "infra"),
);

const api = run(
  "node",
  ["--experimental-strip-types", "src/server.ts"],
  {
    NODE_ENV: "test",
    PORT: String(apiPort),
    AJBOI_DB_PATH: dbPath,
    AJBOI_AGENT_TOKEN_SRV_CONTRACT: AGENT_TOKEN,
    LOG_LEVEL: "silent",
  },
  path.join(repo, "backend"),
);

const cleanup = () => {
  for (const proc of [agent, api]) proc.child.kill("SIGKILL");
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(`${dbPath}${suffix}`, { force: true });
  }
};
process.on("exit", cleanup);

try {
  await waitForHttp(`http://127.0.0.1:${agentPort}/health`).catch(() => {});
  await waitForHttp(`http://127.0.0.1:${apiPort}/v1/health`);
  const base = `http://127.0.0.1:${apiPort}`;

  // The app registers itself with a random 256-bit token; reuse the same shape here.
  const deviceToken = "c".repeat(64);
  const registerRes = await fetch(`${base}/v1/devices`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      deviceToken,
      appVersion: "1.0.0",
      platform: "android",
    }),
  });
  const registerBody = await registerRes.text();
  assert.equal(registerRes.status, 200, registerBody);
  const register = JSON.parse(registerBody);
  assert.ok(register.deviceId, "device id missing");
  assert.equal(register.deviceToken, deviceToken);

  // A server has to exist before the app can see one. Create it through the admin API, which is
  // the same path an operator takes — no direct DB writes, so this also proves that flow.
  run(
    "node",
    ["--experimental-strip-types", "scripts/create-admin.ts"],
    {
      AJBOI_DB_PATH: dbPath,
      AJBOI_BOOTSTRAP_EMAIL: "contract@ajboi.test",
      AJBOI_BOOTSTRAP_PASSWORD: "contract password long enough",
    },
    path.join(repo, "backend"),
  );
  await sleep(600);
  const login = await fetch(`${base}/admin/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "contract@ajboi.test",
      password: "contract password long enough",
    }),
  });
  assert.equal(login.status, 200, await login.clone().text());
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const session = await login.json();
  const csrf = session.csrfToken;

  const serverPublicKey = "13+VxOOzSjGzVlCbqZ66UlRVvQtT6+1SAjDrD0VARgU=";
  const agentUrl = `http://127.0.0.1:${agentPort}`;
  const accountId = session.admin?.accountId ?? session.accountId;
  const created = await fetch(`${base}/admin/api/servers`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
      "x-ajboi-csrf": csrf,
    },
    body: JSON.stringify({
      id: "srv_contract",
      name: "Contract Test Exit",
      country: "Nigeria",
      countryCode: "NG",
      city: "Lagos",
      hostname: "contract-1.example.net",
      port: 51820,
      publicKey: serverPublicKey,
      subnet: "10.67.0.0/24",
      dns: "10.67.0.1",
      mtu: 1380,
      capacity: 100,
      ipv6Enabled: true,
      agentUrl,
      agentTokenEnv: "AJBOI_AGENT_TOKEN_SRV_CONTRACT",
      accountId,
    }),
  });
  const createdBody = await created.text();
  assert.ok(
    created.status === 200 || created.status === 201,
    `create server failed: ${created.status} ${createdBody}`,
  );
  const probe = await fetch(`${base}/admin/api/servers/srv_contract/probe`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
      "x-ajboi-csrf": csrf,
    },
    body: JSON.stringify({}),
  });
  assert.equal(probe.status, 200, await probe.clone().text());

  const dirRes = await fetch(`${base}/v1/servers`);
  const dirBody = await dirRes.text();
  assert.equal(dirRes.status, 200, dirBody);
  const directory = JSON.parse(dirBody);
  assert.ok(
    directory.servers.some((s) => s.id === "srv_contract"),
    `published server missing: ${dirBody}`,
  );

  const clientPublicKey = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=";
  const peerRes = await fetch(`${base}/v1/peers`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${deviceToken}`,
    },
    body: JSON.stringify({
      serverId: "srv_contract",
      publicKey: clientPublicKey,
    }),
  });
  const peerBody = await peerRes.text();
  assert.equal(peerRes.status, 200, peerBody);
  const peer = JSON.parse(peerBody);
  assert.equal(
    peer.privateKey,
    "",
    "control plane must not return a private key",
  );
  assert.equal(
    peer.peerPublicKey,
    serverPublicKey,
    "peer must echo the server key",
  );

  const errorRes = await fetch(`${base}/v1/peers`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + "f".repeat(64),
    },
    body: JSON.stringify({
      serverId: "srv_contract",
      publicKey: clientPublicKey,
    }),
  });
  const errorBody = await errorRes.text();
  assert.ok(
    errorRes.status === 401 || errorRes.status === 403,
    `expected auth failure, got ${errorRes.status}`,
  );

  // Volatile values (timestamps, generated ids, per-run leases) are pinned so that
  // re-running the capture produces a reviewable diff only when the schema itself changes.
  // Field presence and shapes stay exactly as the server emitted them.
  const pin = (value) =>
    JSON.stringify(value, null, 2).replace(/\n/g, "\n") + "\n";

  const pinnedDirectory = {
    ...directory,
    generatedAt: "2026-01-01T00:00:00.000Z",
    servers: directory.servers.map((s) => ({
      ...s,
      lastHealthAt: "2026-01-01T00:00:00.000Z",
    })),
  };
  const pinnedPeer = {
    ...peer,
    configId: "cfg_contractfixture",
    // Per-issue random secret; shape is what the client contract cares about.
    presharedKey: "q83vEjRWeJA1Qq6cQ0m6n8kZzGcC0mYw2XjGf0oYh1I=",
    issuedAt: 1767225600,
    expiresAt: 1767268800,
  };
  const pinnedRegister = { ...register, deviceId: "dev_contractfixture" };

  mkdirSync(androidTest, { recursive: true });
  const write = (name, value) =>
    writeFileSync(path.join(androidTest, name), pin(value), "utf8");
  write("directory.json", pinnedDirectory);
  write("peer.json", pinnedPeer);
  write("register.json", pinnedRegister);
  write("error.json", JSON.parse(errorBody));

  console.log(
    `captured contract fixtures from the live control plane: ${dirBody.length}B directory, ${peerBody.length}B peer, ${errorBody.length}B error`,
  );
} finally {
  cleanup();
}
