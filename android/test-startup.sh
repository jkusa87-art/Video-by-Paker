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
# Druga ikona na telewizorze („Cała Twoja Muzyka”) otwiera ten sam program.
adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER "$pkg" > /tmp/tv-icons.txt; cat /tmp/tv-icons.txt
grep -q "MainActivity" /tmp/tv-icons.txt && grep -q "MuzykaActivity" /tmp/tv-icons.txt || { echo 'Television icons missing'; exit 1; }
adb shell am start -W -a android.intent.action.MAIN -n "$pkg/.MuzykaActivity" | tee /tmp/muzyka.txt; grep -q 'Status: ok' /tmp/muzyka.txt; sleep 3
adb shell pidof "$pkg" >/dev/null || { adb logcat -d -b crash; echo 'Music icon crashed'; exit 1; }
adb shell am force-stop "$pkg"
# Filmy z urządzenia: lista z pamięci telefonu i odtworzenie pliku (obraz z ruchem i dźwięk).
local_videos() {
  command -v ffmpeg >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg >/dev/null; }
  ffmpeg -v error -y -f lavfi -i testsrc=size=640x360:rate=25 -f lavfi -i sine=440 -t 180 -c:v libx264 -profile:v baseline -pix_fmt yuv420p -c:a aac /tmp/paker-test.mp4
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
  # przyciski na kierownicy i w słuchawkach trafiają do sesji programu
  adb shell dumpsys media_session | grep -A12 "$pkg" | head -30
  adb shell cmd media_session dispatch pause; sleep 1; adb shell cmd media_session dispatch play; sleep 1; adb shell cmd media_session dispatch next; sleep 2
  adb logcat -d -s PakerVideo:V > /tmp/l.log; for k in pause play next; do grep -q "Media key $k" /tmp/l.log || { cat /tmp/l.log; echo "Media key $k did not reach the player"; exit 1; }; done; echo 'Media keys reach the player'
  adb logcat -d -b crash > /tmp/video-crash.log
  if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
  echo 'Device video listed and played'
  front() { adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity'; }
  widget() { adb shell am start -n "$pkg/.WidgetActivity" --es act "$1" >/dev/null 2>&1; }
  fail() { adb logcat -d -s PakerVideo:V AndroidRuntime:E | tail -60; adb shell dumpsys media_session | grep -A14 "$pkg" | head -40; adb exec-out screencap -p > /tmp/site-fail.png || true; echo "$1"; exit 1; }
  playing() { adb shell dumpsys media_session | grep -A14 "PakerVideo $pkg" | grep -Eq 'state=(PLAYING\(3\)|3)'; }
  # Własne napisy (stary plik w Windows-1250) i powtarzanie A-B.
  python3 -I -c "open('/tmp/paker-napisy.srt','wb').write('1\r\n00:00:00,500 --> 00:02:50,000\r\nZażółć gęślą jaźń\r\n'.encode('cp1250'))"
  adb shell mkdir -p /sdcard/Download; adb push /tmp/paker-napisy.srt /sdcard/Download/paker-napisy.srt >/dev/null
  adb shell content call --uri content://media/ --method scan_volume --arg external_primary >/dev/null || true
  press() { # dotyka elementu o podanym tekście
    local at n
    for n in 1 2 3 4 5 6; do
      dump
      at=$(python3 -I - "$1" <<'PY'
import re, sys
m = re.search(r'text="' + sys.argv[1] + r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open('/tmp/l.xml', encoding='utf-8').read())
if m: a = [int(x) for x in m.groups()]; print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)
PY
      )
      if [[ -n "$at" ]]; then adb shell input tap $at; return; fi
      sleep 2
    done
    cat /tmp/l.xml; adb exec-out screencap -p > /tmp/site-press-fail.png || true; echo "Not on the screen: $1"; exit 1
  }
  # Odtwarzacz co sekundę odświeża pasek, więc uiautomator nie doczeka się bezruchu. Miejsca przycisków podaje sam system.
  tapbar() { # numer przycisku na pasku nad filmem: 1 = A–B, 2 = Napisy
    local at
    adb shell dumpsys activity "$pkg/.PlayerActivity" > /tmp/okno.txt
    at=$(python3 -I - "$1" <<'PY'
import re, sys
up, found = [], []
for l in open('/tmp/okno.txt', encoding='utf-8', errors='replace'):
    m = re.match(r'(\s*)([\w.$]+)\{\S+ (\S+) \S+ (-?\d+),(-?\d+)-(-?\d+),(-?\d+)', l)
    if not m: continue
    d = len(m[1]); a = [int(x) for x in m.groups()[3:]]
    while up and up[-1][0] >= d: up.pop()
    x, y = (up[-1][1], up[-1][2]) if up else (0, 0)
    up.append((d, x + a[0], y + a[1]))
    if m[2] == 'android.widget.Button' and m[3][0] == 'V': found.append((x + (a[0] + a[2]) // 2, y + (a[1] + a[3]) // 2))
# wcześniejsze przyciski (przewijanie o 10 s) należą do samego odtwarzacza
if len(found) >= 2: print(*found[-2:][int(sys.argv[1]) - 1])
PY
    )
    [[ -n "$at" ]] || { grep -n 'Button\|DecorView' /tmp/okno.txt | head -20; adb exec-out screencap -p > /tmp/site-press-fail.png || true; echo "No button $1 above the video"; exit 1; }
    echo "Button $1: $at"; adb shell input tap $at
  }
  hold() { adb shell cmd media_session dispatch pause; sleep 1; }
  go() { adb shell cmd media_session dispatch play; }
  hold; adb logcat -c; tapbar 1; sleep 1; go; sleep 3; hold; tapbar 1; sleep 1; adb exec-out screencap -p > /tmp/site-ab.png || true; go; sleep 12
  n=$(adb logcat -d -s PakerVideo:V | grep -c 'Fragment repeats' || true); echo "Repeats: $n"
  [[ "$n" -ge 2 && "$n" -le 8 ]] || { adb logcat -d -s PakerVideo:V | tail; echo 'A-B repeat does not work'; exit 1; }
  hold; tapbar 1; sleep 1; adb logcat -c; go; sleep 5
  if adb logcat -d -s PakerVideo:V | grep -q 'Fragment repeats'; then echo 'A-B repeat did not turn off'; exit 1; fi
  hold; tapbar 2; sleep 4; adb exec-out screencap -p > /tmp/site-picker.png || true
  press 'paker-napisy[^"]*'; sleep 4
  adb exec-out screencap -p > /tmp/site-napisy.png || true
  adb logcat -d -s PakerVideo:V | grep -q 'Own subtitles 1' || { adb logcat -d | tail -60; echo 'Subtitles were not loaded'; exit 1; }
  tapbar 2; sleep 2; adb shell input keyevent KEYCODE_TAB; sleep 1; adb shell input keyevent KEYCODE_ENTER; sleep 1
  adb exec-out screencap -p > /tmp/site-napisy-okno.png || true; adb shell input keyevent KEYCODE_BACK; sleep 1
  adb shell cat "/data/data/$pkg/shared_prefs/subs.xml" | grep -Eq 'value="-?500"' || { echo 'Subtitle shift was not saved'; exit 1; }
  go; sleep 1; adb exec-out screencap -p > /tmp/site-napisy-film.png || true
  echo 'Own subtitles and A-B repeat work'
  for p in ab napisy napisy-okno napisy-film; do ffmpeg -v error -y -i /tmp/site-$p.png -q:v 6 /tmp/$p.jpg; echo "OBRAZ $p $(base64 -w0 /tmp/$p.jpg)"; done
  # Wygaszony ekran: dźwięk gra dalej w usłudze, a po zapaleniu wraca ten sam film.
  adb shell am force-stop "$pkg"; adb shell pm clear "$pkg" >/dev/null; adb shell pm grant "$pkg" android.permission.READ_MEDIA_VIDEO
  id=$(sed -n 's/.*_id=\([0-9]*\),.*paker-test.*/\1/p' /tmp/media.txt | head -1); film="content://media/external/video/media/$id"
  adb shell settings put secure immersive_mode_confirmations confirmed # dymek systemu o pełnym ekranie zabiera pierwsze Wstecz
  adb logcat -c; adb shell am start -W -n "$pkg/.PlayerActivity" -d "$film" >/dev/null; sleep 4
  adb shell input keyevent KEYCODE_SLEEP; sleep 4
  adb shell dumpsys power | grep -E 'mWakefulness=' ; adb logcat -d -s PakerVideo:V | grep -q 'continues as sound only' || fail 'Sound did not continue with the screen off'
  playing || fail 'Session is not playing with the screen off'
  adb shell dumpsys activity services "$pkg" | grep -q 'isForeground=true' || fail 'Playback service is not in the foreground'
  adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2; playing || fail 'Playback stopped after waking the screen'
  echo 'Sound plays with the screen off'
  # Przyciski widżetu: wstrzymaj, wznów; po zamknięciu programu ▶ otwiera film w małym oknie nad ekranem głównym.
  adb logcat -c; widget toggle; sleep 2; playing && fail 'Widget did not pause'; widget toggle; sleep 2; playing || fail 'Widget did not resume'
  # dotknięcie widżetu przeniosło film do małego okna; obrazek widżetu powiększa je z powrotem, a Wstecz kończy film
  front | grep -q PlayerActivity && fail 'The film did not shrink'; widget open; sleep 3; front | grep -q PlayerActivity || fail 'Widget did not bring the film back'; playing || fail 'The film stopped when enlarged'
  adb shell input keyevent KEYCODE_BACK; sleep 2; playing && { adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'; adb shell dumpsys activity activities | grep -E 'ResumedActivity|Hist '; fail 'Closing the player did not stop the sound'; }
  adb shell input keyevent KEYCODE_HOME; sleep 2
  adb shell am start -n "$pkg/.WidgetActivity" --es act pin >/dev/null; sleep 3; dump; adb exec-out screencap -p > /tmp/site-widget-pin.png || true
  add=$(python3 -I - <<'PY'
import re
s = open('/tmp/l.xml', encoding='utf-8').read()
m = re.search(r'text="(?:Add automatically|Add to home screen|Add to Home screen|Add)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s)
if m: a = [int(x) for x in m.groups()]; print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)
PY
  ) || true
  [[ -n "$add" ]] || { cat /tmp/l.xml; fail 'The launcher did not offer the widget'; }
  adb shell input tap $add; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 2
  adb shell dumpsys appwidget | grep -A4 'Widgets:' | head
  dump; grep -q '/w_play"' /tmp/l.xml || { adb shell input swipe 280 300 40 300 200; sleep 2; dump; } # program ekranu głównego dodaje widżet na następnej stronie
  adb exec-out screencap -p > /tmp/site-widget.png || true
  spot=$(python3 -I - <<'PY'
import re
m = re.search(r'resource-id="[^"]*w_play"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open('/tmp/l.xml', encoding='utf-8').read())
if m: a = [int(x) for x in m.groups()]; print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)
PY
  ) || true
  grep -o '<node[^>]*/w_[^>]*' /tmp/l.xml | sed -E 's/.*text="([^"]*)".*resource-id="[^"]*\/(w_[a-z]*)".*(bounds="[^"]*").*/\2 \1 \3/' || true
  [[ -n "$spot" ]] || { cat /tmp/l.xml; fail 'The widget is not on the home screen'; }
  adb shell input tap $spot; sleep 7
  adb exec-out screencap -p > /tmp/site-widget-playing.png || true
  adb shell dumpsys activity activities | grep -Eiq 'mode=pinned|windowingMode=pinned|mWindowingMode=pinned' || fail 'The widget did not open the small window'
  playing || fail 'The small window is not playing'
  adb shell dumpsys activity activities | grep -E 'topResumedActivity' | head -3
  adb shell am force-stop "$pkg"
  adb logcat -d -b crash > /tmp/video-crash.log
  if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
  echo 'Widget opens the small window over the home screen'
  # Okna serwisów: przyciski Wróć i Zamknij są, znikają, wracają po dotknięciu i zamykają okno; Netflix pokazuje wyjaśnienie.
  site() { adb shell am start -W -n "$pkg/.SiteActivity" --es url "$1" --es id "$2" >/dev/null; }
  shot() { adb exec-out screencap -p > "/tmp/site-$1.png" || true; }
  mkdir -p /tmp/site-shots; adb shell am start -W -n "$activity" >/dev/null; adb shell wm size 1280x600; sleep 2
  # uiautomator czeka na bezruch dłużej, niż przyciski są widoczne, więc szukamy pomarańczowego „Wróć” na obrazie ekranu
  cat > /tmp/orange.py <<'PY'
import struct, sys
d = open('/tmp/s.raw', 'rb').read(); w, h = struct.unpack('<II', d[:8]); o = len(d) - w * h * 4
xs, ys = [], []
for y in range(0, min(h, 220), 2):
    for x in range(0, w // 2, 2):
        i = o + (y * w + x) * 4
        if abs(d[i] - 255) < 6 and abs(d[i + 1] - 122) < 8 and abs(d[i + 2] - 26) < 10: xs.append(x); ys.append(y)
if len(xs) < 150: print('none'); sys.exit()
k = (max(ys) - min(ys)) / 42.0
print(int(max(xs) + 45 * k), int((max(ys) + min(ys)) / 2))
PY
  orange() { adb exec-out screencap > /tmp/s.raw; python3 -I /tmp/orange.py; }
  site https://vimeo.com/ vimeo; sleep 1; o=$(orange); shot vimeo; echo "Buttons: $o"
  [[ "$o" != none ]] || { echo 'Service window has no Back button'; exit 1; }
  sleep 7; o=$(orange); shot hidden; [[ "$o" == none ]] || { echo "Buttons did not hide: $o"; exit 1; }
  adb shell input tap 900 420; sleep 1; o=$(orange); shot back; [[ "$o" != none ]] || { echo 'Buttons did not return after a touch'; exit 1; }
  adb shell input tap $o; sleep 2; front; if front | grep -q SiteActivity; then echo 'Close did not close the service window'; exit 1; fi
  site https://www.netflix.com/ netflix; sleep 2; dump; shot netflix
  grep -Eq 'Google Play' /tmp/l.xml || { cat /tmp/l.xml; echo 'Netflix explanation missing'; exit 1; }
  adb shell wm size reset
  adb logcat -d -b crash > /tmp/video-crash.log
  if grep -Fq "Process: $pkg," /tmp/video-crash.log; then cat /tmp/video-crash.log; exit 1; fi
  echo 'Service windows can be closed'
  # Brak pamięci: system zamyka silnik stron. Program ma działać dalej, a oba okna mają wczytać się od nowa.
  adb shell am start -W -n "$activity" >/dev/null; sleep 6; site https://vimeo.com/ vimeo; sleep 4; adb logcat -c
  was=$(adb shell pidof "$pkg"); engine=$(adb shell ps -A -o PID,NAME | grep -E 'webview.*sandboxed_process' | awk '{print $1}' | tr '\n' ' '); echo "Program $was, silnik stron: $engine"
  [[ -n "$engine" ]] || { adb shell ps -A | grep -i webview || true; echo 'WebView renderer not found'; exit 1; }
  adb shell kill -9 $engine; sleep 6; shot silnik
  adb logcat -d -s PakerVideo:V | tail -5
  [[ "$(adb shell pidof "$pkg")" == "$was" ]] || { adb logcat -d | grep -iE 'render|paker' | tail -30; echo 'The app closed together with the WebView renderer'; exit 1; }
  front | grep -q SiteActivity || { front; echo 'Service window did not come back'; exit 1; }
  adb shell am start -W -n "$activity" >/dev/null; sleep 3; back=0
  for n in $(seq 1 12); do sleep 2; dump; grep -Eiq 'WebView could not start|Nie można uruchomić komponentu' /tmp/l.xml && break; grep -Eiq 'Trending|Na czasie|Subscriptions|Subskrypcje' /tmp/l.xml && { back=1; break; }; done; shot silnik-filmy
  [[ $back == 1 ]] || { cat /tmp/l.xml; echo 'The video page did not reload after the renderer stopped'; exit 1; }
  echo 'The app survives losing the WebView renderer'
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
