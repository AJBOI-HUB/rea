import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../src/crypto.ts";
import { openDatabase, sha256, secretMatches } from "../src/db.ts";
import {
  isWireGuardKey,
  allocateAddress,
  derivedV6,
  issuePeer,
  releasePeer,
  expireLeases,
} from "../src/services/peers.ts";
import {
  registerServer,
  toPublic,
  validateServerInput,
  ValidationError,
} from "../src/services/servers.ts";
import { hit } from "../src/services/ratelimit.ts";

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("a long enough password");
    assert.match(hash, /^scrypt\$32768\$8\$1\$/);
    assert.equal(await verifyPassword("a long enough password", hash), true);
    assert.equal(await verifyPassword("a long enough passworD", hash), false);
  });

  it("uses a unique salt per hash", async () => {
    const a = await hashPassword("a long enough password");
    const b = await hashPassword("a long enough password");
    assert.notEqual(a, b);
  });

  it("refuses trivially short admin passwords", async () => {
    await assert.rejects(() => hashPassword("short"), /at least 12/);
  });

  it("rejects a tampered hash string instead of throwing", async () => {
    assert.equal(await verifyPassword("whatever", "scrypt$1$2"), false);
    assert.equal(await verifyPassword("whatever", ""), false);
  });
});

describe("secret comparison", () => {
  it("matches a token against its stored hash only when equal", () => {
    const token = "token-value-123";
    assert.equal(secretMatches(token, sha256(token)), true);
    assert.equal(secretMatches("token-value-124", sha256(token)), false);
    assert.equal(secretMatches(token, "not-hex"), false);
  });
});

describe("WireGuard key validation", () => {
  it("accepts canonical 32-byte base64 keys", () => {
    assert.equal(
      isWireGuardKey("xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg="),
      true,
    );
    assert.equal(
      isWireGuardKey("yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk="),
      true,
    );
  });

  it("rejects wrong length, wrong padding and non-key text", () => {
    assert.equal(isWireGuardKey(""), false);
    assert.equal(
      isWireGuardKey("xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8D"),
      false,
    );
    assert.equal(
      isWireGuardKey("xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=="),
      false,
    );
    assert.equal(isWireGuardKey("PrivateKey = abc"), false);
    assert.equal(isWireGuardKey("9".repeat(44)), false);
  });
});

describe("address allocation", () => {
  let deviceSeq = 0;
  function addDevice(db: ReturnType<typeof openDatabase>, name: string) {
    db.prepare(
      "INSERT OR IGNORE INTO devices (id, token_hash) VALUES (?, ?)",
    ).run(name, sha256(name + deviceSeq++));
    return name;
  }

  function freshServer(capacity = 5) {
    const db = openDatabase(":memory:");
    const { server } = registerServer(
      db,
      {
        id: "srv_alloc",
        name: "Alloc",
        country: "Nigeria",
        countryCode: "NG",
        city: "Lagos",
        hostname: "alloc.example.net",
        publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
        subnet: "10.66.0.0/24",
        agentUrl: "https://alloc.example.net:8788",
        capacity,
        ipv6Enabled: true,
      },
      "test",
    );
    db.prepare("UPDATE servers SET status='online' WHERE id='srv_alloc'").run();
    for (const name of ["dev_a", "dev_b", "dev_c"]) addDevice(db, name);
    return { db, server };
  }

  it("starts at .2 and never hands out .1 (the resolver)", () => {
    const { db, server } = freshServer();
    const first = allocateAddress(db, server);
    assert.equal(first, "10.66.0.2");
    const peer = issuePeer(db, {
      server,
      deviceId: "dev_a",
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    });
    assert.equal(peer.address, "10.66.0.2");
    const second = issuePeer(db, {
      server,
      deviceId: "dev_b",
      publicKey: "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
    });
    assert.equal(second.address, "10.66.0.3");
  });

  it("reuses an address after the lease is released", () => {
    const { db, server } = freshServer();
    const peer = issuePeer(db, {
      server,
      deviceId: "dev_a",
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    });
    releasePeer(db, peer.configId);
    const again = issuePeer(db, {
      server,
      deviceId: "dev_c",
      publicKey: "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
    });
    assert.equal(again.address, "10.66.0.2");
  });

  it("expires stale leases so addresses are reclaimed", () => {
    const { db, server } = freshServer();
    const now = Math.floor(Date.now() / 1000);
    const peer = issuePeer(db, {
      server,
      deviceId: "dev_a",
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
      now: now - 100_000,
    });
    assert.equal(expireLeases(db), 1);
    const row = db
      .prepare("SELECT released_at FROM peers WHERE config_id = ?")
      .get(peer.configId) as { released_at: string };
    assert.ok(row.released_at);
  });

  it("enforces capacity", () => {
    const { db, server } = freshServer(1);
    issuePeer(db, {
      server,
      deviceId: "dev_a",
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    });
    assert.throws(
      () =>
        issuePeer(db, {
          server,
          deviceId: "dev_b",
          publicKey: "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
        }),
      /at capacity/,
    );
  });

  it("derives an IPv6 address only when the server enabled IPv6", () => {
    const { server } = freshServer();
    assert.equal(derivedV6(server, "10.66.0.2"), "fd00:0a42:0000::2/128");
    assert.equal(derivedV6(server, "10.66.0.254"), "fd00:0a42:0000::fe/128");
    assert.equal(derivedV6({ ...server, ipv6_enabled: 0 }, "10.66.0.2"), null);
  });

  it("issues preshared keys in canonical WireGuard base64 format", () => {
    const { db, server } = freshServer();
    const peer = issuePeer(db, {
      server,
      deviceId: "dev_a",
      publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    });
    // 44 chars, standard alphabet, '=' padding — what `wg` accepts.
    assert.equal(peer.presharedKey!.length, 44);
    assert.equal(
      isWireGuardKey(peer.presharedKey!),
      true,
      `bad PSK: ${peer.presharedKey}`,
    );
    assert.equal(
      /[-_]/.test(peer.presharedKey!),
      false,
      "PSK must not use the base64url alphabet",
    );
  });

  it("never publishes a server private key or agent token", () => {
    const { server } = freshServer();
    const pub = toPublic(server);
    const json = JSON.stringify(pub);
    assert.equal(json.includes("agent_token"), false);
    assert.equal(json.includes(server.agent_token_hash), false);
    assert.equal(Object.keys(pub).includes("privateKey"), false);
  });
});

describe("server validation", () => {
  const base = {
    name: "x",
    country: "Nigeria",
    countryCode: "NG",
    city: "Lagos",
    hostname: "ok.example.net",
    publicKey: "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
    subnet: "10.66.0.0/24",
    agentUrl: "https://ok.example.net",
  };

  it("accepts a well-formed server", () => {
    validateServerInput(base);
  });

  it("rejects IP literals as hostnames", () => {
    assert.throws(
      () => validateServerInput({ ...base, hostname: "198.51.100.4" }),
      ValidationError,
    );
  });

  it("rejects plaintext agents on the public internet but allows loopback for local testing", () => {
    assert.throws(
      () => validateServerInput({ ...base, agentUrl: "http://ok.example.net" }),
      ValidationError,
    );
    validateServerInput({ ...base, agentUrl: "http://127.0.0.1:8788" });
    validateServerInput({ ...base, agentUrl: "http://10.0.0.5:8788" });
  });

  it("rejects a bad subnet and a bad country code", () => {
    assert.throws(
      () => validateServerInput({ ...base, subnet: "10.0.0.0/12" }),
      ValidationError,
    );
    assert.throws(
      () => validateServerInput({ ...base, countryCode: "ng" }),
      ValidationError,
    );
  });
});

describe("rate limiter", () => {
  it("allows up to the limit inside a window and then blocks", () => {
    const db = openDatabase(":memory:");
    const t = 1_700_000_000_000;
    for (let i = 0; i < 3; i++) {
      assert.equal(hit(db, "k", 3, 60, t).allowed, true);
    }
    const blocked = hit(db, "k", 3, 60, t);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
  });

  it("resets in the next window", () => {
    const db = openDatabase(":memory:");
    const t = 1_700_000_000_000;
    for (let i = 0; i < 3; i++) hit(db, "k", 3, 60, t);
    assert.equal(hit(db, "k", 3, 60, t).allowed, false);
    assert.equal(hit(db, "k", 3, 60, t + 61_000).allowed, true);
  });

  it("keys are independent", () => {
    const db = openDatabase(":memory:");
    const t = 1_700_000_000_000;
    for (let i = 0; i < 2; i++) hit(db, "a", 2, 60, t);
    assert.equal(hit(db, "a", 2, 60, t).allowed, false);
    assert.equal(hit(db, "b", 2, 60, t).allowed, true);
  });
});
