#!/bin/sh
# Start MarkerNote and open it in your browser.
cd "$(dirname "$0")" || exit 1
PORT="${1:-8081}"
URL="http://localhost:$PORT"
echo "Starting MarkerNote at $URL"
( sleep 1
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL"
  fi ) &
exec python3 server.py "$PORT"
