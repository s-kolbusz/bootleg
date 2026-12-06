# Przegląd specyfikacji ekstrakcji (`docs/spec-ekstrakcja.md`), 6.12.2026

Recenzent: Fable, ten sam, który pisał `przeglad-fable.md`. Niczego nie zmieniałem poza tym plikiem. Bez zapytań sieciowych w tej rundzie.

**Na czym mierzyłem:** eksport HTML z 6.12 (historia, wyszukiwania) i eksport z 4.12 (playlisty, biblioteka). Reguły ze specyfikacji zaimplementowałem w skryptach pomiarowych (`/private/tmp/claude-501/s/784335222178/scratchpad/s1.py`, `s2.py`, `s3.py`). Liczby dotyczą roku 2026, chyba że napisano inaczej.

**Werdykt:** specyfikacja dobrze oddaje decyzje i jest bliska gotowości. Przed akceptacją trzeba poprawić cztery reguły, które na danych dają wynik zły albo pusty (punkty 1–4), i dopisać brakujące definicje (część C).

**Sprostowanie do mojego pierwszego przeglądu:** podałem tam 46 pętli i 81 dodatkowych odsłuchów. Po pomiarze z próbą kontrolną (punkt 3) wiem, że około połowa tych trafień to przypadek. Tamta liczba była zawyżona.

---

## A. Reguły, którym dane przeczą (od największego wpływu)

### 1. Długa forma „odstęp ponad 20 min przy nieznanej długości” podwoiłaby minuty roku

- **Co:** rozdział 7 uznaje wpis za długą formę, gdy tytuł zawiera słowo z listy **albo** odstęp przekracza 20 min przy nieznanej długości. Minuty liczy wtedy do następnego wpisu, do 3 h.
- **Dowód:**
  - długość z mediany nagrania ma tylko 35% wpisów muzycznych (65,1% jej nie ma), a długość z Deezera dochodzi dopiero w etapie 2;
  - 483 wpisy mają odstęp ponad 20 min i nieznaną długość; 332 z nich to zwykłe utwory z kanałów „Topic”, po których słuchacz po prostu przestał słuchać;
  - przy limicie 3 h reguła dopisałaby im 48 765 minut. Cały rok we wzorcu ma 53 243 minuty;
  - przykłady spoza „Topic”: „Wac Toja - BOGOTA (Official Video)” 66 min, „Paula Hartmann - Gespenst (visualizer)” 59 min, „Don Toliver - FWU” 22 min.
- **Dowód na część tytułową:** lista słów łapie 175 wpisów, z czego 94 to kanały „Topic”.
  - „mix”: 118 wpisów, 111 z odstępem do 10 min. To „Extended Mix”, „Single Mix”, „Jersey Club Mix”, czyli zwykłe utwory.
  - „set”: 25 wpisów, 9 krótkich, np. „Set Me Free”.
  - „live at”: 12 wpisów, 9 krótkich (pojedyncze utwory z koncertu).
  - Prawdziwe sety: „Boiler Room” 10, „HÖR” 12, „DJ set” 3, „full set” 3.
- **Sprzeczność z decyzją:** D28 mówi „po tytule **i** długim odstępie”. Specyfikacja ma „albo”.
- **Proponowany zapis:**

  > **Długa forma.** Wpis jest długą formą, gdy spełnia wszystkie warunki:
  > 1. kanał nie jest kanałem „… - Topic”;
  > 2. tytuł zawiera jedno z: „Boiler Room”, „HÖR”, „Cercle”, „DJ set”, „full set”, „live set”, „Tiny Desk”, „full album”, „full concert”, albo kanał jest na liście kanałów z setami (Boiler Room, HÖR BERLIN, Cercle, NPR Music, KEXP, F2F DIGITAL TV; lista w pliku danych);
  > 3. odstęp do następnego wpisu wynosi co najmniej 10 min albo wpis jest ostatni w sesji.
  >
  > Słowa „mix”, „set” i „live at” same nie wystarczają.
  > Czas słuchania = min(odstęp, 120 min). Gdy wpis jest ostatni w sesji, czas słuchania = 30 min i pole `estimated: true`.
  > Sam długi odstęp nigdy nie robi z wpisu długiej formy.

  Limit 120 min zamiast 3 h, bo w losowej próbce 14 długich odstępów najdłuższy prawdziwy set miał 91 min, a po secie często jest przerwa. To odstępstwo od D28 (3 h), więc pytanie 1.

### 2. Reguła importu hurtowego nie łapie ani jednego importu

- **Co:** rozdział 8: „ponad 20 pozycji z tą samą sekundą dodania”.
- **Dowód:** największa liczba pozycji w jednej sekundzie to 4. Sekund z ponad 20 pozycjami jest 0. Importy mają odstęp 2–3 s między pozycjami:
  - „Techno Rave”: 150 pozycji w jednym ciągu;
  - „Moje utwory z Shazam”: 139;
  - „AppleMusic”: 98;
  - „The Idol Soundtrack”: 70.
- **Pomiar reguły zastępczej:** ciągi, w których kolejne pozycje dzieli najwyżej 5 s, o długości co najmniej 10, obejmują 457 z 1 004 zapisań. Zmiana progu na 10 s albo długości na 20 daje ten sam wynik, więc reguła jest stabilna. Ręcznie budowane playlisty nie mają ciągów dłuższych niż 5.
- **Proponowany zapis:**

  > **Import hurtowy:** ciąg co najmniej 10 pozycji tej samej playlisty, w którym każdą kolejną pozycję dzieli od poprzedniej najwyżej 5 s. Wszystkie pozycje ciągu dostają `bulk: true`.

### 3. Pętle: reguła „3× ±8%” jest ledwo odróżnialna od przypadku

- **Co:** rozdział 7: odstęp równy co najmniej 3-krotności długości, tolerancja ±8% na powtórzenie.
- **Dowód (6 178 wpisów ze znaną długością; próba kontrolna szuka odstępów równych k + 0,5 długości, czyli na pewno nie pętli):**

| Tolerancja | Limit odstępu | „Pętle” | Próba kontrolna |
|---|---|---|---|
| ±8% całego odstępu | 30 min | 66 | 54 |
| ±8% całego odstępu | 3 h | 163 | 152 |
| ±8% jednej długości | 30 min | 18 | 11 |
| ±10 s | 30 min | 14 | 7 |
| ±5 s | 30 min | 7 | 7 |

  - „±8% na powtórzenie” da się przeczytać na dwa sposoby. W pierwszym (8% całego odstępu) przy 6 powtórzeniach okna pokrywają 96% wszystkich możliwych odstępów, więc pętlą zostaje prawie każda dłuższa przerwa.
  - Nawet w najlepszym wariancie co drugie trafienie to przypadek. Prawdziwych pętli jest w tej próbie około 7, czyli około 20 na cały rok.
  - Specyfikacja nie podaje górnego limitu odstępu ani liczby powtórzeń.
- **Skutek:** D21 dolicza pełne minuty z pętli. Przy obecnym zapisie doliczyłoby głównie przerwy.
- **Proponowany zapis:**

  > **Pętla (kandydat):** długość nagrania znana (Deezer albo mediana nagrania), odstęp g najwyżej 30 min, k = round(g / długość) w zakresie 3–8 oraz |g − k × długość| ≤ 10 s.
  > Wpis dostaje `loopCount: k` i `loopConfidence: "low"`. W rankingu to jedno odtworzenie.
  > Minuty z pętli zapisujemy w osobnym polu `loopExtraSec` i **nie** dodajemy do `listenedSec`. O doliczeniu decyduje etap statystyk.
  > Test złoty raportuje liczbę kandydatów i liczbę trafień próby kontrolnej (k + 0,5).

  To zawęża D21 („minuty z pętli doliczamy”), więc pytanie 2.

### 4. Lista do wzbogacenia: próg „2 odtworzenia w całej historii” daje 4 963 artystów, nie 1 724

- **Co:** rozdział 9 podaje „u Ciebie 1 724 artystów i 82% odsłuchów 2026”.
- **Dowód:** 1 724 to liczba dla progu liczonego **w samym roku 2026** i tylko w YT Music. Według zapisu specyfikacji (cała historia, wszystkie wpisy muzyczne):
  - wykonawców z co najmniej 2 odtworzeniami w całej historii: 4 963 (z 10 301);
  - z nich obecnych w 2026: 2 812;
  - wykonawców z co najmniej 2 odtworzeniami w 2026: 1 913 (z muzyką ze zwykłego YouTube).
- **Sprzeczność:** D13 mówi 1 000–2 000.
- **Proponowany zapis:**

  > **Kandydaci:** wykonawcy z co najmniej 2 odtworzeniami **w roku podsumowania** (u Ciebie 1 913), najwyżej 2 000, plus wykonawcy z zapisanych w tym roku. Wykonawcy tylko z wcześniejszych lat trafiają na drugą listę `enrichQueueBackground`, wzbogacaną w tle po pokazaniu kart.

### 5. Łączenie nagrań po samym tytule skleja różne nagrania w co piątym sprawdzalnym przypadku

- **Co:** rozdział 6: klucz nagrania = wykonawca + oczyszczony tytuł + znacznik wersji.
- **Dowód (kanały „Topic”, wszystkie lata):**
  - 966 grup ma ten sam wykonawca i tytuł pod różnymi ID filmu (liczba 109 w specyfikacji dotyczyła tylko 2026);
  - w 80 grupach znam długość obu filmów; w 18 (22%) długości różnią się o ponad 8 s: „Redbone” 232 i 327 s, „VOGUE” 178 i 144 s, „Piękny świat” 233 i 163 s, „Sebiksy” 186 i 138 s. To różne nagrania bez znacznika w tytule.
- **Proponowany zapis:**

  > Dwa ID filmu z tym samym kluczem łączymy w jedno nagranie, chyba że obie długości są znane i różnią się o ponad 8 s. Wtedy drugie nagranie dostaje klucz z przyrostkiem `#2`, a oba mają ten sam klucz utworu. Po dojściu długości z Deezera łączenie liczymy ponownie.

### 6. Znaczniki wersji: lista jest za krótka, a „live” łapie zwykłe tytuły

- **Dowód (unikalne tytuły z kanałów „Topic”):**
  - znaczniki poza nawiasem są zwykle częścią tytułu: „Live Fast Burn Slow”, „Long As You Live”, „Mix Sałat”, „Flip That”, „Radio”; wyjątkiem jest „remix” (6 przypadków typu „Run My Shit Remix”);
  - zawartość nawiasów, której lista nie obejmuje: „Extended Mix” 29, „Preview” 17, „Extended” 14, „Original Mix” 7, „Radio Mix” 4, „Techno Mix” 4, „RMX” 3, „wersja klubowa” 3, „Extended Version” 3, „Instrumental” 3, „Freestyle” 3, do tego „VIP”, „Rework”, „Flip”, „Cover”, „Demo”;
  - „Original Mix”, „Original Version”, „Album Version”, „Bonus Track”, „Explicit” to to samo nagranie co wersja bez dopisku.
- **Proponowany zapis:**

  > Znacznik wersji rozpoznajemy tylko w nawiasach `()` i `[]` oraz po „ - ” na końcu tytułu. Wyjątek: słowo „remix” lub „rmx” na końcu tytułu także poza nawiasem.
  > **Znaczniki wersji:** remix, rmx, edit, bootleg, flip, rework, VIP, mix (z dowolnym słowem przed: extended, radio, club, techno…), extended, version (poza „original” i „album”), live, session, sped up, slowed, nightcore, acoustic, instrumental, cover, demo, freestyle, preview, remaster, oraz polskie i niemieckie odpowiedniki: wersja, na żywo, akustycznie, akustisch.
  > **Usuwane bez śladu** (to samo nagranie): original mix, original version, album version, bonus track, explicit, clean, „from …”, „z filmu …”.
  > Treść znacznika wchodzi do klucza w całości i znormalizowana („ivory remix” to inne nagranie niż „dropixx remix”).

### 7. Łączenie teledysku z audio trafia w 29% przypadków

- **Dowód:** 2 024 odtworzenia spoza „Topic” mają tytuł „A - T”. Po czyszczeniu ze specyfikacji tylko 597 dostaje klucz istniejącego nagrania z kanału „Topic”. Po usunięciu z obu stron wszystkich nawiasów bez znacznika wersji i dopisków „feat.”: 781.
- **Proponowany zapis:**

  > Do klucza nagrania tytuł wchodzi bez nawiasów, które nie zawierają znacznika wersji, i bez gości („feat.”, „ft.”, „with”) po obu stronach. Wykonawcą w tytule „A, B & C - T” jest pierwszy z listy.
  > Test złoty raportuje, ile odtworzeń spoza „Topic” połączyło się z nagraniem „Topic” (wartość wyjściowa: 781 z 2 024).

### 8. Dopasowanie wyszukiwań: bez granic słów połowa trafień jest fałszywa

- **Dowód (1 036 wyszukiwań w 2026):**
  - dopasowanie po podciągu: 513, w tym „ive” w „native instruments”, „arty” w „partykeys”, „360” w „insta360”;
  - dopasowanie całych słów: 334;
  - całe słowa plus odtworzenie tego wykonawcy w ciągu 10 min: 141;
  - bez tego potwierdzenia zostają nazwy pospolite: „home” 12, „max” 4, „boy” 4, „rag” 4, „&me” 7.
- **Uwaga:** klucz wykonawcy ze specyfikacji ma zwinięte spacje, więc nie nadaje się do porównania słowo po słowie.
- **Proponowany zapis:**

  > Zapytanie i nazwę dzielimy na słowa (małe litery, bez znaków diakrytycznych). Dopasowanie to ciąg pełnych słów zapytania równy wszystkim słowom nazwy wykonawcy albo tytułu.
  > Nazwa jednowyrazowa krótsza niż 5 liter albo będąca pospolitym słowem liczy się tylko wtedy, gdy w ciągu 10 min po wyszukaniu odtworzono tego wykonawcę.
  > Do wskaźnika zamiaru wchodzą tylko dopasowania potwierdzone odtworzeniem. Niepotwierdzone zostają wyłącznie jako licznik „szukałeś X” dla nazw co najmniej dwuwyrazowych.

### 9. Rozmiar wyniku: same zdarzenia mają 13 MB, cel to 10 MB

- **Dowód:** 58 744 wpisy muzyczne w formacie `ListenEvent` z rozdziału 10 to 13,2 MB JSON, bez nagrań (30 015 ID filmów), artystów i zapisanych.
- **Proponowany zapis:**

  > Klucze nagrań i artystów w `events` to liczby (indeksy w tablicach `recordings` i `artists`), a `events` jest zapisane kolumnowo (osobne tablice `t`, `rec`, `kind`, `sec`…). Cel: poniżej 6 MB dla 60 tys. wpisów.

### 10. Łączenie eksportów: okno 1–120 s skleja prawdziwe powtórki

- **Dowód:**
  - w jednym eksporcie jest 8 par tego samego filmu w odstępie 1–120 s. To prawdziwe ponowne włączenia;
  - między eksportami z 4.12 i 6.12 takich par jest 54. Nie ma dowodu, że Google przesuwa czas wpisu: HTML i JSON z 6.12 zgadzają się co do sekundy.
- **Proponowany zapis:**

  > Wpisy łączymy wyłącznie po dokładnym kluczu (ID filmu, sekunda UTC). Pary tego samego filmu odległe o 1–120 s w różnych eksportach zostają jako osobne wpisy, a ich liczbę podaje raport.

- **Wartość oczekiwana do testu:** połączenie eksportów z 4.12 i 6.12 daje 76 169 wpisów (74 480 + 1 689).

### 11. Reguły bez zastrzeżeń

- **Film w tle (okno 6 min):** 65 przypadków. Dla 26 znam długość poprzedniego utworu i w 22 muzyka grała bez przerwy (odstęp równy długości ±10 s). Reguła działa. Doprecyzowanie: w 14 przypadkach między utworami są 2 filmy lub więcej, więc zapis powinien mówić „jeden lub kilka kolejnych wpisów niemuzycznych”.
- **Próg 50 odtworzeń:** bez zastrzeżeń. Symulacja słuchacza bez YT Music na Twoim zwykłym YouTube daje 845 wpisów muzycznych w 2026.
- **Próg sesji:** liczba sesji spada płynnie (15 min: 931, 20 min: 851, 30 min: 763, 45 min: 706). Nie ma progu, „przy którym rozkład jest stabilny”, więc tego pomiaru nie da się rozstrzygnąć. Proponuję wpisać 30 min na stałe i zamknąć punkt 13.2.

---

## B. Decyzje pominięte albo oddane inaczej

| Decyzja | Problem w specyfikacji | Proponowany zapis |
|---|---|---|
| D8 (wybór roku, krótka historia) | Brak reguły. Jest tylko `--year` w narzędziu. | „Rok podsumowania: bieżący rok kalendarzowy według najnowszego wpisu. Gdy ma dane z mniej niż 2 miesięcy, a poprzedni ma co najmniej 50 odtworzeń: poprzedni. Wynik zawiera `historyStart` i dla każdego roku liczbę miesięcy z danymi.” |
| D3 (album z biblioteki) | Rozdział 3 wymienia album, ale format wyniku nie ma na niego pola. | Dodać `Recording.album?: string` i `Recording.inLibrary: boolean`. |
| D17 (słuchacz bez YT Music) | Warunek 5 nie mówi, kiedy słuchacz jest „bez YT Music”. Pomija wspólną pamięć kanałów. | „Warunek 5 działa u każdego. Dodatkowe wejście opcjonalne: lista ID kanałów wykonawców ze wspólnej pamięci.” Pomiar: warunek 5 nie łapie 525 z 1 277 wpisów, które łapią warunki 3–4 (KITSCHKRIEG, Fred again, Taco Hemingway), więc bez listy kanałów ci słuchacze stracą własne kanały artystów. |
| D17 (ile wpisów uznano za muzykę, wykluczenie kanału) | Raport nie ma liczb na warunek ani na kanał. `ListenEvent` nie ma ID kanału, więc wykluczenia nie da się zastosować. | Dodać `ListenEvent.channel` (indeks), `ListenEvent.rule: 1–5` oraz `report.musicByRule` i `report.musicByChannel`. |
| D19 (bez kolejności) | Kolejka jest posortowana po liczbie odtworzeń. Wysłana w tej kolejności zdradza ranking. | „Kolejność w `enrichQueue` służy tylko urządzeniu. Klient wzbogacania tasuje każdą partię przed wysłaniem.” |
| D28 („i”, wykonawca seta, 3 h) | Patrz punkt 1. Brak reguły, kto jest wykonawcą seta. | „Wykonawca długiej formy: część tytułu przed „ \| ” albo przed „: ”, gdy kanał jest na liście kanałów z setami; inaczej według rozdziału 6.” Przykłady: „Fred again.. \| Boiler Room: London”, „Enya Botello \| HÖR - November 17 / 2026”, „Fred again..: Tiny Desk Concert”. |
| D21 (minuty z pętli) | Patrz punkt 3. | — |
| D24 i D25 | D25 nadal mówi o sekcji „dokładniejsze wyniki, razem z JSON”, a D24 zakazuje wspominania o JSON. Specyfikacja jest zgodna z D24. | Poprawić D25 w pliku decyzji. |
| D4 („Do obejrzenia”) | Awaryjna reguła „ponad 80% pozycji niemuzycznych” jest niewykonalna: z 617 pozycji tej playlisty tylko 185 było kiedykolwiek odtworzonych, reszta nie ma tytułu ani kanału. | „Rozpoznanie po nazwie pliku. W polskim eksporcie plik nazywa się po angielsku: `Watch later-filmy.csv`. Dodatkowo po wierszu w `playlist(y).csv`.” |

---

## C. Miejsca, w których wykonawca musiałby zgadywać

1. **Kolejność rozstrzygania rodzaju wpisu.** Proponuję: długa forma, potem przewinięcie, potem pętla, na końcu odtworzenie.
2. **Sesja.** Który odstęp: do dowolnego wpisu czy do następnego wpisu muzycznego? Proponuję: „Sesja kończy się, gdy do następnego wpisu **muzycznego** jest ponad 30 min.” Liczby w punkcie 11 są liczone tak.
3. **Przeliczenie po dojściu długości z Deezera.** Kto je robi i z czego? Proponuję: `ListenEvent.gapSec` (surowy odstęp) zostaje w wyniku, a moduł udostępnia czystą funkcję `retime(result, durations)`, która od nowa liczy `listenedSec`, rodzaj wpisu, pętle i łączenie nagrań.
4. **Usunięte filmy** (tytuł jest adresem, brak kanału; 152 w YT Music). Proponuję: „Są muzyką według warunku 1, mają `artist: null`, `recording: null`, `deleted: true`, liczą się do minut.”
5. **Reklamy.** Rozpoznanie strukturalne, jak dziś: HTML ma dodatkową sekcję „Szczegóły”, JSON niepuste `details`. Nie po tekście „Z Reklam Google”, bo jest tłumaczony.
6. **Rozpoznanie plików CSV „po nagłówku”.** Nagłówki są tłumaczone („Identyfikator filmu”, „Sygnatura czasowa utworzenia filmu z playlisty”). Proponuję rozpoznanie po kształcie: dwie kolumny, pierwsza to 11-znakowe ID, druga to data ISO; biblioteka: kolumny „Song Title” i „Artist Name 1” (te są po angielsku także w polskim eksporcie).
7. **Tytuł „T - A” zamiast „A - T”.** Przykłady z danych: „Liebesbriefe - fyne (Official Video)” na kanale „fyne”, „Baby Gang – Freestyle One Shot Remix - Baby Gang”. Proponuję: „Gdy znormalizowana nazwa kanału równa się jednej ze stron tytułu, ta strona jest wykonawcą.”
8. **Rozdzielanie gości po „x” i „,”.** Tylko ` x ` ze spacjami. Przecinek nie rozdziela, gdy całość jest znaną nazwą („Tyler, The Creator”).
9. **Strefa, skrót dwuznaczny** (CST, IST, BST). Proponuję: „Gdy skrót ma więcej niż jedno znaczenie, wybieramy to, które zgadza się z przesunięciem strefy urządzenia (zimowym albo letnim). Gdy żadne się nie zgadza: jak przy skrócie nieznanym.” „Dzień eksportu” to data najnowszego wpisu.
10. **Trzy warianty minut w raporcie.** Które? Proponuję: (a) przycinanie według rozdziału 7, (b) sztywny limit 5 min, (c) sztywny limit 10 min.
11. **Typy w formacie wyniku.** `Recording`, `Artist`, `SavedItem`, `SearchMatch`, `EnrichCandidate`, `ExtractReport` nie mają pól. Minimum do dopisania:
    - `Recording`: klucz, klucz utworu, tytuł wyświetlany, wykonawca, goście, znacznik wersji, lista ID filmów, album, `inLibrary`, długość i jej źródło, wskaźnik zamiaru;
    - `Artist`: klucz, nazwa wyświetlana, ID kanałów, `collective: boolean` (kanał zbiorczy), pierwszy odsłuch w historii, wskaźnik zamiaru;
    - `SavedItem`: ID filmu, data, liczba playlist, `bulk`, `played`, tytuł i kanał z oEmbed;
    - `ListenEvent`: dodać `channel`, `rule`, `gapSec`, `afterSearch`, `deleted`, `estimated`, `loopExtraSec`.
12. **Wskaźnik zamiaru.** Dla wykonawcy „dni” to dni z dowolnym jego odtworzeniem; „zapis lub biblioteka” to co najmniej jedno jego nagranie. Pomiar wersji wyjściowej: 9 063 z 11 626 nagrań ma wynik 0, a utwór polubiony i zagrany jednego dnia (172 nagrania) ma ten sam wynik 0,25 co niepolubiony zagrany w dwa dni (1 269). Jako wersja wyjściowa wystarczy, ale porządkuje słabo.
13. **Kanały zbiorcze.** „I podobne” wymaga listy. Proponuję plik danych z pozycjami: Release, Various Artists, Verschiedene Interpreten, Różni wykonawcy, Unknown Artist.
14. **Wykonawca z nazwy kanału (krok 4).** Słowa „Music” i „TV” odrzucą „NPR Music” i „MaxFloRec TV” jako wykonawców, co jest poprawne, ale wtedy wpis nie ma wykonawcy, a D28 każe przypisać minuty wykonawcy seta. Rozwiązuje to reguła z tabeli w części B.
15. **Wykluczenia niemuzyczne z obecnego kodu** (`NON_MUSIC_RE`, `classify.ts:34`). Specyfikacja wymienia `classify.ts` i nie mówi, czy lista zostaje. Pomiar: w warunkach 2–4 łapie 5 wpisów na 1 277. Proponuję zostawić ją tylko dla warunków 4 i 5.

---

## D. Testowalność kryteriów testu złotego

| Kryterium | Czy mierzalne | Proponowany zapis |
|---|---|---|
| „Top 5 wykonawców i utworów zgodne” | Nie. We wzorcu 5. i 6. artystę dzieli 1 odsłuch (Kaz Bałagane 215, Louis Villain 214). Mój pomiar według nowych reguł: Taco Hemingway 235, Louis Villain 214, Fred again.. 210, Kaz Bałagane 207. | „Pierwszych 5 pozycji wzorca mieści się w pierwszych 7 pozycjach wyniku, a pozycje 1 i 2 są identyczne. Różnica liczby odtworzeń każdego z nich najwyżej 10% albo wyjaśniona.” |
| „Minuty ±5%, każda różnica wyjaśniona” | Częściowo. Brak punktu odniesienia dla nowych składników. | „Minuty bez długich form i bez pętli: 53 243 ±5%. Długie formy i pętle raportowane osobno.” |
| „Liczba odtworzeń, przewinięć, sesji, pętli i długich form” | Wzorzec ma tylko odtworzenia (16 835) i przewinięcia (1 208). Sesji, pętli i długich form nie ma. | „Odtworzenia 16 835 ±3%, przewinięcia 1 208 ±10%. Sesje, pętle i długie formy: wartości zapisane po pierwszym przebiegu i sprawdzone ręcznie, potem pilnowane testem regresji.” Mój pomiar: 16 505 odtworzeń, 1 251 przewinięć, 763 sesje. |
| „Zgodność godzin, letnie nocne z 527 na 784” | Tak, po doprecyzowaniu. | „YT Music, 29.03–24.10.2026, godziny 0–4 po korekcie: 784 ±3%.” |
| „Zero cudzych przypisań w top 50, ręcznie” | Tak, jeśli jest co podpisać. | „Narzędzie zapisuje `top50-review.csv` (wykonawca, tytuł, ID filmu, surowy kanał, surowy tytuł). Sebastian zaznacza błędy. Wynik zerowy zapisujemy w repozytorium jako wzorzec.” |
| „Eksport z 6.12: te same miary najwyżej o 3%” | Tak dla liczb, nie dla rankingów. | „Miary liczbowe ±3%. Top 5: te same pozycje 1 i 2.” |
| „Oba eksporty razem: połączenie odzyskuje wpisy” | Tak. | „76 169 wpisów po połączeniu.” |
| Cel „poniżej 15 s” i „poniżej 10 MB” | Tak, ale 10 MB jest nierealne w obecnym formacie (punkt 9). | Po zmianie formatu: 6 MB. |

Brakuje kryterium dla tego, co specyfikacja dodaje ponad wzorzec. Proponuję dopisać trzy liczby kontrolne:
- 0 importów hurtowych pominiętych w czterech playlistach z punktu 2;
- 114 odsłuchów „Release - Topic” bez wykonawcy;
- co najmniej 781 połączeń teledysku z audio.

---

## E. Pytania do decyzji (od największego wpływu)

1. **Długie formy:** zgoda na warunek łączny (kanał spoza „Topic”, słowo albo kanał z listy, odstęp co najmniej 10 min) i limit 120 min zamiast 3 h? Bez tego minuty roku się podwajają.
2. **Pętle:** zgoda, że minuty z pętli idą do osobnego pola i nie wchodzą do minut roku, dopóki nie mamy długości z Deezera? Dziś co drugie trafienie to przypadek.
3. **Lista do wzbogacenia:** próg liczony w roku podsumowania (1 913 artystów), a starsi artyści w tle? Czy mimo wszystko cała historia (4 963)?
4. **Łączenie eksportów:** tylko dokładny klucz, bez okna 1–120 s?
5. **Słuchacze bez YT Music:** czy ekstrakcja ma dostać listę kanałów artystów ze wspólnej pamięci już w etapie 1? Bez niej warunek 5 gubi około 40% ich muzyki (525 z 1 277 w symulacji).
6. **Top 5 w teście złotym:** zgoda na „pierwszych 5 wzorca w pierwszych 7 wyniku, pozycje 1 i 2 identyczne”?
7. **Wersje:** czy „Extended Mix”, „Radio Edit” i „Instrumental” to osobne pozycje w rankingu, jak remix? W danych „Extended Mix” i „Extended” to 43 tytuły.
8. **Sesja:** 30 min na stałe?
9. **Wyszukiwania:** do wskaźnika zamiaru tylko te potwierdzone odtworzeniem w ciągu 10 min (141 w 2026)?
10. **Te same tytuły o różnej długości** („Redbone” 232 i 327 s): rozdzielać na osobne nagrania, gdy długości różnią się o ponad 8 s?
11. **Wykluczenia niemuzyczne** (podcast, wywiad, stand-up w tytule): zostają dla warunków 4 i 5?
12. **Dryf historii po stronie Google:** w dwa dni zmieniło się 2,2% wpisów. Czy mierzymy go dalej, np. eksportem za tydzień i za miesiąc, żeby wiedzieć, czy tolerancja 3% wystarczy dla eksportów odległych w czasie?
