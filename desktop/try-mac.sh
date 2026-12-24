#!/bin/bash
# try-mac.sh <disk image> — installs the app as a player would, and says what macOS thinks of it. For the test machines.
set -euo pipefail
dmg="$1"; app="/Applications/The Last Ranger.app"; at="$(mktemp -d)"; pics="$(cd "$(dirname "$0")" && pwd)/out/test"; mkdir -p "$pics"
hdiutil attach "$dmg" -mountpoint "$at" -nobrowse -readonly > /dev/null; ls "$at"; test -L "$at/Applications"
rm -rf "$app"; ditto "$at/The Last Ranger.app" "$app"; hdiutil detach "$at" > /dev/null
info() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"; }
echo "macOS $(sw_vers -productVersion) on $(uname -m); the app is version $(info CFBundleShortVersionString) for $(lipo -archs "$app/Contents/MacOS/The Last Ranger"), needs macOS $(info LSMinimumSystemVersion), $(du -sh "$app" | cut -f1 | tr -d ' ')"
# a broken signature would make macOS call the app damaged, and from there no button leads any further
codesign --verify --deep --strict --verbose=1 "$app"; codesign -dv "$app" 2>&1 | grep -E 'Identifier=|Signature=|flags='
echo "  ok   the signature holds"
# now as if it came out of a browser: this is the moment of "Open Anyway". Only looked at, never a reason to fail.
set +e
sudo spctl --global-enable 2> /dev/null || sudo spctl --master-enable 2> /dev/null; spctl --status
xattr -w com.apple.quarantine "0083;$(printf %x "$(date +%s)");Safari;$(uuidgen)" "$app"; spctl --assess --type execute -vv "$app" 2>&1 | head -4
(open "$app" 2>&1 | head -3) & sleep 14; screencapture -x "$pics/first_open.png"; pgrep -f "The Last Ranger.app/Contents/MacOS" > /dev/null && echo "it opened without asking" || echo "macOS asked first, as described on the front page"
pkill -f "The Last Ranger.app/Contents/MacOS"; killall CoreServicesUIAgent 2> /dev/null
sudo spctl --global-disable 2> /dev/null || sudo spctl --master-disable 2> /dev/null; xattr -dr com.apple.quarantine "$app"; exit 0
