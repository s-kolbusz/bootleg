# Specyfikacja: etap 3, pula kart dobierana do słuchacza, wersja 1

Stan: **zaakceptowana przez Sebastiana 12.12.2026** (z rekomendacjami z rozdziału 12). Linear: SEB-507, z nim SEB-508, SEB-511 i SEB-519 cz. 2.

Źródła ustaleń:
- grillowanie 12.12.2026 (rozdział 2);
- `docs/audit/diagnoza-i-architektura.md`, część 6;
- `docs/audit/przeglad-fable.md`, część 6 (tabela typów kart);
- `docs/spec-ekstrakcja.md`, rozdział 10 (wskaźnik zamiaru).

## 1. Cel i zakres

Dziś każdy słuchacz dostaje te same 12 kart, także wtedy, gdy jego dane na którąś nie wystarczają. Po etapie 3:
- karty są dobierane z puli;
- każda karta ma warunek „dane są wystarczająco mocne” i ocenę ciekawości;
- teksty na kartach są dobierane z puli wariantów z warunkami.

**W zakresie:**
- mechanizm wyboru;
- warunki dla 10 obecnych kart środkowych;
- 10 nowych typów kart;
- panel kart w „Dostosuj”;
- przeliczanie starych wyników;
- pula tekstów;
- hasło i README bez „12 kart”.

**Poza zakresem:**
- zmiana wyglądu obecnych kart (są zamrożone);
- statystyki porównujące słuchaczy;
- wysyłanie czegokolwiek nowego na serwer.

## 2. Ustalenia z grillowania (12.12.2026)

| # | Ustalenie |
|---|---|
| U1 | Pula na start: 10 obecnych kart środkowych z warunkami i 10 nowych typów (7 z przeglądu Fable minus miesiąc szczytu i noc, plus 5 dodanych 12.12). Wstęp i podsumowanie są stałe. Nie ma limitu 12 ani innego górnego limitu. |
| U2 | Karta wchodzi, gdy ma dane i ocenę ciekawości powyżej progu. |
| U3 | Stała kolejność opowieści. Ocena decyduje tylko o tym, czy karta wchodzi, a nie o miejscu. |
| U4 | Progi są ustawiane ręcznie na danych Sebastiana, w jednym pliku. Poprawka po SEB-510. |
| U5 | Karta 11 z sekcją „Zero rozwodu” zostaje bez zmian. „Najwierniejszy wykonawca” to osobna, nowa karta. Gdy jedynka wypada ta sama, pokazują ją obie karty, a tekst może do tego nawiązać. |
| U6 | Zasada zachowania informacji (rozdział 9). |
| U7 | Najwierniejszy wykonawca: najwięcej miesięcy z co najmniej 3 odsłuchami, w całej historii. Remis rozstrzyga łączna liczba odsłuchów. |
| U8 | Pula tekstów: kilkaset wariantów z warunkami i wstawkami. Pisze ChatGPT, ocenia agy, Sebastian akceptuje. |
| U9 | Żaden tekst nie powtarza się w jednym wyniku. Przy równym dopasowaniu wybór zależy od skrótu danych słuchacza. Wynik jest powtarzalny. |
| U10 | Rankingi liczą surowe odsłuchy. Wskaźnik zamiaru służy tylko warunkom kart i tekstom. |
| U11 | Minimum 5 kart środkowych (rozdział 4). |
| U12 | Panel „Dostosuj” pokazuje pominięte karty z powodem. Można je dołączyć, a każdą kartę środkową można też wyłączyć. |
| U13 | Stare zapisane wyniki są przeliczane z zapisanej ekstrakcji. Gdy jej nie ma, słuchacz widzi stary wynik z notką. |
| U14 | Wykonanie w 4 zadaniach (rozdział 11). |

## 3. Pula kart i kolejność

Kolejność jest stała (U3). Obecne karty zachowują swój dzisiejszy porządek, a nowe typy wchodzą obok kart o podobnym temacie. Identyfikatory są stałe: używają ich panel, zapis ustawień, nazwy eksportowanych plików i strona startowa. Obecne karty zachowują identyfikatory z `SLIDE_TITLES` (`src/lib/i18n.ts:82`), nowe dostają identyfikatory w tym samym stylu.

| Poz. | Id | Karta | Obecna? | Dane potrzebne do warunku |
|---|---|---|---|---|
| 1 | `intro` | Rok bez filtra | tak (01), stała | — |
| 2 | `first-track` | Pierwszy utwór roku | **nowa** | odsłuchy z pierwszych dni roku |
| 3 | `minutes` | Minuty, które się uzbierały | tak (02) | minuty w roku |
| 4 | `microgenres` | Mikrogatunki i nagłe zwroty | tak (03) | pokrycie odsłuchów gatunkiem |
| 5 | `cities` | Miasta i nocne odsłuchy | tak (04) | pokrycie odsłuchów miastem |
| 6 | `eras` | Wiek muzyczny i epoki | tak (05) | pokrycie rokiem wydania |
| 7 | `long-forms` | Długie formy: sety i koncerty | **nowa** | zdarzenia `long` w roku |
| 8 | `top-artist` | Quiz i numer jeden | tak (06) | top 3 wykonawców |
| 9 | `top-artists` | Twoja top piątka | tak (07) | top 5 wykonawców |
| 10 | `top-guest` | Ulubiony gość | **nowa** | goście w nagraniach (`recordings.guests`) |
| 11 | `top-tracks` | Pięć utworów na pętli | tak (08) | top 5 utworów |
| 12 | `year-long-track` | Utwór, który przetrwał rok | **nowa** | miesiące z odsłuchem utworu w roku |
| 13 | `searched` | Szukane ręcznie | **nowa** | potwierdzone wyszukiwania w roku |
| 14 | `obsessions` | Maratony i rekordy | tak (09) | pętle, maratony, rekord dnia |
| 15 | `loop-of-year` | Pętla roku | **nowa** | zdarzenia `loop` w roku |
| 16 | `comebacks` | Powroty | **nowa** | dni odsłuchów wykonawcy |
| 17 | `personality` | Archetyp i czerwone flagi | tak (10) | top wykonawców, przewinięcia |
| 18 | `rise` | Awans roku | **nowa** | odsłuchy wykonawców w roku i rok wcześniej |
| 19 | `drop` | Rozstanie roku | **nowa** | odsłuchy wykonawców w roku i rok wcześniej |
| 20 | `discoveries` | Nowe odkrycia i starzy znajomi | tak (11) | top wykonawców roku (karta ma dziś wariant pierwszego roku) |
| 21 | `most-loyal` | Najwierniejszy wykonawca | **nowa** | historia z co najmniej 2 lat |
| 22 | `summary` | Rok w jednej karcie | tak (12), stała | — |

Miesiąc szczytu i prawdziwa noc wypadły z puli (decyzja 12.12): karta 02 już nazywa miesiąc szczytu i ma wykres miesięcy, a karta 04 ma wykres 24 godzin i liczbę nocnych odsłuchów. Pięć kart dodanych 12.12 po tej decyzji: `first-track`, `top-guest`, `year-long-track`, `rise`, `drop`.

**Karty rdzenia:** `minutes`, `top-artist`, `top-artists` i `top-tracks` mają ocenę równą progowi zawsze, gdy mają dane. Bez nich wynik nie jest podsumowaniem roku. Słuchacz może je wyłączyć ręcznie (U12).

## 4. Mechanizm wyboru

Każdy typ karty środkowej ma w jednym module (`src/lib/cards/pool.ts`) definicję:
- `id` z rozdziału 3;
- `hasData(stats) → boolean`, czyli czy karta ma czym się wypełnić bez pustych miejsc;
- `interest(stats) → number`, gdzie 1,0 oznacza dokładnie próg ciekawości;
- `reason(stats)`, czyli klucz powodu pominięcia pokazywany w panelu.

Wybór wygląda tak:
1. `chosen` = karty z `hasData` i `interest ≥ 1`.
2. Jeśli `chosen` ma mniej niż 5 kart, dobieramy karty z `hasData` według `interest` malejąco, aż będzie 5 albo zabraknie kandydatów (U11).
3. Na to nakładamy ustawienia słuchacza: dołączone i wyłączone karty (U12). Ręczne wyłączenie może zejść poniżej 5, nawet do zera kart środkowych. Wtedy zostają wstęp i podsumowanie.
4. Ręczne dołączenie karty, która w danym roku nie ma danych, jest pomijane. Panel pokazuje ją jako „brak danych w tym roku”, a ustawienie zostaje na inne lata.
5. Karty sortujemy według pozycji z rozdziału 3, na początek dokładamy `intro`, a na koniec `summary`.

Istniejąca bramka „za mało muzyki” (`report.tooLittleMusic`) działa jak dziś, przed wyborem kart. Pula dotyczy tylko wyników powyżej niej.

**Gdzie to żyje:**
- `stats` i ocena kart liczą się w workerze, przy budowie datasetu, z `ExtractResult`. Wynik trafia do `WrappedDataset` jako `card_pool: { id, hasData, interest, reason }[]`, razem z nowymi polami dla nowych kart: miesiące wykonawców w całej historii, pętle, długie formy, wyszukiwania, powroty;
- każde przebudowanie datasetu liczy `card_pool` od nowa. Dotyczy to zmiany roku, przełącznika zwykłego YouTube, kanałów i dochodzącego wzbogacania (`App.tsx`: ścieżki, które dziś wołają `persist`);
- ręczne ustawienia słuchacza (`card_overrides: { include: string[], exclude: string[] }`) zapisują się w `SavedResult` obok `includeRegularYt`. Nie są częścią datasetu, więc przebudowa ich nie kasuje;
- lista pokazywanych kart = funkcja wyboru z kroków 1–5, wołana na `card_pool` i `card_overrides` po stronie odtwarzacza;
- `hasData` i `interest` obecnych 10 kart korzystają **tylko z pól datasetu, które istnieją dziś**. Dzięki temu dataset bez `card_pool` (stary zapis, demo, fikcje galerii) da się ocenić w odtwarzaczu (rozdział 8).

**Wszystkie miejsca, które dziś zakładają 12 kart albo indeks:**
- `TOTAL = 12` i `idx === 5` / `TOTAL - 1` w `src/player/Player.tsx` (quiz, ostatnia karta, autoodtwarzanie);
- `totalSlides={12}` w `useCardRenderer.tsx`, `Gallery.tsx` (także `length: 12`), `LandingView.tsx` i `CompareView.tsx`. `StoryCanvas` wypisuje „01 / 12”;
- `SLIDE_TITLES` i `t.slideTitles[idx]` (12 pozycji): nowe karty dostają tytuły PL i EN;
- lista w `ShareSheet` (po indeksie), klucz pamięci podręcznej w `useCardRenderer` (`${idx}`) i nazwy plików eksportu (`slideIds[idx]`). Lista eksportu musi się odświeżać po zmianie kart w panelu;
- `audioKey` i klucze `slide_audio`;
- `renderSlideContent(index, …)` przechodzi na identyfikator;
- `DEMO_SLIDES = [1, 5, 11]` na stronie startowej przechodzi na identyfikatory obecnych kart;
- paleta i tło (`resolveSlidePalette(idx)`, `SlideBackdrop index % 4`) zostają związane z **pozycją na liście pokazywanych kart**, jak dziś. Kolory następują więc po sobie w tym samym rytmie, a dana karta może mieć inny kolor u różnych osób.

## 5. Progi i ocena ciekawości

Wszystkie progi stoją w jednym pliku (`src/lib/cards/thresholds.ts`) z komentarzem, skąd jest każda liczba (U4).

Poniższe wartości są wyjściowe. Wykonawca zadania 1 sprawdza je na danych Sebastiana i raportuje, które karty przechodzą. Próg zmienia się tylko z uzasadnieniem w raporcie.

| Karta | `hasData` | `interest = 1` przy |
|---|---|---|
| `first-track` | eksport ma odsłuch w pierwszych 3 dniach roku | utwór zagrany w roku jeszcze co najmniej 5 razy albo jego wykonawca w top 20 roku |
| `top-guest` | co najmniej 10 odsłuchów nagrań z gościem | gość z ≥ 20 odsłuchami jako gość (liczą się tylko nagrania, w których nie jest głównym wykonawcą) |
| `year-long-track` | co najmniej 6 miesięcy z odsłuchami w roku | utwór (`songKey`, suma wersji) z odsłuchem w ≥ 8 miesiącach roku; remis rozstrzyga liczba odsłuchów |
| `rise` | poprzedni rok w danych; wykonawca z ≥ 20 odsłuchami rok wcześniej (mniej = odkrycie, karta 11) | wzrost o ≥ 200 odsłuchów i co najmniej 2× |
| `drop` | poprzedni rok w danych; wykonawca z ≥ 50 odsłuchami rok wcześniej | spadek o ≥ 70% i o ≥ 40 odsłuchów |
| `long-forms` | co najmniej 3 zdarzenia `long` w roku | 10 zdarzeń `long` |
| `searched` | co najmniej 5 potwierdzonych wyszukiwań w roku | 20 wyszukiwań zakończonych odsłuchem |
| `loop-of-year` | co najmniej jedno zdarzenie z `loopCount ≥ 2` (utwór zagrany 3× z rzędu) | utwór z łącznie ≥ 5 dodatkowymi powtórzeniami (`loopCount`) w roku |
| `comebacks` | wykonawca z zamiarem > 0 i powrotem po ≥ 7 dniach przerwy | co najmniej 3 takie powroty jednego wykonawcy w roku |
| `most-loyal` | co najmniej 24 miesiące z danymi w eksporcie | jedynka ma ≥ 24 miesiące z co najmniej 3 odsłuchami |
| `minutes`, `top-artist`, `top-artists`, `top-tracks` | odpowiednio: minuty > 0, ≥ 3, ≥ 5, ≥ 5 pozycji | rdzeń: zawsze 1 przy danych |
| `microgenres` | `tagged_plays_pct > 0` | `tagged_plays_pct ≥ 40` |
| `cities` | `city_mapped_pct > 0` | `city_mapped_pct ≥ 35` |
| `eras` | `dated_tracks_count ≥ 5` | wykonawca zadania proponuje próg na udziale datowanych odsłuchów |
| `obsessions`, `personality`, `discoveries` | to, czego karta potrzebuje, żeby nie mieć pustych bloków; wykonawca spisuje z kodu karty | wykonawca proponuje próg i uzasadnia go w raporcie |

Ponad progiem `interest` rośnie liniowo z siłą zjawiska (np. wzrost 4× przy progu 2× daje 2,0). Liczy się to tylko przy dobieraniu do minimum 5 i w doborze tekstów.

**Wyniki kontrolne na eksporcie Sebastiana z 4.12, rok 2026** (liczone skryptem 12.12; wykonawca zadania potwierdza je po wdrożeniu):

| Karta | Wynik |
|---|---|
| `rise` | Malik Montana, 130 → 772 |
| `drop` | D.REAL, 80 → 10 (PRO8L3M 254 → 176 nie przechodzi progu) |
| `year-long-track` | „Wendy Darling”, Pezet, 11 z 12 miesięcy |
| `first-track` | „What You Saying”, Lil Uzi Vert, 1.01 o 3:07 |
| `top-guest` | Gibbs, 52 odsłuchy (skrypt z 12.12 podał 50, bo nie łączył pisowni „gibbs” i „Gibbs”) |

Karta gatunkowa przy słabym pokryciu przegrywa z kartą liczbową. Ta zasada pochodzi z przeglądu Fable i daje ją próg pokrycia.

Odsłuchy przy przełączniku zwykłego YouTube i wykluczonych kanałach liczą się dla nowych kart tak samo jak dla rankingów: przez te same zdarzenia, z których powstaje dataset.

## 6. Najwierniejszy wykonawca (SEB-508, SEB-511)

Jak liczymy (U7):
- liczą się odsłuchy wykonawcy rodzaju `play`, `loop` i `long`, bez `skip`;
- datę przeliczamy na czas lokalny po korekcie strefy;
- miesiąc kalendarzowy liczy się, gdy wykonawca ma w nim co najmniej 3 odsłuchy;
- zakres to cała historia eksportu;
- mianownik to liczba miesięcy, w których eksport ma jakiekolwiek dane (`monthsWithData`);
- kolejność: liczba miesięcy malejąco, przy remisie łączna liczba odsłuchów;
- karta pokazuje jedynkę z odsłuchami w każdym roku i 2–3 następnych wykonawców.

Liczby kontrolne z eksportu Sebastiana z 4.12 trafiają do testu na danych syntetycznych o tym samym kształcie:

| Wykonawca | Miesiące | Łącznie odsłuchów |
|---|---|---|
| Taco Hemingway | 48 z 62 | 853 |
| Fred again.. | 46 | 599 |
| PRO8L3M | 30 | 500 |

SEB-508 jest zamknięte, gdy Taco jest jedynką tej karty na danych Sebastiana.

## 7. Wskaźnik zamiaru

Wzór zostaje bez zmian (`src/lib/extract/intent.ts`). Zero oznacza dokładnie: utwór grany jednego dnia, bez wyszukania i bez zapisu. Właśnie to chcemy odfiltrować, więc 9 063 zer to nie wada, gdy wskaźnik służy tylko warunkom (U10).

Zastosowania:
- kandydat do `comebacks` musi mieć zamiar > 0;
- warianty tekstów mogą mieć warunek na zamiar, np. „sam go szukałeś”.

Obecne karty, w tym odkrycia na karcie 11, liczą jak dziś. Zamiar ich nie zmienia, bo są zamrożone.

Zamknięte jest przez to pytanie 3 z `spec-ekstrakcja.md` („wzór i wagi przed etapem statystyk”).

## 8. Panel kart, ustawienia i stare wyniki

**Panel „Dostosuj”, nowa sekcja „Karty” (U12):**
- lista wszystkich kart środkowych w kolejności opowieści;
- każda karta z danymi ma przełącznik;
- karta pominięta automatycznie pokazuje powód z `reason`;
- karta bez danych jest wyszarzona, z powodem i bez przełącznika;
- ustawienia (`card_overrides`) zapisują się w `SavedResult`. Zmiana roku, kanałów i przełącznika zwykłego YouTube ich nie kasuje (rozdział 4, krok 4);
- po zmianie kart odtwarzacz wraca do pierwszej karty, a lista do udostępniania odświeża się;
- teksty sekcji pisze ChatGPT tym samym trybem co inne teksty.

**Stare wyniki (U13).** Zapisany wynik bez `card_pool`:
1. Jeśli jest zapisana ekstrakcja, przeliczamy dataset tą samą drogą co przy zmianie roku. Wzbogacanie wraca z zapisu (`loadEnrichment`), a brakujące dociąga się jak dziś.
2. Jeśli ekstrakcji nie ma, odtwarzacz ocenia 10 obecnych kart z pól datasetu (rozdział 4), a nowe karty mają „brak danych”. W panelu „Dostosuj” pojawia się istniejąca notka z przyciskiem „Wgraj plik”, z nowym tekstem o nowych kartach. Ten sam tryb dotyczy danych demo i fikcji galerii.

## 9. Zasada zachowania informacji (U6)

Każde scalenie, zastąpienie albo usunięcie karty albo jej części wymaga w swojej spec tabeli. Tabela wymienia każdą informację, którą pokazywała stara karta, i wskazuje, gdzie ta informacja ląduje. Bez takiej tabeli zmiana nie wchodzi.

**Nakładanie się nowych kart na obecne.** Obecne karty się nie zmieniają, więc nowa karta nie może powtarzać ich treści. Treść obecnych kart sprawdzona w kodzie 12.12:

| Nowa karta | Co już pokazują obecne karty | Czym nowa karta ma się różnić |
|---|---|---|
| `loop-of-year` | 09: najdłuższa pętla jednego dnia (`longest_loop`), wykryte pętle (`detected_loops`) | utwór z największą sumą pętli w całym roku, a nie rekord jednego dnia. Gdy to ten sam utwór co `longest_loop`, karta mówi o liczbie dni z pętlą |
| `long-forms` | 09: najdłuższe sesje (`longest_sessions`); 02: minuty z ograniczeniem długich form | konkretne sety i koncerty (tytuł, kanał, długość), a nie sesje słuchania |
| `most-loyal` | 11: „Zero rozwodu” (wolumen w roku); 07 i 06: lata obecności wykonawców z top | cała historia, miesiące z odsłuchami (U5). Liczby lat z kart 06/07 nie są powtarzane jako główna treść |
| `comebacks` | 11: starzy znajomi i najregularniejsi (`most_consistent`) | powroty po przerwie w tym roku (przerwa i data powrotu), a nie staż ani regularność |
| `searched` | 11: odkrycia roku | wykonawcy i utwory, po które słuchacz sam sięgnął, a nie nowi w historii |

| `first-track` | brak | — |
| `top-guest` | brak (karty 06/07 liczą głównych wykonawców) | — |
| `year-long-track` | 08: top 5 utworów; 05: utwór każdego sezonu | obecność w miesiącach, a nie liczba odsłuchów ani sezon. Gdy to jedynka z karty 08, karta i tak się pokazuje, a tekst do tego nawiązuje |
| `rise` | 11: odkrycia (wykonawcy nowi w historii); 01 i 12: zmiana łącznych godzin rok do roku | wykonawca znany już rok wcześniej, wzrost jednego wykonawcy, a nie całości |
| `drop` | brak | — |

„Ta sama jedynka co karta 11” (U5) znaczy: jedynka `most-loyal` = pierwszy wykonawca z `veteran_artists`.

Gdy projekt karty w zadaniu 2 albo 3 pokaże, że różnicy nie da się utrzymać, decyzję podejmuje Sebastian przy akceptacji wyglądu.

## 10. Pula tekstów (SEB-519 cz. 2)

**Format.** Jeden plik puli na język: `src/i18n/pool.pl.ts` i `pool.en.ts`. Wariant ma:
- `card`: identyfikator karty;
- `slot`: które miejsce na karcie wypełnia, np. nagłówek albo dopisek;
- `tone`: `classic`, `roast` albo oba;
- `when`: warunki na `stats`, np. gatunek, przedział liczby, udział nocy, zamiar, „ta sama jedynka co karta 11”;
- `weight`: dopasowanie;
- `text`: tekst ze wstawkami `{artist}`, `{n}`, `{month}` itd. Odmiana liczebników idzie przez istniejące `plural`.

**Wybór (U9):**
1. Bierzemy warianty z pasującym `when`.
2. Najwyższy `weight` wygrywa.
3. Remis rozstrzyga skrót: rok, klucze top 3 wykonawców i liczba odsłuchów, mieszane z `card` i `slot`.
4. Wariant użyty już w tym wyniku odpada.
5. Gdy nie zostaje żaden wariant, używamy obecnego tekstu karty jako zapasowego. Nowe karty dostają taki tekst zapasowy w zadaniach 2 i 3, w PL i EN, w obu tonach (`roastCopy.ts` dla tonu `roast`).

**Zakres:** 15–30 wariantów na typ karty, razem 300–500 na język. Pula rośnie partiami po SEB-510.

**Proces:**
- ChatGPT (`codex exec … < /dev/null`) pisze;
- agy ocenia 1–5;
- ChatGPT decyduje o nisko ocenionych;
- Sebastian akceptuje przed wdrożeniem.

Claude nie pisze polskich tekstów.

## 11. Podział na zadania (U14)

| # | Zadanie | Zrobione, gdy |
|---|---|---|
| 1 | Mechanizm: pula, `hasData`/`interest`/`reason` dla 10 obecnych kart, progi, kolejność, minimum 5, `card_pool` i `card_overrides`, wszystkie miejsca z listy w rozdziale 4, sekcja „Karty” w panelu, stare wyniki | testy mechanizmu przechodzą; raport, które karty przechodzą na danych Sebastiana i na fikcjach syntetycznych; zrzuty panelu zaakceptowane |
| 2 | Karty `most-loyal`, `loop-of-year`, `comebacks`, `rise`, `drop`, z danymi, warunkami, tytułem PL/EN i tekstem zapasowym w obu tonach | wygląd zaakceptowany; Taco jedynką `most-loyal`; SEB-508 i SEB-511 zamknięte |
| 3 | Karty `long-forms`, `searched`, `first-track`, `top-guest`, `year-long-track`, z tym samym zakresem co zadanie 2 | wygląd zaakceptowany |
| 4 | Pula tekstów, wybór wariantów, usunięcie „12 kart” z: `src/config/brand.ts`, hasła i komunikatu „za mało muzyki na 12 kart” w `pl.ts`/`en.ts`, README (także linia o galerii) | pierwsza pula zaakceptowana i wdrożona |

Każde zadanie idzie jednym wykonawcą i jednym świeżym recenzentem, z najwyżej jedną pętlą poprawek.

**Dane Sebastiana:** raporty liczymy lokalnie skryptem. Do repo trafiają tylko fikcje syntetyczne.

## 12. Do decyzji Sebastiana przy akceptacji tej spec

1. **Karty rdzenia (rozdział 3).** Minuty, numer jeden, top piątka i utwory przechodzą zawsze, gdy mają dane. *Rekomendacja: tak.* Bez nich wynik nie jest podsumowaniem roku.
2. **Pula angielska.** Aplikacja ma wersję EN. *Rekomendacja:* ta sama pula w EN, pisana przez ChatGPT od zera po angielsku, nie tłumaczona, oceniana tym samym trybem. Jeśli EN ma poczekać, karty EN dostają tylko teksty zapasowe.
3. **Tony.** Są dwa tony, `classic` i `roast`. *Rekomendacja:* każdy wariant ma zaznaczony ton, a jeden tekst może pasować do obu. Pula nie podwaja się automatycznie.
