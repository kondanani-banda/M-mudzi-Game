#!/usr/bin/env bash
# Installs the APK on the running emulator, starts it and checks it stays up.
set -ex
adb install Mmudzi-*.apk
adb logcat -c
adb shell am start -W -n mw.mmudzi.game/.MainActivity
sleep 45
adb exec-out screencap -p > android-smoke.png
adb shell pidof mw.mmudzi.game
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|Uncaught (TypeError|ReferenceError|SyntaxError)" logcat.txt; then exit 1; fi
# A small copy as run notes, so the screen can be checked without downloading anything.
set +x
convert android-smoke.png -resize 640x -quality 55 jpg:- | base64 -w 0 | fold -w 4000 | head -9 |
  awk '{ printf "::notice title=shot%d::%s\n", NR, $0 }'
