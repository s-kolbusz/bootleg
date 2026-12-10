# Pamięć wzbogacania jako pliki statyczne czytane przez przeglądarkę, różnica w D1 — plan

> **Dla wykonawcy:** wymagany skill executing-plans (albo subagent-driven-development). Kroki to checkboksy (`- [ ]`).

**Stan:** szkic do akceptacji Sebastiana, 7.12.2026.
- Wersja 3: po czterech przeglądach (świeży agent; trzech recenzentów: platforma Cloudflare, prywatność, poprawność względem kodu).
- Uwagi i co z nimi zrobiono: sekcja „Rejestr uwag” na końcu.

**Cel:** zasiana pamięć (wykonawcy, utwory, filmy) leży w statycznych plikach strony. Przeglądarka pobiera ją całą i czyta sama. Worker i D1 obsługują tylko to, czego w plikach nie ma. Raz w tygodniu skrypt dokleja różnicę z D1 do plików, wdraża je i czyści D1.

**Architektura:**
- `pnpm deploy` buduje z lokalnej bazy `memory.sqlite` zdjęcie pamięci:
  - `dist/memory/current.json` (manifest);
  - `dist/memory/parts/{a,t,v}-<nn>.json`: po 16 części na rodzaj.
- Przeglądarka przy wzbogacaniu pobiera **wszystkie** części (pliki są niezmienne dla danego `id`, więc kolejne wizyty biorą je z cache). Potem uzupełnia postęp z pamięci i pyta worker tylko o resztę, z przynętami z `/known`.
- Worker nie czyta plików.
- `pnpm memory:compact` przenosi różnicę z D1 do `memory.sqlite`, wdraża nowe zdjęcie i kasuje z D1 przeniesione wiersze w granicach dziennego budżetu zapisów. Zostawia w D1 stałą rezerwę przynęt.

**Technologie:** Cloudflare Static Assets + Worker + D1 (plan darmowy), React/TS, node:sqlite, tsx, vitest.

**Źródło decyzji:**
- Rozmowa z Sebastianem 7.12.2026:
  - pliki statyczne zamiast importu do D1;
  - różnica w D1;
  - cotygodniowe zagęszczanie poza Cloudflare;
  - bez R2 (wymaga karty);
  - pliki czyta przeglądarka, nie worker. Powód: dokumentacja nie mówi, czy `env.ASSETS.fetch` liczy się do 50 zapytań na wywołanie, a limit procesora to 10 ms.
- Reszta: `docs/spec-wzbogacanie.md` (W4, W7, E3, E12; nazwy nigdy w adresach).

## Global Constraints

- Tylko plan darmowy Cloudflare. Bez R2, KV i czegokolwiek z kartą.
- **D1:**
  - 100 000 zapisanych i 5 000 000 odczytanych wierszy dziennie;
  - DELETE też liczy się do zapisów, a każdy indeks dodaje wiersz;
  - instrukcja SQL do 100 000 bajtów.
- **Static Assets:**
  - do 20 000 plików na wersję, łącznie z całą resztą `dist`, i do 25 MiB na plik;
  - `public/_headers` już istnieje: reguła `/*` z nagłówkami bezpieczeństwa i `/assets/*` z cache; nowa reguła nie może dublować `Cache-Control`;
  - brakujący plik przy żądaniu `fetch()` (nie nawigacji) uruchamia workera (`worker/index.ts:63`).
- **Długości filmów z YouTube najwyżej 30 dni od pobrania (E12):**
  - zdjęcie bierze tylko filmy pobrane w ostatnich 16 dniach;
  - daty w zdjęciu są zaokrąglone w dół do dnia zagęszczenia (do 7 dni starsze), więc wpis w pliku ma najwyżej 16 + 7 + 7 = 30 dni przy cotygodniowym zagęszczaniu;
  - klient traktuje wpis starszy niż 30 dni jak brak;
  - `memory.sqlite` i kopie zapasowe nie trzymają filmów starszych niż 30 dni: zagęszczanie kasuje je przed kopią.
- **Daty w plikach publicznych:** `checkedAt` i `fetchedAt` zaokrąglone w dół do początku tygodnia zagęszczenia (UTC, poniedziałek). Nie publikujemy dokładnych chwil pobrania (W7).
- **API bez zmian:** kształt odpowiedzi (`ArtistsResponse`, `TracksResponse`, `VideosResponse`, `KnownResponse`) zostaje.
- **Ścieżka bazy pamięci:** flaga `--db`, potem `BOOTLEG_MEMORY`, potem `~/.local/share/bootleg/memory.sqlite`. Wspólna dla `memory:build`, `memory:compact` i `local-queue`. Wszystkie trzy biorą blokadę `memory.lock` (plik z PID) obok bazy.
- `memory.sqlite`, kopie i `dist/memory/` nigdy w gicie. Dane z Takeoutu nigdy w repo.
- Polskie teksty pisze ChatGPT (`codex exec -m gpt-6-luna -s read-only "…" < /dev/null`), nie wykonawca.

## Decyzje do akceptacji (Sebastian)

1. **Przeglądarka pobiera całą pamięć, nie tylko swoje pliki.**
   - Powód: zestaw pobranych plików byłby odciskiem historii, bo każdy mógłby sprawdzić, czy dany wykonawca był w sesji.
   - Koszt: każdy użytkownik z włączonym wzbogacaniem pobiera całość raz na wersję zdjęcia.
   - Szacunek przed pomiarem: ok. 8 MB surowo, ok. 1,5–2 MB skompresowane.
   - Zadanie 1 mierzy to dokładnie. Przy wyniku powyżej 5 MB po kompresji wykonawca staje i pyta.
   - Pamięć rośnie razem z liczbą użytkowników. Przy kilkukrotnie większej trzeba będzie wrócić do tematu.
2. **Przynęty.**
   - Pozycje z pamięci w ogóle nie trafiają do serwera.
   - O resztę przeglądarka pyta z przynętami z `/known`, czyli z D1 i kolejki.
   - Żeby pula przynęt nie znikała po zagęszczeniu, D1 trzyma stałą rezerwę: 2000 wykonawców, 2000 utworów i 10 000 filmów, losowanych przy każdym zagęszczaniu.
   - Paczka do serwera ma co najmniej tyle przynęt, ile prawdziwych pozycji. Gdy przynęt brakuje, paczki są mniejsze, nigdy uboższe w przynęty.
   - Przynęty przypisane do pozycji są te same przy ponowieniach i po wznowieniu, żeby nie dało się ich odfiltrować przez porównanie kolejnych paczek.
   - Teksty o przynętach i o pobieraniu plików trzeba przepisać (zadanie 6).

## Review Focus

1. **Wdrożenie bez bazy, z pustą albo mniejszą.** `memory:build` sprawdza plik przed otwarciem (`sqliteDb` sam tworzy brakujący plik). Odmawia, gdy brak pliku, gdy wykonawców jest mniej niż 1000 albo gdy wykonawców lub utworów jest o ponad 10% mniej niż w żywym manifeście. `--force` omija tylko to ostatnie.
2. **Wykonawcy ze zdjęcia nie mogą zniknąć z postępu.** Wypełnienie ustawia `p.taxonomyVersion` i zapisuje postęp. Przebieg w całości ze zdjęcia kończy się niepustym `taxonomyVersion`, a nie ponownym wzbogacaniem przy każdym otwarciu.
3. **Brak pliku zdjęcia.**
   - Klient przyjmuje tylko odpowiedź `ok`, z `content-type` zawierającym `json`, która parsuje się do obiektu.
   - Brak manifestu oznacza puste zdjęcie i działanie jak dziś.
   - Błąd części przy obecnym manifeście to `ApiError(503)`: ponowienia, potem zwykły ekran błędu. Klient nie wysyła wtedy historii do workera.
4. **Zagęszczanie a kolejka.**
   - `cutoff` = teraz minus 10 minut (zegar lokalny a zegar workera).
   - Kasowane są tylko przeniesione klucze z datą `<= cutoff`.
   - Wykonawcy z oczekującym dopytaniem MusicBrainz (`queue.kind = 'mb'`) nie są przenoszeni, dopóki dopytanie nie skończy.
   - `processMb` podbija `checked_at`.
5. **Budżet zapisów przy kasowaniu.** Zagęszczanie czyta dzisiejsze `d1_rows_written` z `usage` i kasuje najwyżej tyle, żeby zostało 20 000 zapisów zapasu. Resztę skasuje następne zagęszczanie, a do tego czasu te wiersze nikomu nie szkodzą.

---

### Zadanie 1: Format i budowanie zdjęcia, pomiar rozmiaru

**Pliki:**
- Utwórz:
  - `src/lib/enrich/snapshotFormat.ts`;
  - `scripts/memory-build.ts` i `scripts/memory-build.test.ts`;
  - `scripts/memoryPath.ts`, z `memoryPath(argv)` i `withLock(dbPath, fn)`.
- Zmień:
  - `worker/test/sqlite.ts`: do obiektu dochodzi `exec(sql: string): void` (surowy `DatabaseSync.exec`) dla wielu instrukcji naraz;
  - `worker/api/artists.ts`: eksport `viewsFor` i `ArtistRow`;
  - `scripts/local-queue.ts`: `memoryPath` i `withLock`;
  - `package.json`: `"memory:build": "tsx scripts/memory-build.ts"`.

**Interfejsy (produkuje):**
- `snapshotFormat.ts`:
  - `PARTS = 16`;
  - `partOf(key: string): Promise<number>`: pierwsza cyfra hex SHA-1 klucza;
  - `interface Manifest { id: string; taxonomyVersion: string; builtAt: number; counts: { artists: number; tracks: number; videos: number } }`;
  - `type SnapArtist = Omit<ArtistInfo, "key"> & { checkedAt: number }`, z widokiem gatunków policzonym przy budowaniu;
  - `type SnapTrack = Omit<TrackInfo, "artistKey" | "title"> & { checkedAt: number }`, kluczem jest `memoryKey` (`artistKey|titleKey`);
  - `type SnapVideo = [sec: number, fetchedAt: number]`;
  - `partPath(kind: "a" | "t" | "v", n: number): string` zwraca `memory/parts/a-3.json`;
  - `weekFloor(ms: number): number` zaokrągla do poniedziałku 00:00 UTC.
- `buildSnapshot(db: Db, outDir: string, now: number): Promise<Manifest>`.
- CLI: `pnpm memory:build [--db …] [--out dist/memory] [--force]`, z wypisaniem `counts`, rozmiaru surowego i rozmiaru po gzip (`node:zlib`) dla każdego rodzaju.

- [ ] **Krok 1: testy** `buildSnapshot` na `sqliteDb()` z danymi: wykonawca „ok” z tagami, „not-found”, utwór, film sprzed 2 dni i film sprzed 17 dni.
  - Manifest: `taxonomyVersion === TAXONOMY_VERSION`, `counts` się zgadzają.
  - Powstaje dokładnie 48 części; puste mają `{}`.
  - Wykonawca leży w `partPath("a", await partOf(key))` z niepustym `microgenres`; „not-found” ma swój `status`.
  - Film sprzed 2 dni trafia do `v-*` jako `[sec, weekFloor(fetchedAt)]`, film sprzed 17 dni nie trafia; `checkedAt` jest równe `weekFloor(checked_at)`.
  - Dwa budowania tej samej bazy dają to samo `id` (12 znaków hex SHA-256 z zawartości części i `TAXONOMY_VERSION`).
  - Wykonawca ze zmienionymi tagami dostaje nowy widok: budowanie liczy widoki z `artist_view` pustym w transakcji wycofanej na koniec.
- [ ] **Krok 2: testy CLI i ścieżki:**
  - nieistniejąca ścieżka: kod 1, komunikat „brak pamięci <ścieżka>…”, plik nie powstaje;
  - 10 wykonawców: kod 1, „za mało wykonawców”;
  - wstrzyknięty żywy manifest z `counts.artists` o 20% większym: kod 1, a z `--force` przechodzi (w testach bez sieci);
  - `memoryPath` zachowuje kolejność `--db` → `BOOTLEG_MEMORY` → domyślna;
  - `withLock` przy żywym PID w `memory.lock` rzuca, przy martwym przejmuje blokadę.
- [ ] **Krok 3:** FAIL. **Krok 4:** implementacja. `outDir` jest czyszczony przed zapisem; kolejka i `usage` nie trafiają do zdjęcia.
- [ ] **Krok 5:** PASS. Na prawdziwej bazie: `pnpm memory:build --db ~/.cache/bootleg-seed/memory.sqlite --out <scratchpad>`, z rozmiarami w ledgerze. **Powyżej 5 MB po gzip: stop i pytanie do Sebastiana.** Commit.

### Zadanie 2: Wdrożenie i nagłówki

**Pliki:** `package.json`, `public/_headers`

- [ ] **Krok 1:** `"deploy": "pnpm build:release && pnpm memory:build && wrangler deploy"`.
- [ ] **Krok 2:** w `public/_headers` dopisz regułę `/memory/parts/*` z `Cache-Control: public, max-age=31536000, immutable`. `current.json` zostaje przy domyślnym `max-age=0, must-revalidate`.
- [ ] **Krok 3:** sprawdź w `wrangler dev`:
  - `/memory/parts/a-0.json?v=x` oddaje ten sam plik co bez `?v=`, z tym nagłówkiem;
  - brakująca część (`/memory/parts/x.json`) daje odpowiedź, którą klient odrzuci: nie-JSON albo 404;
  - `/memory/current.json` nie ma `immutable`.
  - Wyniki zapisz w ledgerze jako `Ruling:`.
- [ ] **Krok 4:** commit.

### Zadanie 3: Czytnik zdjęcia w przeglądarce

**Pliki:** utwórz `src/lib/enrich/snapshot.ts` i `src/lib/enrich/snapshot.test.ts`.

**Interfejsy (produkuje):**
- `interface Snapshot { manifest: Manifest | null; artist(key: string): SnapArtist | undefined; track(memoryKey: string): SnapTrack | undefined; video(id: string): SnapVideo | undefined }`
- `loadSnapshot(f: typeof fetch, base = "", onProgress?: (done: number, total: number) => void): Promise<Snapshot>`:
  - manifest pobierany z `cache: "no-cache"`; brak albo nie-JSON oznacza puste zdjęcie;
  - potem **wszystkie 48 części** z `?v=<id>`, najwyżej 6 naraz;
  - błąd albo nie-JSON części przy obecnym manifeście rzuca `new ApiError(503, "snapshot")`, który `call()` ponawia, a `run()` pokazuje jak inne błędy.
- `emptySnapshot(): Snapshot`

- [ ] **Krok 1: testy** z udawanym `fetch`:
  - pobiera manifest i dokładnie 48 części, nigdy więcej niż 6 naraz;
  - manifest jako `text/html` daje puste zdjęcie, bez wyjątku;
  - część jako `text/html` rzuca `ApiError` z `retryable === true`;
  - `onProgress` raportuje postęp do 48/48.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** PASS, commit.

### Zadanie 4: Klient uzupełnia postęp ze zdjęcia

**Pliki:** zmień `src/lib/enrich/client.ts` (`EnricherDeps.snapshot?: () => Promise<Snapshot>`, domyślnie `loadSnapshot(fetch)`), testy w `src/lib/enrich/client.test.ts`.

**Kolejność w `run()`:**
1. Zdjęcie przez `call(() => deps.snapshot())`, potem `known` jak dziś.
2. **Wykonawcy**, gdy `manifest.taxonomyVersion === known.taxonomyVersion`:
   - każdy kandydat bez `p.artists[key]`, który w zdjęciu ma `status !== "not-found"`, trafia do `p.artists` jako `{ key, ...snap }` bez `checkedAt`;
   - jeśli coś wpisano, ustaw `p.taxonomyVersion = manifest.taxonomyVersion`, potem `await save()`;
   - „not-found” ze zdjęcia nie jest trafieniem i idzie do workera: D1 może mieć nowszy wynik.
3. **Utwory:** szukasz po `memoryKey(t)`, wpisujesz pod `trackKey(t)`, dla każdego prawdziwego utworu z tym `memoryKey` z jego własnym tytułem.
   - Długości Deezera dla jego filmów ustawiasz tak, jak przy odpowiedzi workera (`client.ts:184-186`).
   - „not-found” nie jest trafieniem.
   - Na koniec `await save()`.
4. **Filmy:** wpis ze zdjęcia z `fetchedAt` w ostatnich 30 dniach.
   - `sec > 0` trafia do `p.durations[id] = { sec, source: "youtube" }`.
   - Każdy taki film (także `sec = 0`) trafia do `done` i `p.doneVideos`, tak jak dziś przy odpowiedzi workera (`client.ts:206-217`).
   - Na koniec `await save()`.
5. Dalej bez zmian: worker dostaje tylko to, czego brak.

**Przynęty (`src/lib/enrich/batches.ts` i `client.ts`):**
- `mixWithDecoys` nie daje mniej przynęt niż prawdziwych pozycji. Gdy pula jest mniejsza, paczka prawdziwych zmniejsza się do wielkości puli. Przy pustej puli nie ma wysyłki: pozycje zostają bez wzbogacenia, a ekran pokazuje to jak dziś przy `pending`.
- Przynęty przypisane do pozycji zapisują się w `Progress` (`decoys: Record<string, string[]>`) i wracają przy ponowieniu i po wznowieniu.

- [ ] **Krok 1: testy** (udawane `api` liczy wysłane pozycje):
  - wszyscy wykonawcy w zdjęciu: `api.artists` nie jest wołane, zapisany postęp ma pełne `artists` i niepuste `taxonomyVersion`, a `enrichmentSoFar` je widzi;
  - połowa w zdjęciu, a pierwsza odpowiedź workera niesie ten sam `taxonomyVersion`: wpisy ze zdjęcia zostają i nie wracają do `api.artists`;
  - inny `taxonomyVersion`: zdjęcie nieużyte dla wykonawców;
  - „not-found” w zdjęciu: wykonawca idzie do workera;
  - dwa prawdziwe tytuły z tym samym `memoryKey`: oba w `p.tracks` z własnymi tytułami, a ich filmy z długością Deezera;
  - utwór „not-found” w zdjęciu idzie do workera;
  - film `sec = 0` ze zdjęcia jest w `doneVideos`, a nie w `durations`, i nie idzie do `api.videos`; film sprzed 31 dni idzie;
  - część zdjęcia z błędem: ponowienia, potem stan błędu; `api.artists` nie dostaje nic;
  - pula przynęt z 3 elementów i 10 prawdziwych pozycji: każda paczka ma ≥ tyle przynęt co prawdziwych;
  - ponowienie tej samej pozycji wysyła te same przynęty.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** pełny zestaw, `npx tsc -b`. Commit.

### Zadanie 5: Zmiany w workerze pod zagęszczanie

**Pliki:** `worker/queue/process.ts`, `worker/queue/process.test.ts`

- [ ] **Krok 1: testy:**
  - `processMb` ustawia `checked_at = now` wykonawcy;
  - `cleanup` loguje `snapshot-stale`, gdy najstarszy wiersz `artists` w D1 bez oczekującego `mb` jest starszy niż 10 dni (zagęszczanie stoi).
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja (dopisz `checked_at = ?` do `UPDATE artists` w `processMb`; jedno zapytanie w `cleanup`). **Krok 4:** PASS, commit.

### Zadanie 6: Teksty o przynętach i pobieraniu pamięci

**Pliki:** `src/i18n/pl.ts`, `src/i18n/en.ts`, brief `docs/brief-teksty-pamiec.md`

- [ ] **Krok 1:** brief dla ChatGPT z faktami z sekcji „Decyzje do akceptacji” i z kluczami:
  - `privacy.covers.items`: obecne punkty o paczce mieszanej po równo z przynętami (`pl.ts:464`), o znanych wysyłanych jako sam klucz (`pl.ts:462`) i o tym, co trafia do serwera (`pl.ts:463`, `465`);
  - `setup.coversHelp` (`pl.ts:99`);
  - nowy punkt: przeglądarka pobiera z naszej strony całą publiczną pamięć, więc Cloudflare widzi adres IP i czas pobrania jak przy każdym pliku strony.
- [ ] **Krok 2:** teksty do akceptacji Sebastiana w folderze notatek. Po akceptacji wpisz PL i napisz EN. Commit.

### Zadanie 7: Zagęszczanie (`pnpm memory:compact`)

**Pliki:**
- Utwórz: `scripts/memory-compact.ts`, `scripts/memory-compact.test.ts`
- Zmień: `package.json` (`"memory:compact": "tsx scripts/memory-compact.ts"`)

**Interfejsy (produkuje):**
- `compact(remote: Db, local: Db, o: { deploy: () => Promise<void>; deleteRemote: (sql: string) => Promise<void>; backup: () => Promise<void>; writtenToday: number; now: number; rnd: () => number }): Promise<{ moved: Counts; deleted: Counts; reserve: Counts }>`
- `deleteSql(keys: MovedKeys, cutoff: number): string[]`: instrukcje `DELETE` z literałami (apostrofy podwojone), po 90 kluczy, każda ≤ 100 000 bajtów.
- CLI (`withLock` wokół całości):
  - `remote`: `wrangler d1 export bootleg-enrich --remote --no-schema --output <tmp>.sql` wczytane przez `exec` do `sqliteDb()` ze schematem;
  - `writtenToday`: `SELECT value FROM usage WHERE day = <utc dziś> AND metric = 'd1_rows_written'` z tego eksportu;
  - `deleteRemote`: plik z instrukcjami i `wrangler d1 execute bootleg-enrich --remote --file`;
  - `deploy`: `pnpm run deploy`;
  - `backup`: `VACUUM INTO memory-YYYY-MM-DD.sqlite`, z czterema ostatnimi kopiami.
  - Odczyty eksportu zapisz przy pierwszym uruchomieniu w ledgerze.

**Kolejność:**
1. `cutoff = now - 10 min`.
2. Różnica z `remote`:
   - wykonawcy z `checked_at <= cutoff`, **bez** tych, którzy mają wiersz `queue` z `kind = 'mb'`, wraz z tagami i podobnymi;
   - utwory z `checked_at <= cutoff`;
   - filmy z `fetched_at` w ostatnich 16 dniach i `<= cutoff`;
   - wszystkie kanały.
3. W `local` skasuj filmy starsze niż 30 dni, potem `backup()`.
4. Upsert do `local`: wykonawca nadpisuje się razem z tagami i podobnymi (stare kasujesz), a jego `artist_view` w `local` też kasujesz.
5. `deploy()`.
6. Rezerwa przynęt: z przeniesionych losujesz (`rnd`) 2000 wykonawców, 2000 utworów i 10 000 filmów, których **nie** kasujesz. Liczysz je od nowa przy każdym zagęszczaniu: rezerwa z poprzedniego razu też może trafić do kasowania.
7. Kasowanie z budżetem:
   - limit = `max(0, 80 000 - writtenToday)` wierszy, licząc wiersz + 1 na indeks;
   - kolejność: najpierw tagi, podobni, `artist_view` i kanały skasowanych wykonawców, potem wykonawcy, utwory, filmy;
   - zawsze `WHERE klucz IN (…) AND checked_at <= cutoff` (filmy: `fetched_at`);
   - podrzędne tylko dla kluczy, których wiersz `artists` faktycznie znika w tej samej paczce;
   - po przekroczeniu limitu reszta zostaje do następnego razu.

- [ ] **Krok 1: testy** na dwóch `sqliteDb()` (`deleteRemote` robi `remote.exec`):
  - wykonawca z tagami, podobnymi i `artist_view`, utwór, film i kanał trafiają do `local` i znikają z `remote`;
  - wiersz z `checked_at > cutoff` zostaje w `remote` i nie trafia do `local`;
  - wykonawca z oczekującym `mb` nie jest przenoszony ani kasowany;
  - `deploy` rzuca: `remote` nietknięte; drugie `compact` kończy pracę i nie dubluje;
  - wykonawca już w `local` dostaje nowe tagi, starych nie ma, a `artist_view` znika;
  - `deleteSql` z kluczem `rock'n'roll` i kluczem 200-znakowym wykonuje się na sqlite, a każda instrukcja ma ≤ 100 000 bajtów;
  - `writtenToday = 79 000`: skasowane ≤ 1000 wierszy, reszta w `remote`;
  - rezerwa: po `compact` w `remote` zostaje dokładnie min(2000, przeniesionych) wykonawców;
  - film sprzed 31 dni w `local` znika przed kopią;
  - kopie: piąta kasuje najstarszą.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** PASS, pełny zestaw. Commit.

### Zadanie 7a: Mniej zapisów na pozycję (schemat 0002)

Powód (Sebastian, 7.12): pierwsza osoba z gustem zupełnie innym niż obecna pamięć wysyła do D1 ok. 2000 wykonawców i 20–30 tys. filmów:
- dziś to ok. 19 zmienionych wierszy na wykonawcę i ok. 5 na film, a D1 liczy do tego jeszcze indeksy;
- razem ok. 140 tys. zapisów, czyli ponad dzień budżetu.
- Cel: ≤ 5 zmienionych wierszy na wykonawcę i ≤ 1,1 na film, bez zmiany odpowiedzi API.

**Pliki:**
- `worker/db/migrations/0002_compact_rows.sql`
- `worker/queue/process.ts`, `worker/api/artists.ts`, `worker/api/known.ts`, `worker/api/videos.ts`
- `scripts/memory-build.ts`, `scripts/memory-compact.ts`, `scripts/local-queue.ts`
- testy przy każdym z nich
- `scripts/migrate-local.ts` dla `memory.sqlite`

**Schemat 0002:**
- `artists` dostaje kolumny:
  - `tags TEXT NOT NULL DEFAULT '[]'` (JSON `[[source, tag, weight], …]`);
  - `similar TEXT NOT NULL DEFAULT '[]'` (JSON `[[key, name], …]`);
  - `view TEXT` i `view_version TEXT`: widok liczony przy przetwarzaniu, w tym samym `INSERT`/`UPDATE`.
- Tabele `artist_tags`, `artist_similar` i `artist_view` znikają; dane przenosi migracja.
- `queue` i `videos` stają się tabelami `WITHOUT ROWID`, czyli bez osobnego indeksu klucza. Indeks `queue_next` znika: wybór idzie po kluczu (`kind`, `key`), a `MIN(next_try)` liczy się tylko przy bezczynności.
- Filmy trafiają do kolejki paczkami: jeden wiersz `kind = 'videos'` na maksymalnie 50 ID (`key` = SHA-1 posortowanych ID, `input` = lista). `/known` rozwija te paczki do listy ID.

**Kroki:**
- [ ] **Krok 1: testy:**
  - przetworzenie wykonawcy z 4 tagami i 10 podobnymi zmienia ≤ 5 wierszy (licznik `rowsWritten` z `sqliteDb`);
  - zapisanie 50 filmów z kolejki zmienia ≤ 55 wierszy;
  - odpowiedzi `artists`, `tracks`, `videos` i `known` są identyczne jak przed migracją dla tych samych danych (test na danych z obecnych testów endpointów);
  - `migrate-local` na kopii bazy w starym schemacie daje te same liczby wykonawców, tagów i podobnych, a `memory:build` daje to samo `id` zdjęcia przed migracją i po niej.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja.
- [ ] **Krok 4:** na kopii prawdziwej bazy zapisz w ledgerze liczbę zmienionych wierszy na wykonawcę i na film przed zmianą i po niej. Commit.
- Uwaga: migracja produkcyjnej D1 wchodzi w zadaniu 8, po północy UTC. Dziś D1 ma ok. 120 wykonawców, więc kosztuje mało.

### Zadanie 7b: Zasianie popularnych wykonawców z wielu gatunków (lokalnie)

Powód: pierwsza osoba z danej niszy nie powinna płacić za całą niszę. „Głowę” każdego gatunku zasiewamy lokalnie, za darmo, tak jak historię Sebastiana.

**Pliki:** `scripts/seed-popular.ts`, `scripts/seed-popular.test.ts`, `package.json` (`"seed:popular"`)

**Źródła** (przed użyciem sprawdź w dokumentacji limity i parametry, wynik zapisz jako `Ruling:`):
- Deezer: `/genre` (lista gatunków) i `/chart/<genre_id>/artists` dla każdego gatunku.
- Last.fm (tylko dopóki konto Pro jest aktywne): `tag.gettopartists` dla każdego taga z listy:
  - wszystkie klucze `API_TAG_TO_MICROGENRE`;
  - lista szerokich tagów w skrypcie: metal, death metal, black metal, heavy metal, thrash metal, punk, hardcore, emo, post-rock, shoegaze, jazz, blues, soul, funk, classical, country, folk, reggae, ska, k-pop, j-pop, latin, afrobeats, disco, house, techno, trance, ambient, indie rock, indie pop, singer-songwriter, polish rock, polish hip hop, polska muzyka;
  - do 200 wykonawców na tag.
- Wynik: lista `{ key: normKey(name), name, channelIds: [], sampleTitles: [] }` bez powtórzeń, z tym samym `normKey` co klient.

**Kroki:**
- [ ] **Krok 1: test** z udawanym `fetch`: dwa gatunki Deezera i dwa tagi Last.fm z powtarzającym się wykonawcą dają listę bez powtórzeń z kluczami równymi `normKey` z klienta. Pacing jest wstrzykiwany.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. CLI: `pnpm seed:popular [--db …]` dopisuje do kolejki lokalnej przez `localApi` (te same funkcje co worker), z `withLock`.
- [ ] **Krok 4:** uruchom w tle po zakończeniu obecnego lokalnego zasilania. Liczbę nowych wykonawców i czas zapisz w ledgerze. Commit.

### Zadanie 8: Przejście na zdjęcie (produkcja, za zgodą Sebastiana)

Bez zmian w kodzie.

- [ ] **Krok 1:** lokalny przebieg (historia i zadanie 7b) skończony albo zostały w nim tylko dopytania `mb`. Zatrzymaj `local-queue`, wykonaj `pnpm memory:migrate` i przenieś bazę: `mkdir -p ~/.local/share/bootleg && mv ~/.cache/bootleg-seed/memory.sqlite ~/.local/share/bootleg/`. Pozostałe `mb` zostają w lokalnej kolejce na później.
- [ ] **Krok 2:** po północy UTC, przy świeżym budżecie, **jednym ciągiem, bez przerwy**. Stary worker na żywo nie zna schematu 0002, więc między migracją a wdrożeniem `/api/enrich/artists` zwracałby 500:
  1. `DELETE FROM queue WHERE kind != 'mb'` na produkcji, przed migracją, żeby migracja nie kopiowała kolejki, którą i tak wyrzucamy;
  2. `wrangler d1 migrations apply bootleg-enrich --remote`;
  3. od razu `pnpm memory:compact`: przenosi wiersze z D1 z 7.12 i wdraża nowy kod ze zdjęciem (`QUEUE_PAUSED` dalej ustawione).
  - `rows_written` każdego kroku zapisz w ledgerze.
  - Jeśli `memory:compact` się nie powiedzie, od razu `pnpm run deploy` (nowy kod pasuje do nowego schematu).
- [ ] **Krok 3:** na żywo:
  - `/memory/current.json` zwraca JSON z `counts`;
  - eksport z 4.12 wgrany w przeglądarce: w zakładce sieci 48 części i zapytania `/api/enrich/*` tylko o pozycje spoza zdjęcia, z przynętami;
  - wynik ma gatunki i okładki.
- [ ] **Krok 4:** usuń `QUEUE_PAUSED` z `wrangler.jsonc` i wdróż.
- [ ] **Krok 5:** dzień później: odczyty i zapisy z `wrangler d1 info` w ledgerze.

### Zadanie 9: Harmonogram zagęszczania (za zgodą Sebastiana)

- [ ] **Krok 1:** Sebastian wybiera maszynę (VPS albo swój Mac z launchd) i zakłada token API Cloudflare z uprawnieniami Workers Scripts edit i D1 edit na koncie kolbusz.xyz.
- [ ] **Krok 2:** na tej maszynie: Node 24, pnpm, klon repo na `main` (wdrażamy tylko to, co Sebastian scalił), `memory.sqlite`, token w `~/.config/bootleg/env` (uprawnienia 600).
- [ ] **Krok 3:** w każdy poniedziałek o 4:00 czasu polskiego: `git pull --ff-only && pnpm i --frozen-lockfile && pnpm memory:compact >> ~/.local/share/bootleg/compact.log 2>&1`. Eksport blokuje na chwilę inne zapytania do D1, stąd pora nocna. Pierwsze uruchomienie ręcznie, wynik w ledgerze.

## Kolejność i zależności

1 → 2 → 3 → 4 → 5 → 7 → 7a → 7b → 8 → 9.
- Zadanie 6 idzie po akceptacji decyzji i musi być gotowe przed 8.
- Zadania 1–7 nie dotykają produkcji, a 8 czeka na lokalny przebieg.

## Rejestr uwag z przeglądów (7.12.2026)

| Uwaga | Co zrobiono |
|---|---|
| Wybiórcze pobieranie plików to odcisk historii (prywatność) | Pobieranie całości, decyzja 1 |
| Pula przynęt znika po zagęszczeniu; ponowienia odsłaniają prawdziwe pozycje | Rezerwa w D1, minimum 1:1, przynęty przypięte do pozycji |
| Dokładne daty pobrania w publicznych plikach | Zaokrąglenie do tygodnia |
| Wpisy ze zdjęcia kasowane przy pierwszej odpowiedzi workera (`client.ts:138-142`) | Wypełnienie ustawia `taxonomyVersion`, test |
| Przebieg w całości ze zdjęcia: pusty `taxonomyVersion` i ponowne wzbogacanie przy każdym otwarciu | Test w zadaniu 4 |
| Wypełnienia niezapisane | `save()` po każdym etapie, test z `enrichmentSoFar` |
| `sec = 0` zrozumiane źle | Do `doneVideos`, nie do `durations` |
| `SnapshotUnavailable` wysypałby klienta | `ApiError(503)` |
| „not-found” w zdjęciu przesłaniałby nowszy wynik z D1 | „not-found” ze zdjęcia nie jest trafieniem |
| Wyścig `processMb` z zagęszczaniem | `checked_at` w `processMb`, wykonawcy z oczekującym `mb` nie są przenoszeni |
| Różnica zegarów | `cutoff` minus 10 min |
| DELETE liczy się do zapisów | Budżet 80 000 minus dzisiejsze zapisy |
| Brak `exec` w testowym `Db` | `exec` w `worker/test/sqlite.ts` |
| Brak blokady wspólnej z `local-queue` | `withLock` we wszystkich trzech skryptach |
| `_headers` nadpisałby nagłówki bezpieczeństwa | Reguła dopisana statycznie w `public/_headers` |
| Brakujący plik przy `fetch()` uruchamia workera, a nie stronę SPA | Klient i tak odrzuca nie-JSON; sprawdzenie w `wrangler dev` (zadanie 2) |
| Strażnik czytający pliki przez workera przeczyłby architekturze | Strażnik z wieku wierszy w D1 (zadanie 5) |
| Filmy starsze niż 30 dni w kopiach i w bazie lokalnej | Kasowanie przed kopią |
| **Przyjęte, nie naprawiane:** widok gatunków nowego wykonawcy w D1 nie widzi tagów podobnych wykonawców przeniesionych do zdjęcia (`artists.ts:58-65`) | Taki wykonawca ma do tygodnia uboższe przybliżone gatunki; przy zagęszczaniu widok liczy się na pełnych danych. Koszt alternatywy: import tagów do D1 (ok. 100 tys. zapisów). |
| **Do pomiaru:** kompresja JSON i koszt `d1 export` w odczytach | Zadanie 1, krok 5, i zadanie 7 |
