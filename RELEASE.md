## Wideo / Video by Paker 1.11.1

- Wzmocniono most Android i Electron: dostęp tylko z głównej strony aplikacji, ograniczenie adresów i odrzucanie niezamówionych odpowiedzi logowania.
- Weryfikacja jednorazowego stanu OAuth, ważnego 10 minut. Po zamknięciu procesu rozpocznij logowanie ponownie.
- Oddzielne okna serwisów przyjmują tylko adresy HTTPS danego dostawcy. Niektóre przekierowania logowania mogą wymagać zewnętrznej przeglądarki.
- Bezpieczniejsze odinstalowanie na Windows: usuwa tylko pliki instalatora.
- Wydanie wszystkich platform łącznie, z sumami SHA-256 i porównaniem certyfikatu APK z poprzednim wydaniem.
- Starszy WebView może wymagać aktualizacji systemowego komponentu, aby działały funkcje natywne. Interfejs pozostaje serwowany ze strony projektu.
- Mechanizm OAuth nadal przekazuje krótkotrwały token przez własny schemat URI; pełna migracja do Authorization Code + PKCE wymaga konfiguracji Google. Nie jest to pełna migracja OAuth.

Windows, Linux, Android: zachowane identyfikatory aplikacji oraz nazwy plików aktualizacji.
