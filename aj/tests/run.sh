#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
t=$(mktemp -d)
trap 'if [[ -n ${pid:-} ]]; then kill "$pid" || true; fi; rm -rf "$t"' EXIT
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout "$t/key" -out "$t/cert" 2>/dev/null
keytool -importcert -noprompt -alias test -file "$t/cert" -keystore "$t/ca" -storepass changeit
python3 server/probe.py --port 0 --tls "$t/cert" "$t/key" >"$t/port" &
pid=$!
${JAVAC:-javac} -d "$t" app/src/main/java/ng/aj/internet/{Probe,Logic}.java tests/Checks.java
java -Djavax.net.ssl.trustStore="$t/ca" -Djavax.net.ssl.trustStorePassword=changeit -cp "$t" ng.aj.internet.Checks "https://localhost:$(cat "$t/port")"
python3 tests/storage.py
