#!/bin/sh
# Builds dist/neat-tab-sorter-v<version>.zip for the Chrome Web Store from src/ (plus the license),
# using the version in src/manifest.json.
set -eu
cd "$(dirname "$0")"

VERSION=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' src/manifest.json)
ZIP="dist/neat-tab-sorter-v$VERSION.zip"

# Use the same bytes in a local build, CI and a later approved release.
# Normalize the staging copy, never the working tree.
export TZ=UTC LC_ALL=C
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp -R src "$stage/src"
cp LICENSE "$stage/src/"
(
    cd "$stage/src"
    find . -type f ! -name '.DS_Store' -exec chmod 644 {} + -exec touch -t 200001010000 {} +
    find . -type f ! -name '.DS_Store' | sort | zip -q -X -0 -@ ../package.zip
)
mkdir -p dist
mv "$stage/package.zip" "$ZIP"
echo "Created $ZIP"
shasum -a 256 "$ZIP"
