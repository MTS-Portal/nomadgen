#!/usr/bin/env bash
set -euo pipefail

# Probe if the dev server is already healthy
if curl -sf http://127.0.0.1:8080/ >/dev/null 2>&1; then
  exit 0
fi

# Start the dev server in the background
npm run dev > "$TMPDIR/nomadzz-dev.log" 2>&1 &

# Wait briefly for the server to start
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:8080/ >/dev/null 2>&1; then
    exit 0
  fi
  sleep 1
done

echo "Dev server failed to start. Check $TMPDIR/nomadzz-dev.log" >&2
exit 1