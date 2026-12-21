#!/usr/bin/env bash
set -euo pipefail
pkg=io.github.jkusa87art.video
activity="$pkg/.MainActivity"
if [[ -f previous/Video-Android.apk ]]; then
  adb install previous/Video-Android.apk
  adb install -r Video-Android.apk
else
  adb install Video-Android.apk
fi
adb logcat -c
adb shell am force-stop "$pkg"
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n "$activity" | tee /tmp/video-start.log
grep -q 'Status: ok' /tmp/video-start.log
for i in $(seq 1 12); do
  sleep 3
  adb shell pidof "$pkg" >/dev/null
  adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' >/tmp/video-resumed.log || true
  if grep -Fq "$pkg/.MainActivity" /tmp/video-resumed.log; then
    adb shell uiautomator dump /sdcard/video-startup.xml >/dev/null || continue
    adb pull /sdcard/video-startup.xml /tmp/video-startup.xml >/dev/null
    if grep -Eiq 'Trending|Na czasie|Subscriptions|Subskrypcje|No internet connection|Brak połączenia z internetem|Try again|Spróbuj ponownie' /tmp/video-startup.xml && ! grep -Eiq 'WebView could not start|Nie można uruchomić komponentu' /tmp/video-startup.xml; then
      adb logcat -d -b crash > /tmp/video-crash.log
      if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
      echo 'Android launch after installation/update showed online or offline UI without crash'
      exit 0
    fi
  fi
done
adb logcat -d -b crash || true
cat /tmp/video-resumed.log /tmp/video-startup.xml || true
exit 1
