# Przegląd niezależny: ekstrakcja z Takeoutu i architektura (6.12.2026)

Recenzent: świeży agent, bez udziału w poprzednich etapach. Niczego nie zmieniałem w kodzie.

**Na czym mierzyłem**
- Eksport A (6.12): tylko historia, 74 480 wpisów.
- Eksport B (4.12): historia (74 210 wpisów), playlisty, biblioteka CSV.
- Analiza wzorcowa: `yt-wrapped/public/data/wrapped-2026.json`.
- Sieć: 24 zapytania (Deezer, MusicBrainz, oEmbed YouTube), próbka 12 artystów. To mała próbka, wyniki z niej traktuj jako sygnał, nie pomiar.
- Skrypty pomiarowe: `/private/tmp/claude-501/s/784335222178/scratchpad/` (`m1.py`–`m12.py`, `net.py`).

**Czego nie dało się sprawdzić**
- Eksportu w innym języku i eksportu JSON (mam tylko polski HTML jednej osoby).
- Podcastów w YT Music (w tej historii praktycznie ich nie ma).
- Aktualnych limitów darmowego planu Cloudflare (podaję z pamięci, do potwierdzenia w dokumentacji).

---

## 1. Co się potwierdziło

| Twierdzenie | Mój pomiar | Wynik |
|---|---|---|
| Wpisy: 52 798 YT Music, 21 682 YouTube; lata i liczby roczne | identycznie | zgodne |
| Tabela odstępów (YT Music 2026) | 1 565 / 1 094 / 12 343 / 892 / 584 | zgodne co do sztuki |
| Strefa: stałe UTC+1 także latem | lato: 48 par z przesunięciem +60 min, 1 para z +120; zima: 23 pary z +60 | zgodne (dokument podaje 55 i 35, różnica wynika z szerokości okna dopasowania) |
| 91,4% wpisów YT Music to kanały „Topic” | 91,36% (wszystkie lata), 91,33% (2026) | zgodne |
| Kolejność ustalania wykonawcy 91,6 / 3,0 / 4,6 / 0,8% | 91,3 / 3,8 / 4,1 / 0,6% + 0,2% usuniętych | zgodne w granicach definicji |
| Zwykły YouTube: 1 476 wpisów „Topic”, 2 079 filmów znanych z YT Music | identycznie | zgodne |
| Reklamy 5, wpisy bez ID filmu 27 | identycznie (27 to wpisy `/post/`) | zgodne |
| Usunięte filmy: 862 | 857 (705 YouTube, 152 YT Music) | drobna różnica |

Drobne niespójności w dokumentach: `takeout-historia-fakty.md` podaje 91,4%, a `ekstrakcja-decyzje.md` 91,6% dla tego samego kroku.

---

## 2. Ustalenia, od największego wpływu na wynik

### 2.1 Założenie „150 artystów pokrywa 85–95% odsłuchów” jest fałszywe dla wzorcowego słuchacza

- **Co:** `diagnoza-i-architektura.md`, pkt 3.2, opiera rozmiar wejścia do Workera na tym założeniu.
- **Dowód (YT Music 2026, 16 479 wpisów, 4 665 kanałów-wykonawców):**

| Najwięksi artyści | Pokrycie odsłuchów |
|---|---|
| 50 | 31,1% |
| 150 | 44,3% |
| 500 | 62,2% |
| 1 000 | 73,2% |

  - 2 941 artystów ma dokładnie 1 odsłuch.
  - Artyści z co najmniej 3 odsłuchami: 1 021, pokrywają 73,5%.
  - Analiza wzorcowa potwierdza skalę: `unique_artists: 4656`, `one_play_artists: 2843`.
- **Skutek:** żeby mikrogatunki i miasta były „ze wszystkich artystów, ważone odsłuchami”, trzeba wzbogacić około 1 000 artystów na osobę, nie 150. To zmienia wykonalność (pkt 2.3).
- **Zalecenie:** przyjąć próg „co najmniej 3 odsłuchy” albo „do 75% odsłuchów” jako wejście do wzbogacania. Reszta ogona idzie do statystyk liczbowych (ilu jednorazowych), bez gatunków.

### 2.2 Dwa eksporty z odstępem dwóch dni różnią się o ponad 2% wpisów

- **Co:** Takeout gubi losowe wpisy. Każdy eksport ma inne dziury.
- **Dowód:** w okresie wspólnym (do 4.12, 05:30):
  - 1 689 wpisów jest w B, a nie ma ich w A;
  - 1 623 wpisy są w A, a nie ma ich w B;
  - dziury są w środku sesji, np. 2.10.2026 11:42 „Krok” (Szczyl) jest w B między „Cry Baby Cry” a „Gdzieś indziej”, w A go nie ma;
  - dotyczy wszystkich lat (2022–2026) i obu produktów; 653 z tych filmów nie występują w A ani razu.
- **Skutek:**
  - ten sam człowiek po ponownym eksporcie dostanie inne liczby (około ±2%), a remisy w rankingach mogą się odwrócić;
  - odstęp po zgubionym wpisie wygląda jak „długi utwór” albo pętla;
  - test złoty na eksporcie z 6.12 nie odtworzy wzorca co do sztuki, bo wzorzec powstał z eksportu z 4.12 (`pipeline/extract_takeout.py:106`).
- **Zalecenie:**
  - test złoty robić na tym samym pliku, z którego powstał wzorzec, albo przyjąć tolerancję 2–3%;
  - scalanie kilku eksportów po kluczu (ID filmu, czas) daje pełniejszą historię; obecny kod już scala wiele plików (`behaviour-changes.md` #3);
  - nie obiecywać w tekstach liczb „co do odsłuchu”.

### 2.3 Wykonalność wzbogacania: limity i trafność źródeł

- **MusicBrainz.**
  - 1 zapytanie/s to limit na adres IP, a Worker wychodzi ze wspólnych adresów Cloudflare. W mojej próbie 1 z 4 zapytań w odstępie 1,2 s dostało 503.
  - 1 000 artystów to co najmniej 17 minut przy zimnej pamięci. Użytkownik tyle nie poczeka.
  - Dopasowanie po samej nazwie jest niebezpieczne: „Yemi” (1 odsłuch, utwór „Way That It Was”) zwraca z oceną 100 Yemi Alade z Nigerii, z tagami afrobeats.
  - Małe polskie i niemieckie nazwy nie mają tagów (dokument sam to pokazuje na Maliku Montanie).
- **Deezer.**
  - Limit 50 zapytań na 5 s na adres IP.
  - Ścisłe wyszukiwanie `artist:"…" track:"…"` w próbce 10 artystów z ogona: 4 trafienia, 6 pustych wyników (Yemi, AVENEW, St. Elmo, Boski Heniek, Cesa, PSR; dwa ostatnie mają po 5–10 odsłuchów).
  - Deezer nie ma mikrogatunków. Gatunki albumów są ogólne, jak w iTunes.
  - Twierdzenie „Deezer nie pozwala na zapytania prosto z przeglądarki” jest nieścisłe: brak nagłówka `Access-Control-Allow-Origin`, ale `output=jsonp` działa (sprawdzone). To opcja, nie zalecenie: JSONP wykonuje cudzy skrypt na stronie.
- **Cloudflare (z pamięci, do potwierdzenia):** darmowe KV ma limit około 1 000 zapisów dziennie, a darmowy Worker około 50 zapytań wychodzących na jedno wywołanie. Jeden nowy użytkownik z 1 000 artystów wyczerpuje dzienny limit zapisów KV. Zdanie „mieści się w darmowym planie Workers i KV” w pkt 5 diagnozy wymaga sprawdzenia; D1 ma znacznie wyższy limit zapisów.
- **Zalecenie:**
  1. Wzbogacanie dwufazowe. Faza szybka (Deezer: zdjęcia, okładki, czasy dla topów) przed pokazaniem kart. Faza wolna (tagi dla ogona) w kolejce w tle, zapisywana do wspólnej pamięci.
  2. Zasiać pamięć przed startem: zrzut danych MusicBrainz jest publiczny i można go wgrać hurtem, bez limitu 1/s.
  3. Kluczem pamięci zrobić **ID kanału YouTube** (dla „Topic” jest stałym identyfikatorem wykonawcy) i **ID filmu** dla utworu, nie nazwę. To usuwa pomyłki imienników i wariantów pisowni.
  4. Tożsamość artysty potwierdzać parą artysta + utwór, nigdy samą nazwą.
  5. Dla ogona bez tagów: gatunek z artystów powiązanych w Deezerze (`/artist/{id}/related`) albo jednorazowe opisanie artysty modelem językowym, zapisane we wspólnej pamięci. Ręczna wiedza z `taxonomy.py` była w praktyce właśnie tym.

### 2.4 Wzorzec też ma dziury, a kryterium odbioru tego nie uwzględnia

- **Dowód (`wrapped-2026.json`):**
  - `tagged_plays_pct: 49.6`, `city_mapped_pct: 45.2`, `exact_duration_coverage_pct: 26.5`;
  - 190 z 260 mikrogatunków ma jednego artystę, 22 mają mniej niż 10 odsłuchów;
  - rozkład godzin (`chronobiology.by_hour`) jest liczony z czasu z pliku, czyli latem przesunięty o godzinę (pkt 2.5).
- **Skutek:** „260 mikrogatunków” to w dużej części ręczne etykiety pojedynczych artystów. Automat dla obcej osoby nie powinien gonić tej liczby. Powinien gonić pokrycie odsłuchów tagami.
- **Zalecenie:** w teście złotym (diagnoza, pkt 3.5) zastąpić „liczbę mikrogatunków” trzema miarami: procent odsłuchów z gatunkiem, procent z miastem, procent z dokładnym czasem. Cel: nie gorzej niż wzorzec (50 / 45 / 27%).

### 2.5 Strefa czasowa: ustalenie jest poprawne, ale reguła dla innych użytkowników jest niedomknięta

- **Potwierdzenie:** patrz tabela w pkt 1.
- **Wpływ:** 69,5% odsłuchów 2026 przypada na czas letni. Po korekcie liczba odsłuchów między 00:00 a 04:59 latem rośnie z 527 do 784 (+49%). To zmienia archetyp nocny, „nocne wyznania” i 305 odsłuchów z godziny 23 przechodzi na następny dzień (serie dni, rekordowy dzień).
- **Luki:**
  - Hipoteza do sprawdzenia: skrót strefy jest jeden na cały plik i odpowiada chwili eksportu (oba eksporty są grudniowe). Eksport zrobiony latem pewnie ma „CEST” wszędzie. Potrzebny jeden letni eksport.
  - Skróty są zależne od języka (obecny parser zna przykład „MEZ”, `src/lib/takeout/dates.ts:6`) i bywają dwuznaczne (CST, IST, BST).
  - Obecny kod ignoruje skrót (`dates.ts:7`), a spis zmian opisuje to jako „strefa jak w MVP” (#10), nie jako błąd.
- **Zalecenie:**
  - nie budować tabeli skrótów; przyjąć przesunięcie, jakie strefa przeglądarki miała w dniu eksportu (data jest w nazwie pliku ZIP i w najnowszym wpisie), a skrót traktować tylko jako kontrolę;
  - eksport JSON ma czas w UTC i nie ma tego problemu; gdy w archiwum są oba formaty, brać JSON.

### 2.6 Kanał „Release - Topic” i warianty nazw kanałów „Topic”

- **Dowód:**
  - „Release - Topic” ma 125 wpisów w 2026 (114 ważnych odsłuchów) i 369 we wszystkich latach. W rankingu byłby 13. artystą roku. To zbiorczy kanał YouTube dla utworów bez przypisanego wykonawcy.
  - oEmbed zwraca dla takich filmów ten sam kanał, więc nie pomaga. Deezer dla „Release” + tytuł zwrócił Jennifer Lopez.
  - Nazwy kanałów „Topic” różnią się od prawdziwych: „Dawid Podsiadlo”, „Bedoes 2115”, „Jan-rapowanie”, „Skryptonite”, „BYORN” (porównanie z biblioteką: 47 różnic na 1 091 utworów).
  - Kanały z przecinkiem lub „&” to często jeden zespół („Tyler, The Creator”, „Chase & Status”, „Meek, Oh Why?”). Dzielenie nazw kanałów „Topic” na współprace byłoby błędem.
- **Zalecenie:**
  - lista kanałów zbiorczych („Release”, „Various Artists”) traktowana jak brak wykonawcy; skrypt w Pythonie już to robił (`is_generic_release_channel`, `extract_takeout.py:188`);
  - nazwę do wyświetlenia brać z Deezera po potwierdzeniu, nazwę kanału zostawić jako klucz;
  - nazw kanałów „Topic” nie dzielić.

### 2.7 Goście: ani tytuł, ani biblioteka nie dają wiarygodnej statystyki współprac (dotyczy decyzji 3 i 6)

- **Dowód:**
  - tylko 3,2% odsłuchów „Topic” w 2026 ma w tytule „feat./ft./with” (484 z 15 050);
  - w bibliotece 972 z 1 208 wierszy (80%) ma więcej niż jednego „artystę”, bo kolumny zawierają producentów i autorów, np. „WiRUS”: Dawid Podsiadło, Jakub Galiński; „Twoje miejsce”: Krzysztof Bączek, Marcin Siwek, Łukasz Wółkiewicz, Jeden Osiem L (zespół dopiero na 4. miejscu);
  - z 1 954 odsłuchów utworów „wieloosobowych” według biblioteki tylko 60 ma znacznik gościa w tytule.
- **Skutek:** biblioteka jako „źródło gości” zawyża współprace wielokrotnie (80% wierszy wobec 3,2% tytułów ze znacznikiem gościa), a „Artist Name 1” nie zawsze jest głównym wykonawcą.
- **Zalecenie:** gości brać z tytułu oraz z listy wykonawców utworu w Deezerze. Z biblioteki brać album i ID filmu, a jej listę osób traktować jako „twórców”, nie gości.

### 2.8 Biblioteka: oba dokumenty mylą się w przeciwne strony

- **Dowód:**
  - pokrywa 454 z 10 895 utworów roku (4,2%) i 2 173 z 16 479 odsłuchów (13,2%);
  - ale 72 ze 100 najczęściej granych utworów roku jest w bibliotece (173 z 500).
- **Ocena:**
  - diagnoza (pkt 2 i 3.1) przesadza: biblioteka nie „naprawia Topic i VEVO u źródła”, bo nie obejmuje 87% odsłuchów;
  - fakty przesadzają w drugą stronę: „niska wartość” nie pasuje do 72% pokrycia czołówki, czyli dokładnie tych utworów, które trafiają na karty.
- **Zalecenie:** zostawić ją opcjonalną, jak w decyzji 3, ale wykorzystać dla czołówki: album i pewne dopasowanie do Deezera. Nie komplikować instrukcji tylko dla niej.

### 2.9 Muzyka ze zwykłego YouTube: trzecia reguła łapie nie-muzykę i nie działa bez YT Music (dotyczy decyzji 1)

- **Dowód:**
  - reguły 1 i 2 („Topic”, film grany w YT Music) dają razem 2 545 wpisów;
  - reguła 3 w najprostszej postaci („kanał znany z YT Music”) dokłada 2 147 wpisów, a wśród nich: NPR Music 125, POLSKA NIEGOTOWA 82, Boiler Room 24, TEDx Talks 12, KEXP 13;
  - w 2026: 612 wpisów z reguł 1–2 i 392 z reguły 3; wzorzec ma 1 382 odsłuchy ze zwykłego YouTube, bo skrypt miał jeszcze VEVO, wytwórnie i słowa w tytule;
  - adres w HTML nigdy nie zawiera `/shorts/` (0 na 74 210 wpisów), więc filtr shortsów po adresie nie działa; 428 wpisów ma „#shorts” w tytule.
- **Skutek:**
  - sety i koncerty (godzina i dłużej) wchodzą jako jeden „utwór”, a minuty są przycinane do 10 min;
  - osoba, która słucha muzyki tylko w zwykłym YouTube, nie ma wpisów YT Music, więc reguły 2 i 3 nie mają się na czym oprzeć. To prawdopodobnie duża grupa odbiorców.
- **Zalecenie:**
  - regułę 3 zawęzić do kanałów, które w YT Music mają co najmniej kilka odsłuchów i wyglądają na wykonawcę (ten sam wykonawca ma kanał „Topic” albo potwierdza go Deezer);
  - dodać VEVO jako regułę pewną;
  - dla osób bez YT Music potrzebna osobna ścieżka: potwierdzanie przez Deezer pary kanał + tytuł;
  - długie formy (set, koncert, „full album”) oznaczać osobno: liczą się do minut, nie do rankingu utworów.

### 2.10 Playlisty: u wzorcowego słuchacza nie dają nic dla roku 2026 (dotyczy decyzji 2 i 5)

- **Dowód (eksport B, 39 playlist, bez „Do obejrzenia” 1 004 zapisania):**
  - zapisania według lat: 2020: 304, 2023: 76, 2025: 165, **2026: 0**;
  - 503 z 1 004 zapisań to import hurtowy (odstęp do 5 s): „Techno Rave” 149 ze 150, „Moje utwory z Shazam” 138 ze 139, „AppleMusic” 97 ze 127, „The Idol Soundtrack” 69 z 71;
  - 10 playlist to nie muzyka (Fryzury, Diy, Frontend, Tenis, Dron, Jedzenie…), 55 zapisań;
  - 564 zapisane filmy nigdy nie były odtworzone; większość pochodzi z lat 2012–2020;
  - biblioteka CSV nie ma dat zapisania.
- **Skutek:**
  - „rozkład zapisań w czasie” pokaże piki importów, nie gust;
  - „zapisane zasilają wykonawców i gatunki” wpuści do podsumowania 2026 gust z 2015 roku i filmy niemuzyczne;
  - oEmbed dla 564 filmów to 564 zapytania o rzeczy w większości nieistotne dla roku.
- **Zalecenie:**
  - zapisane liczyć do roku tylko wtedy, gdy data zapisania jest w tym roku;
  - importy hurtowe (wiele zapisań w odstępach kilku sekund) oznaczać i nie liczyć jako decyzji słuchacza;
  - playlistę uznać za muzyczną dopiero, gdy większość jej filmów jest muzyką według reguł z decyzji 1;
  - zapisane-niepuszczone nie powinny zasilać gatunków i wykonawców roku; nadają się na osobną kartę („zapisałeś i nie włączyłeś”).

### 2.11 Odstępy: trzy poprawki do decyzji 7

- **a) Liczyć odstęp do następnego wpisu dowolnego rodzaju, nie do następnej muzyki.**
  - 434 wpisy YT Music w 2026 mają po sobie wpis ze zwykłego YouTube.
  - Skrypt wzorcowy liczył odstępy tylko między wpisami muzycznymi (`extract_takeout.py:230`), więc film obejrzany po utworze wydłużał utwór.
  - Wyjątek: 57 wpisów YouTube leży w środku płynnego strumienia YT Music (drugie urządzenie albo karta w tle). Takich nie traktować jako przerwania.
- **b) Pętle.** Powtarzanie jednego utworu nie tworzy nowych wpisów. Dla 36% odsłuchów, gdzie długość da się wywnioskować, 46 odstępów to wielokrotność długości utworu (81 dodatkowych odsłuchów, 229 minut). Przycinanie do długości utworu je kasuje. Obecny kod pętle wykrywa (`build.ts:217`); decyzja 7 o nich milczy.
- **c) Minuty mocno zależą od przycięcia.** Ten sam rok: 47 156 min przy limicie 5 min, 49 459 przy 7 min, 51 952 przy 10 min. Rozrzut 10%. Limit 10 min przy braku długości zawyża. Lepsza kolejność: długość z Deezera, potem mediana odstępów tego utworu, na końcu mediana wszystkich odstępów słuchacza.
- **Bez zastrzeżeń:** próg 30 s (w próbie z wywnioskowaną długością tylko 232 odsłuchy kończą się między 30 s a połową utworu) oraz ostatni utwór sesji (585 sesji, 3,5% odsłuchów).

### 2.12 Autoplay i radio: brak sygnału wprost, ale skala jest duża

- **Dowód:**
  - 46,3% odsłuchów 2026 to utwory zagrane dokładnie raz w całej historii (7 631 utworów);
  - 2 884 z 4 665 artystów roku pojawiło się pierwszy raz w 2026;
  - Takeout nie zapisuje, czy utwór został wybrany.
- **Skutek:** „odkrycia” i „nowi artyści” liczone wprost byłyby listą tego, co podsunęło radio. Mikrogatunki ważone samymi odsłuchami w połowie opisują algorytm YouTube, nie słuchacza.
- **Zalecenie:** przy każdym utworze i artyście liczyć prosty wskaźnik zamiaru z tego, co jest w danych:
  - liczba różnych dni z odsłuchem;
  - powrót po przerwie dłuższej niż tydzień;
  - odsłuch tuż po wyszukiwaniu (pkt 2.14);
  - obecność w zapisanych;
  - pierwszy utwór sesji.

  Odkryciem jest artysta, do którego słuchacz wrócił w co najmniej 2–3 różnych dniach. Gatunki ważyć odsłuchami z tym wskaźnikiem.

### 2.13 Ten sam utwór pod różnymi ID i wersje

- **Dowód (kanały „Topic”, 2026):**
  - 211 utworów ma więcej niż jedno ID filmu (793 odsłuchy, 5,3%); 109 z nich ma identyczny tytuł, np. „Vito Van” Malika Montany: 10 + 4;
  - znaczniki wersji w tytułach: remix/bootleg/edit 751 wpisów, live/session 99, sped up/slowed 66, remaster 17;
  - śmieci w tytułach spoza „Topic” („Official Video”, „prod.”, „Lyric Video”): 541 wpisów.
- **Zalecenie:** dwa klucze dla utworu:
  - klucz nagrania: wykonawca + tytuł bez śmieci, z zachowanym znacznikiem wersji (remix, live, sped up to inne nagrania);
  - klucz utworu: bez znacznika wersji, do kart typu „grałeś ten numer w 3 wersjach”.

  Ranking liczyć po kluczu nagrania. Wersję audio i teledysk tego samego nagrania łączyć.

### 2.14 Historia wyszukiwania: tani sygnał zamiaru, już leży w eksporcie

- **Dowód:** plik `historia_wyszukiwania.html` jest w tym samym folderze, w eksporcie zrobionym według obecnej instrukcji. W 2026: 253 wyszukiwania w YT Music, z czego 211 kończy się odsłuchem w YT Music w ciągu 2 minut. 235 wyszukiwań zawiera nazwę artysty z kanału „Topic”.
- **Ocena:** to tylko 1,3% odsłuchów, więc rankingów nie zmieni. Ale to jedyny twardy dowód „sam tego chciałem” i dobry materiał na kartę („szukałeś Kizo 11 razy”).
- **Uwaga do prywatności:** zapytania zostają w przeglądarce i nigdy nie idą do Workera. Wymaga dopisania zdania w obietnicy prywatności, bo `takeout-historia-fakty.md` mówi „nie potrzebujemy”.

### 2.15 Drobniejsze

- **Usunięte filmy:** 857, oEmbed zwraca dla nich 404 (sprawdzone). W YT Music 2026 to 25 wpisów. Liczyć do minut, pomijać w rankingach, jak w decyzji 6.
- **oEmbed wysyła nagłówki CORS** (sprawdzone z obcym `Origin`). Przeglądarka może pytać YouTube bezpośrednio. Worker z decyzji 5 nie jest do tego potrzebny, a ID filmów (w tym prywatnych i niepublicznych z playlist) nie muszą przechodzić przez Twój serwer.
- **Podcasty w YT Music:** w tej historii nie do zmierzenia (11 trafień regexu, wszystkie fałszywe). U innych osób mogą być. Rozpoznawać po długości (odstęp ponad 15 min bez kanału „Topic”) i trzymać poza rankingami.
- **Duplikaty między urządzeniami:** nie widać ich. Zero powtórzeń tego samego filmu w tej samej sekundzie między produktami, 24 wpisy w tej samej sekundzie (różne filmy), kolejne odtworzenia tego samego filmu zawsze w odstępie ponad 30 min.
- **Tytuł i kanał filmu są stałe w całym pliku** (8 różnic na 43 746 filmów, wszystkie to usunięte filmy). Eksport pokazuje stan z dnia eksportu, nie z dnia odsłuchu.

---

## 3. Przypadki brzegowe u innych użytkowników

| Przypadek | Skutek | Zalecenie |
|---|---|---|
| Automatyczne usuwanie historii (3, 18, 36 miesięcy) | brak poprzednich lat albo niepełny rok | wykryć po dacie pierwszego wpisu, powiedzieć wprost (decyzja 8 to przewiduje; dopisać przyczynę) |
| Historia wstrzymana na część roku | fałszywe „ciche miesiące” | wykrywać przerwy dłuższe niż 2–3 tygodnie i nie wyciągać z nich wniosków (u Ciebie najdłuższa przerwa to 17 dni w 2024) |
| Muzyka tylko w zwykłym YouTube | reguły 2 i 3 z decyzji 1 nie działają | pkt 2.9 |
| Eksport „wszystko” z własnymi filmami | Twój eksport B ma plik MP4 965 MB | obecny czytnik ZIP czyta tylko potrzebne wpisy (`behaviour-changes.md` #1); utrzymać |
| Eksport w częściach, HTML i JSON naraz | podwójne liczenie (`behaviour-changes.md` #3, niezweryfikowane) | deduplikacja po (ID filmu, czas UTC), dopiero po przeliczeniu strefy |
| Inny język konta | daty, prefiksy, skrót strefy | parser dat i prefiksów już istnieje (`dates.ts`, `history.ts:262`); nie przepisywać od zera, dołożyć strefę (pkt 2.5) |
| Wspólne konto, dzieci | profil mieszany | nie naprawiać; karta „dwie osobowości” może to obrócić w żart |
| Bardzo mało danych | cienkie karty | próg 50 odsłuchów już jest (#16); pula kart z warunkami rozwiązuje resztę |

Do zdobycia przed uznaniem ekstrakcji za gotową: jeden eksport letni, jeden w innym języku, jeden JSON, jeden od osoby bez YT Music.

---

## 4. Prywatność

- **Lista artystów to odcisk palca.** 4 665 artystów z liczbami odsłuchów jednoznacznie identyfikuje osobę i zdradza język, pochodzenie, czasem wiarę albo orientację. „Tylko lista nazw” brzmi łagodniej, niż jest.
- **Zalecenia:**
  1. Wysyłać tylko artystów powyżej progu (pkt 2.1) i bez liczby odsłuchów. Kolejność i wagi zostają w przeglądarce.
  2. Wysyłać ID kanałów i ID filmów zamiast nazw tam, gdzie się da: pamięć trafia częściej, a serwer nie dostaje tytułów wpisanych przez uploaderów.
  3. Rozbić zapytanie na paczki bez wspólnego identyfikatora, żeby serwer nie widział całego profilu w jednym żądaniu. Adres IP i tak łączy paczki, więc to ograniczenie, nie gwarancja.
  4. „Bez logowania” musi być prawdą w konfiguracji: wyłączone logi Workera z treścią żądań, a wspólna pamięć trzyma wyłącznie dane o artystach, bez śladu, kto pytał.
  5. Serwer nigdy nie przyjmuje gotowych wyników od klienta do wspólnej pamięci. Inaczej każdy może ją zatruć.
  6. oEmbed i ewentualnie okładki pobierać prosto z przeglądarki (pkt 2.15).
- **Decyzja 9 (zapis wyniku ekstrakcji w przeglądarce):** to pełna historia odsłuchów z datami w IndexedDB. Na wspólnym komputerze zostaje po zamknięciu karty. Przycisk usuwania jest; warto dodać widoczną informację, że dane są zapisane, i od kiedy.

---

## 5. Diagnoza i spis 54 zmian: co jest błędne albo czego brakuje

**Diagnoza (`diagnoza-i-architektura.md`)**
1. Pkt 3.2: „150 artystów pokrywa 85–95%” (pkt 2.1 tego przeglądu).
2. Pkt 3.2: „Deezer nie pozwala na zapytania z przeglądarki” (nieścisłe, pkt 2.3).
3. Pkt 5: „mieści się w darmowym planie Workers i KV” (do sprawdzenia, pkt 2.3).
4. Pkt 2 i 3.1: rola biblioteki przeszacowana (pkt 2.8).
5. Pkt 1 i 3.5: wzorzec opisany jako pełny, a ma 49,6% odsłuchów z gatunkiem (pkt 2.4).
6. Brak w przyczynach porażki: długi ogon artystów. To on, nie tylko brak ręcznej wiedzy, sprawia, że „top 15 z iTunes” nie mogło dać mikrogatunków.
7. Brak planu na czas oczekiwania pierwszego użytkownika przy zimnej pamięci.
8. Pkt 3.3: przeniesienie 800 ręcznych wpisów jako „warstwy nadrzędnej” pomaga tylko słuchaczom o Twoim guście. Warto to nazwać wprost i zdecydować, czy ta warstwa ma rosnąć (pkt 2.3, zalecenie 5).

**Spis (`behaviour-changes.md`)**
1. #10: ignorowanie skrótu strefy opisane jako „jak w MVP”. To błąd obu wersji o mierzalnym skutku (pkt 2.5); powinien mieć własny wiersz.
2. Sekcja 3, „shorts są wykluczane”: w eksporcie HTML adres nie zawiera `/shorts/`, więc reguła po adresie (`classify.ts:57`) nigdy nie trafia (pkt 2.9). Shortsy z „#shorts” w tytule łapie dopiero regex słów niemuzycznych (`classify.ts:34`); shortsy bez tego znacznika przechodzą.
3. Brak wiersza o kanałach zbiorczych („Release - Topic”): skrypt w Pythonie je odrzucał. Warto sprawdzić, czy ścieżka w przeglądarce robi to samo.
4. Sekcja 5: „odstępy tylko między prawdziwymi odsłuchami” (#20) to ta sama wada co we wzorcu (pkt 2.11a).
5. Spis porównuje MVP w przeglądarce z obecnym kodem. Nie porównuje żadnego z nich ze skryptem w Pythonie, a to on jest wzorcem. Brakuje tabeli „czego przeglądarka nigdy nie miała” (biblioteka, Deezer, czasy, reguły VEVO i wytwórni, ręczne poprawki nazw).
6. #3 (HTML i JSON naraz): ryzyko oznaczone jako niezweryfikowane; nadal nie mam pliku, żeby je sprawdzić.

---

## 6. Pula kart: co ekstrakcja musi dostarczyć

Skoro karty są dobierane warunkiem „dane wystarczająco mocne” i oceną ciekawości, ekstrakcja musi oddawać nie tylko liczby, ale i ich pewność.

**Dla każdego odtworzenia**
- czas UTC i czas lokalny po korekcie strefy;
- ID filmu, ID kanału, produkt, surowy tytuł, surowy kanał;
- odstęp do następnego wpisu dowolnego rodzaju;
- oznaczenia: przewinięcie, pętla (ile razy), pierwszy albo ostatni w sesji, po wyszukiwaniu, długa forma, usunięty film;
- numer sesji.

**Dla każdego utworu i artysty**
- pierwszy odsłuch w całej historii (nie tylko w roku);
- liczba różnych dni, najdłuższa przerwa i powrót;
- wskaźnik zamiaru (pkt 2.12);
- udział przewinięć;
- rozkład po godzinach i miesiącach;
- klucz nagrania i klucz utworu (pkt 2.13).

**Dla całego eksportu**
- zakres dat, wykryte przerwy w historii, skrót strefy, język;
- liczba wpisów odrzuconych i powód;
- pokrycie: ile odsłuchów ma wykonawcę, długość, gatunek, miasto. Każda karta dostaje te liczby do swojego warunku.

**Typy kart, które te dane udźwigną (z pomiarem na Twoim roku)**

| Karta | Warunek | U Ciebie |
|---|---|---|
| Powroty: artysta, do którego wracasz po przerwie | co najmniej 3 powroty po 7+ dniach | do policzenia z dni odsłuchów |
| Jednorazowi: ilu artystów dostało jedną szansę | udział ponad 30% | 2 941 z 4 665 |
| Szukane ręcznie | co najmniej 20 wyszukiwań zakończonych odsłuchem | 211 |
| Pętla roku | pętla 3× lub więcej | „NIBYLANDIA” (Opał): 7 dodatkowych powtórzeń |
| Wersje jednego numeru | utwór w co najmniej 3 wersjach | remix 751 wpisów, sped up 66 |
| Zapisane i niepuszczone | co najmniej 10 zapisań z danego roku | 0 w 2026 (karta się chowa) |
| Prawdziwa noc | co najmniej 5% odsłuchów 00–05 po korekcie strefy | 784 latem |
| Miesiąc szczytu | miesiąc 2× powyżej mediany | lipiec: 3 589 przy medianie około 1 180 |
| Długie formy: sety i koncerty | co najmniej 10 długich wpisów | HÖR, Boiler Room, KEXP, Sofar |
| Muzyka poza YT Music | co najmniej 5% odsłuchów ze zwykłego YouTube | około 8% |
| Wierność albumowi | wymaga albumu z Deezera lub biblioteki | zależne od pokrycia |
| Z algorytmu czy z wyboru | udział odsłuchów o niskim wskaźniku zamiaru | 46% utworów zagranych raz |

Teksty dobierane z puli będą trafne tylko wtedy, gdy warunek karty patrzy też na pokrycie. Karta gatunkowa przy 20% odsłuchów z gatunkiem powinna przegrać z kartą liczbową.

---

## 7. Pytania do decyzji (od największego wpływu)

1. **Ilu artystów wzbogacamy na osobę?** Około 1 000 (co najmniej 3 odsłuchy, 73,5% pokrycia) zamiast 150 oznacza kolejkę w tle i dłuższe czekanie pierwszego użytkownika. Zgoda na dwie fazy: karty szybko, a gatunki ogona dochodzą później?
2. **Skąd gatunki dla artystów, których nie zna ani MusicBrainz, ani Last.fm?** Opcje: artyści powiązani z Deezera, jednorazowe opisanie modelem językowym do wspólnej pamięci (koszt), albo uczciwe „nie wiemy” i karty liczbowe.
3. **Miara sukcesu testu złotego:** pokrycie odsłuchów gatunkiem, miastem i czasem (wzorzec: 50 / 45 / 27%) zamiast liczby 260 mikrogatunków?
4. **Na którym pliku robimy test złoty?** Eksport z 4.12 (z niego powstał wzorzec) czy z 6.12 z tolerancją 2–3%?
5. **Autoplay:** czy „odkrycia” i gatunki mają być ważone wskaźnikiem zamiaru (powroty, wyszukiwania, zapisane), czy surową liczbą odsłuchów jak we wzorcu?
6. **Zwykły YouTube, reguła 3:** zawężamy „kanał znany z YT Music” (wypadną NPR Music, TEDx, Boiler Room jako utwory) i dodajemy osobną kategorię długich form?
7. **Słuchacze bez YT Music (sam YouTube):** wspieramy ich w pierwszej wersji? To osobna ścieżka rozpoznawania muzyki.
8. **Playlisty:** zgoda, że zapisane liczą się do roku tylko z datą w tym roku, importy hurtowe są pomijane, a zapisane-niepuszczone nie zasilają gatunków? U Ciebie oznacza to zero wkładu playlist w 2026.
9. **Goście:** zgoda, że biblioteka nie jest źródłem gości (80% wierszy ma producentów i autorów), a współprace liczymy z tytułu i z Deezera?
10. **Historia wyszukiwania:** czytamy ją w przeglądarce jako sygnał zamiaru i materiał na kartę? Wymaga zmiany zdania w obietnicy prywatności.
11. **Prywatność:** wysyłamy ID kanałów i filmów bez liczby odsłuchów, tylko powyżej progu? I czy oEmbed idzie prosto z przeglądarki do YouTube zamiast przez Worker?
12. **Wspólna pamięć:** KV czy D1, i czy dopuszczasz płatny plan Cloudflare (około 5 USD miesięcznie), jeśli darmowe limity zapisów okażą się za małe?
13. **Pętle:** liczymy powtórzenia wykryte z odstępów jako odsłuchy (zmienia ranking utworów o kilkadziesiąt odsłuchów), czy tylko jako ciekawostkę na karcie?
14. **Wersje utworu:** remix, live i sped up to osobne pozycje w rankingu (moje zalecenie) czy sklejone z oryginałem?
15. **Format eksportu:** zostajemy przy domyślnym HTML, czy instrukcja ma prosić o JSON (czas w UTC, prostszy odczyt, ale dodatkowy krok dla użytkownika)?
16. **Scalanie eksportów:** czy aplikacja ma zachęcać do wgrania dwóch eksportów, skoro każdy gubi około 2% wpisów, czy to przesada?
