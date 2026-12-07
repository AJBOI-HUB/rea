# AJBOI VPN — Operations Runbook

## 1. What you need before launch

| Resource           | Minimum                                  | Notes                                                                     |
| ------------------ | ---------------------------------------- | ------------------------------------------------------------------------- |
| Exit server        | 1 × 1 vCPU / 1 GB VPS with a public IPv4 | Hetzner, DigitalOcean, Vultr, OVH — any provider that permits VPN traffic |
| Control-plane host | 1 small VPS + a DNS name                 | Can be the same host; keep it separate for a real deployment              |
| DNS                | `api.<domain>` and `vpn-<city>.<domain>` | The app dials the API over HTTPS and the server hostname over UDP         |
| TLS                | Automatic via Caddy                      | Agent and API both terminate TLS at the edge                              |

**Nothing is pre-provisioned.** The app shows an empty server list with "Awaiting server
provisioning" until you register at least one server. This is intentional: AJBOI does not ship
fictional locations.

## 2. Deploy the control plane

```bash
# on the control-plane host
sudo useradd --system --create-home --shell /usr/sbin/nologin ajboi
sudo mkdir -p /opt/ajboi /var/lib/ajboi && sudo chown ajboi:ajboi /var/lib/ajboi
sudo -u ajboi git clone <your repo> /opt/ajboi            # or rsync the ajboi-vpn/backend directory
cd /opt/ajboi/backend && sudo -u ajboi npm ci --omit=dev

sudo mkdir -p /etc/ajboi
sudo cp .env.example /etc/ajboi/control-plane.env         # edit: public URL, DB path
sudo chown root:ajboi /etc/ajboi/control-plane.env && sudo chmod 640 /etc/ajboi/control-plane.env
sudo install -m644 ../infra/scripts/systemd/ajboi-control-plane.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now ajboi-control-plane

# first admin — generate the password, store it in a password manager
sudo -u ajboi env $(cat /etc/ajboi/control-plane.env | xargs) \
  AJBOI_BOOTSTRAP_EMAIL=ops@yourdomain \
  AJBOI_BOOTSTRAP_PASSWORD="$(openssl rand -base64 24)" \
  node --experimental-strip-types scripts/create-admin.ts
```

Caddy in front:

```
api.yourdomain {
    reverse_proxy 127.0.0.1:8080
}
```

Verify: `curl -s https://api.yourdomain/v1/health` → `{"status":"ok",...}` and
`https://api.yourdomain/admin/` loads.

## 3. Deploy an exit node

```bash
scp -r infra root@vpn-lag1:/opt/ajboi-infra
ssh root@vpn-lag1 'cd /opt/ajboi-infra && sudo ./scripts/install-exit-node.sh \
  --control-plane-ip <control-plane-public-ip> \
  --agent-host vpn-lag1.yourdomain'
```

The script prints the **server public key** and **agent token**. Keep the private key on the
host (`/etc/ajboi/server_private.key`, mode 600).

## 4. Register the node

Dashboard → **Servers** → fill the form:

- `hostname`: `vpn-lag1.yourdomain` (DNS name — IP literals are rejected)
- `publicKey`: from step 3
- `agentUrl`: `https://vpn-lag1.yourdomain`
- `subnet`: `10.66.0.0/24` (unique per server; each server gets its own range)

Then on the control-plane host add the agent credential and restart:

```bash
echo 'AJBOI_AGENT_TOKEN_SRV_LAGOS1=<agent token>' | sudo tee -a /etc/ajboi/control-plane.env
sudo systemctl restart ajboi-control-plane
```

Click **Probe** in the dashboard → status flips to `online` and the server appears in the app.

## 5. Adding more servers

Repeat steps 3-4 with a new `--subnet` (e.g. `10.67.0.0/24`) and a new agent-token env var.
The app's **Automatic** selection picks the best by latency/load, so more nodes simply widen
the choice; no app rebuild is required.

## 6. Routine operations

| Task                        | Where                                                                      |
| --------------------------- | -------------------------------------------------------------------------- |
| See fleet health            | Dashboard → Overview (auto-refresh 30 s)                                   |
| Take a node out of rotation | Servers → **Maintenance** (new peers refused, existing peers keep working) |
| Drop a compromised node     | Servers → **Revoke** (all its peers are revoked immediately)               |
| Drop an abusive install     | Devices → **Revoke**                                                       |
| Check who changed what      | Audit log tab (last 300 entries)                                           |
| Expire stale leases now     | `POST /admin/api/maintenance/sweep` with a session + CSRF                  |
| Back up                     | `sqlite3 /var/lib/ajboi/ajboi.db ".backup /secure/ajboi-$(date +%F).db"`   |

## 7. Monitoring

- `GET /v1/health` — API liveness (put it behind your uptime monitor).
- `GET /admin/api/overview` — counters (authenticated).
- Agent: `curl -H "authorization: Bearer <token>" https://vpn-lag1.yourdomain/health`
- Servers with no health report for 3 minutes are marked offline automatically, so a dead node
  stops receiving new peers without operator action.

## 8. Incident response

**Suspected server compromise**

1. Dashboard → Revoke the server. Every peer on it is dropped and the hostname leaves the directory.
2. Rebuild the host from scratch; `install-exit-node.sh` regenerates keys if `/etc/ajboi` is removed.
3. Register it again with a new id and a new agent token.

**Suspected control-plane compromise**

1. Rotate every `AJBOI_AGENT_TOKEN_*` and update the agents.
2. Revoke all admin sessions (`DELETE FROM admin_sessions`), rotate admin passwords.
3. Client private keys are not on the control plane; only public keys and hashed device tokens
   are exposed. Rotating device tokens means installs must re-register.

**Abuse (torrenting, scanning)**
The operator sees no destinations, so act on aggregate signals: revoke the device, or the
server if the whole node is hot. The dashboard writes the decision to the audit log.

## 9. Capacity planning

- `capacity` per server is enforced before allocation (`503 server_full`).
- Load = `peers_active / capacity`; >= 80% is surfaced as "High load" in the app.
- A 1 vCPU node with the userspace backend comfortably serves a few hundred idle peers; the
  real limit is bandwidth. Measure egress and set `capacity` from that number, not hope.

## 10. Known operational caveats

- WireGuard UDP/51820 must be reachable; some corporate networks block it. There is no obfs or
  TCP fallback in this release (a deliberate scope decision, not an oversight).
- DNS is served by dnsmasq on the exit node at `10.66.0.1`; if it dies, clients lose DNS while
  the tunnel stays up. Monitor port 53 on `10.66.0.1`.
- The control plane is single-node SQLite. It handles this workload comfortably; scale-out
  would mean Postgres and a shared session store.
