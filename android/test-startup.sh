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
# Filmy z urządzenia: lista z pamięci telefonu i odtworzenie pliku (obraz z ruchem i dźwięk).
local_videos() {
  command -v ffmpeg >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg >/dev/null; }
  ffmpeg -v error -y -f lavfi -i testsrc=size=640x360:rate=25 -f lavfi -i sine=440 -t 20 -c:v libx264 -profile:v baseline -pix_fmt yuv420p -c:a aac /tmp/paker-test.mp4
  adb root >/dev/null; sleep 3; adb wait-for-device # LocalActivity nie jest dostępna z zewnątrz
  adb shell mkdir -p /sdcard/Movies
  adb push /tmp/paker-test.mp4 /sdcard/Movies/paker-test.mp4 >/dev/null
  for n in 1 2 3 4 5; do
    adb shell content call --uri content://media/ --method scan_volume --arg external_primary || true
    adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Movies/paker-test.mp4 >/dev/null || true
    sleep 3
    adb shell content query --uri content://media/external/video/media --projection _id:_display_name:duration > /tmp/media.txt; cat /tmp/media.txt
    grep -q paker-test /tmp/media.txt && break
  done
  grep -q paker-test /tmp/media.txt || { echo 'Test video not indexed by the emulator'; exit 1; }
  adb logcat -c
  dump() { adb shell uiautomator dump /sdcard/l.xml >/dev/null 2>&1 || true; adb pull /sdcard/l.xml /tmp/l.xml >/dev/null 2>&1 || true; }
  adb shell am start -W -n "$pkg/.LocalActivity" >/dev/null; sleep 3; dump
  grep -Eq 'text="(Allow|Zezwól)"' /tmp/l.xml || { cat /tmp/l.xml; echo 'Permission request missing'; exit 1; }
  adb shell am force-stop "$pkg"
  adb shell pm grant "$pkg" android.permission.READ_MEDIA_VIDEO
  adb shell am start -W -n "$pkg/.LocalActivity" >/dev/null
  for n in $(seq 1 8); do sleep 2; dump; grep -q 'paker-test' /tmp/l.xml && break; done
  spot=$(python3 -I - <<'PY'
import re
m = re.search(r'text="paker-test[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open('/tmp/l.xml', encoding='utf-8').read())
a = [int(x) for x in m.groups()]
print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)
PY
  ) || { cat /tmp/l.xml; adb logcat -d -s PakerVideo:V; echo 'Video list is empty'; exit 1; }
  adb shell input tap $spot
  for n in $(seq 1 15); do sleep 2; adb logcat -d -s PakerVideo:V > /tmp/l.log; grep -q 'Local video playing' /tmp/l.log && break; done
  cat /tmp/l.log
  grep -q 'Local video playing' /tmp/l.log || { adb logcat -d | tail -80; echo 'Local video did not play'; exit 1; }
  if grep -q 'Local video error' /tmp/l.log; then exit 1; fi
  adb logcat -d -b crash > /tmp/video-crash.log
  if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
  echo 'Device video listed and played'
}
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
    if grep -Eiq 'Trending|Na czasie|Subscriptions|Subskrypcje' /tmp/video-startup.xml && ! grep -Eiq 'WebView could not start|Nie można uruchomić komponentu|No internet connection|Brak połączenia z internetem' /tmp/video-startup.xml; then
      adb logcat -d -b crash > /tmp/video-crash.log
      if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
      echo 'Android launch after installation/update showed actual online hub without crash'
      local_videos
      exit 0
    fi
  fi
done
adb logcat -d -b crash || true
cat /tmp/video-resumed.log /tmp/video-startup.xml || true
exit 1
