/**
 * Admin API backing the dashboard.
 *
 * Auth: session cookie (HttpOnly/SameSite=Strict) + CSRF header on mutations.
 * All responses are `no-store`; the API never returns password hashes or agent tokens.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { type Db } from "../db.ts";
import {
  AuthError,
  authenticate,
  createAdmin,
  csrfValid,
  destroySession,
  requireRole,
  resolveSession,
  type AuthContext,
} from "../services/auth.ts";
import {
  audit,
  getServer,
  listServers,
  markStaleServersOffline,
  rateLimitServer,
  recordHealth,
  revokeServer,
  setStatus,
  toPublic,
  updateCapacity,
  ValidationError,
} from "../services/servers.ts";
import { listDevices, revokeDevice } from "../services/devices.ts";
import { activePeers, expireLeases, releasePeer } from "../services/peers.ts";
import { AgentClient } from "../services/agent.ts";
import { hit } from "../services/ratelimit.ts";

export const SESSION_COOKIE = "ajboi_admin";
export const CSRF_HEADER = "x-ajboi-csrf";

export interface AdminRoutesOptions {
  db: Db;
  agent: AgentClient;
  secureCookies: boolean;
  sessionHours: number;
}

function readCookie(req: FastifyRequest, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export async function adminRoutes(
  app: FastifyInstance,
  opts: AdminRoutesOptions,
): Promise<void> {
  const { db, agent, secureCookies } = opts;

  const ctxOf = (req: FastifyRequest): AuthContext | null =>
    resolveSession(db, readCookie(req, SESSION_COOKIE));

  const guard = (
    req: FastifyRequest,
    reply: FastifyReply,
    minimum: "readonly" | "operator" | "owner",
  ): AuthContext | null => {
    const ctx = ctxOf(req);
    try {
      requireRole(ctx, minimum);
    } catch (err) {
      const status = (err as AuthError).status;
      reply
        .code(status)
        .send({ error: status === 401 ? "unauthenticated" : "forbidden" });
      return null;
    }
    if (minimum !== "readonly" && req.method !== "GET") {
      const csrf = req.headers[CSRF_HEADER];
      if (!csrfValid(ctx!, Array.isArray(csrf) ? csrf[0] : csrf)) {
        reply.code(403).send({ error: "csrf_invalid" });
        return null;
      }
    }
    return ctx;
  };

  const cookie = (value: string, maxAgeSeconds: number) =>
    [
      `${SESSION_COOKIE}=${encodeURIComponent(value)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Strict",
      secureCookies ? "Secure" : "",
      `Max-Age=${maxAgeSeconds}`,
    ]
      .filter(Boolean)
      .join("; ");

  /* ------------------------------- auth ---------------------------------- */

  app.post("/admin/api/login", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (process.env.AJBOI_DISABLE_ADMIN_LOGIN === "true") {
      return reply.code(503).send({ error: "admin_login_disabled" });
    }
    const limited = hit(db, `login:${req.ip}`, 20, 300);
    if (!limited.allowed) {
      reply.header("retry-after", String(limited.retryAfterSeconds));
      return reply
        .code(429)
        .send({ error: "rate_limited", retryAfter: limited.retryAfterSeconds });
    }
    const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      return reply.code(400).send({ error: "invalid_request" });
    }
    try {
      const { sessionToken, csrfToken, admin } = await authenticate(
        db,
        body.email,
        body.password,
      );
      reply.header(
        "set-cookie",
        cookie(sessionToken, opts.sessionHours * 3600),
      );
      return {
        admin: { id: admin.id, email: admin.email, role: admin.role },
        csrfToken,
      };
    } catch (err) {
      if (err instanceof AuthError)
        return reply.code(err.status).send({ error: "invalid_credentials" });
      throw err;
    }
  });

  app.post("/admin/api/logout", async (req, reply) => {
    const ctx = ctxOf(req);
    if (ctx) destroySession(db, readCookie(req, SESSION_COOKIE));
    reply.header("set-cookie", cookie("", 0));
    return { ok: true };
  });

  app.get("/admin/api/me", async (req, reply) => {
    reply.header("cache-control", "no-store");
    const ctx = ctxOf(req);
    if (!ctx) return reply.code(401).send({ error: "unauthenticated" });
    return { admin: ctx.admin, csrfToken: ctx.session.csrf_token };
  });

  /* ------------------------------ overview -------------------------------- */

  app.get("/admin/api/overview", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!guard(req, reply, "readonly")) return;
    const servers = listServers(db);
    const devices = db
      .prepare("SELECT COUNT(*) AS n FROM devices WHERE revoked_at IS NULL")
      .get() as { n: number };
    const peers = db
      .prepare(
        "SELECT COUNT(*) AS n FROM peers WHERE released_at IS NULL AND revoked_at IS NULL AND expires_at > ?",
      )
      .get(Math.floor(Date.now() / 1000)) as { n: number };
    return {
      servers: servers.length,
      online: servers.filter((s) => s.status === "online").length,
      degraded: servers.filter((s) => s.status === "degraded").length,
      offline: servers.filter((s) => s.status === "offline").length,
      maintenance: servers.filter((s) => s.status === "maintenance").length,
      devices: devices.n,
      activePeers: peers.n,
      rxBytes: servers.reduce((acc, s) => acc + s.rx_bytes, 0),
      txBytes: servers.reduce((acc, s) => acc + s.tx_bytes, 0),
      generatedAt: new Date().toISOString(),
    };
  });

  /* ------------------------------- servers -------------------------------- */

  app.get("/admin/api/servers", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!guard(req, reply, "readonly")) return;
    return {
      servers: listServers(db, true).map((s) => ({
        ...toPublic(s),
        agentUrl: s.agent_url,
        backend: s.backend,
        revokedAt: s.revoked_at,
        rxBytes: s.rx_bytes,
        txBytes: s.tx_bytes,
      })),
    };
  });

  app.get("/admin/api/servers/:id", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!guard(req, reply, "readonly")) return;
    const server = getServer(db, (req.params as { id: string }).id);
    if (!server) return reply.code(404).send({ error: "not_found" });
    return {
      server: {
        ...toPublic(server),
        agentUrl: server.agent_url,
        revokedAt: server.revoked_at,
      },
      peers: activePeers(db, server.id).map((p) => ({
        configId: p.config_id,
        deviceId: p.device_id,
        address: p.assigned_address,
        issuedAt: p.issued_at,
        expiresAt: p.expires_at,
      })),
    };
  });

  app.post("/admin/api/servers", async (req, reply) => {
    if (!guard(req, reply, "operator")) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { registerServer } = await import("../services/servers.ts");
    try {
      const result = registerServer(
        db,
        {
          id:
            typeof body.id === "string" && body.id.trim()
              ? body.id.trim()
              : undefined,
          name: String(body.name ?? ""),
          country: String(body.country ?? ""),
          countryCode: String(body.countryCode ?? ""),
          city: String(body.city ?? ""),
          hostname: String(body.hostname ?? ""),
          port: body.port ? Number(body.port) : undefined,
          publicKey: String(body.publicKey ?? ""),
          subnet: String(body.subnet ?? ""),
          dns: body.dns ? String(body.dns) : undefined,
          mtu: body.mtu ? Number(body.mtu) : undefined,
          capacity: body.capacity ? Number(body.capacity) : undefined,
          agentUrl: String(body.agentUrl ?? ""),
          ipv6Enabled: body.ipv6Enabled === true,
        },
        `admin:${ctxOf(req)!.admin.email}`,
      );
      return reply.code(201).send({
        server: toPublic(result.server),
        // Shown once so the operator can configure the agent. Not retrievable later.
        agentToken: result.agentToken,
      });
    } catch (err) {
      if (err instanceof ValidationError)
        return reply
          .code(400)
          .send({ error: "validation", message: err.message });
      throw err;
    }
  });

  app.post("/admin/api/servers/:id/status", async (req, reply) => {
    if (!guard(req, reply, "operator")) return;
    const { id } = req.params as { id: string };
    const { status } = (req.body ?? {}) as { status?: string };
    if (
      !status ||
      !["online", "degraded", "maintenance", "offline"].includes(status)
    ) {
      return reply.code(400).send({ error: "invalid_status" });
    }
    try {
      setStatus(db, id, status as "online", `admin:${ctxOf(req)!.admin.email}`);
      return { ok: true };
    } catch (err) {
      if (err instanceof ValidationError)
        return reply.code(404).send({ error: "not_found" });
      throw err;
    }
  });

  app.post("/admin/api/servers/:id/capacity", async (req, reply) => {
    if (!guard(req, reply, "operator")) return;
    const { id } = req.params as { id: string };
    const { capacity } = (req.body ?? {}) as { capacity?: unknown };
    try {
      updateCapacity(
        db,
        id,
        Number(capacity),
        `admin:${ctxOf(req)!.admin.email}`,
      );
      return { ok: true };
    } catch (err) {
      if (err instanceof ValidationError)
        return reply
          .code(400)
          .send({ error: "invalid_capacity", message: err.message });
      throw err;
    }
  });

  app.delete("/admin/api/servers/:id", async (req, reply) => {
    if (!guard(req, reply, "owner")) return;
    const { id } = req.params as { id: string };
    try {
      const revoked = revokeServer(db, id, `admin:${ctxOf(req)!.admin.email}`);
      return { ok: true, revokedPeers: revoked };
    } catch (err) {
      if (err instanceof ValidationError)
        return reply.code(404).send({ error: "not_found" });
      throw err;
    }
  });

  app.post("/admin/api/servers/:id/probe", async (req, reply) => {
    if (!guard(req, reply, "readonly")) return;
    const server = getServer(db, (req.params as { id: string }).id);
    if (!server) return reply.code(404).send({ error: "not_found" });
    try {
      const token =
        process.env[
          `AJBOI_AGENT_TOKEN_${server.id.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`
        ];
      if (!token)
        return reply.code(412).send({ error: "agent_credential_missing" });
      const health = await agent.health(server, token);
      recordHealth(db, server.id, {
        peerCount: health.peerCount,
        rxBytes: health.rxBytes,
        txBytes: health.txBytes,
        up: health.up,
      });
      audit(
        db,
        `admin:${ctxOf(req)!.admin.email}`,
        "server.probe",
        server.id,
        health.up ? "up" : "down",
      );
      return { health };
    } catch (err) {
      recordHealth(db, server.id, {
        peerCount: server.peers_active,
        rxBytes: server.rx_bytes,
        txBytes: server.tx_bytes,
        up: false,
      });
      return reply
        .code(502)
        .send({ error: "agent_unreachable", message: (err as Error).message });
    }
  });

  /* -------------------------------- peers --------------------------------- */

  app.delete("/admin/api/peers/:configId", async (req, reply) => {
    if (!guard(req, reply, "operator")) return;
    const { configId } = req.params as { configId: string };
    const ok = releasePeer(db, configId, "admin_revoke");
    audit(db, `admin:${ctxOf(req)!.admin.email}`, "peer.revoke", configId);
    return { released: ok };
  });

  /* ------------------------------- devices -------------------------------- */

  app.get("/admin/api/devices", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!guard(req, reply, "readonly")) return;
    return {
      devices: listDevices(db).map((d) => ({
        id: d.id,
        platform: d.platform,
        appVersion: d.app_version,
        createdAt: d.created_at,
        lastSeenAt: d.last_seen_at,
        revokedAt: d.revoked_at,
      })),
    };
  });

  app.delete("/admin/api/devices/:id", async (req, reply) => {
    if (!guard(req, reply, "owner")) return;
    const { id } = req.params as { id: string };
    const revoked = revokeDevice(db, id, `admin:${ctxOf(req)!.admin.email}`);
    return { ok: true, revokedPeers: revoked };
  });

  /* -------------------------------- audit --------------------------------- */

  app.get("/admin/api/audit", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!guard(req, reply, "readonly")) return;
    const rows = db
      .prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 300")
      .all();
    return { entries: rows };
  });

  /* ------------------------------ maintenance ----------------------------- */

  app.post("/admin/api/maintenance/sweep", async (req, reply) => {
    if (!guard(req, reply, "operator")) return;
    const expired = expireLeases(db);
    const stale = markStaleServersOffline(db);
    return { expiredLeases: expired, serversMarkedOffline: stale };
  });

  app.get("/admin/api/health", async (_req, reply) => {
    reply.header("cache-control", "no-store");
    return { status: "ok", rateLimiter: "sqlite-fixed-window" };
  });

  app.post("/admin/api/admins", async (req, reply) => {
    if (!guard(req, reply, "owner")) return;
    const body = (req.body ?? {}) as {
      email?: unknown;
      password?: unknown;
      role?: unknown;
    };
    try {
      const admin = await createAdmin(
        db,
        {
          email: String(body.email ?? ""),
          password: String(body.password ?? ""),
          role: (body.role as "operator") ?? "operator",
        },
        `admin:${ctxOf(req)!.admin.email}`,
      );
      return reply.code(201).send({
        admin: { id: admin.id, email: admin.email, role: admin.role },
      });
    } catch (err) {
      if (err instanceof AuthError)
        return reply
          .code(err.status)
          .send({ error: "invalid_request", message: err.message });
      throw err;
    }
  });
}
