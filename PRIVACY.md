# Prywatność – Całe Twoje Wideo by Paker

- Program nie ma własnego serwera i niczego nie zbiera.
- Filmy, listy i wyszukiwanie pochodzą bezpośrednio z YouTube (Google). Korzystanie z nich podlega
  [Warunkom korzystania z YouTube](https://www.youtube.com/t/terms) i [Polityce prywatności Google](https://policies.google.com/privacy).
- Logowanie odbywa się na stronie Google. Program prosi tylko o dostęp do odczytu (`youtube.readonly`): subskrypcje, playlisty, polubione.
  Token jest zapisany na urządzeniu, wygasa po godzinie i można go unieważnić przyciskiem „Wyloguj się” albo na https://myaccount.google.com/permissions.
- Blokada reklam w programie na komputer pobiera listy filtrów z serwerów silnika Ghostery Adblocker (cdn.ghostery.com) i zapisuje je w folderze danych programu; nie wysyła tam żadnych Twoich danych. Wersja na Androida ma wbudowany prosty filtr bez pobierania czegokolwiek.
- Historia oglądania i lista „Do obejrzenia” są zapisane tylko na urządzeniu.
- Android: „Filmy z urządzenia” proszą o dostęp do filmów dopiero po wejściu na tę listę. Pliki, ich nazwy i miejsce zatrzymania zostają na telefonie.
- Pasek na dole pobiera listę innych programów Paker ze strony jkusa87-art.github.io (bez ciasteczek).

# Privacy – All Your Video by Paker

No own server, no data collection. Videos and lists come straight from YouTube (Google) under the YouTube Terms and the Google Privacy Policy.
Sign-in happens on Google’s page with read-only access; the token stays on the device and expires after an hour. History and “Watch later” stay on the device. On Android, “Videos on this device” asks for access to videos only when you open that list; the files, their names and playback positions stay on the phone.

### Logowanie i przechowywanie danych
Logowanie na TV może zapisać lokalnie token odświeżający, używany do odnowienia dostępu; wylogowanie usuwa go z pamięci aplikacji i próbuje unieważnić go w Google. Na urządzeniach przekazujących wynik przez własny schemat URI aplikacja sprawdza jednorazowy stan i czas rozpoczęcia. Schemat URI i dotychczasowy przepływ tokenowy nie zastępują migracji do Authorization Code + PKCE.
