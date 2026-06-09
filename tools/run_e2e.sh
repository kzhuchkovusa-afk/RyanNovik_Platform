#!/usr/bin/env bash
# Start a static server, run the Playwright e2e, then tear the server down.
set -e
PORT="${PORT:-8088}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

NODE_PATH=/opt/node22/lib/node_modules /opt/node22/lib/node_modules/http-server/bin/http-server \
  "$ROOT" -p "$PORT" -c-1 -s >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT

# wait for the server to accept connections
for i in $(seq 1 30); do
  if curl -sf "http://localhost:$PORT/index.html" >/dev/null 2>&1; then break; fi
  sleep 0.2
done

BASE="http://localhost:$PORT" node "$ROOT/tools/e2e.mjs"
