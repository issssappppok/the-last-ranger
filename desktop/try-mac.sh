#!/bin/bash
# try-mac.sh <zip> — installs the app as a player would, and says what macOS thinks of it. For the test machines.
set -euo pipefail
zip="$1"; app="/Applications/The Last Ranger.app"; at="$(mktemp -d)"; pics="$(cd "$(dirname "$0")" && pwd)/out/test"; mkdir -p "$pics"
ditto -x -k "$zip" "$at"; ls "$at"
rm -rf "$app"; ditto "$at/The Last Ranger.app" "$app"; rm -rf "$at"
info() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"; }
echo "macOS $(sw_vers -productVersion) on $(uname -m); the app is version $(info CFBundleShortVersionString) for $(lipo -archs "$app/Contents/MacOS/The Last Ranger"), needs macOS $(info LSMinimumSystemVersion), $(du -sh "$app" | cut -f1 | tr -d ' ')"
# a broken signature would make macOS call the app damaged, and from there no button leads any further
codesign --verify --deep --strict --verbose=1 "$app"; codesign -dv "$app" 2>&1 | grep -E 'Identifier=|Signature=|flags='
echo "  ok   the signature holds"
# and that of the app for the other chip, which this machine cannot start; a Mac with an Apple chip refuses any program whose signature is broken
for z in "$(dirname "$zip")"/The-Last-Ranger-Mac-*.zip; do
  [ "$z" = "$zip" ] && continue; o="$(mktemp -d)"; ditto -x -k "$z" "$o"; codesign --verify --deep --strict "$o/The Last Ranger.app"
  echo "  ok   and that of the app for $(lipo -archs "$o/The Last Ranger.app/Contents/MacOS/The Last Ranger")"; rm -rf "$o"
done
# now as if it came out of a browser: this is the moment of "Open Anyway". Only photographed, never a reason to fail.
set +e
sudo spctl --global-enable 2> /dev/null || sudo spctl --master-enable 2> /dev/null; spctl --status
xattr -w com.apple.quarantine "0083;$(printf %x "$(date +%s)");Safari;$(uuidgen)" "$app"; spctl --assess --type execute -vv "$app" 2>&1 | head -4
(open "$app" 2>&1 | head -3) & sleep 45; screencapture -x "$pics/first_open.png"
sips -s format jpeg -s formatOptions 60 -Z 1100 "$pics/first_open.png" --out "$at.jpg" > /dev/null 2>&1 && { echo "::group::first_open.jpg"; base64 -i "$at.jpg" | fold -w 4000 | sed "s/^/#/"; echo; echo "::endgroup::"; rm -f "$at.jpg"; }
pkill -f "The Last Ranger.app/Contents/MacOS"; killall CoreServicesUIAgent 2> /dev/null
sudo spctl --global-disable 2> /dev/null || sudo spctl --master-disable 2> /dev/null; xattr -dr com.apple.quarantine "$app"; exit 0
