# Brief: dwa punkty o wysyłanych danych i przynętach (strona prywatności)

Jesteś autorem polskich tekstów interfejsu aplikacji **Bootleg**. Piszesz tylko teksty, nie zmieniasz plików.

Przeczytaj (tylko do odczytu) blok `privacy.covers` w `src/i18n/pl.ts`. Trzymaj ton reszty: rzeczowy, spokojny, krótkie zdania, „Ty” małą literą w środku zdania.

## Fakty (nie dodawaj nic ponad nie)
- Wykonawców i utwory, które wspólna pamięć serwera już zna, przeglądarka wysyła jako sam klucz: uproszczoną nazwę wykonawcy (małe litery, np. „malik montana”), a dla utworu klucz wykonawcy i uproszczony tytuł.
- Pełną nazwę wykonawcy, do 3 tytułów jego utworów i ID kanałów wysyła tylko dla wykonawców, których pamięć jeszcze nie zna. Do tego wykonawcę i tytuł najczęściej słuchanych utworów (do 100), o ile pamięć ich nie zna, oraz ID filmów z YouTube.
- Każda paczka jest wymieszana mniej więcej po równo z przynętami: kluczami i ID, które pamięć już zna, bo pytali o nie inni.
- Pozycja znana pamięci wygląda dokładnie jak przynęta, więc serwer nie odróżni jej od przynęt.
- Pozycje, których pamięć jeszcze nie zna, mogą się wyróżniać, bo przynęty pochodzą tylko z tego, co pamięć zna.
- Cel wysyłki bez zmian: gatunki, sceny i miasta, zdjęcia wykonawców, okładki, rok wydania i dokładniejsze minuty.

## Zwróć wyłącznie obiekt JSON (bez markdownu):
1. `privacy.covers.items[0]`: nowa wersja pierwszego punktu (co wysyła przeglądarka i po co). 2–3 zdania.
2. `privacy.covers.items[2]`: nowa wersja trzeciego punktu (przynęty), uczciwie o pozycjach nowych dla pamięci. 2–3 zdania.

Poprawna polszczyzna, bez kalek z angielskiego, bez wykrzykników.
