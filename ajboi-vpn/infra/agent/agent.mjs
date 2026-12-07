#!/usr/bin/env node
/**
 * AJBOI WireGuard exit-node agent.
 *
 * Runs on the exit server next to a real WireGuard interface (kernel `wg` or userspace
 * `boringtun`). It is the only component on the server that can add/remove peers, and it is
 * reachable only with a bearer token issued by the control plane at registration time.
 *
 * Endpoints (all JSON, all token-authenticated):
 *   GET    /health            -> { up, peerCount, rxBytes, txBytes }
 *   POST   /peers             -> add a peer { publicKey, presharedKey, allowedIp, allowedIpV6 }
 *   DELETE /peers/:publicKey  -> remove a peer
 *
 * Hardening expectations (enforced by infra/scripts/install-agent.sh):
 *   - listens on a private interface / behind a firewall rule restricted to the control plane
 *   - TLS terminated by Caddy with a real certificate
 *   - runs as a dedicated unprivileged user with a single sudoers rule granting `wg` only
 *
 * The agent never stores client private keys (it never receives them), never logs peer
 * traffic, and never exposes the server's private key.
 */
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import { execFile, spawn } from "node:child_process";
import { timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const exec = promisify(execFile);

const config = {
  port: Number(process.env.AGENT_PORT ?? 8788),
  host: process.env.AGENT_HOST ?? "127.0.0.1",
  interface: process.env.AGENT_INTERFACE ?? "wg0",
  token: process.env.AGENT_TOKEN ?? "",
  tlsCert: process.env.AGENT_TLS_CERT ?? "",
  tlsKey: process.env.AGENT_TLS_KEY ?? "",
  dryRun: process.env.AGENT_DRY_RUN === "true",
};

if (!config.token || config.token.length < 32) {
  console.error(
    "AGENT_TOKEN must be set to a random string of at least 32 characters",
  );
  process.exit(1);
}
if (!/^[a-z0-9_]{1,15}$/.test(config.interface)) {
  console.error("AGENT_INTERFACE must be a valid interface name");
  process.exit(1);
}

const tokenHash = createHash("sha256").update(config.token).digest();

function authorised(header) {
  if (typeof header !== "string") return false;
  const [scheme, value] = header.split(" ");
  if (scheme !== "Bearer" || !value) return false;
  const presented = createHash("sha256").update(value).digest();
  return (
    presented.length === tokenHash.length &&
    timingSafeEqual(presented, tokenHash)
  );
}

async function wg(args) {
  if (config.dryRun) return { stdout: "", stderr: "" };
  try {
    return await exec("sudo", ["-n", "/usr/bin/wg", ...args], {
      timeout: 8000,
    });
  } catch (err) {
    const stderr = String(err.stderr ?? err.message);
    throw new Error(`wg ${args[0]} failed: ${stderr.slice(0, 300)}`);
  }
}

/** Parse `wg show <if> dump` into the peer table. */
export function parseDump(dump) {
  const lines = dump.trim().split("\n").filter(Boolean);
  if (lines.length === 0) return { peers: [] };
  const [, , listenPort] = lines[0].split("\t");
  const peers = lines.slice(1).map((line) => {
    const f = line.split("\t");
    return {
      publicKey: f[0],
      presharedKey: f[1] !== "(none)" ? f[1] : null,
      endpoint: f[2] !== "(none)" ? f[2] : null,
      allowedIps: f[3] ? f[3].split(",").map((s) => s.trim()) : [],
      latestHandshake: Number(f[4] ?? 0),
      rxBytes: Number(f[5] ?? 0),
      txBytes: Number(f[6] ?? 0),
      persistentKeepalive: f[7] && f[7] !== "off" ? Number(f[7]) : null,
    };
  });
  return { listenPort: Number(listenPort), peers };
}

async function listPeers() {
  const { stdout } = await wg(["show", config.interface, "dump"]);
  return parseDump(stdout);
}

async function addPeer({ publicKey, presharedKey, allowedIp, allowedIpV6 }) {
  const args = [
    "set",
    config.interface,
    "peer",
    publicKey,
    "allowed-ips",
    allowedIp,
  ];
  if (allowedIpV6) args.push(allowedIpV6);
  args.push("persistent-keepalive", "25");

  if (!presharedKey) {
    await wg(args);
    return;
  }

  // A preshared key is fed to wg on stdin so it never appears in argv (ps) or on disk.
  if (config.dryRun) return;
  args.push("preshared-key", "/dev/stdin");
  await new Promise((resolve, reject) => {
    const child = spawn("sudo", ["-n", "/usr/bin/wg", ...args], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(stderr.slice(0, 300))),
    );
    child.stdin.end(`${presharedKey}\n`);
  });
}

async function removePeer(publicKey) {
  await wg(["set", config.interface, "peer", publicKey, "remove"]);
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(payload);
}

async function readJson(req, limit = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("body too large");
    chunks.push(chunk);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const KEY_RE = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/;
const CIDR_RE = /^\d{1,3}(\.\d{1,3}){3}\/32$/;

export function createHandler() {
  return async function handler(req, res) {
    if (!authorised(req.headers.authorization))
      return json(res, 401, { error: "unauthorized" });

    try {
      if (req.method === "GET" && req.url === "/health") {
        const table = await listPeers();
        const rxBytes = table.peers.reduce((a, p) => a + p.rxBytes, 0);
        const txBytes = table.peers.reduce((a, p) => a + p.txBytes, 0);
        const fresh = table.peers.filter(
          (p) => Date.now() / 1000 - p.latestHandshake < 180,
        ).length;
        return json(res, 200, {
          up: true,
          interface: config.interface,
          peerCount: table.peers.length,
          liveHandshakes: fresh,
          rxBytes,
          txBytes,
          selfCheck: "wg dump parsed",
        });
      }

      if (req.method === "POST" && req.url === "/peers") {
        const body = await readJson(req);
        const { publicKey, presharedKey, allowedIp, allowedIpV6 } = body;
        if (!KEY_RE.test(String(publicKey)))
          return json(res, 400, { error: "invalid_public_key" });
        if (presharedKey && !KEY_RE.test(String(presharedKey)))
          return json(res, 400, { error: "invalid_preshared_key" });
        if (!CIDR_RE.test(String(allowedIp)))
          return json(res, 400, { error: "invalid_allowed_ip" });
        if (
          allowedIpV6 &&
          !/^[0-9a-f:]{2,45}\/128$/i.test(String(allowedIpV6))
        ) {
          return json(res, 400, { error: "invalid_allowed_ipv6" });
        }
        await addPeer({
          publicKey,
          presharedKey: presharedKey ?? null,
          allowedIp,
          allowedIpV6: allowedIpV6 ?? null,
        });
        return json(res, 201, { ok: true });
      }

      if (req.method === "DELETE" && req.url?.startsWith("/peers/")) {
        const key = decodeURIComponent(req.url.slice("/peers/".length));
        if (!KEY_RE.test(key))
          return json(res, 400, { error: "invalid_public_key" });
        await removePeer(key);
        return json(res, 200, { removed: true });
      }

      return json(res, 404, { error: "not_found" });
    } catch (err) {
      // Never echo peer keys into the log.
      console.error(
        "[agent]",
        req.method,
        req.url,
        String(err.message).slice(0, 200),
      );
      return json(res, 503, { error: "agent_error" });
    }
  };
}

const handler = createHandler();

export function startServer() {
  const server =
    config.tlsCert && config.tlsKey
      ? https.createServer(
          {
            cert: fs.readFileSync(config.tlsCert),
            key: fs.readFileSync(config.tlsKey),
          },
          handler,
        )
      : http.createServer(handler);
  server.listen(config.port, config.host, () => {
    console.log(
      `[agent] listening on ${config.host}:${config.port} iface=${config.interface} tls=${Boolean(config.tlsCert)}`,
    );
  });
  return server;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}
