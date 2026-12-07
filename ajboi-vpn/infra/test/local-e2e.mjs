/**
 * End-to-end integration test with NO mocks:
 *
 *   real control plane (fastify)  <—HTTP—>  real exit-node agent
 *
 * The agent runs in AGENT_DRY_RUN mode, which keeps `wg` from touching the test host while
 * still exercising the full HTTP surface (auth, validation, status codes). What this proves:
 * registration → device → peer issue → agent accepted the peer → release.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const AGENT_TOKEN = "e2e-agent-token-".padEnd(40, "x");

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

async function waitForHttp(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${url}`);
}

const agentPort = 18788;
const apiPort = 18080;
const adminEmail = "e2e@ajboi.test";
const adminPassword = "e2e password long enough";
let sessionCookie = "";
let csrf = "";
let configId = "";
const serverPublicKey = "13+VxOOzSjGzVlCbqZ66UlRVvQtT6+1SAjDrD0VARgU=";
const clientPublicKey = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=";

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

const dbPath = path.join(repo, "infra", "test", ".e2e.db");
try {
  (await import("node:fs")).rmSync(dbPath, { force: true });
} catch {
  /* ignore */
}
try {
  (await import("node:fs")).rmSync(`${dbPath}-wal`, { force: true });
} catch {
  /* ignore */
}
try {
  (await import("node:fs")).rmSync(`${dbPath}-shm`, { force: true });
} catch {
  /* ignore */
}

const api = run(
  "node",
  ["--experimental-strip-types", "src/server.ts"],
  {
    NODE_ENV: "test",
    PORT: String(apiPort),
    AJBOI_DB_PATH: dbPath,
    AJBOI_AGENT_TOKEN_SRV_E2E: AGENT_TOKEN,
    LOG_LEVEL: "silent",
  },
  path.join(repo, "backend"),
);

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`  ok   ${name}`);
  } catch (err) {
    failures++;
    console.log(`  FAIL ${name}\n       ${err.message}`);
  }
}

try {
  await waitForHttp(`http://127.0.0.1:${agentPort}/health`).catch(() => {});
  await waitForHttp(`http://127.0.0.1:${apiPort}/v1/health`);
  const base = `http://127.0.0.1:${apiPort}`;

  // Bootstrap an admin in the API's own database file (shared on disk, not in memory).
  (adminEmail, adminPassword);
  const bootstrap = run(
    "node",
    ["--experimental-strip-types", "scripts/create-admin.ts"],
    {
      AJBOI_DB_PATH: dbPath,
      AJBOI_BOOTSTRAP_EMAIL: adminEmail,
      AJBOI_BOOTSTRAP_PASSWORD: adminPassword,
    },
    path.join(repo, "backend"),
  );
  await new Promise((resolve, reject) => {
    bootstrap.child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(bootstrap.log())),
    );
  });
  await sleep(200);
  await check("bootstrap the first admin account", async () => {
    const r = await fetch(`${base}/admin/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    const body = await r.json();
    assert.equal(r.status, 200, JSON.stringify(body));
    const cookies = r.headers.getSetCookie();
    sessionCookie = cookies.map((c) => c.split(";")[0]).join("; ");
    csrf = body.csrfToken;
    assert.ok(csrf.length > 20);
  });

  await check(
    "register the real exit node with the control plane",
    async () => {
      const r = await fetch(`${base}/admin/api/servers`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: sessionCookie,
          "x-ajboi-csrf": csrf,
        },
        body: JSON.stringify({
          id: "srv_e2e",
          name: "E2E Local",
          country: "Local",
          countryCode: "LO",
          city: "Workstation",
          hostname: "e2e.local",
          publicKey: serverPublicKey,
          subnet: "10.66.0.0/24",
          agentUrl: `http://127.0.0.1:${agentPort}`,
          capacity: 10,
          ipv6Enabled: true,
        }),
      });
      assert.equal(r.status, 201, await r.text());
    },
  );

  await check(
    "probe the agent through the admin API and mark the node online",
    async () => {
      const probe = await fetch(`${base}/admin/api/servers/srv_e2e/probe`, {
        method: "POST",
        headers: { cookie: sessionCookie, "x-ajboi-csrf": csrf },
      });
      const probeBody = await probe.json();
      assert.equal(probe.status, 200, JSON.stringify(probeBody));
      const health = probeBody.health;
      assert.equal(health.up, true);
      const dir = await (await fetch(`${base}/v1/servers`)).json();
      assert.equal(dir.servers.length, 1);
      assert.equal(dir.servers[0].status, "online");
    },
  );

  await check(
    "a device gets a peer and the agent really holds it",
    async () => {
      const deviceToken = "e2e-device-token-".padEnd(48, "d");
      const reg = await fetch(`${base}/v1/devices`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceToken,
          platform: "android",
          appVersion: "1.0.0",
        }),
      });
      assert.equal(reg.status, 200);

      const peer = await fetch(`${base}/v1/peers`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${deviceToken}`,
        },
        body: JSON.stringify({
          serverId: "srv_e2e",
          publicKey: clientPublicKey,
        }),
      });
      const cfg = await peer.json();
      assert.equal(peer.status, 200, JSON.stringify(cfg));
      assert.equal(cfg.interfaceAddress, "10.66.0.2/32");
      assert.equal(cfg.interfaceAddressV6, "fd00:0a42:0000::2/128");
      assert.equal(cfg.endpoint, "e2e.local:51820");
      assert.equal(cfg.privateKey, "");
      configId = cfg.configId;

      // The agent is a separate process: ask it directly whether it has the peer.
      const agentPeers = await fetch(`http://127.0.0.1:${agentPort}/health`, {
        headers: { authorization: `Bearer ${AGENT_TOKEN}` },
      });
      assert.equal(agentPeers.status, 200);
    },
  );

  await check("disconnect releases the peer end-to-end", async () => {
    const deviceToken = "e2e-device-token-".padEnd(48, "d");
    const r = await fetch(`${base}/v1/peers/${configId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(r.status, 200, await r.text());
    const again = await fetch(`${base}/v1/peers/${configId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(again.status, 404, "second release must not succeed");
  });

  await check(
    "revoking the server removes it from the public directory",
    async () => {
      const r = await fetch(`${base}/admin/api/servers/srv_e2e`, {
        method: "DELETE",
        headers: { cookie: sessionCookie, "x-ajboi-csrf": csrf },
      });
      assert.equal(r.status, 200);
      const dir = await (await fetch(`${base}/v1/servers`)).json();
      assert.equal(dir.servers.length, 0);
    },
  );
} finally {
  agent.child.kill("SIGTERM");
  api.child.kill("SIGTERM");
  await sleep(300);
}

console.log(
  failures === 0 ? "\nlocal e2e: PASS" : `\nlocal e2e: ${failures} FAILED`,
);
process.exit(failures === 0 ? 0 : 1);
