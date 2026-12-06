# Bootleg: diagnoza i architektura do decyzji

Szczegółowy spis 54 zmian w działaniu aplikacji: [behaviour-changes.md](behaviour-changes.md).
Ten dokument mówi, po co jest narzędzie, dlaczego wydana wersja go nie spełnia i jak powinno działać. Niczego tu nie wdrożyłem. Każdy punkt w części 4 czeka na Twoją decyzję.

## 1. Cel narzędzia

Każdy słuchacz YouTube Music wgrywa swój Takeout i dostaje podsumowanie roku na poziomie Spotify Wrapped albo lepszym. Wynik ma być **prawdziwy i konkretny dla niego**: jego mikrogatunki, jego miasta brzmień, zdjęcia jego artystów, okładki jego utworów. Tylko wtedy karty nadają się do udostępnienia. Dowcip w tekstach działa wyłącznie na trafnych danych. Na pustych albo błędnych ośmiesza produkt, a nie słuchacza.

Wzorcem jakości jest analiza, którą oglądałeś od początku (`public/data/wrapped-2026.json`):
- 260 mikrogatunków;
- miasta brzmień z sensownym udziałem;
- zdjęcia artystów i okładki utworów z Deezera;
- czasy utworów z Deezera i YouTube zamiast zgadywania.

## 2. Dlaczego wydana wersja to porażka

Twoja analiza powstała **offline, skryptem w Pythonie** (`pipeline/`) i miała trzy źródła, których przeglądarka nie ma:

1. **Wiedza wpisana ręcznie pod Twoją bibliotekę.**
   - `microgenres_v2.py` i `taxonomy.py` mają około 800 wpisów: artysta → mikrogatunki i miasto, dla Twoich ~300 artystów.
   - To dlatego Twoja analiza wyglądała świetnie. U obcej osoby ta wiedza nie pomaga.
2. **Zewnętrzne źródła po stronie serwera.**
   - Deezer: zdjęcia artystów, okładki, albumy, czas trwania, liczba fanów.
   - MusicBrainz: tagi gatunków.
   - YouTube: czas filmu.
   - Plik biblioteki z Takeoutu (`music library songs.csv`): czyste nazwy artystów po ID filmu, wszyscy wykonawcy utworu, album.
3. **Ręcznie dociągnięte obrazki**, zapisane na dysku.

Ścieżka w przeglądarce, z której korzysta każdy obcy, miała tylko:
- listę kilkudziesięciu artystów;
- pierwszy lepszy wynik z iTunes dla top 10 utworów i top 15 artystów.

Ja ją przepisałem i ogłosiłem stan skończonym. **Sprawdzałem na złym materiale:** na gotowym demo i na syntetycznych profilach, nigdy na świeżym wgraniu prawdziwego Takeoutu przez przeglądarkę. Efekt:

| Co widzi użytkownik | Przyczyna |
|---|---|
| Kilkanaście mikrogatunków zamiast setek | Gatunki tylko z listy ok. 200 artystów i z iTunes (jeden ogólny gatunek na artystę, tylko dla top 15) |
| Londyn wygrywa z Berlinem | Dokładne nazwy zamiast regexów. Z listy berlińskiej wypadli m.in. Schrotthagen, Lucy, luciid. Brak wiedzy o reszcie niemieckich artystów |
| Artyści mają okładki albumów, utwory bez okładek | iTunes nie ma zdjęć artystów. Okładki tylko dla top 10 utworów, limit 2,6 s na zapytanie |
| Okładka Malika Montany to cudzy singiel | `limit=1`, bez sprawdzenia, czy wykonawca się zgadza. Pierwszy wynik to utwór 730 Huncho z Malikiem gościnnie |
| Fred again.., Ski Aggu bez okładek | Niezweryfikowane. iTunes ich zna. Podejrzenie: limit czasu albo zapytanie z tytułem z YouTube |
| U obcych większość kart w trybie „mało danych” | Bez wiedzy o artystach nie ma scen, miast ani mikrogatunków |
| Teksty brzmią sztucznie | Moje briefy kazały pisać pod każdy możliwy przypadek danych, a dane są ubogie. Teksty łatają dziury zamiast mówić coś o słuchaczu |

Do tego zmiany, których nikt nie zamawiał (pełna lista w spisie). Najważniejsze:
- nowe progi archetypów i flag;
- nowy archetyp „Wolny elektron”;
- usunięta scena „Personal Mix”;
- nie da się wgrać gotowego pliku .json z analizą;
- czytany jest tylko plik historii, bez biblioteki i playlist.

## 3. Architektura, która spełnia cel

Zasada: **w przeglądarce zostaje to, co dotyczy Twojej historii** (kiedy, ile, w jakiej kolejności). **Na serwer idzie tylko lista nazw** artystów i utworów, bez dat i bez historii. Wiedza o artystach rośnie z każdym użytkownikiem.

### 3.1 Odczyt Takeoutu (przeglądarka)
- Historia, jak teraz: rozpoznawana po treści, wiele języków, strumieniowo.
- **Plus plik biblioteki** `music library songs.csv`: czyste nazwy wykonawców, wszyscy artyści utworu i album, po ID filmu. To naprawia „Topic”, „VEVO” i kanały wytwórni u źródła. Robił to skrypt w Pythonie.
- Plus playlisty, jeśli zechcesz z nich korzystać.

### 3.2 Serwis wzbogacania (Twój Worker, `/api/enrich`)
- Wejście: znormalizowane nazwy artystów, a dla każdego 1–3 najczęstsze utwory. Około 150 artystów pokrywa zwykle 85–95% odsłuchów.
- Źródła, odpytywane z serwera (Deezer nie pozwala na zapytania prosto z przeglądarki):
  - **Deezer:**
    - zdjęcie artysty;
    - okładka i album utworu;
    - czas trwania (zamiast zgadywania);
    - liczba fanów (do „Top X% słuchaczy”).
  - **MusicBrainz:** tagi i kraj artysty, z limitem 1 zapytanie/s.
    - Sprawdziłem: Fred again.. ma tagi „uk garage”, „future garage”, „deep house”.
    - Malik Montana nie ma tagów. Jako miejsce urodzenia figuruje Hamburg, więc MusicBrainz nie może sam wyznaczać miasta brzmień.
  - **Last.fm (opcjonalnie):** najbogatsze tagi gatunków. Wymaga darmowego klucza API, który trzymałby Worker.
- **Weryfikacja trafień:** wykonawca z wyniku musi pasować do szukanego, jak `artist_matches` w Pythonie. Koniec z cudzymi okładkami.
- **Wspólna pamięć (Cloudflare KV albo D1):** raz ustalony artysta zostaje zapisany. Drugi użytkownik z tymi samymi artystami dostaje wynik od razu, bez obciążania Deezera i MusicBrainz.

### 3.3 Taksonomia (wiedza)
- Surowe tagi → mikrogatunki z polskimi nazwami → scena → miasto brzmień.
- Ręczna wiedza z `taxonomy.py` i `microgenres_v2.py` (ok. 800 wpisów) przechodzi do TypeScriptu jako **warstwa nadrzędna** dla znanych artystów. Nic z tej pracy nie ginie.
- Miasto z gatunku i sceny, nie z miejsca urodzenia.
- Mikrogatunki liczone ze wszystkich wzbogaconych artystów, ważone odsłuchami, a nie tylko z top 15.

### 3.4 Prywatność
- Zmienia się obietnica: dziś „nic nie wychodzi poza przeglądarkę oprócz zapytań do iTunes”. Po zmianie nazwy artystów i utworów trafiają do Twojego Workera, a on pyta Deezer i MusicBrainz.
- Bez dat, bez historii, bez logowania zapytań.
- Strona prywatności do przepisania (tekst PL przez ChatGPT).

### 3.5 Kryterium odbioru
- **Test złoty:** Twój prawdziwy Takeout, wgrany przez przeglądarkę na żywej stronie, porównany z analizą wzorcową. Porównanie obejmuje:
  - liczbę mikrogatunków;
  - ranking miast;
  - pokrycie okładek i zdjęć;
  - minuty;
  - top 5.
- Do tego 2–3 prawdziwe Takeouty innych osób, jeśli możesz je zdobyć. Syntetyczne profile nie wystarczą.
- „Gotowe” mówię dopiero po tym teście, ze zrzutami.

## 4. Decyzje dla Ciebie

1. **Kierunek:** serwis wzbogacania w Workerze (3.2) czy zostajemy przy samej przeglądarce i iTunes, z poprawkami?
2. **Last.fm:** dodać jako trzecie źródło tagów (darmowy klucz API) czy tylko Deezer i MusicBrainz?
3. **Prywatność:** zgoda na to, że nazwy artystów i utworów przechodzą przez Twój serwer?
4. **54 zmiany ze spisu:** przejdziemy je razem, czy najpierw tylko te z kategorii „utrata” i „zmiana”, a poprawki błędów MVP (np. „rin” łapiące Sabrinę Carpenter) zostawiam?
5. **Wgrywanie gotowej analizy .json:** przywrócić?
6. **Teksty:** nowa runda dopiero po naprawie danych, bo pisanie pod ubogie dane jest częścią problemu?

## 5. Koszt (szacunek)

| Etap | Zakres | Rozmiar |
|---|---|---|
| A | Szybkie poprawki: lista berlińska, weryfikacja okładek, limity czasu | mały, 1 runda |
| B | Odczyt biblioteki CSV z Takeoutu | mały–średni |
| C | Worker `/api/enrich` z Deezerem, MusicBrainz, pamięcią KV | średni–duży |
| D | Przeniesienie taksonomii z Pythona do TS | średni |
| E | Test złoty + poprawki | średni |
| F | Prywatność + teksty (ChatGPT) | mały–średni |

Cloudflare: mieści się w darmowym planie Workers i KV przy tej skali.

## 6. Punkt wyjścia dla etapu kart (decyzja 6.12.2026)

- Nie ma stałej liczby 12 kart.
- Jest pula typów kart. Każdy ma warunek „dane są wystarczająco mocne” i ocenę, jak ciekawy jest dla danego słuchacza.
- Pokazujemy najlepsze, ze stałą kartą otwierającą i zamykającą.
- Ten sam mechanizm dobiera teksty z dużej puli.
- Hasło i README przestają mówić „12 kart”.
