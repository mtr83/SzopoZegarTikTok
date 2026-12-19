#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PORT="${1:-8765}"
URL="http://localhost:${PORT}/raccoon-cake-timer.html"

# Jeśli serwer już działa na tym porcie, po prostu otwórz przeglądarkę
if python3 -c "import socket,sys; s=socket.socket(); s.settimeout(0.4); sys.exit(0 if s.connect_ex(('127.0.0.1', int('$PORT')))==0 else 1)" 2>/dev/null; then
  echo "SzopoZegar jest już uruchomiony! Otwieram przeglądarkę..."
  if command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1 &
  elif command -v open >/dev/null 2>&1; then open "$URL" >/dev/null 2>&1 &
  fi
  exit 0
fi

python3 server.py "$PORT" --open
