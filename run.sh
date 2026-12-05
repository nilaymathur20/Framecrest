#!/usr/bin/env bash
# run.sh - start the Framecrest Studios dev server.
#
# Usage:  ./run.sh            # dev (default, hot reload)
#         ./run.sh build      # production build
#         ./run.sh start      # production server (after a build)
#         ./run.sh clean      # remove build caches and re-run dev
#
# It picks a working `node` and invokes Next directly so it works whether you are
# on Linux/WSL or Windows (Git Bash). Avoids the Windows "next" shim's `node.exe`
# problem by calling the Next CLI through the resolved node binary.
set -euo pipefail

cd "$(dirname "$0")"
MODE="${1:-dev}"
PROJECT_DIR="$PWD"

info() { printf '\033[1;34m[run]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[fail]\033[0m %s\n' "$*" >&2; exit 1; }

case "${1:-dev}" in
  build|start|dev) MODE="$1" ;;
  clean)
    info "Cleaning build caches (.next, tsconfig build info)..."
    rm -rf .next tsconfig.tsbuildinfo
    MODE="dev"
    shift || true
    ;;
esac

# ---- find node ----------------------------------------------------------------
if [ -z "${NODE_BIN:-}" ]; then
  if command -v node >/dev/null 2>&1; then
    NODE_BIN="$(command -v node)"
  elif [ -x "/c/Program Files/nodejs/node" ]; then
    NODE_BIN="/c/Program Files/nodejs/node"        # Windows default install
  elif [ -x "/mnt/c/Program Files/nodejs/node" ]; then
    NODE_BIN="/mnt/c/Program Files/nodejs/node"
  elif command -v node.exe >/dev/null 2>&1; then
    NODE_BIN="$(command -v node.exe)"
  else
    die "No node found. Run ./install.sh first, or set NODE_BIN to your node path."
  fi
fi
info "Using node: $NODE_BIN ($("$NODE_BIN" --version 2>/dev/null || echo unknown))"

# Next CLI: prefer node_modules/next/dist/bin/next (no shim, no .exe issues).
NEXT_CLI="$PROJECT_DIR/node_modules/next/dist/bin/next"
if [ ! -f "$NEXT_CLI" ]; then
  die "Next CLI not found at node_modules/next/dist/bin/next. Run ./install.sh first."
fi

# On Windows shells the resolved node may be .cmd/PS1; use the binary if possible.
case "$MODE" in
  dev)
    ARGS="dev"
    ;;
  build)
    ARGS="build"
    ;;
  start)
    ARGS="start"
    ;;
esac

info "Starting: next $ARGS  (port ${PORT:-3000})"
exec "$NODE_BIN" "$NEXT_CLI" "$ARGS"