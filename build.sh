#!/usr/bin/env bash
#
# build.sh — build Miniutes and package it as a macOS app + DMG.
#
# Usage:   ./build.sh
# Outputs: dist/Miniutes.app   (inside dist/mac*/Miniutes.app)
#          dist/Miniutes.dmg   (drag-and-drop installer image)
#
# The resulting app bundle is unsigned (ad-hoc), so the first launch on a
# fresh Mac may need: right-click "Miniutes.app" -> Open.
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$REPO_ROOT"

echo "==> [1/6] Installing dependencies (npm ci)"
npm ci

# Ensure the Electron binary exists (npm may skip its postinstall when the
# install script is not allowed by .npmrc's allow-scripts list).
ELECTRON_BIN="node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
if [ ! -x "$ELECTRON_BIN" ]; then
  echo "  -> downloading Electron binary (node node_modules/electron/install.js)"
  node node_modules/electron/install.js
fi

echo "==> [2/6] Rebuilding native modules for the Electron ABI"
npx electron-builder install-app-deps

echo "==> [3/6] Building Next.js production bundle (standalone)"
npm run build

echo "==> [4/6] Staging standalone output (static assets + public)"
rm -rf staging
mkdir -p staging
cp -R .next/standalone/. staging/serve/
cp -R .next/static staging/serve/.next/static
if [ -d public ] && [ -n "$(ls -A public 2>/dev/null)" ]; then
  cp -R public staging/serve/public
fi
# Never ship the developer's local database.
rm -rf staging/serve/data

# Next's standalone trace skips native binaries, so ship the native
# better-sqlite3 bindings explicitly. The package's prebuilds are N-API
# (same binary works for Node and Electron); a node-gyp build under
# build/Release would also be picked up if present.
SQLITE_SRC="node_modules/better-sqlite3"
SQLITE_DST="staging/serve/node_modules/better-sqlite3"
if [ -d "$SQLITE_SRC/prebuilds" ]; then
  mkdir -p "$SQLITE_DST/prebuilds"
  cp -R "$SQLITE_SRC/prebuilds"/. "$SQLITE_DST/prebuilds"/
fi
if [ -f "$SQLITE_SRC/build/Release/better_sqlite3.node" ]; then
  mkdir -p "$SQLITE_DST/build/Release"
  cp "$SQLITE_SRC/build/Release/better_sqlite3.node" "$SQLITE_DST/build/Release/better_sqlite3.node"
fi

echo "==> [4b/6] Smoke-testing the standalone server on Electron's runtime"
SMOKE_PORT="$(( (RANDOM % 20000) + 30000 ))"
SMOKE_DIR="$(mktemp -d)"
if (
  cd "$SMOKE_DIR"
  PORT="$SMOKE_PORT" HOSTNAME="127.0.0.1" \
    MINIUTES_DATA_DIR="$SMOKE_DIR/data" \
    ELECTRON_RUN_AS_NODE=1 \
    "$REPO_ROOT/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" \
    "$REPO_ROOT/.next/standalone/server.js" &
  SERVER_PID=$!
  trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
  for _ in $(seq 1 40); do
    if curl -sf -o /dev/null "http://127.0.0.1:$SMOKE_PORT/"; then
      if [ ! -f data/miniutes.db ]; then
        echo "ERROR: server responded but SQLite DB was not created" >&2
        exit 1
      fi
      echo "    OK: server responded on port $SMOKE_PORT (DB created)"
      exit 0
    fi
    sleep 0.25
  done
  echo "ERROR: standalone server failed to respond" >&2
  exit 1
); then
  echo "    smoke test passed"
else
  echo "ERROR: smoke test failed; aborting packaging" >&2
  rm -rf "$SMOKE_DIR"
  exit 1
fi
rm -rf "$SMOKE_DIR"

echo "==> [5/6] Packaging Miniutes.app + Miniutes.dmg"
npx electron-builder --mac dmg --publish never

echo "==> [6/6] Restoring native modules for the Node (dev) ABI"
npm rebuild better-sqlite3

rm -rf staging

echo ""
echo "Done. Artifacts:"
ls -lh dist/*.dmg 2>/dev/null || true
ls -ld dist/mac*/Miniutes.app 2>/dev/null || true
