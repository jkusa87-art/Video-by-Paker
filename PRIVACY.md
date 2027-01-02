# Prywatność – Całe Twoje Wideo i Muzyka by Paker

- Program nie ma własnego serwera i niczego nie zbiera.
- Filmy, listy i wyszukiwanie pochodzą bezpośrednio z YouTube (Google). Korzystanie z nich podlega
  [Warunkom korzystania z YouTube](https://www.youtube.com/t/terms) i [Polityce prywatności Google](https://policies.google.com/privacy).
- Logowanie odbywa się na stronie Google. Program prosi tylko o dostęp do odczytu (`youtube.readonly`): subskrypcje, playlisty, polubione.
  Token jest zapisany na urządzeniu, wygasa po godzinie i można go unieważnić przyciskiem „Wyloguj się” albo na https://myaccount.google.com/permissions.
- Blokada reklam w programie na komputer pobiera listy filtrów z raw.githubusercontent.com (uBlock Origin), filters.adtidy.org (AdGuard) i easylist.to i zapisuje je w folderze danych programu; nie wysyła tam żadnych Twoich danych. Wersja na Androida ma wbudowany prosty filtr bez pobierania czegokolwiek.
- Muzyka: serwisy (YouTube Music, Spotify i inne) otwierają się na własnych stronach, a program nie odczytuje haseł. „Popularne” i szukanie w Audius łączą się z api.audius.co, więc wpisane słowa trafiają do Audius. Własne utwory, listy i ulubione zostają na urządzeniu; Android prosi o dostęp do muzyki dopiero przy własnych utworach.
- Historia oglądania i lista „Do obejrzenia” są zapisane tylko na urządzeniu.
- Android: „Filmy z urządzenia” proszą o dostęp do filmów dopiero po wejściu na tę listę. Pliki, ich nazwy i miejsce zatrzymania zostają na telefonie.
- Pasek na dole pobiera listę innych programów Paker ze strony pakersoft.com (bez ciasteczek).
- Szukanie głosem (Android): mikrofon działa tylko po dotknięciu jego ikony i do końca wypowiedzi. Mowę zamienia na tekst usługa rozpoznawania mowy w systemie (zwykle Google), więc wypowiedź może trafić na jej serwery. Program sam niczego nie nagrywa.

# Privacy – All Your Video and Music by Paker

No own server, no data collection. Videos and lists come straight from YouTube (Google) under the YouTube Terms and the Google Privacy Policy.
Sign-in happens on Google’s page with read-only access; the token stays on the device and expires after an hour. History and “Watch later” stay on the device. On Android, “Videos on this device” asks for access to videos only when you open that list; the files, their names and playback positions stay on the phone. The desktop ad blocker downloads filter lists from raw.githubusercontent.com, filters.adtidy.org and easylist.to without sending your data. The bottom bar loads the list of other Paker programs from pakersoft.com.
Music services (YouTube Music, Spotify and others) open on their own pages and the app does not read passwords. Audius charts and search connect to api.audius.co, so the words you type there go to Audius. Your own songs, playlists and favourites stay on the device.
Voice search (Android) uses the microphone only after you tap its icon. The system speech recognition service (usually Google) turns speech into text, so your words may be sent to its servers. The app itself records nothing.

### Logowanie i przechowywanie danych
Logowanie na TV może zapisać lokalnie token odświeżający, używany do odnowienia dostępu; wylogowanie usuwa go z pamięci aplikacji i próbuje unieważnić go w Google. Na urządzeniach przekazujących wynik przez własny schemat URI aplikacja sprawdza jednorazowy stan i czas rozpoczęcia. Schemat URI i dotychczasowy przepływ tokenowy nie zastępują migracji do Authorization Code + PKCE.
