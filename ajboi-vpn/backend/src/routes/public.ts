/**
 * Public API consumed by the Android app.
 *
 * Auth model:
 *   GET  /v1/servers        unauthenticated (public directory, contains only public keys)
 *   POST /v1/devices        unauthenticated but rate-limited; returns a device id
 *   POST /v1/peers          Bearer <device token>
 *   DELETE /v1/peers/:id    Bearer <device token>
 *
 * The API never returns a private key, a server private key, an agent token or an
 * admin credential.
 */
import type { FastifyInstance } from "fastify";
import { type Db } from "../db.ts";
import {
  listPublicServers,
  getServer,
  rateLimitServer,
} from "../services/servers.ts";
import {
  registerDevice,
  authenticateDevice,
  DeviceError,
} from "../services/devices.ts";
import {
  issuePeer,
  releasePeer,
  getPeer,
  peerRateLimit,
  isWireGuardKey,
  PeerError,
} from "../services/peers.ts";
import { AgentClient } from "../services/agent.ts";
import { hit } from "../services/ratelimit.ts";

export interface PublicRoutesOptions {
  db: Db;
  agent: AgentClient;
  now?: () => number;
}

export async function publicRoutes(
  app: FastifyInstance,
  opts: PublicRoutesOptions,
): Promise<void> {
  const { db, agent } = opts;

  const clientIp = (req: { ip: string }) => req.ip ?? "unknown";

  /** Fails a request with a uniform error envelope. */
  const fail = (reply: any, status: number, error: string, message: string) =>
    reply
      .code(status)
      .header("cache-control", "no-store")
      .send({ error, message });

  app.get("/v1/servers", async (req, reply) => {
    const limited = hit(db, `dir:${clientIp(req)}`, 120, 60);
    if (!limited.allowed) {
      reply.header("retry-after", String(limited.retryAfterSeconds));
      return fail(reply, 429, "rate_limited", "too many requests");
    }
    const servers = listPublicServers(db);
    reply.header("cache-control", "public, max-age=30");
    return { generatedAt: new Date().toISOString(), servers };
  });

  app.get("/v1/health", async (_req, reply) => {
    reply.header("cache-control", "no-store");
    return { status: "ok", time: new Date().toISOString() };
  });

  app.post("/v1/devices", async (req, reply) => {
    const limited = hit(db, `dev:${clientIp(req)}`, 10, 60);
    if (!limited.allowed) {
      reply.header("retry-after", String(limited.retryAfterSeconds));
      return fail(
        reply,
        429,
        "rate_limited",
        "too many registrations from this address",
      );
    }
    const body = (req.body ?? {}) as {
      deviceToken?: unknown;
      deviceId?: unknown;
      appVersion?: unknown;
      platform?: unknown;
    };
    if (typeof body.deviceToken !== "string" || body.deviceToken.length < 32) {
      return fail(
        reply,
        400,
        "invalid_token",
        "deviceToken must be a random string of at least 32 characters",
      );
    }
    try {
      const result = registerDevice(db, {
        token: body.deviceToken,
        platform: typeof body.platform === "string" ? body.platform : "android",
        appVersion: typeof body.appVersion === "string" ? body.appVersion : "",
      });
      reply.header("cache-control", "no-store");
      return { deviceId: result.deviceId, deviceToken: body.deviceToken };
    } catch (err) {
      if (err instanceof DeviceError)
        return fail(reply, err.status, "device_error", err.message);
      throw err;
    }
  });

  app.post("/v1/peers", async (req, reply) => {
    const token = bearer(req.headers.authorization);
    let device;
    try {
      device = authenticateDevice(db, token);
    } catch (err) {
      if (err instanceof DeviceError)
        return fail(reply, err.status, "device_auth", err.message);
      throw err;
    }

    const body = (req.body ?? {}) as {
      serverId?: unknown;
      publicKey?: unknown;
    };
    const serverId = typeof body.serverId === "string" ? body.serverId : "";
    const publicKey = typeof body.publicKey === "string" ? body.publicKey : "";
    if (!serverId || !publicKey)
      return fail(
        reply,
        400,
        "invalid_request",
        "serverId and publicKey are required",
      );
    if (!isWireGuardKey(publicKey))
      return fail(
        reply,
        400,
        "invalid_key",
        "publicKey must be a WireGuard base64 key",
      );

    const limited = peerRateLimit(db, device.id, clientIp(req));
    if (!limited.allowed) {
      reply.header("retry-after", String(limited.retryAfterSeconds));
      return fail(
        reply,
        429,
        "rate_limited",
        "peer issuance rate limit reached",
      );
    }

    const server = getServer(db, serverId);
    if (!server || server.revoked_at)
      return fail(reply, 404, "server_not_found", "unknown server");
    if (server.status === "offline" || server.status === "maintenance") {
      return fail(
        reply,
        409,
        "server_unavailable",
        `server is ${server.status}`,
      );
    }
    if (server.peers_active >= server.capacity)
      return fail(reply, 503, "server_full", "server at capacity");

    let issued;
    try {
      issued = issuePeer(db, { server, deviceId: device.id, publicKey });
    } catch (err) {
      if (err instanceof PeerError)
        return fail(reply, err.status, err.code, err.message);
      throw err;
    }

    // Push the peer to the live server. If the agent is unreachable we roll the lease back:
    // handing a client a config the server does not know about would be a silent failure.
    try {
      await agent.addPeer(server, agentTokenFor(db, server.id), {
        publicKey,
        presharedKey: issued.presharedKey,
        allowedIp: `${issued.address}/32`,
        allowedIpV6: issued.addressV6,
      });
    } catch (err) {
      releasePeer(db, issued.configId, "agent_failure");
      return fail(reply, 502, "agent_unreachable", (err as Error).message);
    }

    reply.header("cache-control", "no-store");
    return {
      serverId: server.id,
      configId: issued.configId,
      interfaceAddress: `${issued.address}/32`,
      interfaceAddressV6: issued.addressV6,
      // Deliberately empty: the device owns its private key. The field exists so a client can
      // assert the control plane never sends one.
      privateKey: "",
      peerPublicKey: server.public_key,
      presharedKey: issued.presharedKey,
      endpoint: `${server.hostname}:${server.port}`,
      allowedIps: server.ipv6_enabled ? ["0.0.0.0/0", "::/0"] : ["0.0.0.0/0"],
      dns: server.dns.split(",").map((d) => d.trim()),
      mtu: server.mtu,
      persistentKeepalive: 25,
      issuedAt: issued.issuedAt,
      expiresAt: issued.expiresAt,
    };
  });

  app.delete("/v1/peers/:configId", async (req, reply) => {
    const token = bearer(req.headers.authorization);
    let device;
    try {
      device = authenticateDevice(db, token);
    } catch (err) {
      if (err instanceof DeviceError)
        return fail(reply, err.status, "device_auth", err.message);
      throw err;
    }
    const { configId } = req.params as { configId: string };
    const peer = getPeer(db, configId);
    // Ownership check: a device may only release its own leases, and only live ones.
    if (!peer || peer.device_id !== device.id)
      return fail(reply, 404, "not_found", "unknown peer");
    if (peer.released_at || peer.revoked_at)
      return fail(reply, 404, "not_found", "peer already released");
    releasePeer(db, configId, "client_disconnect");
    const server = getServer(db, peer.server_id);
    if (server) {
      try {
        await agent.removePeer(
          server,
          agentTokenFor(db, server.id),
          peer.public_key,
        );
      } catch {
        // The lease is already released; the agent will prune it on the next expire sweep.
      }
    }
    reply.header("cache-control", "no-store");
    return { released: true };
  });
}

export function bearer(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const [scheme, value] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && value ? value.trim() : undefined;
}

/**
 * The agent token is stored hashed. To talk to the agent we need the plaintext, so the
 * operator supplies tokens through the agent's own config and the control plane keeps a
 * per-server copy in an env-scoped keyring (AJBOI_AGENT_TOKEN_<SERVER_ID_UPPER>).
 * This keeps tokens out of the database dump.
 */
export function agentTokenFor(db: Db, serverId: string): string {
  const key = `AJBOI_AGENT_TOKEN_${serverId.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`;
  const token = process.env[key];
  if (!token) throw new Error(`missing agent credential ${key}`);
  return token;
}
