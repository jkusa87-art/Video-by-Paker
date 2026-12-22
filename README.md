# Całe Twoje Wideo by Paker

**YouTube, Netflix, CDA i filmy z dysku w jednym programie** – na Windows, Androida, Linuksa i w przeglądarce: https://jkusa87-art.github.io/wideo/

- filmy odtwarza **oficjalny odtwarzacz YouTube** (IFrame Player API), więc działają tak jak na YouTube – łącznie z reklamami, chyba że konto ma YouTube Premium,
- wyszukiwanie, „Na czasie”, kanały i playlisty (YouTube Data API v3),
- po zalogowaniu na konto Google (tylko odczyt): subskrypcje z najnowszymi filmami, własne playlisty i polubione filmy,
- „Do obejrzenia” i historia zapisane tylko na urządzeniu,
- wklejony link do filmu, playlisty albo kanału otwiera się od razu,
- 14 języków, motyw jak w systemie / jasny / ciemny, układ na telefon i komputer z przewijaną listą; na telewizorze listy są dzielone na strony.

## Jak to działa

Jedno źródło: interfejs jest stroną w repozytorium [jkusa87-art.github.io](https://github.com/jkusa87-art/jkusa87-art.github.io/tree/main/wideo)
(folder `wideo/`). Program na Windows (`desktop/`, Electron) i aplikacja na Androida (`android/`, WebView) wczytują tę stronę,
więc każda zmiana tam od razu działa wszędzie.

Logowanie: strona Google (OAuth, zakres `youtube.readonly`) otwiera się w przeglądarce systemowej, a po zalogowaniu
`wideo/auth.html` przekazuje token do programu adresem `paker-video://auth?…` (Windows: wpis w rejestrze z instalatora,
Android: filtr intencji). Token żyje godzinę i nie opuszcza urządzenia.

Klucze Google (`CLIENT_ID`, `API_KEY`) są w `wideo/config.js` na stronie.

## Wydanie

Wypchnięcie gałęzi `wydaj-vX.Y.Z` (albo znacznika `vX.Y.Z`) buduje `Video-Windows.exe`, `Video-Android.apk` i `Video-Linux.AppImage`
i dołącza je do wydania.

Licencja: GNU GPL v3. YouTube jest znakiem towarowym Google LLC.

## Standard

Program trzyma się [standardu programów Paker](https://jkusa87-art.github.io/STANDARD.md).

## Blokada reklam
Wersja na komputer ma wbudowany silnik blokady reklam (Ghostery Adblocker z listami EasyList/uBlock), który działa w oknie programu razem z odtwarzaczem YouTube. Wersja na Androida ma prosty filtr żądań reklamowych. Skuteczność zależy od YouTube, który zmienia swój kod, więc listy trzeba odświeżać (komputer robi to sam).

## Własne filmy
Windows: filmy i muzyka z dysku, napisy, DVD-Video i Audio CD. Android: „Filmy z urządzenia” w zakładce „Ty” i w „Serwisach” – pliki z pamięci telefonu, także bez internetu. Program nigdzie ich nie wysyła.

## Serwisy
Widok „Serwisy” otwiera Twitch, Vimeo, Dailymotion, PeerTube, Archive.org, TVP VOD, CDA, Player.pl, Netflix, HBO Max, Disney+ i Prime Video w osobnym oknie programu z własną, zapamiętaną sesją logowania (na komputerze osobna sesja na serwis, na Androidzie wspólne ciasteczka okien serwisów). Na Windows Netflix, HBO Max, Disney+ i Prime Video otwierają się w oknie Microsoft Edge, bo do odtwarzania w oknie programu potrzebny jest podpis VMP wydania.

## Wygoda

- Strona główna z kategoriami (muzyka, gry, wiadomości, nauka i technika, sport, rozrywka) działa bez logowania.
- Wznawianie od miejsca, w którym skończyłeś oglądać (zapis tylko na tym urządzeniu) i pasek postępu na miniaturach.
- Ustawienia (zębatka): język, blokada reklam (komputer), czyszczenie historii, listy „Do obejrzenia” i zapamiętanych miejsc.
- Filtry wyszukiwania (rodzaj, czas trwania, data) i podpowiedzi z historii wyszukiwań.
- Po zakończeniu filmu z listy odtwarza się następny (można wyłączyć w ustawieniach). Skróty: spacja/K, strzałki lub J/L, F, M, N, `/`.
- „Prześlij na telewizor”: na Androidzie otwiera film w aplikacji YouTube (przycisk Cast) lub systemowe odbicie ekranu; na komputerze – Brave/YouTube. Własnego Cast w odtwarzaczu nie ma, bo YouTube na to nie pozwala.
- Timer snu, wybór prędkości odtwarzania, napisy domyślnie włączone, ukrywanie obejrzanych filmów i Shortsów w subskrypcjach, język wyników wyszukiwania oraz kopia zapasowa list (kopiuj/wklej) do przeniesienia na inne urządzenie.
- Kolejka odtwarzania (przycisk na miniaturze i pod filmem; po zakończeniu filmu gra następny z kolejki) oraz foldery kanałów w subskrypcjach (filtr najnowszych filmów po folderze).
- Obraz w obrazie na Androidzie: przycisk pod filmem, a po wyjściu z aplikacji w trakcie odtwarzania film automatycznie przechodzi do małego okna.
- Blokada reklam (Windows/Linux) korzysta z tych samych list co uBlock Origin i Brave, w tym z najświeższych poprawek na reklamy YouTube; listy odświeżają się co 12 godzin. Włączysz ją i wyłączysz w ustawieniach (⚙).
- Serwisy mają ikony pobierane na żywo z ich własnych stron (nic nie jest zapisane w programie); gdy się nie wczytają, widać literę.
- Android TV: ikona w menu telewizora, obsługa pilotem (strzałki, OK, wstecz, klawisze multimedialne), wyraźne zaznaczenie. Na telewizorze logujesz się kodem: telewizor pokazuje kod, a Ty wpisujesz go na telefonie lub komputerze na google.com/device.

### Wydania i bezpieczeństwo
Workflow `Build and verify Video` buduje trzy platformy przed publikacją. APK musi zachować identyfikator, podpis poprzedniego wydania i rosnący versionCode. Plik `SHA256SUMS.txt` pozwala sprawdzić pobranie. Testy lokalne: `node desktop/test-security.cjs` i `node desktop/test-ads.cjs`. Na aktualnym Android System WebView dostęp do funkcji natywnych jest ograniczony do głównej strony aplikacji; niektóre logowania zewnętrznych usług mogą wymagać przeglądarki.

## Odtwarzacz lokalny Windows (2.0.0)
W systemie Windows aplikacja uruchamia własny odtwarzacz offline. Silnik LibVLC jest dołączony do instalatora; nie potrzeba osobnej instalacji kodeków. Dostępne są pliki, foldery, kolejka, napisy, Audio CD i DVD/VIDEO_TS; płyty zabezpieczone nie są gwarantowane. Przycisk YouTube / Online otwiera istniejący interfejs. Aplikację domyślną wybiera użytkownik w ustawieniach Windows. Linux i Android zachowują dotychczasowy interfejs online.
