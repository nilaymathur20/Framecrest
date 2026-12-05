#!/usr/bin/env bash
# install.sh - set up the Framecrest Studios app on Linux (WSL) or Windows (Git Bash/MSYS).
#
# Usage:  ./install.sh
#
# It:
#   1. Finds a working Node.js + npm (no-op if already on PATH).
#   2. Installs dependencies for the platform you are actually on.
#   3. Ensures a .env exists (never overwrites one that already has values).
#   4. Makes sure the platform-native Next/SWC and lightningcss binaries exist,
#      so you don't hit "EBADPLATFORM" or "Cannot find module *.linux-x64-gnu.node".
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"

info() { printf '\033[1;34m[install]\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m[ ok ]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[fail]\033[0m %s\n' "$*" >&2; exit 1; }

# ---- detect platform ---------------------------------------------------------
case "$(uname -s)" in
  Linux*)  PLATFORM=linux  ;;
  MINGW*|MSYS*|CYGWIN*) PLATFORM=windows ;;
  *)       PLATFORM=other  ;;
esac
info "Detected platform: $PLATFORM ($(uname -s))"

# ---- Node / npm --------------------------------------------------------------
need_node=1
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  NODE_VERSION="$(node --version 2>/dev/null || echo unknown)"
  NPM_VERSION="$(npm --version 2>/dev/null || echo unknown)"
  info "Using node: $(command -v node) (${NODE_VERSION}, npm ${NPM_VERSION})"
  need_node=0
fi

if [ "$need_node" = "1" ]; then
  warn "node/npm not found on PATH."
  case "$PLATFORM" in
    linux)
      if command -v apt-get >/dev/null 2>&1; then
        warn "Installing Node.js 20 LTS via NodeSource (needs sudo)..."
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - >/dev/null 2>&1 || \
          die "NodeSource setup failed. Install Node.js 20+ manually, then re-run."
        sudo apt-get install -y nodejs >/dev/null 2>&1 || die "apt-get install nodejs failed."
      else
        die "Node.js 20+ is required. Install it (e.g. 'nvm install 20 && nvm use 20') and re-run."
      fi
      command -v node >/dev/null 2>&1 || die "node still not on PATH after install. Open a new shell / 'hash -r'."
      ;;
    windows)
      die "Node.js 20+ is required. Install it from https://nodejs.org and re-run."
      ;;
    *)
      die "Unsupported platform. Install Node.js 20+ manually and re-run."
      ;;
  esac
  info "Now using node: $(command -v node) ($(node --version))"
fi

# Check a usable major version.
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' \
  || warn "Node ${NODE_VERSION:-unknown} detected; this project targets Node 20+."

# ---- dependencies ------------------------------------------------------------
info "Installing dependencies (npm ci if lockfile present, else npm install)..."
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --fund
else
  npm install --no-audit --fund
fi
ok "Dependencies installed."

# ---- .env --------------------------------------------------------------------
if [ -f .env ]; then
  ok ".env already exists (leaving it untouched)."
else
  info "No .env found; creating a template from .env.example if present..."
  if [ -f .env.example ]; then
    cp .env.example .env
    warn "Created .env from .env.example - set ADMIN_EMAIL, ADMIN_PASSWORD_HASH, JWT_SECRET, DATABASE_URL."
  else
    warn "No .env.example either. Create a .env with at least:"
    cat <<'EOF'
# .env (template)
ADMIN_EMAIL=admin@example.com
# Generate with: npx tsx scripts/hash-password.ts   (or your bcrypt hash)
ADMIN_PASSWORD_HASH=
JWT_SECRET=replace-with-a-long-random-string
DATABASE_URL=postgresql://user:pass@localhost:5432/framecrest?schema=public
NEXT_PUBLIC_SITE_URL=http://localhost:3000
EOF
    warn "Created a minimal .env - edit it before running."
  fi
fi

# ---- platform-native binaries ------------------------------------------------
# Next/Turbopack/tailwind use per-OS native binaries (swc, lightningcss).
# If the matching one is missing, install it so the app doesn't fail to start.
ensure_pkg() { # $1=pkg dir, $2=tarball url, $3=confirm file
  local dir="$1" url="$2" marker="$3"
  if [ -f "node_modules/$dir/$marker" ]; then
    ok "Present: $dir"
    return 0
  fi
  info "Installing missing platform binary: $dir"
  local tmp; tmp="$(mktemp -d)"
  if curl -fsSL "$url" -o "$tmp/pkg.tgz"; then
    mkdir -p "node_modules/$dir"
    tar -xzf "$tmp/pkg.tgz" -C "$tmp"
    # package tarballs extract to a top-level "package/"
    local src="$tmp/package"
    [ -d "$src" ] && cp -r "$src/." "node_modules/$dir/" || cp -r "$tmp/." "node_modules/$dir/"
    ok "Installed: $dir"
  else
    warn "Could not download $url (offline?). You may need 'npm install' on this platform."
  fi
  rm -rf "$tmp"
}

if [ "$PLATFORM" = "linux" ]; then
  ensure_pkg "@next/swc-linux-x64-gnu" \
    "https://registry.npmjs.org/@next/swc-linux-x64-gnu/-/swc-linux-x64-gnu-16.5.0.tgz" \
    "next-swc.linux-x64-gnu.node"
  ensure_pkg "lightningcss-linux-x64-gnu" \
    "https://registry.npmjs.org/lightningcss-linux-x64-gnu/-/lightningcss-linux-x64-gnu-1.32.0.tgz" \
    "lightningcss.linux-x64-gnu.node"
else
  ensure_pkg "@next/swc-win32-x64-msvc" \
    "https://registry.npmjs.org/@next/swc-win32-x64-msvc/-/swc-win32-x64-msvc-16.5.0.tgz" \
    "next-swc.win32-x64-msvc.node"
  ensure_pkg "lightningcss-win32-x64-msvc" \
    "https://registry.npmjs.org/lightningcss-win32-x64-msvc/-/lightningcss-win32-x64-msvc-1.32.0.tgz" \
    "lightningcss.win32-x64-msvc.node"
fi

# ---- done --------------------------------------------------------------------
info "Done. Next:  ./run.sh"
exit 0