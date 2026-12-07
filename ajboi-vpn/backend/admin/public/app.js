/**
 * AJBOI VPN operations dashboard.
 *
 * Plain DOM + fetch, no framework and no build step, so the CSP can stay strict
 * (script-src 'self', no eval, no inline handlers). All server-supplied strings are written
 * with textContent — never innerHTML — which removes the stored-XSS path from server names,
 * device metadata and audit details.
 */
"use strict";

const state = {
  csrf: null,
  admin: null,
  servers: [],
  devices: [],
};

const el = (id) => document.getElementById(id);

function text(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined && value !== null) node.textContent = String(value);
  if (className) node.className = className;
  return node;
}

function fmtBytes(n) {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

let toastTimer = null;
function toast(message, isError = false) {
  const node = el("toast");
  node.textContent = message;
  node.style.borderColor = isError ? "var(--rose)" : "var(--line)";
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.hidden = true), 4500);
}

async function api(path, options = {}) {
  const headers = Object.assign(
    { accept: "application/json" },
    options.headers || {},
  );
  if (options.body && !headers["content-type"])
    headers["content-type"] = "application/json";
  if (state.csrf && options.method && options.method !== "GET")
    headers["x-ajboi-csrf"] = state.csrf;
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "same-origin",
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 401) {
    showLogin();
    throw new Error("session expired");
  }
  const payload = res.headers.get("content-type")?.includes("json")
    ? await res.json()
    : null;
  if (!res.ok) {
    throw new Error(
      (payload && (payload.message || payload.error)) ||
        `request failed (${res.status})`,
    );
  }
  return payload;
}

/* ------------------------------- auth flow -------------------------------- */

function showLogin() {
  state.csrf = null;
  state.admin = null;
  el("app").hidden = true;
  el("login").hidden = false;
  el("password").value = "";
}

function showApp() {
  el("login").hidden = true;
  el("app").hidden = false;
}

el("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = el("login-button");
  const error = el("login-error");
  error.textContent = "";
  button.disabled = true;
  try {
    const result = await api("/admin/api/login", {
      method: "POST",
      body: { email: el("email").value.trim(), password: el("password").value },
    });
    state.csrf = result.csrfToken;
    state.admin = result.admin;
    await boot();
  } catch (err) {
    error.textContent =
      err.message === "invalid_credentials"
        ? "Invalid email or password."
        : err.message;
  } finally {
    button.disabled = false;
  }
});

el("logout").addEventListener("click", async () => {
  try {
    await api("/admin/api/logout", { method: "POST" });
  } catch {
    /* ignore */
  }
  showLogin();
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document
      .querySelectorAll(".tab")
      .forEach((b) => b.classList.toggle("active", b === button));
    document
      .querySelectorAll(".panel")
      .forEach((p) => (p.hidden = p.id !== `tab-${button.dataset.tab}`));
    void refresh();
  });
});

/* --------------------------------- data ---------------------------------- */

async function boot() {
  try {
    const me = await api("/admin/api/me");
    state.admin = me.admin;
    state.csrf = me.csrfToken;
  } catch {
    showLogin();
    return;
  }
  showApp();
  el("who").textContent = `${state.admin.email} · ${state.admin.role}`;
  el("server-form-card").hidden = state.admin.role === "readonly";
  await refresh();
}

async function refresh() {
  try {
    const [overview, servers, devices, audit] = await Promise.all([
      api("/admin/api/overview"),
      api("/admin/api/servers"),
      api("/admin/api/devices"),
      api("/admin/api/audit"),
    ]);
    state.servers = servers.servers;
    state.devices = devices.devices;
    renderStats(overview);
    renderHealth(servers.servers);
    renderServers(servers.servers);
    renderDevices(devices.devices);
    renderAudit(audit.entries);
  } catch (err) {
    toast(err.message, true);
  }
}

function renderStats(o) {
  const host = el("stats");
  host.replaceChildren();
  const stats = [
    ["Exit servers", o.servers, ""],
    ["Online", o.online, "good"],
    ["Degraded", o.degraded, o.degraded ? "warn" : ""],
    ["Active peers", o.activePeers, ""],
    ["Devices", o.devices, ""],
    ["Traffic in", fmtBytes(o.rxBytes), ""],
    ["Traffic out", fmtBytes(o.txBytes), ""],
  ];
  for (const [label, value, cls] of stats) {
    const card = text("div", undefined, "stat");
    card.append(
      text("div", label, "label"),
      text("div", value, `value ${cls}`.trim()),
    );
    host.append(card);
  }
}

function renderHealth(servers) {
  const host = el("health-list");
  host.replaceChildren();
  if (!servers.length) {
    host.append(
      text(
        "p",
        "No exit servers registered yet. Add one in the Servers tab.",
        "muted",
      ),
    );
    return;
  }
  for (const server of servers) {
    const row = text("div", undefined, "item");
    const left = text("div");
    left.append(
      text("div", `${server.name} — ${server.city}, ${server.country}`),
    );
    left.append(text("div", `agent ${server.agentUrl}`, "muted small"));
    const right = text("div");
    right.append(text("span", server.status, `badge ${server.status}`));
    right.append(
      text(
        "span",
        `  ${server.peersActive}/${server.capacity} peers · ${server.loadPercent}% load`,
        "muted small",
      ),
    );
    row.append(left, right);
    host.append(row);
  }
}

function renderServers(servers) {
  const body = el("servers-body");
  body.replaceChildren();
  if (!servers.length) {
    body
      .append(text("tr", undefined))
      .lastChild.append(
        Object.assign(text("td", "No servers registered."), { colSpan: 6 }),
      );
    return;
  }
  const canWrite = state.admin?.role !== "readonly";
  for (const server of servers) {
    const tr = text("tr");
    tr.append(text("td", `${server.name}\n${server.id}`));
    tr.append(text("td", `${server.countryCode} · ${server.city}`));
    const statusCell = text("td");
    statusCell.append(text("span", server.status, `badge ${server.status}`));
    tr.append(statusCell);
    tr.append(text("td", `${server.peersActive}/${server.capacity}`));
    tr.append(
      text(
        "td",
        `${fmtBytes(server.rxBytes)} ↓ / ${fmtBytes(server.txBytes)} ↑`,
      ),
    );

    const actions = text("td", undefined, "row-actions");
    if (canWrite) {
      actions.append(actionButton("Probe", "small", () => probe(server.id)));
      const next = server.status === "maintenance" ? "online" : "maintenance";
      actions.append(
        actionButton(
          next === "maintenance" ? "Maintenance" : "Activate",
          "small ghost",
          () => setStatus(server.id, next),
        ),
      );
      if (state.admin?.role === "owner") {
        actions.append(
          actionButton("Revoke", "small danger", () =>
            revoke(server.id, server.name),
          ),
        );
      }
    }
    tr.append(actions);
    body.append(tr);
  }
}

function actionButton(label, className, onClick) {
  const button = text("button", label, className);
  button.addEventListener("click", onClick);
  return button;
}

function renderDevices(devices) {
  const body = el("devices-body");
  body.replaceChildren();
  if (!devices.length) {
    body.append(text("tr", undefined)).lastChild.append(
      Object.assign(text("td", "No devices have registered yet."), {
        colSpan: 5,
      }),
    );
    return;
  }
  for (const device of devices) {
    const tr = text("tr");
    tr.append(text("td", device.id));
    tr.append(text("td", `${device.platform} ${device.appVersion || ""}`));
    tr.append(text("td", device.createdAt));
    tr.append(text("td", device.lastSeenAt));
    const actions = text("td", undefined, "row-actions");
    if (state.admin?.role === "owner") {
      actions.append(
        actionButton("Revoke", "small danger", () => revokeDevice(device.id)),
      );
    }
    tr.append(actions);
    body.append(tr);
  }
}

function renderAudit(entries) {
  const body = el("audit-body");
  body.replaceChildren();
  for (const entry of entries) {
    const tr = text("tr");
    tr.append(text("td", entry.at));
    tr.append(text("td", entry.actor));
    tr.append(text("td", entry.action));
    tr.append(text("td", entry.target || "—"));
    tr.append(text("td", entry.detail || ""));
    body.append(tr);
  }
}

/* -------------------------------- actions -------------------------------- */

async function probe(id) {
  try {
    const result = await api(
      `/admin/api/servers/${encodeURIComponent(id)}/probe`,
      { method: "POST" },
    );
    toast(
      `Agent reachable · ${result.health.peerCount} peers · ${result.health.liveHandshakes} live handshakes`,
    );
  } catch (err) {
    toast(`Probe failed: ${err.message}`, true);
  }
  await refresh();
}

async function setStatus(id, status) {
  try {
    await api(`/admin/api/servers/${encodeURIComponent(id)}/status`, {
      method: "POST",
      body: { status },
    });
    toast(`Server set to ${status}`);
  } catch (err) {
    toast(err.message, true);
  }
  await refresh();
}

async function revoke(id, name) {
  if (
    !confirm(
      `Revoke ${name}? All its peers are dropped immediately and it disappears from the app.`,
    )
  )
    return;
  try {
    const result = await api(`/admin/api/servers/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    toast(`Revoked ${name} · ${result.revokedPeers} peers dropped`);
  } catch (err) {
    toast(err.message, true);
  }
  await refresh();
}

async function revokeDevice(id) {
  if (
    !confirm(
      "Revoke this device? Its peers are dropped and it must re-register.",
    )
  )
    return;
  try {
    const result = await api(`/admin/api/devices/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    toast(`Device revoked · ${result.revokedPeers} peers dropped`);
  } catch (err) {
    toast(err.message, true);
  }
  await refresh();
}

el("server-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const payload = {
    id: String(form.get("id") || "").trim(),
    name: String(form.get("name") || "").trim(),
    country: String(form.get("country") || "").trim(),
    countryCode: String(form.get("countryCode") || "")
      .trim()
      .toUpperCase(),
    city: String(form.get("city") || "").trim(),
    hostname: String(form.get("hostname") || "").trim(),
    port: Number(form.get("port") || 51820),
    publicKey: String(form.get("publicKey") || "").trim(),
    subnet: String(form.get("subnet") || "").trim(),
    dns: String(form.get("dns") || "").trim() || undefined,
    mtu: Number(form.get("mtu") || 1380),
    capacity: Number(form.get("capacity") || 250),
    agentUrl: String(form.get("agentUrl") || "").trim(),
    ipv6Enabled: form.get("ipv6Enabled") === "on",
  };
  try {
    const result = await api("/admin/api/servers", {
      method: "POST",
      body: payload,
    });
    const out = el("token-out");
    out.hidden = false;
    out.replaceChildren();
    out.append(
      text("div", "Agent token — shown once, store it now", "small"),
      text("div", result.agentToken),
      text(
        "div",
        `On the exit node: export AJBOI_AGENT_TOKEN_${result.server.id.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}='${result.agentToken}'`,
        "muted small",
      ),
    );
    event.target.reset();
    toast("Server registered — click Probe to bring it online");
  } catch (err) {
    toast(err.message, true);
  }
  await refresh();
});

/* -------------------------------- start ---------------------------------- */

boot();
setInterval(() => {
  if (!el("app").hidden) void refresh();
}, 30_000);
