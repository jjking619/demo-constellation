#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec "$HOME/.local/share/demo-constellation/env/bin/python" backend/server.py "${1:-8765}"
