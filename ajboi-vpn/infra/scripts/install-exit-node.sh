#!/usr/bin/env bash
# AJBOI VPN — provision a production WireGuard exit node on Ubuntu 22.04/24.04.
#
# What it does (idempotent, one server at a time):
#   1. installs wireguard-tools, node 22, caddy
#   2. creates a WireGuard interface with a fresh key pair and enables IP forwarding
#   3. installs the AJBOI agent as a systemd service behind Caddy (TLS + token auth)
#   4. tightens the firewall: UDP/51820 open, TCP/8788 only from the control-plane IP
#
# It never prints or uploads the server private key; it only prints the PUBLIC key and the
# agent token you register with the control plane.
#
# Usage:
#   sudo ./install-exit-node.sh \
#     --iface wg0 --subnet 10.66.0.0/24 --port 51820 \
#     --control-plane-ip 203.0.113.10 --agent-host vpn-lag1.example.net
set -euo pipefail

IFACE="wg0"
SUBNET="10.66.0.0/24"
PORT="51820"
CP_IP=""
AGENT_HOST=""
STATE="/etc/ajboi"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --iface) IFACE="$2"; shift 2 ;;
    --subnet) SUBNET="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --control-plane-ip) CP_IP="$2"; shift 2 ;;
    --agent-host) AGENT_HOST="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

[[ $EUID -eq 0 ]] || { echo "run as root" >&2; exit 1; }
[[ -n "$CP_IP" && -n "$AGENT_HOST" ]] || { echo "--control-plane-ip and --agent-host are required" >&2; exit 1; }

echo "==> packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq wireguard-tools iptables curl ca-certificates debian-keyring debian-archive-keyring apt-transport-https gnupg

if ! command -v node >/dev/null || [[ "$(node -v | cut -c2-3)" -lt 22 ]]; then
  echo "==> node 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -qq nodejs
fi

if ! command -v caddy >/dev/null; then
  echo "==> caddy"
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy
fi

echo "==> keys"
mkdir -p "$STATE"; chmod 700 "$STATE"
if [[ ! -f "$STATE/server_private.key" ]]; then
  wg genkey > "$STATE/server_private.key"
  chmod 600 "$STATE/server_private.key"
fi
wg pubkey < "$STATE/server_private.key" > "$STATE/server_public.key"
chmod 644 "$STATE/server_public.key"

if [[ ! -f "$STATE/agent_token" ]]; then
  head -c 48 /dev/urandom | base64 | tr -d '\n=+/' > "$STATE/agent_token"
  chmod 600 "$STATE/agent_token"
fi

# Reserve .1 for the server; peers get .2-.254 handed out by the control plane.
GW="$(echo "$SUBNET" | cut -d/ -f1 | sed 's/\.0$/.1/')"

echo "==> interface $IFACE"
cat > "/etc/wireguard/$IFACE.conf" <<WG
[Interface]
PrivateKey = $(cat "$STATE/server_private.key")
Address = $GW/24
ListenPort = $PORT
MTU = 1380
# Peers are managed exclusively by the AJBOI agent. Do not add them by hand.
WG
chmod 600 "/etc/wireguard/$IFACE.conf"
systemctl enable --now "wg-quick@$IFACE"

echo "==> forwarding + nat"
cat > /etc/sysctl.d/99-ajboi.conf <<SYS
net.ipv4.ip_forward=1
net.ipv6.conf.all.forwarding=1
SYS
sysctl -q --system
WAN="$(ip -4 route ls default | awk '/default/ {print $5; exit}')"
iptables -t nat -C POSTROUTING -s "$SUBNET" -o "$WAN" -j MASQUERADE 2>/dev/null || \
  iptables -t nat -A POSTROUTING -s "$SUBNET" -o "$WAN" -j MASQUERADE
# Give the tunnel its own resolver so clients cannot leak DNS.
apt-get install -y -qq dnsmasq
cat > /etc/dnsmasq.d/ajboi.conf <<DNS
interface=$IFACE
listen-address=$GW
bind-interfaces
no-resolv
server=1.1.1.1
server=9.9.9.9
cache-size=1000
log-queries=no
DNS
systemctl restart dnsmasq

echo "==> agent"
useradd --system --no-create-home --shell /usr/sbin/nologin ajboi-agent 2>/dev/null || true
mkdir -p /opt/ajboi-agent
install -m 0644 "$(dirname "$0")/../agent/agent.mjs" /opt/ajboi-agent/agent.mjs
cat > /etc/sudoers.d/ajboi-agent <<SUDO
ajboi-agent ALL=(root) NOPASSWD: /usr/bin/wg
SUDO
chmod 440 /etc/sudoers.d/ajboi-agent

cat > /etc/systemd/system/ajboi-agent.service <<UNIT
[Unit]
Description=AJBOI WireGuard exit-node agent
After=network-online.target wg-quick@$IFACE.service
Wants=network-online.target

[Service]
Type=simple
User=ajboi-agent
Environment=AGENT_PORT=8788
Environment=AGENT_HOST=127.0.0.1
Environment=AGENT_INTERFACE=$IFACE
EnvironmentFile=$STATE/agent_token.env
ExecStart=/usr/bin/node /opt/ajboi-agent/agent.mjs
Restart=always
RestartSec=3
NoNewPrivileges=false
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadOnlyPaths=/etc/wireguard

[Install]
WantedBy=multi-user.target
UNIT
printf 'AGENT_TOKEN=%s\n' "$(cat "$STATE/agent_token")" > "$STATE/agent_token.env"
chmod 600 "$STATE/agent_token.env"
systemctl daemon-reload
systemctl enable --now ajboi-agent

echo "==> tls + firewall"
cat > /etc/caddy/Caddyfile <<CADDY
$AGENT_HOST {
    reverse_proxy 127.0.0.1:8788
}
CADDY
systemctl restart caddy

if command -v ufw >/dev/null; then
  ufw allow "$PORT"/udp
  ufw allow from "$CP_IP" to any port 443 proto tcp
  ufw deny 8788/tcp || true
  yes | ufw enable || true
else
  iptables -A INPUT -p udp --dport "$PORT" -j ACCEPT
  iptables -A INPUT -p tcp --dport 443 -s "$CP_IP" -j ACCEPT
  iptables -A INPUT -p tcp --dport 8788 -j DROP
fi

cat <<DONE

AJBOI exit node ready ($IFACE on $AGENT_HOST)

  WireGuard endpoint : $AGENT_HOST:$PORT/udp
  Server public key  : $(cat "$STATE/server_public.key")
  Agent URL          : https://$AGENT_HOST
  Agent token        : $(cat "$STATE/agent_token")

Register it in the dashboard, then export on the control plane:
  AJBOI_AGENT_TOKEN_<SERVER_ID_UPPER>='<agent token>'

Verify from the control plane host:
  curl -H "authorization: Bearer <agent token>" https://$AGENT_HOST/health

Server private key: $STATE/server_private.key (mode 600, never leaves this host)
DONE
