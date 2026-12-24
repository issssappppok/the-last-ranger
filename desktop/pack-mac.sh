#!/bin/bash
# pack-mac.sh — makes the two Mac apps, for Apple chips and for Intel chips, on Linux or on a Mac: out/The-Last-Ranger-Mac-*.zip
# An app without any signature counts as damaged on a Mac. This gives it one without a name behind it, which costs nothing. On Linux
# that takes rcodesign: cargo install apple-codesign --version 0.29.0 --locked
set -euo pipefail
cd "$(dirname "$0")"; node game.mjs; rm -rf out/mac out/mac-arm64; npx electron-builder --mac dir --arm64 --x64 --publish never
for p in mac-arm64:Apple-Chip mac:Intel; do
  app="out/${p%%:*}/The Last Ranger.app"; zip="$PWD/out/The-Last-Ranger-Mac-${p##*:}.zip"; rm -f "$zip"
  if [ "$(uname)" = Darwin ]; then codesign --force --deep --sign - "$app"; else "${RCODESIGN:-rcodesign}" sign "$app" 2>&1 | tail -n 1; fi
  (cd "$(dirname "$app")" && zip -qry "$zip" "The Last Ranger.app"); ls -la "$zip"
done
