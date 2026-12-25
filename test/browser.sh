#!/bin/sh
# Test exactly what we distribute, or an explicitly supplied unpacked build.
set -eu
cd "$(dirname "$0")/.."
if [ -z "${EXTENSION_DIR:-}" ]; then
    npm run package
    version=$(node -p "require('./src/manifest.json').version")
    EXTENSION_DIR=$(mktemp -d)
    trap 'rm -rf "$EXTENSION_DIR"' EXIT
    unzip -q "dist/neat-tab-sorter-v$version.zip" -d "$EXTENSION_DIR"
    cmp LICENSE "$EXTENSION_DIR/LICENSE"
fi
export EXTENSION_DIR
node --test test/browser.e2e.js
