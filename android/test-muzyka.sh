#!/usr/bin/env bash
# Muzyka we wspólnym programie: przejście z filmów, lista z pamięci telefonu, granie w tle i po powrocie do filmów.
set -euo pipefail
pkg=io.github.jkusa87art.video; mus="$pkg/io.github.jkusa87art.music.MainActivity"
fail() { shot blad; adb logcat -d -b crash | tail -40; adb logcat -d -s PakerMusic:V PakerVideo:V AndroidRuntime:E | tail -40; echo "$1"; exit 1; }
# podgląd ekranu także w dzienniku
shot() { adb exec-out screencap -p > "/tmp/site-muzyka-$1.png" || true; ffmpeg -v error -y -i "/tmp/site-muzyka-$1.png" -vf scale=300:-1 -q:v 9 /tmp/s.jpg || true; echo "EKRAN $1 $(base64 -w0 /tmp/s.jpg)"; }
dump() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || true; adb pull /sdcard/u.xml /tmp/u.xml >/dev/null 2>&1 || true; }
spot() { python3 -I -c '
import re, sys
for m in re.finditer(r"<node [^>]*>", open("/tmp/u.xml", encoding="utf-8").read()):
    s = m.group(0); t = re.search(r" text=\"([^\"]*)\"", s).group(1) + "|" + re.search(r"content-desc=\"([^\"]*)\"", s).group(1)
    if re.search(sys.argv[1], t):
        a = [int(x) for x in re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", s).groups()]
        if a[2] > a[0] and a[3] > a[1]: print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2); sys.exit(0)
sys.exit(1)' "$1"; }
tap() { for n in $(seq 1 15); do dump; if p=$(spot "$1"); then adb shell input tap $p; return 0; fi; sleep 2; done; cat /tmp/u.xml; fail "Nie widać: $1"; }
front() { adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' || true; }
on() { for n in $(seq 1 10); do front | grep -q "$1" && return 0; sleep 1; done; front; fail "Na wierzchu nie ma: $1"; }
session() { adb shell dumpsys media_session > /tmp/ms.txt; grep -A14 "$pkg" /tmp/ms.txt | grep -Eq 'state=(PlaybackState \{state=)?(PLAYING|3)'; }
command -v ffmpeg >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg >/dev/null; }
i=0; for n in Pierwszy Drugi; do i=$((i+1)); ffmpeg -v error -y -f lavfi -i "sine=frequency=$((300*i)):duration=180" -metadata title="$n utwor" -metadata artist="Wykonawca $i" -metadata album="Album" "/tmp/$n.mp3"; done
adb root >/dev/null; sleep 3; adb wait-for-device
adb shell mkdir -p /sdcard/Music; adb push /tmp/Pierwszy.mp3 /tmp/Drugi.mp3 /sdcard/Music/ >/dev/null
for n in 1 2 3 4 5 6; do adb shell content call --uri content://media/ --method scan_volume --arg external_primary >/dev/null || true; sleep 3; adb shell content query --uri content://media/external/audio/media --projection title:is_music > /tmp/q.txt || true; [[ $(grep -c utwor /tmp/q.txt) == 2 ]] && break; done
grep -c utwor /tmp/q.txt | grep -qx 2 || fail 'System nie widzi utworów testowych'
adb shell wm size reset; adb shell am force-stop com.google.android.apps.nexuslauncher; adb shell input keyevent HOME; sleep 3 # pasek aplikacji po teście w szerokim oknie
adb shell am force-stop "$pkg"; adb shell pm grant "$pkg" android.permission.READ_MEDIA_AUDIO; adb logcat -c
# 0. osobny program Cała Twoja Muzyka: serduszko przy utworze, wyjście z okna zapisuje dane do przeniesienia
old=io.github.jkusa87art.music; moved=0
if [[ -f stara-muzyka/Music-Android.apk ]]; then
  adb install stara-muzyka/Music-Android.apk >/dev/null; adb shell pm grant "$old" android.permission.READ_MEDIA_AUDIO
  adb shell am start -W -n "$old/.MainActivity" >/dev/null; sleep 20; tap '^Later'; sleep 3; read -r W H < <(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1 | tr 'x' ' ') # 0.7.4 pokazuje informację o połączeniu programów
  adb shell input tap $((W * 187 / 1000)) $((H * 158 / 1000)); sleep 3; tap '^Songs'; sleep 2; shot stara; dump
  p=$(spot '^Drugi utwor') || fail 'Stary program nie pokazuje utworów'; adb shell input tap $((W * 903 / 1000)) "${p#* }"; sleep 1; shot serce # wiersz jest dla systemu jednym przyciskiem, serduszko ma z prawej
  adb shell input keyevent HOME; sleep 3
  adb shell cat "/data/data/$old/files/przenies.json" | grep -q 'mu-fav' || fail 'Stary program nie zapisał danych'; moved=1
fi
# 1. filmy → zakładka „Muzyka” na dole
adb shell am start -W -n "$pkg/.MainActivity" >/dev/null; sleep 8; shot filmy
# powitanie z wyborem języka ma animację, więc uiautomator go nie odczyta: dotykamy „Dalej” w znanym miejscu
read -r W H < <(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1 | tr 'x' ' '); adb shell input tap $((W / 2)) $((H * 935 / 1000)); sleep 4; shot poczatek
# etykieta „Music” jest też kategorią filmów u góry, więc szukamy tej z dolnego paska
for n in $(seq 1 15); do dump; p=$(python3 -I - <<'PY'
import re
best = None
for m in re.finditer(r'<node [^>]*>', open('/tmp/u.xml', encoding='utf-8').read()):
    s = m.group(0)
    if re.search(r'(text|content-desc)="(Music|Muzyka)"', s):
        a = [int(x) for x in re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s).groups()]
        if a[3] > a[1] and (best is None or a[1] > best[1]): best = a
if best: print((best[0] + best[2]) // 2, (best[1] + best[3]) // 2)
PY
) || p=; [[ -n "$p" ]] && break; sleep 2; done
[[ -n "$p" ]] || fail 'Brak zakładki Muzyka'
echo "Muzyka: $p"; adb shell input tap $p; on 'music.MainActivity'; sleep 12; shot ytmusic; echo 'Zakładka Muzyka otwiera muzykę'
# 2. własne pliki
adb shell am start -W -n "$mus" --es open mine >/dev/null; tap '^Drugi utwor'; sleep 3; shot gra
for n in $(seq 1 15); do adb logcat -d -s PakerMusic:V > /tmp/m.log; grep -q 'Playing m' /tmp/m.log && break; sleep 2; done; grep -q 'Playing m' /tmp/m.log || fail 'Utwór z telefonu nie gra'
if [[ $moved == 1 ]]; then dump; spot '^Drugi utwor.*Remove from favou' >/dev/null || { grep -o 'text="[^"]*utwor[^"]*"' /tmp/u.xml; fail 'Ulubione nie przeszły ze starego programu'; }; echo 'Ulubione przeszły ze starego programu'; fi
# 3. powrót do filmów: muzyka gra dalej, a program się nie zamyka
tap '^(Video|Wideo)\|'; on 'video/.MainActivity'; sleep 2; shot powrot; session || fail 'Muzyka ucichła po powrocie do filmów'
adb shell input keyevent HOME; sleep 3; session || fail 'Muzyka nie gra w tle'
adb shell dumpsys activity services "$pkg" | grep -q 'isForeground=true' || fail 'Usługa nie działa na pierwszym planie'
adb shell input keyevent KEYCODE_MEDIA_NEXT; for n in $(seq 1 10); do sleep 1; session || true; grep -q 'description=Pierwszy utwor' /tmp/ms.txt && break; done; grep -q 'description=Pierwszy utwor' /tmp/ms.txt || fail 'Nie przeszło do następnego utworu'
# 4. Wstecz z muzyki wraca do filmów
adb shell am start -W -n "$mus" >/dev/null; sleep 2; adb shell input keyevent KEYCODE_BACK; on 'video/.MainActivity'
# 5. widżet muzyki na ekranie głównym: dodanie, zmiana utworu (gra ostatni z listy, więc wracamy do poprzedniego: pierwsze dotknięcie cofa na początek, drugie zmienia), pauza, a po zamknięciu programu przez system wznowienie tej samej kolejki
wspot() { python3 -I -c '
import re, sys
m = re.search(r"resource-id=\"[^\"]*/" + sys.argv[1] + r"\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", open("/tmp/u.xml", encoding="utf-8").read())
if not m: sys.exit(1)
a = [int(x) for x in m.groups()]; print((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)' "$1"; }
wtap() { dump; p=$(wspot "$1") || fail "Na widżecie nie ma: $1"; adb shell input tap $p; }
quiet() { for n in $(seq 1 10); do sleep 1; session || return 0; done; return 1; }
loud() { for n in $(seq 1 20); do sleep 1; session && return 0; done; return 1; }
adb shell input keyevent HOME; sleep 2; adb shell am start -n "$pkg/.WidgetActivity" --es act pinmusic >/dev/null; tap '^(Add automatically|Add to home screen|Add to Home screen|Add)[|]'; sleep 3; adb shell input keyevent HOME; sleep 2
for n in 1 2 3 4; do dump; wspot mw_play >/dev/null && break; adb shell input swipe $((W * 9 / 10)) $((H / 2)) $((W / 10)) $((H / 2)) 200; sleep 2; done; shot widzet
wspot mw_play >/dev/null || { cat /tmp/u.xml; fail 'Widżetu muzyki nie ma na ekranie głównym'; }
spot '^(Pierwszy|Drugi) utwor' >/dev/null || fail 'Widżet nie pokazuje utworu'
session || { wtap mw_play; loud || fail 'Widżet nie włącza muzyki'; }
was=$(grep -o 'description=[A-Z][a-z]* utwor' /tmp/ms.txt | head -1); wtap mw_next; sleep 2; dump; p=$(wspot mw_prev) || fail 'Brak przycisku poprzedniego utworu'; adb shell "input tap $p; input tap $p"; for n in $(seq 1 10); do sleep 1; session || true; [[ "$(grep -o 'description=[A-Z][a-z]* utwor' /tmp/ms.txt | head -1)" != "$was" ]] && break; done; [[ "$(grep -o 'description=[A-Z][a-z]* utwor' /tmp/ms.txt | head -1)" != "$was" ]] || fail 'Widżet nie zmienia utworu'
was=$(grep -o 'description=[A-Z][a-z]* utwor' /tmp/ms.txt | head -1); wtap mw_play; quiet || fail 'Widżet nie zatrzymuje muzyki'; sleep 1; shot widzet-pauza
adb shell "kill -9 \$(pidof $pkg)" || true; sleep 4; wtap mw_play; loud || fail 'Widżet nie wznawia muzyki po zamknięciu programu'
[[ "$(grep -o 'description=[A-Z][a-z]* utwor' /tmp/ms.txt | head -1)" == "$was" ]] || { grep description /tmp/ms.txt; fail "Po wznowieniu gra inny utwór niż $was"; }; echo 'Widżet muzyki: OK'
# 6. brak pamięci: system zamyka silnik stron, a muzyka gra dalej i okno muzyki wraca samo
adb shell am start -W -n "$mus" --es open mine >/dev/null; sleep 4; session || fail 'Muzyka nie gra przed zamknięciem silnika stron'
app=$(adb shell pidof "$pkg"); engine=$(adb shell ps -A -o PID,NAME | grep -E 'webview.*sandboxed_process' | awk '{print $1}' | tr '\n' ' '); [[ -n "$engine" ]] || fail 'Nie znaleziono silnika stron'
adb shell kill -9 $engine; sleep 2; session || fail 'Muzyka ucichła po zamknięciu silnika stron'
[[ "$(adb shell pidof "$pkg")" == "$app" ]] || fail 'Program zamknął się razem z silnikiem stron'
sleep 5; adb shell am start -W -n "$mus" --es open mine >/dev/null; for n in $(seq 1 10); do sleep 2; dump; spot '^Drugi utwor' >/dev/null && break; done; spot '^Drugi utwor' >/dev/null || fail 'Okno muzyki nie wczytało się od nowa'; echo 'Muzyka gra mimo braku pamięci: OK'
# 7. film z YouTube i przejście do muzyki: bez małego okna. YouTube bywa niedostępny na serwerach testowych, wtedy tylko informacja
adb shell input keyevent KEYCODE_MEDIA_PAUSE; adb shell am start -W -n "$pkg/.MainActivity" --es play jNQXAC9IVRw >/dev/null
film() { adb shell dumpsys media_session | grep -A14 "PakerVideo $pkg" | grep -Eq 'state=(PLAYING\(3\)|3)'; }
gra=0; for n in $(seq 1 15); do sleep 1; film && { gra=1; break; }; done; dump; p=$(spot '^\|?(Music|Muzyka)\|?$') || p=; shot film
if [[ $gra == 1 && -n "$p" ]]; then adb shell input tap $p; on 'music.MainActivity'; sleep 2; shot film-muzyka
  if adb shell dumpsys activity activities | grep -Eiq 'mode=pinned|windowingMode=pinned|mWindowingMode=pinned'; then fail 'Film został w małym oknie po przejściu do muzyki'; fi; echo 'Film nie zostaje w małym oknie: OK'
else echo "POMINIĘTO: film z YouTube (gra=$gra, przycisk muzyki=${p:-brak})"; fi
adb logcat -d -b crash > /tmp/c.log; if grep -Fq "Process: $pkg" /tmp/c.log; then cat /tmp/c.log; exit 1; fi
echo 'Filmy i muzyka w jednym programie: OK'
