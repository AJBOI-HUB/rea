#!/usr/bin/env bash
# AJBOI VPN — local development exit node.
#
# Generates a throwaway WireGuard server key pair on this host, writes a wg-quick style
# config, and starts the exit node (boringtun + AJBOI agent) with docker compose.
#
#   ./scripts/dev-server.sh up     # generate keys + start
#   ./scripts/dev-server.sh keys   # generate/show public key + agent token
#   ./scripts/dev-server.sh down   # stop (keys are kept for reuse)
#
# Requires: docker with the compose plugin, python3.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(dirname "$here")"
state="$root/dev/state"
compose="$root/dev/docker-compose.yml"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing dependency: $1" >&2; exit 1; }; }

down() {
  AGENT_TOKEN="${AGENT_TOKEN:-unused}" docker compose -f "$compose" down --remove-orphans
  echo "dev exit node stopped (keys kept in $state)"
}

ensure_keys() {
  mkdir -p "$state"; chmod 700 "$state"
  if [[ ! -f "$state/server_private_key.txt" ]]; then
    echo "==> generating WireGuard key pair (RFC 7748 X25519)"
    python3 "$here/wgkeygen.py" > "$state/generated.txt"
    sed -n 1p "$state/generated.txt" > "$state/server_private_key.txt"
    sed -n 2p "$state/generated.txt" > "$state/server_public_key.txt"
    rm -f "$state/generated.txt"
    chmod 600 "$state/server_private_key.txt" "$state/server_public_key.txt"
    sed "s|__SERVER_PRIVATE_KEY__|$(cat "$state/server_private_key.txt")|" \
      "$root/dev/wg0.conf.template" > "$state/wg0.conf"
    chmod 600 "$state/wg0.conf"
  fi
  if [[ ! -f "$state/agent_token.txt" ]]; then
    python3 -c 'import secrets;print(secrets.token_urlsafe(36))' > "$state/agent_token.txt"
    chmod 600 "$state/agent_token.txt"
  fi
}

keys() {
  need python3
  ensure_keys
  echo "  Server public key : $(cat "$state/server_public_key.txt")"
  echo "  Agent token       : $(cat "$state/agent_token.txt")"
  echo "  wg-quick config   : $state/wg0.conf"
}

up() {
  need docker
  need python3
  ensure_keys
  export AGENT_TOKEN="$(cat "$state/agent_token.txt")"
  docker compose -f "$compose" up -d
  local lan_ip
  lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  lan_ip="${lan_ip:-127.0.0.1}"

  cat <<INFO

AJBOI dev exit node is up.

  WireGuard endpoint : $lan_ip:51820/udp
  Server public key  : $(cat "$state/server_public_key.txt")
  Agent URL          : http://$lan_ip:8788
  Agent token        : $(cat "$state/agent_token.txt")
  Tunnel subnet      : 10.66.0.0/24   (DNS inside tunnel: 10.66.0.1)

Register it with the control plane (run backend first, then log in to get a cookie):

  export AJBOI_AGENT_TOKEN_SRV_DEV1='$(cat "$state/agent_token.txt")'
  curl -sX POST http://localhost:8080/admin/api/servers \\
    -H 'content-type: application/json' \\
    -H "cookie: ajboi_admin=\$COOKIE" -H "x-ajboi-csrf: \$CSRF" \\
    -d '{"id":"srv_dev1","name":"Local Dev","country":"Local","countryCode":"LO","city":"Workstation",
         "hostname":"$(hostname).local","publicKey":"$(cat "$state/server_public_key.txt")",
         "subnet":"10.66.0.0/24","agentUrl":"http://$lan_ip:8788","capacity":50}'

Point the Android build at the control plane:

  cd ../android && ./gradlew assembleDebug -PajboiApiBaseUrl=http://$lan_ip:8080/

Stop with: $0 down
INFO
}

case "${1:-up}" in
  up) up ;;
  down) down ;;
  keys) keys ;;
  *) echo "usage: $0 [up|keys|down]" >&2; exit 2 ;;
esac
