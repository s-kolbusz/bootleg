# Specyfikacja: ekstrakcja danych z Takeoutu (etap 1), wersja 2

Stan: **zaakceptowana przez Sebastiana 6.12.2026.** Wersja 2 uwzględnia przegląd specyfikacji i decyzje 30–35.

Źródła:
- decyzje: [audit/ekstrakcja-decyzje.md](audit/ekstrakcja-decyzje.md) (numery w nawiasach, np. „(D7)”, odsyłają tam);
- fakty o pliku: [audit/takeout-historia-fakty.md](audit/takeout-historia-fakty.md);
- przeglądy: [audit/przeglad-fable.md](audit/przeglad-fable.md) i [audit/przeglad-spec-fable.md](audit/przeglad-spec-fable.md) (dalej „PS”, z numerem punktu).

Liczby „u Ciebie” dotyczą roku 2026 w eksportach Sebastiana. Są wartościami kontrolnymi dla testów, nie stałymi w kodzie.

## 1. Cel i zakres

Ekstrakcja zamienia Takeout użytkownika w czyste, kompletne dane o słuchaniu. Nie liczy statystyk roku, nie dobiera gatunków i nie pisze tekstów. Te etapy pracują na jej wyniku i każdy dostanie osobną specyfikację.

**W zakresie:**
- odczyt plików;
- rozpoznanie muzyki;
- wykonawca, nagranie i utwór;
- czas słuchania, rodzaje wpisów, sesje;
- zapisane i biblioteka;
- dopasowane wyszukiwania;
- wskaźnik zamiaru;
- kolejka do wzbogacania;
- ponowne przeliczenie po dojściu długości;
- zapis wyniku;
- test złoty.

**Poza zakresem:** Worker `/api/enrich` i wspólna pamięć (D15, D26, D27, D35), statystyki roku, pula kart, pula tekstów, strona prywatności.

**Zasada wykonania:** całość działa na urządzeniu, w Web Workerze przeglądarki. Ten sam kod uruchamia się w Node jako narzędzie wiersza poleceń. Ekstrakcja korzysta z sieci tylko w dwóch miejscach, a bez sieci działa dalej, tylko z mniejszą wiedzą:
1. publiczny spis znanych kanałów wykonawców ze wspólnej pamięci (D19, D31), plik statyczny z pamięcią podręczną;
2. oEmbed YouTube dla zapisanych, a niepuszczonych filmów, prosto z przeglądarki (D5, D19).

**Dwie fazy.** Długości filmów pochodzą z etapu wzbogacania: YouTube Data API (D35), w drugiej kolejności Deezer. Ekstrakcja daje więc wynik wstępny z długościami szacowanymi z odstępów. Gdy długości dojdą, czysta funkcja `retime(result, durations)` liczy od nowa:
- czas słuchania;
- rodzaj wpisu;
- pętle;
- długie formy;
- rozdzielanie nagrań.

Surowe dane potrzebne do tego, czyli odstępy, zostają w wyniku.

## 2. Co zostaje z obecnego kodu

**Zostają, z testami:**
- `zip.ts`: strumieniowy czytnik ZIP;
- `history.ts`: rozpoznawanie pliku historii po treści, parser HTML i JSON, strukturalne rozpoznanie reklam;
- `dates.ts`: daty w wielu językach.

**Do wymiany:** `classify.ts` i część ekstrakcyjna `build.ts` przechodzą do nowego modułu `src/lib/extract/`. Reszta `build.ts` (statystyki) dostaje dane przez adapter, dopóki etap statystyk jej nie zastąpi.

**Listy słów i nazw** (wytwórnie, kanały zbiorcze, kanały z setami, znaczniki wersji, słowa niemuzyczne, skróty stref) trzymamy w jednym pliku danych `src/lib/extract/lexicon.ts`, a nie w regułach.

## 3. Wejście

| Plik | Rozpoznanie | Wymagany | Do czego |
|---|---|---|---|
| Historia oglądania (HTML albo JSON) | po treści, w każdym języku (jak dziś) | tak | wpisy |
| Historia wyszukiwania (HTML albo JSON) | po treści: linki `results?search_query=` | nie | zamiar, karta (D18) |
| Biblioteka | po kolumnach „Song Title” i „Artist Name 1”, które są po angielsku także w polskim eksporcie | nie | album, „w bibliotece” (D3, D11) |
| Playlisty | po kształcie: 2 kolumny, pierwsza to 11-znakowe ID filmu, druga data ISO. Nagłówki są tłumaczone, więc nie po nazwach | nie | zapisane (D2) |

- **Pomijamy „Do obejrzenia”** (D4). Rozpoznanie po nazwie pliku (w polskim eksporcie `Watch later-filmy.csv`, także „Do obejrzenia”, „Später ansehen”, „À regarder plus tard”, „Ver más tarde” w `lexicon.ts`) albo po tytule w `playlist(y).csv`.
- **Instrukcja w aplikacji nie wspomina o JSON** (D24). Oba formaty działają tak samo.
- **Kilka plików naraz** (D25): wpisy łączymy wyłącznie po dokładnym kluczu (ID filmu, sekunda UTC).
  - Pary tego samego filmu odległe o 1–120 s w różnych eksportach zostają jako osobne wpisy, a raport podaje ich liczbę.
  - Wpis z prawdziwym tytułem wygrywa z wpisem, w którym tytułem jest URL, co przywraca tytuły usuniętych filmów.
- **Reklamy** rozpoznajemy strukturalnie, jak dziś (HTML: dodatkowa sekcja szczegółów; JSON: niepuste `details`), a nie po tłumaczonym tekście.
- **Pomijane wpisy**, każdy policzony w raporcie z powodem:
  - reklamy;
  - wpisy bez ID filmu;
  - nieczytelne daty. Powyżej 20% nieczytelnych dat ekstrakcja kończy się błędem, jak dziś.
- **Usunięte filmy** (tytuł jest adresem, brak kanału) z YT Music są muzyką według warunku 1.
  - Mają `deleted: true`, bez wykonawcy i nagrania.
  - Liczą się do minut, a nie do rankingów.

## 4. Czas

- **HTML** ma stałe przesunięcie oznaczone skrótem strefy. U Sebastiana to „CET” przez cały rok, czyli UTC+1, także dla 19 658 letnich wpisów, co sprawdzono w eksporcie JSON. **JSON** ma UTC.
- **Reguła dla HTML:**
  1. Skrót zamieniamy na stałe przesunięcie według tabeli w `lexicon.ts`, np. CET +1, CEST +2, GMT 0, PST −8, PDT −7.
  2. Skrót dwuznaczny (CST, IST, BST): wybieramy znaczenie zgodne z przesunięciem strefy urządzenia, zimowym albo letnim.
  3. Skrót nieznany albo bez zgodnego znaczenia: przesunięcie strefy urządzenia w dniu najnowszego wpisu, z `timezone.assumed: true`.
- **Czas lokalny** do godzin, dni tygodnia i dat liczymy z UTC w strefie urządzenia (`Intl`, nazwa IANA), z czasem letnim.

## 5. Rok podsumowania i lata (D8)

- **Rok podsumowania** to rok kalendarzowy najnowszego wpisu. Wyjątek: gdy ten rok ma dane z mniej niż 2 miesięcy, a poprzedni ma co najmniej 50 odtworzeń, bierzemy poprzedni. Użytkownik może zmienić rok w aplikacji.
- **Wynik zawiera wszystkie lata.** Do tego `historyStart` (pierwszy wpis) i, dla każdego roku, liczbę miesięcy z danymi.

## 6. Co jest muzyką (D1, D10, D17, D31, D34)

Wpis jest muzyką, gdy spełnia którykolwiek warunek. Numer warunku zapisujemy w `rule`.
1. Produkt „YouTube Music”.
2. Zwykły YouTube, kanał „… - Topic”.
3. Zwykły YouTube, film o tym samym ID grany też w YT Music.
4. Zwykły YouTube, kanał wykonawcy:
   - kanał ma wpisy w YT Music u tego użytkownika; albo
   - nazwa kanału po usunięciu „VEVO” lub „Official” to wykonawca znany z kanałów „Topic” tego użytkownika; albo
   - ID kanału jest w publicznym spisie kanałów wykonawców ze wspólnej pamięci (D31).
5. Zwykły YouTube, sygnały w tytule lub kanale: kanał VEVO albo tytuł z „Official Video”, „Official Audio”, „Official Music Video”, „Lyric Video”, „Visualizer” lub odpowiednikami z `lexicon.ts`. Działa u każdego, nie tylko u słuchaczy bez YT Music.

**Ustawienia i progi:**
- **Słowa niemuzyczne** (podcast, wywiad, interview, reakcja, reaction, recenzja, review, vlog, gameplay, zwiastun, trailer, wykład, lecture, tutorial, stand-up) wykluczają wpis tylko w warunkach 4 i 5. YT Music i kanały „Topic” nie są nimi filtrowane (D34).
- **Przełącznik** „muzyka ze zwykłego YouTube”, domyślnie włączony, wyłącza warunki 2–5.
- **Wykluczenie kanału** jednym kliknięciem: lista ID kanałów w `exclusions.channels`. Etapy po ekstrakcji pomijają wpisy z tych kanałów. Ekstrakcja się nie powtarza.
- **Raport** podaje liczbę wpisów muzycznych na warunek i na kanał, żeby aplikacja mogła pokazać, co uznała za muzykę (D17).
- **Próg „za mało muzyki”:** poniżej 50 odtworzeń w roku podsumowania aplikacja pokazuje komunikat zamiast kart.

## 7. Wykonawca

**Kolejność ustalania głównego wykonawcy:**
1. **Kanał „… - Topic”:** nazwa kanału bez „ - Topic”, chyba że to kanał zbiorczy (niżej).
2. **Kanał długiej formy** z listy kanałów z setami (Boiler Room, HÖR BERLIN, Cercle, NPR Music, KEXP, F2F DIGITAL TV i inne w `lexicon.ts`): część tytułu przed „ | ” albo przed „: ”. Przykłady: „Fred again.. | Boiler Room: London”, „Fred again..: Tiny Desk Concert”.
3. **Kanał znanego wykonawcy:** znormalizowana nazwa kanału równa wykonawcy znanemu z kanałów „Topic” tego użytkownika albo ze spisu wspólnej pamięci.
4. **Tytuł „A - T”** (także „–” i „—”), spoza kanałów „Topic”:
   - gdy znormalizowana nazwa kanału równa się jednej ze stron tytułu, ta strona jest wykonawcą („Liebesbriefe - fyne” na kanale „fyne”);
   - w innym wypadku wykonawcą jest lewa strona;
   - przy liście „A, B & C” wykonawcą jest pierwszy z listy.
5. **Nazwa kanału,** chyba że wygląda na wytwórnię albo uploadera: lista w `lexicon.ts` oraz słowa „Records”, „Music”, „TV”, „Tracks”, „Recordings”, „Official Channel”.
6. **Brak wykonawcy:** `artist: null`. Wpis liczy się do minut, nie do rankingu wykonawców, i trafia do kolejki wyszukiwania w etapie wzbogacania.

**Kanały zbiorcze** („Release”, „Various Artists”, „Verschiedene Interpreten”, „Różni wykonawcy”, „Unknown Artist” i inne w `lexicon.ts`, z dopiskiem „ - Topic” albo bez):
- nie są wykonawcami, `collective: true`;
- wpis zachowuje tytuł, a wykonawcę ustala wzbogacanie;
- liczba kontrolna: „Release - Topic” ma u Ciebie 114 odsłuchów.

**Klucz wykonawcy:**
- małe litery, bez znaków diakrytycznych, bez „VEVO” i „Official”, kropki i spacje zwinięte;
- nazwa wyświetlana zostaje oryginalna;
- „Fred again . .” i „Fred again..” mają ten sam klucz.

Do dopasowań słownych (wyszukiwania) używamy osobnej postaci: słowa rozdzielone spacją.

**Goście** (D23), tylko z dwóch źródeł:
- nawiasy „(feat. …)”, „(ft. …)”, „(with …)” w dowolnym tytule;
- część wykonawcy w tytułach „A - T” spoza kanałów „Topic”, rozdzielana po „feat.”, „ft.”, „ & ” i „ x ” (ze spacjami). Przecinek rozdziela tylko wtedy, gdy całość nie jest znaną nazwą („Tyler, The Creator”).

W kanałach „Topic” „&” i „,” nigdy nie rozdzielają. Gości z Deezera dokłada wzbogacanie.

## 8. Nagranie, utwór, wersje (D22, D32, D34)

**Czyszczenie tytułu:**
- usuwamy „Official Video/Audio/Music Video”, „Lyric Video”, „Visualizer”, „prod. …”, „[LEAK]”, emoji i podwójne spacje;
- usuwamy gości: „feat.”, „ft.”, „with” z zawartością;
- usuwamy nawiasy bez znacznika wersji.

**Znaczniki wersji** rozpoznajemy tylko w nawiasach `()` i `[]` oraz po „ - ” na końcu tytułu. Wyjątek: „remix” albo „rmx” na końcu tytułu także poza nawiasem.
- **Znaczniki:**
  - remix, rmx, edit, bootleg, flip, rework, VIP;
  - mix z dowolnym słowem przed nim (extended, radio, club, techno…);
  - extended, version (poza „original” i „album”);
  - live, session, sped up, slowed, nightcore, acoustic, instrumental, cover, demo, freestyle, preview, remaster;
  - polskie i niemieckie odpowiedniki z `lexicon.ts` (wersja, na żywo, akustycznie, akustisch…).
- **Usuwane bez śladu,** bo to samo nagranie: original mix, original version, album version, bonus track, explicit, clean, „from …”, „z filmu …”.
- **Treść znacznika** wchodzi do klucza w całości, znormalizowana. „Ivory remix” i „Dropixx remix” to różne nagrania.

**Klucze:**
- **klucz nagrania** = klucz wykonawcy + oczyszczony tytuł + znacznik wersji;
- **klucz utworu** = klucz nagrania bez znacznika wersji.

**Rozdzielanie nagrań.** Dwa ID filmu z tym samym kluczem nagrania to jedno nagranie, chyba że:
- obie długości są znane (YouTube albo Deezer);
- różnią się o ponad 8 s;
- żaden z filmów nie jest teledyskiem, czyli kanałem wykonawcy z „Official Video” w tytule.

Wtedy drugie nagranie dostaje klucz z przyrostkiem `#2`, a oba mają ten sam klucz utworu. Rozdzielanie liczy od nowa `retime`. Przykład kontrolny: „Redbone” 232 i 327 s.

**Ranking według utworów (D32):**
- pozycja w rankingu to utwór;
- liczba odtworzeń to suma ze wszystkich jego nagrań i wersji;
- jako główne nagranie pokazujemy to, które grane było najczęściej, np. remix, jeśli grany był częściej niż oryginał;
- pozostałe wersje są wariantami do ciekawostek.

Ekstrakcja daje dane do tego (utwór → nagrania z liczbami w `songs`). Sam ranking liczy etap statystyk.

**Teledysk i audio:**
- liczba kontrolna: z 2 024 odtworzeń spoza „Topic” z tytułem „A - T” co najmniej 781 łączy się z nagraniem z kanału „Topic”;
- test raportuje tę liczbę.

## 9. Czas słuchania i rodzaje wpisów (D7, D20, D21, D28, D34, D35)

**Odstęp** (`gapSec`) każdego wpisu muzycznego to czas do następnego wpisu dowolnego rodzaju. Wyjątek: film w tle.
- **Film w tle:** jeden lub kilka kolejnych wpisów niemuzycznych zwykłego YouTube leżących między dwoma wpisami muzycznymi, które dzieli mniej niż 6 min, nie przerywa słuchania.
- **Odstęp liczymy wtedy** do następnego wpisu muzycznego.
- **Liczba kontrolna:** 65 przypadków.

**Sesja.** Kończy się, gdy do następnego wpisu muzycznego jest ponad 30 min (D34). Liczba kontrolna: 763 sesje.

**Długość** (`durationSec` z `durationSource`), w tej kolejności:
1. YouTube Data API (D35);
2. Deezer;
3. mediana odstępów 60–600 s dla tego klucza nagrania, gdy są co najmniej 3 takie odstępy;
4. mediana odstępów 60–600 s słuchacza.

Źródła 1 i 2 to długość znana, a 3 i 4 to długość szacowana.

**Rodzaj wpisu** rozstrzygamy w tej kolejności:
1. **Długa forma:** długość znana i ponad 20 min.
   - Czas słuchania = min(odstęp, długość).
   - Ostatni wpis sesji: min(długość, 60 min), z `estimated: true`.
   - Nie wchodzi do rankingu nagrań ani utworów. Minuty idą do wykonawcy z rozdziału 7.
   - Przy długości szacowanej wpis nie jest długą formą. Dopiero `retime` przekwalifikuje go, gdy długość dojdzie.
2. **Przewinięcie:** czas słuchania = min(odstęp, długość) poniżej 30 s. Nie jest odtworzeniem.
3. **Pętla:** wszystkie warunki naraz:
   - długość znana albo szacowana z mediany nagrania;
   - odstęp najwyżej 30 min;
   - k = round(odstęp / długość) w zakresie 3–8;
   - |odstęp − k × długość| ≤ 10 s.

   Skutki:
   - wpis dostaje `loopCount: k` i `loopExtraSec = (k − 1) × długość`;
   - w rankingu pętla to jedno odtworzenie;
   - `loopExtraSec` liczy się do minut roku tylko przy długości znanej (D34). Przy szacowanej jest tylko ciekawostką;
   - test raportuje liczbę pętli i liczbę trafień próby kontrolnej (odstępy równe (k + 0,5) × długość), czyli odsetek przypadkowych.
4. **Odtworzenie:** pozostałe.
   - Czas słuchania = min(odstęp, długość).
   - Ostatni wpis sesji: czas słuchania = długość, z `estimated: true`.

**Raport minut roku:**
- zawsze bez długich form i bez `loopExtraSec`;
- osobno: minuty długich form oraz minuty pętli przy długości znanej;
- trzy warianty przycinania do porównania: (a) według tego rozdziału, (b) sztywny limit 5 min, (c) sztywny limit 10 min.

## 10. Zapisane, biblioteka, wyszukiwania, zamiar (D2, D5, D11, D14, D18, D34)

**Zapisane:**
- pozycje wszystkich playlist poza „Do obejrzenia”, bez powtórzeń po ID filmu, z najwcześniejszą datą dodania i liczbą playlist;
- **import hurtowy:** ciąg co najmniej 10 pozycji tej samej playlisty, w którym kolejne pozycje dzieli najwyżej 5 s. Pozycje dostają `bulk: true`, liczą się do „zapisane”, ale nie do rozkładu w czasie. Liczba kontrolna: 457 z 1 004 zapisań;
- do roku podsumowania wchodzą zapisy z datą w tym roku.

**Zapisane, a niepuszczone:** tytuł i kanał z oEmbed, prosto z przeglądarki.
- Najwyżej 4 zapytania naraz.
- Wyniki trafiają do pamięci podręcznej w wyniku, postęp jest zapisywany na bieżąco i wznawiany po przerwaniu.
- Wykonawcę ustalamy według rozdziału 7.

**Biblioteka:**
- `inLibrary: true` i album dla nagrań z biblioteki;
- nie nazywamy tego „polubione”, dopóki nie sprawdzimy, czy biblioteka to polubione: 113 z 1 208 nigdy nie odtworzono.

**Wyszukiwania:**
- Zapytanie i nazwę dzielimy na słowa (małe litery, bez znaków diakrytycznych).
- Dopasowanie to ciąg pełnych słów zapytania równy wszystkim słowom nazwy wykonawcy albo tytułu nagrania.
- Zostają tylko dopasowania **potwierdzone odtworzeniem** tego wykonawcy w ciągu 10 min (D34), zapisane jako klucz i czas. Liczba kontrolna: 141.
- Reszta jest odrzucana w pamięci, nigdzie nie trafia i nie jest liczona (D18).

**Wskaźnik zamiaru** (0–1), dla nagrania i wykonawcy, wersja wyjściowa:
- powroty, waga 0,5: 1 − 1/liczba dni z odtworzeniem. Dla wykonawcy liczą się dni z dowolnym jego odtworzeniem;
- wyszukania, waga 0,25: 1 przy co najmniej jednym potwierdzonym wyszukaniu;
- zapis lub biblioteka, waga 0,25. Dla wykonawcy: co najmniej jedno jego nagranie.

Wiadomo, że ta wersja słabo porządkuje: 9 063 z 11 626 nagrań ma 0 (PS 12). Wzór i wagi poprawimy na Twoich danych przed etapem statystyk. Ekstrakcja tylko liczy wskaźnik.

## 11. Kolejka do wzbogacania (D13, D19, D27, D30)

- **Główna kolejka** `enrichQueue`:
  - wykonawcy z co najmniej 2 odtworzeniami w roku podsumowania, najwyżej 2 000;
  - plus wykonawcy z zapisanych w tym roku;
  - liczba kontrolna: 1 913.
- **Tło** `enrichQueueBackground`: pozostali wykonawcy z roku podsumowania. Wzbogacani po pokazaniu kart.
- **Wyjątek jednorazowy (D30):** pierwsze zasilenie wspólnej pamięci robimy na całej historii Sebastiana (4 963 wykonawców), narzędziem wiersza poleceń z flagą `--seed-all`.
- **Każdy kandydat:**
  - klucz;
  - nazwa wyświetlana;
  - ID kanałów;
  - do 3 najczęstszych tytułów do weryfikacji trafień;
  - lista ID filmów do pobrania długości (D35).

  Bez liczb odtworzeń i dat.
- **Kolejność** kolejki służy tylko urządzeniu. Klient wzbogacania tasuje każdą partię i miesza ją z przynętami (D27) przed wysłaniem.

## 12. Format wyniku (D9)

Wersjonowany JSON (`schemaVersion`) w IndexedDB. Zdarzenia zapisane kolumnowo, a odwołania do nagrań, wykonawców i kanałów to indeksy w tablicach. Cel: poniżej 6 MB dla 60 tys. wpisów, bo w formacie obiektowym same zdarzenia miały 13,2 MB.

```ts
interface ExtractResult {
  schemaVersion: 1;
  createdAt: string;                 // UTC ISO
  summaryYear: number;
  historyStart: string;              // UTC ISO
  monthsWithData: Record<number, number>; // rok → liczba miesięcy z danymi
  sources: { name: string; kind: "html" | "json" | "csv"; role: "watch" | "search" | "library" | "playlist"; entries: number; from: string; to: string }[];
  timezone: { label: string | null; offsetMin: number; deviceZone: string; assumed: boolean };
  report: ExtractReport;
  channels: { id: string; name: string }[];
  artists: Artist[];
  recordings: Recording[];
  songs: { key: string; recordings: number[] }[];   // indeksy w recordings
  events: EventColumns;
  saved: SavedItem[];
  searches: { artist: number; t: number }[];        // tylko potwierdzone
  enrichQueue: EnrichCandidate[];
  enrichQueueBackground: EnrichCandidate[];
  exclusions: { channels: string[] };
}

interface EventColumns {             // każda tablica ma tę samą długość, wiersz = wpis muzyczny
  t: number[];                       // UTC ms
  videoId: string[];
  source: ("ytm" | "yt")[];
  rule: (1 | 2 | 3 | 4 | 5)[];
  channel: (number | -1)[];
  artist: (number | -1)[];           // -1 = brak wykonawcy
  recording: (number | -1)[];
  kind: ("play" | "skip" | "loop" | "long")[];
  gapSec: (number | -1)[];           // -1 = ostatni wpis w historii
  listenedSec: number[];
  loopCount: number[];               // 0 = brak pętli
  loopExtraSec: number[];
  session: number[];
  durationSource: ("youtube" | "deezer" | "recording-median" | "listener-median")[];
  estimated: boolean[];
  deleted: boolean[];
}

interface Artist { key: string; name: string; channelIds: string[]; collective: boolean; firstSeen: number; intent: number }
interface Recording {
  key: string; songKey: string; title: string; artist: number; guests: string[];
  version: string | null; videoIds: string[]; album?: string; inLibrary: boolean;
  durationSec: number | null; durationSource: string | null; intent: number;
}
interface SavedItem { videoId: string; addedAt: number; playlists: number; bulk: boolean; played: boolean; title?: string; channel?: string }
interface EnrichCandidate { key: string; name: string; channelIds: string[]; sampleTitles: string[]; videoIds: string[] }
interface ExtractReport {
  skipped: { ads: number; noVideoId: number; badDate: number };
  musicByRule: Record<1 | 2 | 3 | 4 | 5, number>;
  musicByChannel: { channel: number; entries: number }[];
  mergedExports: { files: number; exactDuplicates: number; nearPairs: number; titlesRestored: number };
  minutes: { main: number; capped5: number; capped10: number; longForm: number; loopKnown: number };
  counts: { plays: number; skips: number; loops: number; loopControl: number; longForms: number; sessions: number; deleted: number; noArtist: number };
  videoAudioJoined: number;
}
```

- **Bez surowego pliku.** Usuwa go ten sam przycisk co dziś.
- **Zmiana `schemaVersion`** wymaga ponownego wgrania. Aplikacja mówi to wprost.

## 13. Postęp, tło, wznawianie (D12)

- **Etapy z postępem w procentach:** odczyt, parsowanie, muzyka, wykonawcy i nagrania, czasy, zapisane, wyszukiwania, zapis.
- **Cel czasowy:** przy pliku 76 MB HTML poniżej 15 s na średnim laptopie. Mierzone w teście.
- **Zapis wyniku** odbywa się w całości po zakończeniu.
- **Wznawianie:** oEmbed i `retime` po dojściu kolejnych długości zapisują postęp na bieżąco i wznawiają się po przerwaniu.

## 14. Test złoty i narzędzie wiersza poleceń (D16, D29, D34)

`pnpm extract <plik.zip> [plik2.zip …] [--year 2026] [--seed-all] --out wynik.json --report raport.md`

Narzędzie zapisuje też `top50-review.csv`: wykonawca, tytuł, ID filmu, surowy kanał i surowy tytuł dla top 50 wykonawców i top 50 utworów.

**Eksport z 4.12 kontra wzorzec `public/data/wrapped-2026.json`:**

| Miara | Oczekiwane |
|---|---|
| Top 5 wykonawców i top 5 utworów | 5 pierwszych pozycji wzorca mieści się w pierwszych 7 wyniku, pozycje 1 i 2 identyczne |
| Minuty roku (bez długich form i pętli) | 53 243 ±5% |
| Odtworzenia | 16 835 ±3% |
| Przewinięcia | 1 208 ±10% |
| YT Music, 29.03–24.10.2026, godziny 0–4 po korekcie strefy | 784 ±3% |
| Cudze przypisania w `top50-review.csv` | 0, ocenia Sebastian. Lista bez błędów zostaje w repozytorium jako wzorzec |
| Sesje, pętle (z próbą kontrolną), długie formy | zapisane po pierwszym przebiegu jako nowy wzorzec |

**Pozostałe testy:**
- **Eksport z 6.12:** miary liczbowe ±3% względem 4.12, a pozycje 1 i 2 w topach te same.
- **Oba eksporty razem:** 76 169 wpisów.
- **Liczby kontrolne:**
  - 114 odsłuchów „Release - Topic” bez wykonawcy;
  - co najmniej 781 połączeń teledysku z audio;
  - 457 pozycji z importów hurtowych;
  - 141 potwierdzonych wyszukań;
  - 1 913 kandydatów w `enrichQueue`.
- **Rozmiar i czas:** poniżej 6 MB i poniżej 15 s.
- **Testy jednostkowe:** każda reguła z rozdziałów 3–11 na małych syntetycznych przykładach, w tym przypadki z przeglądów: „T - A”, „Tyler, The Creator”, „Extended Mix”, „Redbone”, film w tle z 2 filmami, skrót strefy dwuznaczny, usunięty film, kanał zbiorczy.
- **Poza tym etapem:** progi pokrycia gatunkami, miastami i zdjęciami (D29) sprawdza etap wzbogacania.

## 15. Otwarte pomiary

1. Eksport w innym języku albo z innej strefy: skróty stref, nazwy plików. Potrzebny eksport od znajomych.
2. Biblioteka a polubione: porównanie z listą polubionych w aplikacji YT Music.
3. Wzór i wagi wskaźnika zamiaru, przed etapem statystyk.
4. Podcasty w YT Music: czy występują i jak je rozpoznać.
5. Darmowy limit YouTube Data API przy wielu użytkownikach (D35). Należy do etapu 2, ale `retime` zakłada, że długości przychodzą partiami.
