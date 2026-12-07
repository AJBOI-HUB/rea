import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { harness, type Harness, createTestAdmin } from "./helpers.ts";

let ipCounter = 1;
async function login(
  h: Harness,
  email: string,
): Promise<{ cookie: string; csrf: string }> {
  const res = await h.app.inject({
    method: "POST",
    url: "/admin/api/login",
    remoteAddress: `198.51.100.${ipCounter++}`,
    payload: { email, password: "correct horse battery staple" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const setCookie = res.headers["set-cookie"];
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie!;
  return { cookie: raw.split(";")[0], csrf: res.json().csrfToken };
}

describe("admin API", () => {
  let h: Harness;

  before(async () => {
    h = await harness();
    await createTestAdmin(h.db, "owner");
    await createTestAdmin(h.db, "readonly");
  });
  after(async () => {
    await h.close();
  });

  it("refuses unauthenticated access to the overview", async () => {
    const res = await h.app.inject({
      method: "GET",
      url: "/admin/api/overview",
    });
    assert.equal(res.statusCode, 401);
  });

  it("sets a hardened session cookie on login", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/admin/api/login",
      payload: {
        email: "owner@ajboi.test",
        password: "correct horse battery staple",
      },
    });
    assert.equal(res.statusCode, 200);
    const setCookie = (
      Array.isArray(res.headers["set-cookie"])
        ? res.headers["set-cookie"][0]
        : res.headers["set-cookie"]
    )!;
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Path=\//);
    assert.equal(res.json().admin.role, "owner");
    assert.ok(res.json().csrfToken.length > 20);
  });

  it("rejects a bad password with the same error as an unknown user", async () => {
    const bad = await h.app.inject({
      method: "POST",
      url: "/admin/api/login",
      payload: {
        email: "owner@ajboi.test",
        password: "wrong password entirely",
      },
    });
    const unknown = await h.app.inject({
      method: "POST",
      url: "/admin/api/login",
      payload: {
        email: "nobody@ajboi.test",
        password: "wrong password entirely",
      },
    });
    assert.equal(bad.statusCode, 401);
    assert.equal(unknown.statusCode, 401);
    // Same status and same body shape: no account enumeration.
    const badBody = bad.json() as Record<string, unknown>;
    const unknownBody = unknown.json() as Record<string, unknown>;
    assert.deepEqual(badBody, unknownBody);
  });

  it("requires the CSRF header for mutations", async () => {
    const { cookie } = await login(h, "owner@ajboi.test");
    const res = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers/srv_lagos1/status",
      headers: { cookie },
      payload: { status: "maintenance" },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "csrf_invalid");
  });

  it("lets an owner flip maintenance mode with a valid CSRF token", async () => {
    const { cookie, csrf } = await login(h, "owner@ajboi.test");
    const res = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers/srv_lagos1/status",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: { status: "maintenance" },
    });
    assert.equal(res.statusCode, 200);
    const dir = await h.app.inject({ method: "GET", url: "/v1/servers" });
    assert.equal(dir.json().servers[0].status, "maintenance");
    await h.app.inject({
      method: "POST",
      url: "/admin/api/servers/srv_lagos1/status",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: { status: "online" },
    });
  });

  it("enforces role-based access: readonly cannot mutate", async () => {
    const { cookie, csrf } = await login(h, "readonly@ajboi.test");
    const read = await h.app.inject({
      method: "GET",
      url: "/admin/api/overview",
      headers: { cookie },
    });
    assert.equal(read.statusCode, 200);
    const write = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers/srv_lagos1/status",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: { status: "maintenance" },
    });
    assert.equal(write.statusCode, 403);
    assert.equal(write.json().error, "forbidden");
  });

  it("registers a server and returns the agent token exactly once", async () => {
    const { cookie, csrf } = await login(h, "owner@ajboi.test");
    const res = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: {
        id: "srv_accra1",
        name: "Accra 1",
        country: "Ghana",
        countryCode: "GH",
        city: "Accra",
        hostname: "acc1.ajboi.example.net",
        publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
        subnet: "10.77.0.0/24",
        agentUrl: "https://acc1.ajboi.example.net:8788",
        capacity: 100,
      },
    });
    assert.equal(res.statusCode, 201, res.body);
    assert.match(res.json().agentToken, /^[A-Za-z0-9_-]{40,}$/);

    const list = await h.app.inject({
      method: "GET",
      url: "/admin/api/servers",
      headers: { cookie },
    });
    assert.equal(
      list.body.includes(res.json().agentToken),
      false,
      "agent token must never be returned again",
    );
    assert.equal(list.body.includes("agent_token_hash"), false);
  });

  it("validates server input (no IP literals, no plaintext remote agent)", async () => {
    const { cookie, csrf } = await login(h, "owner@ajboi.test");
    const ipHost = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: {
        name: "Bad",
        country: "Nowhere",
        countryCode: "NG",
        city: "Lagos",
        hostname: "203.0.113.9",
        publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
        subnet: "10.88.0.0/24",
        agentUrl: "https://x.example.net",
      },
    });
    assert.equal(ipHost.statusCode, 400);

    const plaintextRemote = await h.app.inject({
      method: "POST",
      url: "/admin/api/servers",
      headers: { cookie, "x-ajboi-csrf": csrf },
      payload: {
        name: "Bad2",
        country: "Nowhere",
        countryCode: "NG",
        city: "Lagos",
        hostname: "bad.example.net",
        publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
        subnet: "10.88.0.0/24",
        agentUrl: "http://bad.example.net:8788",
      },
    });
    assert.equal(plaintextRemote.statusCode, 400);
  });

  it("revokes a server and cascades peer revocation", async () => {
    const { cookie, csrf } = await login(h, "owner@ajboi.test");
    await h.app.inject({
      method: "POST",
      url: "/v1/devices",
      payload: { deviceToken: "d".repeat(48) },
    });
    await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      headers: { authorization: `Bearer ${"d".repeat(48)}` },
      payload: {
        serverId: "srv_lagos1",
        publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
      },
    });
    const res = await h.app.inject({
      method: "DELETE",
      url: "/admin/api/servers/srv_lagos1",
      headers: { cookie, "x-ajboi-csrf": csrf },
    });
    assert.equal(res.statusCode, 200);
    const active = h.db
      .prepare(
        "SELECT COUNT(*) AS n FROM peers WHERE server_id = ? AND revoked_at IS NULL AND released_at IS NULL",
      )
      .get("srv_lagos1") as { n: number };
    assert.equal(active.n, 0);
    const dir = await h.app.inject({ method: "GET", url: "/v1/servers" });
    assert.equal(
      dir.json().servers.some((s: { id: string }) => s.id === "srv_lagos1"),
      false,
    );
  });

  it("records an audit trail for administrative actions", async () => {
    const { cookie } = await login(h, "owner@ajboi.test");
    const res = await h.app.inject({
      method: "GET",
      url: "/admin/api/audit",
      headers: { cookie },
    });
    assert.equal(res.statusCode, 200);
    const actions = res.json().entries.map((e: { action: string }) => e.action);
    for (const expected of [
      "admin.login",
      "server.status",
      "server.register",
      "server.revoke",
    ]) {
      assert.ok(actions.includes(expected), `missing audit action ${expected}`);
    }
    assert.equal(
      res.body.includes("correct horse"),
      false,
      "passwords must never reach the audit log",
    );
  });

  it("sets security headers and blocks framing", async () => {
    const res = await h.app.inject({ method: "GET", url: "/v1/health" });
    assert.equal(res.headers["x-frame-options"], "DENY");
    assert.match(
      String(res.headers["content-security-policy"]),
      /frame-ancestors 'none'/,
    );
    assert.equal(res.headers["x-content-type-options"], "nosniff");
  });
});
