/**
 * Test helpers: an in-memory control plane plus a fake WireGuard agent.
 *
 * The fake agent records exactly which peers it was asked to add/remove, so tests can prove
 * that a client config is only handed out after the server side accepted the peer.
 */
import { buildApp } from "../src/app.ts";
import { openDatabase, type Db } from "../src/db.ts";
import { AgentClient } from "../src/services/agent.ts";
import { registerServer } from "../src/services/servers.ts";
import { createAdmin } from "../src/services/auth.ts";
import type { FastifyInstance } from "fastify";

export const SERVER_ID = "srv_lagos1";

export interface FakeAgentState {
  peers: Map<string, { allowedIp: string; presharedKey: string | null }>;
  failAdds: boolean;
  failHealth: boolean;
  rxBytes: number;
  txBytes: number;
}

export function fakeAgent(): { agent: AgentClient; state: FakeAgentState } {
  const state: FakeAgentState = {
    peers: new Map(),
    failAdds: false,
    failHealth: false,
    rxBytes: 1024,
    txBytes: 2048,
  };
  const fetchImpl = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = new URL(String(input));
    const auth = (init?.headers as Record<string, string> | undefined)
      ?.authorization;
    if (auth !== "Bearer test-agent-token") {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
      });
    }
    if (url.pathname === "/health") {
      if (state.failHealth) return new Response("down", { status: 500 });
      return Response.json({
        up: true,
        peerCount: state.peers.size,
        rxBytes: state.rxBytes,
        txBytes: state.txBytes,
      });
    }
    if (url.pathname === "/peers" && init?.method === "POST") {
      if (state.failAdds) return new Response("boom", { status: 500 });
      const body = JSON.parse(String(init.body)) as {
        publicKey: string;
        allowedIp: string;
        presharedKey: string | null;
      };
      state.peers.set(body.publicKey, {
        allowedIp: body.allowedIp,
        presharedKey: body.presharedKey,
      });
      return Response.json({ ok: true });
    }
    if (url.pathname.startsWith("/peers/") && init?.method === "DELETE") {
      const key = decodeURIComponent(url.pathname.replace("/peers/", ""));
      const existed = state.peers.delete(key);
      return Response.json({ removed: existed });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  return { agent: new AgentClient({ fetchImpl, timeoutMs: 1000 }), state };
}

export interface Harness {
  app: FastifyInstance;
  db: Db;
  state: FakeAgentState;
  close: () => Promise<void>;
}

export async function harness(
  opts: { agentToken?: string } = {},
): Promise<Harness> {
  process.env.AJBOI_AGENT_TOKEN_SRV_LAGOS1 =
    opts.agentToken ?? "test-agent-token";
  const db = openDatabase(":memory:");
  const { agent, state } = fakeAgent();
  const app = await buildApp({ db, agent, secureCookies: false });

  // A real-looking server registration. Hostname is RFC 2606-style example host.
  // NOTE: registerServer generates the id; keep SERVER_ID / the agent env var in sync.
  registerServer(
    db,
    {
      id: SERVER_ID,
      name: "Lagos 1",
      country: "Nigeria",
      countryCode: "NG",
      city: "Lagos",
      hostname: "lag1.ajboi.example.net",
      port: 51820,
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
      subnet: "10.66.0.0/24",
      dns: "10.66.0.1",
      mtu: 1380,
      capacity: 3,
      agentUrl: "https://lag1.ajboi.example.net:8788",
      ipv6Enabled: true,
    },
    "test",
  );
  db.prepare(
    "UPDATE servers SET status = 'online', last_health_at = datetime('now') WHERE id = ?",
  ).run(SERVER_ID);

  return {
    app,
    db,
    state,
    close: async () => {
      await app.close();
      db.close();
    },
  };
}

export async function createTestAdmin(
  db: Db,
  role: "owner" | "operator" | "readonly" = "owner",
) {
  return createAdmin(
    db,
    {
      email: `${role}@ajboi.test`,
      password: "correct horse battery staple",
      role,
    },
    "test",
  );
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}
