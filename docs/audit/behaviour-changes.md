# Zmiany zachowania: ścieżka danych w przeglądarce, `main` (MVP, 9b23173) → `polish`

Zakres: co dzieje się z wgraną historią Google Takeout w przeglądarce, od pliku do datasetu i do tego, co pokazują karty.
Źródła MVP: `main:src/lib/parseTakeoutBrowser.ts`, `main:src/lib/enrichDatasetBrowser.ts`, `main:src/lib/compareWrapped.ts`, wywołania w `main:src/components/SetupWizard.tsx` i `UploadTakeoutDialog.tsx`.
Źródła obecne: `src/lib/takeout/*.ts` (bez testów), `src/lib/{parseTakeoutBrowser,enrichDatasetBrowser,takeoutClient,takeout.worker,persist,compareWrapped}.ts`, wywołania w `src/setup/SetupFlow.tsx` i `src/App.tsx`.
Poza zakresem: wygląd powłoki, brzmienie tekstów (poza miejscami, gdzie tekst wynika z danych), README, deploy.

Kolumna **Typ**:
- **MVP-błąd**: MVP działało źle (fałszywe trafienia, wartości wpisane na sztywno, błędne zdanie). Obecny kod to poprawia, ale zachowanie się zmienia.
- **Utrata**: MVP robiło coś, co działało, a obecny kod tego już nie robi.
- **Zmiana**: inna reguła lub próg, żadna wersja nie jest wprost błędna.
- **Nowe**: zachowanie, którego w MVP nie było.

Koszt cofnięcia: S = stała, lista albo kilka linii; M = logika w jednym module albo kilku miejscach; L = przebudowa modułu (np. ZIP, worker).

Hashe commitów to pierwszy commit na `polish`, który wprowadził zmianę (`git log -S`). 07e12f6 to „Build the dataset in a Web Worker…”, czyli przepisanie parsera na `src/lib/takeout/`.

---

## 1. Odczyt pliku i ZIP

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 1 | Zmiana (MVP-słabość) | Odczyt ZIP | `JSZip.loadAsync(file)`: całe archiwum ładowane do pamięci, w wątku strony | Własny czytnik katalogu centralnego (`zip.ts`) plus strumieniowe `fflate.Inflate` kawałkami po 256 KB. Czyta tylko wpis z historią, w Web Workerze (`takeout.worker.ts`), z postępem w %. Bez Workera ten sam silnik działa w wątku strony | Duże Takeouty (z filmami czy zdjęciami, ZIP64) nie powinny zawieszać ani wywracać karty. Jest pasek postępu i można przerwać | 546cece, 07e12f6 | L |
| 2 | MVP-błąd | Wykrywanie historii w ZIP | Po nazwie pliku: zawiera `watch-history`, `watch history`, `historia-ogl`, `historia ogl` albo `historia/`, nie zawiera `search` ani `wyszukiwania`, rozszerzenie .json/.html. Bierze pierwszy JSON, a gdy go nie ma, pierwszy kandydat. Czyta tylko jeden plik | Po treści: pierwsze 256 KB każdego wpisu .html/.json. Wpis jest historią, gdy linków `youtube.com/watch?v=` jest co najmniej tyle, ile linków wyszukiwania, i gdy ma kształt My Activity (MDL HTML z nagłówkiem „YouTube…” albo tablica JSON z `"header":"YouTube…"` i `"time"`). Nazwa służy tylko do kolejności (`nameScore`) i do rozstrzygnięcia przy pustej historii | Takeout w innym języku (np. niemiecki `Wiedergabeverlauf.html`, francuski, hiszpański) w MVP dawał „Nie znaleziono pliku historii”, a teraz działa. Ścieżka `historia/` w MVP łapała dowolny plik w folderze „historia” | 546cece | M |
| 3 | Nowe (ryzyko) | Kilka plików lub wpisów | Jeden plik (input bez `multiple`), jeden wpis z ZIP | Wiele plików naraz (Takeout w częściach -001/-002). Czyta **każdy** wpis uznany za historię, ze wszystkich plików, i scala je z deduplikacją po kluczu `timeRaw|url|title` | Historia podzielona na kilka ZIP-ów jest liczona w całości. **Ryzyko (nie zweryfikowane na prawdziwym pliku):** jeśli archiwum lub zestaw plików zawiera tę samą historię i w HTML, i w JSON, deduplikacja nie zadziała, bo `timeRaw` różni się formatem (ISO kontra data lokalna). Odsłuchy policzą się wtedy podwójnie. MVP w takim przypadku brało tylko JSON | 546cece | M |
| 4 | Utrata | Wgranie gotowego datasetu .json | Plik .json z polami `overview` i `top_artists` (gotowy `WrappedDataset`) był przyjmowany w kreatorze i w oknie „Wgraj” i pokazywany bez zmian | Kreator (`SetupFlow`) woła `parseTakeout` bezpośrednio. Sniffer odrzuca plik zaczynający się od `{`, więc użytkownik dostaje błąd `not-takeout`. `readDatasetJson` przetrwał tylko w `parseTakeoutBrowser.ts`, którego nic już nie importuje | Nie da się już wczytać zapisanego wcześniej datasetu JSON | 576ec24 (nowy kreator); `readDatasetJson` w 07e12f6 | S–M |
| 5 | Zmiana | Pojedyncze pliki | `.json` był parsowany w całości przez `JSON.parse`, każdy inny plik traktowany jako HTML | Typ rozpoznawany po treści, nie po rozszerzeniu. Strumieniowy parser (HTML w blokach, JSON element po elemencie, uszkodzony element jest pomijany). Limit 1,5 GB po rozpakowaniu daje błąd `too-large`, a brak pamięci (`RangeError`) też zamienia się w `too-large` | Plik spoza Takeoutu dostaje konkretny błąd. Bardzo duża historia dostaje komunikat zamiast awarii karty | 546cece | M |
| 6 | Zmiana | Błędy | Jeden błąd: „Nie znaleziono żadnych odsłuchów muzycznych…” (gdy 0 zdarzeń), plus surowy komunikat JSZip/JSON | Kody `no-history`, `not-takeout`, `unsupported-format`, `too-few-plays`, `too-large`, `read-failed`, `aborted`, każdy z własnym tekstem. Przetwarzanie można przerwać | Inne komunikaty błędów, przycisk przerwania | 546cece, 07e12f6 | M |
| 7 | MVP-błąd | Encje HTML | `&amp; &quot; &#39; &apos; &lt; &gt; &#NNN;` przez `fromCharCode` (psuje emoji i znaki spoza BMP) | Dodatkowo `&nbsp;`/`&#160;`→spacja, `&emsp;`, szesnastkowe `&#x…;`, `fromCodePoint` | Tytuły z emoji i encjami szesnastkowymi wyglądają poprawnie | 546cece | S |
| 8 | Zmiana | Prefiks tytułu w HTML | Z tekstu linku usuwało `^(Watched\|Obejrzano:)` (w HTML prefiks zwykle leży poza linkiem, więc obcinało tylko prawdziwe tytuły zaczynające się od „Watched”) | W HTML nic nie jest usuwane | Praktycznie niewidoczne | 546cece | S |
| 9 | MVP-błąd | Prefiks tytułu w JSON | Usuwało tylko `^(Watched\|Obejrzano:)\s*` | Lista prefiksów: `Watched`, `Obejrzano:`, `Vous avez regardé`, `Has visto`, `Hai guardato`, `Assistiu a`, `Assistiu`, `Assistido`, `Bekeken:`, `Visto:`, `Zhlédnuto:`, `Просмотрено:`, `Переглянуто:`. Sufiksy: `angesehen`, `angeschaut`, `bekeken`, `izlendi`, `を視聴しました`, `을(를) 시청했습니다`. Do tego heurystyka: gdy mniej niż 50% próbki (do 2000 tytułów, co najmniej 20) pasuje do listy, a co najmniej 90% tytułów zaczyna się tym samym słowem, to słowo jest obcinane | Eksport JSON w innym języku ma czyste tytuły. W MVP „Vous avez regardé X” zostawał tytułem, co rozbijało utwory i psuło zapytania do iTunes | 546cece | S |

## 2. Daty

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 10 | MVP-błąd | Formaty dat | ISO; „D mies RRRR, G:M:S” (wymagane sekundy); „Mon D, RRRR, G:M:S AM/PM”. Miesiące tylko PL/EN, 3 litery | ISO; `RRRR-MM-DD`; `DD.MM.RRRR`; `a/b/RRRR` z wykrywaniem kolejności dzień/miesiąc na próbce 5000 dat; „D[.] mies [de] RRRR [à/um/a las/alle/às/om/o]” z opcjonalnymi sekundami i a.m./p.m.; „Mon D, RRRR [at]”. Miesiące po en/de/nl/pt/es/it/fr/pl, bez znaków diakrytycznych. Odrzuca nieistniejące daty (np. 31 lutego). Strefa jak w MVP: czas lokalny z zapisu, skrót strefy ignorowany | Eksport HTML po niemiecku, francusku, hiszpańsku, włosku czy portugalsku albo w formacie US z ukośnikami działa. W MVP takie wpisy znikały po cichu (niepełny rok albo „brak odsłuchów”) | 546cece | M |
| 11 | Nowe | Nieczytelne daty | Wpisy z nieczytelną datą znikały po cichu | Gdy ponad 20% wpisów wideo ma nieczytelną datę, pojawia się błąd `unsupported-format` z przykładem. Poniżej progu wpisy są pomijane, a ich liczba trafia do `info.unparsedDates` | Zamiast okrojonego podsumowania użytkownik dostaje błąd | 07e12f6 | S |

## 3. Muzyka a nie-muzyka

Bez zmian: `NON_MUSIC_RE` jest identyczne, shorts są wykluczane, `cleanArtist` (obcina „ - Topic”, „ VEVO”, „ Official”) działa tak samo, reguła dla zwykłego YouTube też: `Topic` LUB film znany z YTM LUB artysta znany z YTM (i nazwa ma co najmniej 3 znaki albo tytuł jest muzyczny) LUB (kanał-wytwórnia ORAZ tytuł muzyczny).

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 12 | MVP-błąd | Reklamy | Wpisy reklamowe („From Google Ads”) liczyły się jak zwykłe: w YTM jako odsłuchy, w zwykłym YT, gdy wyglądały muzycznie. Reklamy YTM zasilały też listę znanych filmów i artystów | `isAd` (HTML: co najmniej 3 sekcje `<b>` w podpisie; JSON: niepusta tablica `details`) jest odrzucane w całości, także z list znanych filmów i artystów | Mniej odsłuchów i minut, reklamowani artyści nie wchodzą do topów | 546cece | S |
| 13 | Zmiana | Wpisy bez ID filmu | Wpis YTM bez `?v=` w URL nadal był odsłuchem (np. w JSON, o ile tytuł nie był adresem URL) | Każdy wpis bez `?v=` jest pomijany przed klasyfikacją (wyszukiwania, usunięte filmy, wejścia na kanał) | Minimalnie mniej odsłuchów. Zmieniają się też odstępy między zdarzeniami, z których liczone są przewinięcia i minuty | 07e12f6 | S |
| 14 | Zmiana / Utrata | Kanały-wytwórnie (`LABEL_CHANNEL_RE`) | Podciąg, bez granic słów: `vevo, records, recordings, music, label, official, sound, session, boiler room, cercle, step records, sb maffija, 2020, qmple, def jam, universal, warner, sony, maxflorec, moya, koka` | Granice słów (oprócz `vevo`): `vevo, records?, recordings, music, label, official, entertainment, sessions?, boiler room, cercle, def jam, universal, warner, sony, atlantic, interscope, columbia, capitol`. **Usunięte:** `sound`, `step records`, `sb maffija`, `2020`, `qmple`, `maxflorec`, `moya`, `koka`. **Dodane:** `entertainment`, `atlantic`, `interscope`, `columbia`, `capitol` | Filmy ze zwykłego YouTube z kanałów SB Maffija, Step Records, 2020, QMPLE, Maxflorec, Moya, Koka i kanałów ze słowem „sound” oraz z kanałów ze sklejonym „…Music”/„…Official” (np. „LofiMusic”) nie liczą się już jako muzyka, chyba że łapie je inna reguła (Topic, film z YTM, artysta z YTM). MVP-błąd: podciągi `sound`, `music`, `2020` łapały też niemuzyczne kanały (reguła i tak wymaga muzycznego słowa w tytule) | 07e12f6 | S |
| 15 | Zmiana | Muzyczne słowa w tytule (`MUSIC_TITLE_RE`) | Lista zawierała `hor\s+berlin` | `hor\s+berlin` usunięte, reszta bez zmian | Tytuły „HOR Berlin” nie są już same z siebie muzyczne. W MVP i tak prawie nie działało, bo kanał pisze się „HÖR” | 07e12f6 | S |

## 4. Wybór roku, przełącznik zwykłego YouTube

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 16 | Zmiana | Wybór roku | Najnowszy rok z co najmniej 50 „wstępnie ważnymi” odsłuchami (odstęp null albo ≥ 10 s). Gdy takiego nie ma, najnowszy rok z czymkolwiek | To samo z trzema różnicami. (a) Gdy najnowszy kwalifikujący się rok ma dane z mniej niż 2 miesięcy, a poprzedni rok też się kwalifikuje, wybierany jest poprzedni (eksport z początku stycznia). (b) Gdy żaden rok nie ma 50 odsłuchów: błąd `too-few-plays`. (c) Gdy wybrany rok ma mniej niż 50 ważnych odsłuchów: błąd `too-few-plays` | Eksport ze stycznia pokazuje miniony rok, nie dwa tygodnie nowego. Ktoś, kto słucha mało, dostaje błąd zamiast cienkiego podsumowania | 07e12f6 | S |
| 17 | Nowe | Ostrzeżenie o krótkim roku | Brak | Gdy wybrany rok ma dane z mniej niż 10 miesięcy, przed pokazaniem kart pojawia się krok „warning” | Dodatkowy ekran przy niepełnym roku | 576ec24 | S |
| 18 | Zmiana | Przełącznik „zwykły YouTube” | Wybór w kreatorze przed parsowaniem (domyślnie włączony). Wyłączenie mogło zmienić wybrany rok | Każde wgranie liczy się z włączonym zwykłym YT (`App.tsx` ustawia `includeRegularYt: true`). Przełącznik działa po fakcie, w odtwarzaczu: liczy dane od nowa z bloków trzymanych w workerze, **dla tego samego roku**, i ponownie odpytuje iTunes, gdy okładki są włączone. Po przeładowaniu strony nie ma sesji, więc przełączyć się nie da. `meta.source` przy wyłączonym ma wartość „YouTube Music (Takeout)” (w MVP zawsze „YouTube + YouTube Music”) | Inne miejsce i moment wyboru. Rok nie skacze | 07e12f6, 576ec24 | M |
| 19 | Zmiana | `multi_year` | Lata z ≥ 50 ważnymi odsłuchami albo ≥ 18 000 s, ostatnie 5 | Do tego `rok ≤ rok docelowy` | Lata późniejsze niż pokazywany nie trafiają na wykres (ma to znaczenie przy regule styczniowej z #16) | 07e12f6 | S |

## 5. Czasy, minuty, przewinięcia

Bez zmian: długość utworu to mediana odstępów YTM w zakresie 60–420 s (co najmniej 2 próbki), domyślnie 190 s. „Koniec utworu” to odstęp ≥ 0,85 × długość albo nie więcej niż 10 s przed końcem. Zwykły YT liczy się jako odstęp przycięty do 30–1800 s. Przewinięcia: < 10 s szybkie, < 30 s wszystkie, ≤ 5 s „brutalne”. Odstęp ponad 6 h to null.

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 20 | Zmiana (skutek #12, #13) | Odstępy | Odstępy liczone między wszystkimi zdarzeniami, łącznie z reklamami i wpisami bez ID | Odstępy tylko między prawdziwymi odsłuchami | Minuty, liczba przewinięć, długości utworów i pętle mogą się trochę różnić na tym samym pliku | 546cece, 07e12f6 | — (cofa się razem z #12/#13) |
| 21 | MVP-błąd | `active_days_pct_ytd` | Dni aktywne / 365 | Dni aktywne / liczba dni, które upłynęły do ostatniego odsłuchu, jeśli dane kończą się w trakcie roku (rok przestępny: 366) | W połowie roku procent jest wyższy, czyli prawdziwy | 07e12f6 | S |

## 6. Sesje, pętle, serie, maratony

Bez zmian: najdłuższa seria dni, sesje (odstęp ≤ 900 s, 3 najdłuższe według liczby utworów), maratony artysty w jeden dzień (top 4), wykryte pętle (2–6×, tolerancja max(12 s, 10%), odstęp ≤ 1200 s, 10 unikalnych).

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 22 | MVP-błąd | `longest_loop` | Najlepsza pętla z odstępów. Gdy jej nie było: utwór nr 1 roku z `consecutive_plays: 1` i datą najmocniejszego dnia | Bierze większe z dwóch: pętla z odstępów albo najdłuższa seria tego samego tytułu i artysty pod rząd (odstępy ≤ 900 s) | „Najdłuższa pętla” to prawdziwe powtórki, a nie numer 1 z liczbą 1 | 07e12f6 | S |
| 23 | MVP-błąd | `biggest_day_binge` | Artysta z największego maratonu, ale **tytuł = utwór nr 1 całego roku** (często innego artysty). Gdy maratonu nie było, artystą zostawał top artysta | Tytuł to najczęściej grany utwór tego artysty w tym dniu. Gdy maratonu nie ma, artysta = „” | Tytuł pasuje do artysty | 07e12f6 | S |
| 24 | Nowe | `peak_day` | `top_artists: []`, brak `hours` | Top 3 artystów tego dnia plus `hours` | Karta może pokazać, kto grał w rekordowy dzień | 07e12f6 | S |
| 25 | MVP-błąd | `most_consistent` | Pierwszych 6 top artystów według odsłuchów | Top 50 posortowane według liczby aktywnych dni, pierwsze 6 | „Najwierniejsi” to ci z największą liczbą dni, nie z największą liczbą odsłuchów | 07e12f6 | S |
| 26 | MVP-błąd | `am_confessions` | Zawsze zero (0 odsłuchów, 0 utworów) | Odsłuchy 00:00–04:59, noc z największą liczbą odsłuchów, top 3 utworów | Dane o nocnym słuchaniu są prawdziwe | 07e12f6 | S |

## 7. Sceny, miasta, mikrogatunki

### 7a. Sposób dopasowania

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 27 | MVP-błąd / Utrata | Dopasowanie artysty do sceny | Regex na **podciągu** nazwy, wygrywa pierwsza scena w kolejności PL rap → Berlin → Londyn → USA → PL pop | Dokładna nazwa po normalizacji (małe litery, bez akcentów, ł→l, $→s, interpunkcja→spacja), a potem każda część kolaboracji (`,` `&` `+` `/` ` x ` ` feat. ` ` ft. ` ` with ` ` and ` ` i ` ` und ` ` et ` ` y `) | **Fałszywe trafienia MVP (sprawdzone na regexach z `main`):** Sabrina Carpenter, Marina, Prince, Karin Park, Bring Me The Horizon → Berlin (`rin`); Patrick Watson, Pat Metheny, Patsy Cline → PL rap (`pat`); Smokie, Okieriete Onaodowan → PL rap (`oki`); Kazik → PL rap (`kaz`); Matafaka → PL rap (`mata`); Kabeza → PL rap (`kabe`); Nick Drake → US trap (`drake`); Future Islands → US trap (`future`); Dave Brubeck → Londyn (`dave`); Lucy Dacus → Berlin (`lucy`); Indigo De Souza → PL pop (`igo`). Teraz takich trafień nie ma. **Utracone dopasowania częściowe:** samo „Malik”, „Bonez”, „Apache”, „Kendrick”, „Kanye”, „Męskie Granie” (bez „Orkiestra”), dowolna nazwa zawierająca „SB”, „Taco”, „Lil Uzi” itd. teraz nie trafia. Trafia tylko pełna nazwa z listy | 07e12f6 | M (powrót do regexów) albo S (dopisanie aliasów do list) |
| 28 | MVP-błąd / Utrata | Artysta spoza listy | Każdy nieznany artysta trafiał do sceny „Ulubione brzmienia” / „Personal Mix” w mieście `warsaw`. 100% odsłuchów było „zmapowane” | Nieznany artysta nie ma sceny: nie wchodzi do `microgenres` ani `sound_cities`. `primary_genre_pl/en` = „”, `microgenres` = `[]`, `eras[].top_genres` = `[]`, `monthly[].top_genre` = „”. iTunes może to uzupełnić (#41) | Zniknęła zbiorcza scena „Personal Mix” (często największa). Słuchacz bez znanych artystów ma pustą listę miast i scen. Pod artystami spoza listy nie ma etykiety gatunku, chyba że iTunes ją doda | 07e12f6 | S–M |
| 29 | MVP-błąd | Wskaźniki pokrycia | `tagged_plays_pct = 100`, `city_mapped_pct = 100`, `multi_artist_scenes_count = liczba scen`; udział miasta = odsłuchy miasta / wszystkie odsłuchy z artystą | `tagged_plays_pct` = zmapowane / ważne; `city_mapped_pct` = zmapowane / odsłuchy z artystą; `multi_artist_scenes_count` = sceny z więcej niż 1 artystą; udział miasta = odsłuchy miasta / **tylko zmapowane** odsłuchy (miasta sumują się do 100%) | Napis „100% rozpoznanych scen” zamienia się w prawdziwy, zwykle niski procent. Udziały miast są liczone od innej podstawy | 07e12f6, dad80c1 | S |
| 30 | Nowe | Nowe miasta i sceny | 4 miasta: `warsaw`, `berlin`, `london`, `atlanta` (nieznane id dostawało metadane Warszawy) | Dodane miasta i sceny: `los_angeles` (Pop i R&B), `paris` (rap i pop z Francji), `seoul` (K-pop), `san_juan` (reggaeton), `lagos` (afrobeats) | Słuchacze popu z USA, K-popu, latino i afrobeats dostają miasto i scenę | 07e12f6 | S |
| 31 | Zmiana | Nazwy i id scen | id mikrogatunku = slug z angielskiej nazwy (np. `polish-rap-new-wave`). PL: „Berlińskie techno i deutschrap”, „Amerykański trap i hip-hop”, „UK Garage, Drill & House”; miasto „Atlanta & US”; podpisy miast „Rap, Pop & Alt” itp. | id sceny = `pl-rap`, `pl-pop`, `de-rap-techno`, `uk-garage-drill`, `us-trap`… PL: „Berlińskie techno i niemiecki rap”, „Trap i hip-hop z USA”, „UK garage, drill i house”; miasto „Atlanta”; polskie podpisy miast | Inne etykiety (to raczej tekst niż logika, wpisuję dla kompletności) | 07e12f6, f7cbbea | S |

### 7b. Listy artystów, scena po scenie (MVP: wzorzec regex → teraz: dokładne nazwy)

| # | Typ | Scena | Usunięte z MVP (lub zawężone) | Dodane | MVP-błąd na tej liście | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 32 | Utrata / MVP-błąd | PL rap (`warsaw`) | **Usunięte:** `pat`, `bm`, `730`, `miszel`, samo `sb` (zostało tylko „SB Maffija”). **Zawężone do pełnej nazwy:** `malik`→„Malik Montana”, `kaz`→„Kaz Bałagane”, `taco`→„Taco Hemingway”, `bedoes`→„Bedoes” / „Bedoes 2115”, `young multi`, `chivas`, `gibbs`, `kabe`, `sentino`, `kizo`, `mata`, `pezet`, `pro8l3m`, `quebonafide`, `oki`, `kukon`, `szpaku`, `guzior`, `białas`, `żabson` | Paluch, Sobel, Tede, O.S.T.R., Peja, Sokół, Otsochodzi, Young Leosia, Hodak, White 2115, Kękę, Ten Typ Mes, Belmondawg | `pat`, `oki`, `kaz`, `mata`, `kabe`, `sb`, `bm` łapały obcych artystów (#27) | 07e12f6 | S |
| 33 | Utrata | Berlin (`berlin`) | **Usunięte:** **Schrotthagen, Lucy, luciid**. **Zawężone:** `bonez`→„Bonez MC”, `apache`→„Apache 207”, `rin`→„RIN” (dokładnie), `raf camora`, `ufo361`, `bausa`, `ski aggu`, `kitschkrieg`, `kraftklub`, `klangkuenstler`, `kobosil`, `ben klock`, `marcel dettmann` | Paul Kalkbrenner, Boys Noize, Ellen Allien, Charlotte de Witte, Amelie Lens, Capital Bra, Luciano, Cro, Sido | `rin` łapało Sabrinę Carpenter, Marinę, Prince’a, Bring Me The Horizon; `lucy` łapało Lucy Dacus | 07e12f6 | S |
| 34 | Utrata | Londyn (`london`) | **Usunięte:** `interplanetary` (Interplanetary Criminal). Reszta jako pełne nazwy: Fred again (też „Fred again..”), Central Cee, Dave, Stormzy, Skepta, AJ Tracey, Headie One, Sammy Virji, Overmono, Four Tet, Barry Can't Swim, Bicep, Disclosure | Jamie xx, Burial, Little Simz, Joy Orbison, Skrillex, Chase & Status, Pa Salieu, Jorja Smith, PinkPantheress | `dave` łapało np. Dave’a Brubecka | 07e12f6 | S |
| 35 | Zmiana | USA trap (`atlanta`) | **Zawężone:** `kendrick`→„Kendrick Lamar”, `kanye`→„Kanye West” / „Ye”, `lil uzi`→„Lil Uzi Vert”. Reszta pełne nazwy (Travis Scott, Playboi Carti, Future, Metro Boomin, Lil Baby, Gunna, Drake, 21 Savage, Don Toliver, Young Thug, Yeat, Ken Carson, Eminem, Fort Minor) | J. Cole, Tyler, The Creator, A$AP Rocky, Migos, Offset, Quavo, Gucci Mane, Lil Wayne, Nicki Minaj, Doja Cat, Megan Thee Stallion, Post Malone | `drake` → Nick Drake, `future` → Future Islands | 07e12f6 | S |
| 36 | Utrata / MVP-błąd | PL pop (`warsaw`) | **Usunięte:** `igo`, `król`, `cortez`, `david podsiadło`. **Zawężone:** `męskie granie`→„Męskie Granie Orkiestra” | Dawid Podsiadło (poprawna pisownia), Kortez (poprawna pisownia), Krzysztof Zalewski, Margaret, Artur Rojek, Myslovitz, Organek, Bitamina | **MVP nigdy nie trafiało w Dawida Podsiadłę** (regex miał „david”) **ani w Korteza** (regex miał „cortez”). `igo` łapało np. Indigo De Souza | 07e12f6 | S |
| 37 | Nowe | Pop i R&B (LA), Francja, K-pop, Latino, Afrobeats | — | LA: Taylor Swift, Sabrina Carpenter, Billie Eilish, Olivia Rodrigo, Ariana Grande, The Weeknd, Chappell Roan, SZA, Lana Del Rey, Frank Ocean, Beyoncé, Rihanna, Bruno Mars, Lady Gaga, Miley Cyrus, Doechii, Tate McRae, Benson Boone, Gracie Abrams, Justin Bieber, Selena Gomez. Paryż: PNL, Jul, Ninho, Aya Nakamura, Gazo, SDM, Tiakola, Booba, Damso, Nekfeu, Orelsan, Stromae, Angèle, Werenoi, Niska, SCH. Seul: BTS, BLACKPINK, NewJeans, Stray Kids, TWICE, SEVENTEEN, aespa, LE SSERAFIM, IVE, Jung Kook, Jungkook, ROSÉ, JENNIE, LISA, ILLIT, ENHYPEN, TOMORROW X TOGETHER, ATEEZ. San Juan: Bad Bunny, KAROL G, Peso Pluma, Feid, J Balvin, ROSALÍA, Shakira, Rauw Alejandro, Myke Towers, Daddy Yankee, Ozuna, Anuel AA, Bizarrap, Quevedo, Young Miko. Lagos: Burna Boy, Wizkid, Rema, Tems, Asake, Davido, Ayra Starr, Tyla, CKay, Omah Lay | — | 07e12f6 | S |

## 8. Wzbogacanie z iTunes

Bez zmian: endpoint `https://itunes.apple.com/search?term=…&entity=song&limit=1&country=PL`, limit czasu 2600 ms na zapytanie i na pobranie okładki, 4 zapytania równolegle, top 10 utworów i top 15 artystów (najwyżej 25 zapytań), okładka 400×400 zapisywana jako data URL, rozsyłanie obrazków po kartach (quiz, maratony, odkrycia, weterani, miasta, ery). Pierwszy wynik jest brany **bez sprawdzenia, czy `artistName` się zgadza**, w obu wersjach.

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 38 | Nowe | Kiedy iTunes jest pytany | Zawsze w kreatorze. Okno „Wgraj” nie wzbogacało wcale | Tylko gdy ustawienie „okładki” jest włączone (domyślnie tak) **i** `navigator.onLine`. Da się przerwać. Ponownie po przełączeniu zwykłego YT (wtedy bez sprawdzania `onLine`) | Można wyłączyć wysyłanie do Apple. Bez okładek nie ma też lat wydania ani gatunków z iTunes (#40, #41) | 576ec24, c18718f, 901641e | S |
| 39 | MVP-błąd (ryzyko) | Zapytanie o artystę | `term = nazwa artysty`, bo MVP nigdy nie ustawiało `top_track_title`. Wynik to dowolny utwór pasujący do nazwy, czasem cudzy | Parser ustawia `top_track_title` (najczęściej grany utwór artysty), więc `term = "artysta tytuł"` | Trafniejsze zdjęcia przy znanych nazwach. **Ryzyko (niezmierzone):** tytuły ze zwykłego YouTube zawierają śmieci typu „(Official Music Video)”, co może dać 0 wyników i brak zdjęcia tam, gdzie MVP coś znajdowało | 07e12f6 | S |
| 40 | MVP-błąd | Lata wydania i wiek muzyczny | Parser wpisywał na sztywno `listening_age: 22`, `fresh_2025_2026_pct: 60`, `median_release_year = mean_release_year = rok`, `dated_tracks_count = liczba odsłuchów`, `track.year = rok`, podpis „Wyliczone z Twojej historii Takeout (N odsłuchów)”. iTunes nadpisywał tylko część z tego, i tylko przy co najmniej 3 datowanych utworach | Parser wpisuje `listening_age: 0` (nieznany), `fresh 0`, `median 0`, `dated 0`, `track.year: null`, podpis „Brakuje danych o latach wydań” / „No release-year data”. iTunes przy co najmniej 3 datowanych utworach ustawia wiek, średni rok i % premier (wzór jak w MVP), a także **mediana ważona odsłuchami** i `dated_tracks_count = liczba datowanych utworów`. Próg „throwbacku”: MVP `rok ≤ 2012`, teraz `rok ≤ rok_podsumowania − 14`. Usunięty zapas `|| 2026` | Bez okładek albo przy mniej niż 3 trafieniach nie ma już fałszywego „22 lata” ani „60% premier”, jest stan „brak danych”. W porównaniu zamiast liczby lat jest „—” | 07e12f6, 45e92df | S–M |
| 41 | Nowe | Gatunek z iTunes jako zapas | Gatunek iTunes trafiał tylko do top 10 utworów (`primary_genre`) | `primaryGenreName` (po polsku przez `GENRE_PL_MAP`) wypełnia pusty gatunek u: top artystów, odkryć, weteranów, `most_consistent`, artystów er (top i breakout), liderów pór dnia, wszystkich top utworów, ale tylko dla artystów, o których iTunes coś zwrócił (top 15 artystów i artyści z top 10 utworów). Artysta z obrazkiem, ale bez gatunku, jest odpytywany dodatkowo (`needsGenre`). Powstają nowe mikrogatunki `family: "itunes-genre"` (po jednym na gatunek, z artystów z top 50, których gatunek pochodzi z iTunes; `plays` = suma ich odsłuchów, `tracks: 0`). Lista mikrogatunków jest sortowana od nowa i przeliczane są `headline_scenes`, `total_microgenres`, `multi_artist_scenes_count`, `tagged_plays_pct` | Na kartach mikrogatunków i podsumowania pojawiają się gatunki w stylu „Hip-hop i rap” czy „Alternative” obok scen. Liczba mikrogatunków się zmienia | 45e92df | M |

## 9. Ery (trzy sezony)

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 42 | MVP-błąd | Artysta przełomu sezonu | `breakout_artist` = top artysta sezonu (ta sama osoba dwa razy). Pola `breakout_year_share_pct` nie było | Artysta inny niż top, z co najmniej 5 odsłuchami w sezonie i co najmniej 60% swoich rocznych odsłuchów w tym sezonie, maksymalizujący sezon × udział. Gdy nikt nie spełnia warunków, `null` (karta pokazuje wtedy top artystę). Dochodzą `breakout_season_plays` i `breakout_year_share_pct` | Na karcie er pojawia się inny artysta i linia „FAZA SEZONU · X% ROKU”, której przy wgranym pliku w MVP nigdy nie było | 07e12f6 | S |
| 43 | Zmiana | Tytuł sezonu | Stały tytuł dla każdego sezonu | Tytuł zależy od pozycji sezonu: „peak” przy ≥ 1,15 × średniej aktywnych sezonów, „quiet” przy ≤ 0,85 × (albo 0 odsłuchów), „middle” w pozostałych przypadkach (i gdy aktywny jest tylko jeden sezon) | Cichy sezon dostaje „cichy” tytuł zamiast „Letnie przegrzanie” | 81c5984 | S |

## 10. Archetyp

Bez zmian: osie (eksploracja, lojalność, nocność) i ich wzory, kod czteroliterowy, reguły `serial_ghoster`, `after_hours_hunter`, `night_owl_overthinker`, `trigger_happy_skipper`, `nonstop_marathoner`.

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 44 | MVP-błąd | `loop_hermit` | Warunek: top 10 ≥ 42% i eksploracja < 45; wynik (top10 − 38) × 1,2 + (50 − eksploracja) × 0,4 | Warunek: top 10 ≥ 60% i ważnych odsłuchów ≥ 500; wynik (top10 − 55) × 0,9 + 15, gdy unikalnych artystów ≤ 30 | Dużo rzadziej „Pustelnik na pętli” (według commita stara reguła wygrywała u 6 z 7 profili testowych) | 81c5984 | S |
| 45 | Zmiana | `aux_dictator` | Tylko: ukończone ≥ 90% i ≥ 2,2 h dziennie | Dodatkowo druga ścieżka: ukończone ≥ 95% → (c − 90) × 3 + max(0, h − 2) × 2,5; liczy się większy wynik | Częściej „AUX” u kogoś, kto prawie nie przewija, nawet przy krótkim słuchaniu | 81c5984 | S |
| 46 | Zmiana | `sunrise_commuter` | Próg ranka ≥ 22%, wynik (m − 20) × 1,8 | Próg ≥ 26%, wynik (m − 24) × 1,8 | Rzadziej „poranny” | 81c5984 | S |
| 47 | MVP-błąd | Gdy nic nie pasuje | `candidates[3]` po sortowaniu, czyli w praktyce „The AUX Dictator” / „Kierownik Głośnika” dla każdego bez wyraźnego profilu | Nowy archetyp `free_agent`: „Wolny elektron” / „The Free Agent” | Słuchacz bez wyraźnego wzorca nie dostaje już „AUX Dictatora” | 1dde8f7 | S |
| 48 | Zmiana | Nazwy archetypów (PL) i osie | Np. „Koneser Jednej Randki”, „Nocny Łowca Brzmień”, „Kierownik Głośnika”, „Pustelnik na Pętli”, „Mistrz Przycisku Dalej”, „Maratończyk Bez Pauzy”, „Poranny Rozruch” | „Randka bez dogrywki”, „Nocna sowa”, „AUX na wyłączność”, „Maszyna do pętli”, „Palec w pogotowiu”, „Bateria na etacie”, „Budzik z beatem” (+ nowe podpisy osi). Tekst jest brany po `archetype_id`, a zapisane i demo datasety dostają go od nowa przy wczytaniu (#53) | Tekst (tylko dla kompletności, bo zmienia też dane zapisane wcześniej) | 34d7183, 16ae70a | S |

## 11. Flagi (red/green)

Dane `skip_insights` się nie zmieniły (najczęściej przewijany: co najmniej 15 startów i co najmniej 1 przewinięcie; bez przewijania: co najmniej 15 startów). Zmieniła się logika zdań.

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 49 | Zmiana | Red flag | Gdy był „najczęściej przewijany” (≥ 15 startów, ≥ 1 przewinięcie, najwyższy %): zdanie o nim **plus zawsze** „A N artystów? Jedna randka…”. W przeciwnym razie zdanie o jednorazowych artystach (także przy N = 0) | Zdanie o przewijaniu tylko przy ≥ 20 startach, ≥ 5 przewinięciach i ≥ 20%. Część o jednorazowych tylko przy ≥ 5 artystach i ≥ 10%. Dalej po kolei: „mały krąg” (≤ 10 artystów albo top 10 ≥ 95%), „rozproszony” (> 50 artystów i top 10 < 30%), w pozostałych przypadkach „top N zgarnęło X%” | U wielu osób inna red flag. Nie ma zdań typu „A 0 artystów?” ani „przewijasz X” przy 1 przewinięciu | dad80c1, 81c5984, 1dde8f7 | S |
| 50 | MVP-błąd | Green flag | Zawsze „Przy {artysta} nie pękłeś ani razu ({valid}/{raw})”, także gdy ten artysta miał przewinięcia (wybierany był po najwyższym % ukończeń, nie po zerze) | „Zero przewinięć” tylko przy `skips === 0`. W przeciwnym razie „finał wygrywa w X% prób”, a bez kandydata zdanie ogólne | Nie ma fałszywego „ani razu” | dad80c1, 81c5984 | S |

## 12. Quiz i pozostałe pola przeglądu

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 51 | MVP-błąd | Quiz „kto jest nr 1” | Stała kolejność [nr 2, **nr 1**, nr 3]: zwycięzca zawsze w środku | Top 3 w kolejności tasowanej deterministycznie (ziarno: rok i nazwy) | Odpowiedzi nie da się zgadnąć po pozycji. Ten sam plik daje zawsze tę samą kolejność | 07e12f6 | S |
| 52 | MVP-błąd | `chaos_score`, `aux_score`, `monthly.top_track` | `chaos_score: 50`, `aux_score: 85` na sztywno; `monthly[].top_track: ""` | `chaos_score` = round(unikalni / ważne × 290), w granicach 0–100; `aux_score` = round(% ukończeń); `top_track` = najczęstszy tytuł w miesiącu | Pola nieużywane przez karty z `main`. Liczby są prawdziwe | 07e12f6 | S |

## 13. Zapis, wczytanie, porównanie

| # | Typ | Obszar | MVP robiło | Teraz robi | Co użytkownik widzi inaczej | Commit | Koszt |
|---|---|---|---|---|---|---|---|
| 53 | Nowe | Zapis wyniku | Nic nie było zapisywane, a przeładowanie wracało do demo. W localStorage były tylko język, ton i kolory | Ostatni wynik (dataset razem z okładkami jako data URL, `regularYtPlays`, `includeRegularYt`) trafia do IndexedDB `bis-store` / `kv` / `last-result`. Ustawienia (w tym `coversEnabled`, `includeRegularYt`) są w `bis_settings_v1`, z migracją starych kluczy. Po przeładowaniu odtwarzacz się otwiera, a `refreshDatasetCopy` przepisuje archetyp, flagi i tytuły er z zapisanych liczb (to samo robi z demo). Przycisk „usuń dane” kasuje zapis | Wynik przetrwa przeładowanie. Historia z przeglądarki nie jest przechowywana, przechowywany jest dataset | 576ec24, 81c5984 | M |
| 54 | Zmiana | Kod porównania | Kod z `?blend=` albo `&blend=`; nazwa i lista bez limitów; wiek muzyczny zawsze „N lat” | Także `#blend=`; nazwa obcięta do 24 znaków, lista artystów do 25; wiek 0 → „—”; polska odmiana rok/lata/lat | Link z `#` działa. Brak wieku pokazuje się jako kreska | 576ec24 | S |

## 14. Karty z `main` a obecne dane

Pola, które karty z `main` czytały, a które obecna ścieżka wypełnia inaczej albo wcale. Dotyczy kart w wersji z `main`; obecne karty zostały już do tego dostosowane (81c5984, dad80c1).

| Karta (`main`) | Pole | Różnica | Skutek dla karty z `main` |
|---|---|---|---|
| 05 Ery | `competitive.listening_age` | 0 bez iTunes albo przy mniej niż 3 datowanych (MVP: 22) | Karta z `main` wypisałaby „WIEK MUZYCZNY · 0 LAT” |
| 05 Ery | `listening_age_basis_*`, `overview.fresh_2025_2026_pct` | „Brakuje danych o latach wydań”, 0 (MVP: zdanie o liczbie odsłuchów, 60) | Inny podpis |
| 05 Ery | `eras[].breakout_artist`, `breakout_year_share_pct` | Inny artysta albo null; pole udziału jest teraz wypełnione (#42) | Inny artysta, nowa linia „FAZA SEZONU” |
| 05 Ery | `eras[].title_*` | Zależne od pozycji sezonu (#43) | Inne tytuły |
| 06, 07, 11 | `top_artists[].primary_genre_*`, `breakthrough_artists[].primary_genre_*` | „” dla artystów spoza słownika, chyba że iTunes uzupełni (MVP: „Personal Mix” albo fałszywa scena) | Pusta etykieta gatunku pod nazwą |
| 03 Mikrogatunki | `microgenres`, `overview.total_microgenres` | Brak „Personal Mix”, nowe kubełki iTunes z `tracks: 0`, inne id | Inna lista i liczba. Przy braku znanych artystów i bez iTunes lista jest pusta |
| 04 Miasta | `sound_cities`, `chronobiology.city_mapped_pct` | Tylko znane sceny; procent prawdziwy, a nie 100 (#28, #29) | Mniej miast albo żadne, inne udziały, nagłówek z realnym % |
| 12 Podsumowanie | `headline_scenes[0]`, `sound_cities`, `competitive.listening_age` | Może nie być sceny (karta pokazuje „-”); wiek 0 | „-” zamiast sceny, „0 lat” |
| 10 Osobowość | `listening_personality`, `flags` | #44–#50 | Inny archetyp i inne zdania |
| 01 Intro | `overview.active_days_pct_ytd`, `multi_year` | #21, #19 | Inny procent, inne lata |
| 09 Obsesje | `obsessions.peak_day`, `detected_loops` | `peak_day` ma teraz `hours` (karta z `main` czyta je jako zapas); pętle bez zmian poza #20 | Drobne różnice |
| 06 Top artysta | `quiz_top_artist` | Kolejność tasowana (#51) | Zwycięzca nie zawsze w środku |
| 08, 12 | `top_tracks[].cover`, `top_artists[].image` | Bez okładek, gdy ustawienie jest wyłączone albo nie ma sieci (#38); inne zdjęcia artystów (#39) | Inicjały zamiast okładek |

## Dodatkowa uwaga

- `src/lib/parseTakeoutBrowser.ts` na `polish` to cienka nakładka na nowy silnik, której nic nie importuje. Gdyby ktoś wrócił do niej w starym kreatorze, opcja `includeRegularYt: false` zadziała jak w #18 (przeliczenie dla tego samego roku), a nie jak w MVP.
