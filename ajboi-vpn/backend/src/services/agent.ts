/**
 * Server-agent channel.
 *
 * Each WireGuard exit host runs a small agent (see infra/agent/) that exposes a token-
 * authenticated HTTPS API to add/remove peers and report health. This module is the only
 * place that talks to it. Network calls are wrapped so a flapping agent cannot stall the
 * public API: short timeouts, no retries on the hot path, and health state is pulled, not pushed.
 */
import type { ServerRow } from "./servers.ts";

export interface AgentPeerSpec {
  publicKey: string;
  presharedKey: string | null;
  allowedIp: string; // e.g. 10.66.0.2/32
  allowedIpV6?: string | null;
}

export interface AgentHealth {
  up: boolean;
  peerCount: number;
  rxBytes: number;
  txBytes: number;
  selfCheck?: string;
}

export class AgentError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AgentError";
    this.status = status;
  }
}

export interface AgentClientOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class AgentClient {
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: AgentClientOptions = {}) {
    this.timeoutMs = opts.timeoutMs ?? 4_000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  private async call<T>(
    server: ServerRow,
    token: string,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    if (!server.agent_url) throw new AgentError("server has no agent_url", 412);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${server.agent_url}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          ...(init.headers ?? {}),
        },
      });
      const text = await res.text();
      if (!res.ok)
        throw new AgentError(
          `agent ${res.status}: ${text.slice(0, 200)}`,
          res.status,
        );
      return (text ? JSON.parse(text) : {}) as T;
    } catch (err) {
      if (err instanceof AgentError) throw err;
      throw new AgentError(`agent unreachable: ${(err as Error).message}`, 502);
    } finally {
      clearTimeout(timer);
    }
  }

  async health(server: ServerRow, token: string): Promise<AgentHealth> {
    return this.call<AgentHealth>(server, token, "/health", { method: "GET" });
  }

  async addPeer(
    server: ServerRow,
    token: string,
    spec: AgentPeerSpec,
  ): Promise<void> {
    await this.call(server, token, "/peers", {
      method: "POST",
      body: JSON.stringify(spec),
    });
  }

  async removePeer(
    server: ServerRow,
    token: string,
    publicKey: string,
  ): Promise<void> {
    await this.call(server, token, `/peers/${encodeURIComponent(publicKey)}`, {
      method: "DELETE",
    });
  }
}
