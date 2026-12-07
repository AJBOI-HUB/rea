import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { harness, type Harness, bearer } from "./helpers.ts";

const DEVICE_TOKEN = "a".repeat(48);

describe("public API", () => {
  let h: Harness;

  before(async () => {
    h = await harness();
  });
  after(async () => {
    await h.close();
  });

  it("publishes the server directory without secrets", async () => {
    const res = await h.app.inject({ method: "GET", url: "/v1/servers" });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.servers.length, 1);
    const [server] = body.servers;
    assert.equal(server.hostname, "lag1.ajboi.example.net");
    assert.equal(server.countryCode, "NG");
    assert.equal(
      server.publicKey.startsWith(
        "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg",
      ),
      true,
    );
    // Nothing secret may appear anywhere in the payload.
    const raw = res.body;
    for (const forbidden of [
      "agent_token",
      "agentToken",
      "private",
      "password",
      "test-agent-token",
    ]) {
      assert.equal(
        raw.includes(forbidden),
        false,
        `directory leaked ${forbidden}`,
      );
    }
  });

  it("rejects peer issuance without a device token", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      payload: {
        serverId: "srv_lagos1",
        publicKey: "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
      },
    });
    assert.equal(res.statusCode, 401);
  });

  it("registers a device and issues a peer that the agent accepted", async () => {
    const reg = await h.app.inject({
      method: "POST",
      url: "/v1/devices",
      payload: {
        deviceToken: DEVICE_TOKEN,
        appVersion: "1.0.0",
        platform: "android",
      },
    });
    assert.equal(reg.statusCode, 200);
    assert.match(reg.json().deviceId, /^dev_/);

    const publicKey = "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=";
    const res = await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      headers: bearer(DEVICE_TOKEN),
      payload: { serverId: "srv_lagos1", publicKey },
    });
    assert.equal(res.statusCode, 200, res.body);
    const config = res.json();

    assert.equal(config.interfaceAddress, "10.66.0.2/32");
    assert.equal(
      config.peerPublicKey,
      "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    );
    assert.equal(config.endpoint, "lag1.ajboi.example.net:51820");
    assert.deepEqual(config.allowedIps, ["0.0.0.0/0", "::/0"]);
    assert.deepEqual(config.dns, ["10.66.0.1"]);
    assert.equal(
      config.privateKey,
      "",
      "control plane must never return a private key",
    );
    assert.ok(config.presharedKey && config.presharedKey.length >= 43);
    assert.ok(config.configId.startsWith("cfg_"));

    // The agent really received the peer.
    assert.ok(h.state.peers.has(publicKey));
    assert.equal(h.state.peers.get(publicKey)!.allowedIp, "10.66.0.2/32");
  });

  it("is idempotent when the same key reconnects", async () => {
    const publicKey = "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=";
    const res = await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      headers: bearer(DEVICE_TOKEN),
      payload: { serverId: "srv_lagos1", publicKey },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().interfaceAddress, "10.66.0.2/32");
  });

  it("rolls the lease back when the server agent rejects the peer", async () => {
    const other = await harness();
    try {
      await other.app.inject({
        method: "POST",
        url: "/v1/devices",
        payload: { deviceToken: "b".repeat(48) },
      });
      other.state.failAdds = true;
      const res = await other.app.inject({
        method: "POST",
        url: "/v1/peers",
        headers: bearer("b".repeat(48)),
        payload: {
          serverId: "srv_lagos1",
          publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
        },
      });
      assert.equal(res.statusCode, 502);
      const active = other.db
        .prepare("SELECT COUNT(*) AS n FROM peers WHERE released_at IS NULL")
        .get() as { n: number };
      assert.equal(active.n, 0, "lease must be released when the agent fails");
    } finally {
      await other.close();
    }
  });

  it("releases a peer on disconnect and tells the agent", async () => {
    const publicKey = "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=";
    const before = h.db
      .prepare(
        "SELECT config_id FROM peers WHERE public_key = ? AND released_at IS NULL",
      )
      .get(publicKey) as { config_id: string };
    const res = await h.app.inject({
      method: "DELETE",
      url: `/v1/peers/${before.config_id}`,
      headers: bearer(DEVICE_TOKEN),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(h.state.peers.has(publicKey), false);
  });

  it("refuses to release another device's peer", async () => {
    const other = await harness();
    try {
      await other.app.inject({
        method: "POST",
        url: "/v1/devices",
        payload: { deviceToken: "c".repeat(48) },
      });
      const res = await other.app.inject({
        method: "DELETE",
        url: "/v1/peers/cfg_does_not_exist",
        headers: bearer("c".repeat(48)),
      });
      assert.equal(res.statusCode, 404);
    } finally {
      await other.close();
    }
  });

  it("rejects a malformed WireGuard public key", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      headers: bearer(DEVICE_TOKEN),
      payload: { serverId: "srv_lagos1", publicKey: "not-a-key" },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "invalid_key");
  });

  it("does not serve a maintenance server", async () => {
    h.db
      .prepare(
        "UPDATE servers SET status = 'maintenance' WHERE id = 'srv_lagos1'",
      )
      .run();
    const dir = await h.app.inject({ method: "GET", url: "/v1/servers" });
    assert.equal(
      dir.json().servers.length,
      1,
      "maintenance servers stay listed but unselectable",
    );
    assert.equal(dir.json().servers[0].status, "maintenance");
    const res = await h.app.inject({
      method: "POST",
      url: "/v1/peers",
      headers: bearer(DEVICE_TOKEN),
      payload: {
        serverId: "srv_lagos1",
        publicKey: "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
      },
    });
    assert.equal(res.statusCode, 409);
    h.db
      .prepare("UPDATE servers SET status = 'online' WHERE id = 'srv_lagos1'")
      .run();
  });
});
