# Pamięć wzbogacania jako pliki statyczne czytane przez przeglądarkę, różnica w D1 — plan

> **Dla wykonawcy:** wymagany skill executing-plans (albo subagent-driven-development). Kroki to checkboksy (`- [ ]`).

**Stan:** szkic do akceptacji Sebastiana, 7.12.2026. Wersja 2: po przeglądzie świeżym agentem i decyzji „pliki czyta przeglądarka”.

**Cel:** zasiana pamięć (wykonawcy, utwory, filmy) leży w statycznych plikach strony i przeglądarka czyta ją sama. Worker i D1 obsługują tylko to, czego w plikach nie ma. Raz w tygodniu skrypt dokleja różnicę z D1 do plików, wdraża je i czyści D1.

**Architektura:**
- `pnpm deploy` buduje z lokalnej bazy `memory.sqlite` zdjęcie pamięci: `dist/memory/current.json` (manifest) oraz pliki `dist/memory/{a,t,v}/<nn>.json`.
- Klient wzbogacania, zanim zapyta worker, uzupełnia postęp z plików. Do workera idzie tylko reszta, razem z przynętami z `/known`; `/known` zwraca tylko D1 i kolejkę.
- Worker się nie zmienia: nie czyta plików, więc nie dotyczą go limit zapytań ani 10 ms procesora.
- `pnpm memory:compact` przenosi różnicę z D1 do `memory.sqlite`, wdraża nowe zdjęcie i kasuje z D1 to, co przeniósł.

**Technologie:** Cloudflare Static Assets + Worker + D1 (plan darmowy), React/TS w przeglądarce, node:sqlite, tsx, vitest.

**Źródło decyzji:**
- Rozmowa z Sebastianem 7.12.2026 (ta sesja):
  - pliki statyczne zamiast importu do D1;
  - różnica trzymana w D1;
  - cotygodniowe zagęszczanie poza Cloudflare;
  - bez R2 (wymaga karty);
  - pliki czyta przeglądarka, nie worker. Powód: dokumentacja limitów nie mówi, czy `env.ASSETS.fetch` liczy się do 50 zapytań na wywołanie, a limit procesora to 10 ms.
- Reszta z `docs/spec-wzbogacanie.md`: W4, W7, E3, E12.

## Global Constraints

- Tylko plan darmowy Cloudflare. Bez R2, KV i czegokolwiek z kartą.
- D1: 100 000 zapisanych i 5 000 000 odczytanych wierszy dziennie.
- Static Assets na planie darmowym: do 20 000 plików, do 25 MiB na plik.
- Długości filmów z YouTube najwyżej 30 dni od pobrania (E12):
  - zdjęcie przyjmuje tylko filmy pobrane w ostatnich 23 dniach, więc przy cotygodniowym wdrożeniu żaden plik nie trzyma długości starszej niż 30 dni;
  - klient traktuje wpis starszy niż 30 dni jak brak.
- Kształt odpowiedzi API (`ArtistsResponse`, `TracksResponse`, `VideosResponse`, `KnownResponse`) bez zmian.
- Pamięć nie zawiera nic o tym, kto pytał (W7). Pliki są publiczne, ale mają te same fakty, które API i tak oddaje każdemu.
- `memory.sqlite` i `dist/memory/` nigdy w gicie. Dane z Takeoutu nigdy w repo.
- Ścieżka bazy pamięci, w tej kolejności: flaga `--db`, potem zmienna `BOOTLEG_MEMORY`, potem `~/.local/share/bootleg/memory.sqlite`. Ta sama reguła dla `memory:build`, `memory:compact` i `local-queue`.
- Polskie teksty interfejsu i strony prywatności pisze ChatGPT (`codex exec`), nie wykonawca.

## Decyzja do akceptacji: przynęty

Dziś do serwera trafia każdy wykonawca z historii, wymieszany mniej więcej po równo z przynętami. Po zmianie:
- **Wszystko, co jest w plikach, w ogóle nie trafia do serwera.**
- O resztę przeglądarka pyta jak dziś, z przynętami losowanymi z `/known`.
- `/known` zna tylko D1 i kolejkę, bo przynęta spoza D1 trafiłaby do kolejki i kosztowała zapisy. Tuż po zagęszczeniu ta pula jest mała, więc przynęt bywa mniej niż 1:1.
- Bilans: serwer widzi znacznie mniej prawdziwych pozycji niż dziś, ale te, które widzi, są słabiej ukryte.
- Teksty o przynętach (`privacy.covers.items`, `setup.coversHelp`) trzeba przepisać (zadanie 5).

## Review Focus

1. **Wdrożenie z komputera bez `memory.sqlite`, z pustą albo mniejszą bazą.** `memory:build` sprawdza plik przed otwarciem (`sqliteDb` sam tworzy brakujący plik). Odmawia wdrożenia, gdy brak pliku, gdy wykonawców jest mniej niż 1000 albo gdy wykonawców lub utworów jest o ponad 10% mniej niż w żywym `https://bootleg.kolbusz.xyz/memory/current.json`. Flaga `--force` omija tylko ostatnie z tych sprawdzeń.
2. **Brakujący plik zdjęcia.** Przez `not_found_handling: single-page-application` brakujący plik przychodzi jako `index.html` z kodem 200:
   - klient uznaje za plik zdjęcia tylko odpowiedź `ok` z `content-type` zawierającym `json`, która parsuje się do obiektu;
   - brak manifestu oznacza puste zdjęcie, czyli wszystko idzie do workera jak dziś;
   - błąd pliku przy obecnym manifeście daje ponowienia, a po nich zwykły ekran błędu z „spróbuj ponownie”. Klient nie wysyła wtedy całej historii do workera.
3. **Stary manifest po wdrożeniu.** Ścieżki plików nie zawierają `id`, więc nic nie znika. `?v=<id>` służy tylko do omijania cache. Manifest klient pobiera z `cache: "no-store"`.
4. **Zagęszczanie przerwane albo wyścig z kolejką.** Kasowanie z D1 obejmuje tylko przeniesione klucze, i to tylko te z `checked_at`/`fetched_at <= cutoff`. Nieudane wdrożenie nic nie kasuje. Ponowne uruchomienie jest bezpieczne. Drugie równoległe uruchomienie odbija się od blokady.
5. **Pobieranie dużej historii.** Klient pobiera najwyżej 6 plików naraz i każdy plik raz na przebieg. Nowa wersja zdjęcia (inne `id`) przy wznowieniu po przerwie nie psuje już zapisanego postępu.

---

### Zadanie 1: Format i budowanie zdjęcia

**Pliki:**
- Utwórz: `src/lib/enrich/snapshotFormat.ts` (wspólne dla przeglądarki i skryptów)
- Utwórz: `scripts/memory-build.ts`, `scripts/memory-build.test.ts`, `scripts/memoryPath.ts`
- Zmień: `worker/api/artists.ts` (eksport `viewsFor` i `ArtistRow`), `scripts/local-queue.ts` (ścieżka z `memoryPath`), `package.json` (`"memory:build": "tsx scripts/memory-build.ts"`)

**Interfejsy (produkuje):**
- `snapshotFormat.ts`:
  - `shardOf(key: string, shards: number): Promise<number>`: pierwsze 4 bajty SHA-1 klucza jako liczba, modulo `shards`.
  - `interface Manifest { id: string; taxonomyVersion: string; builtAt: number; shards: number; counts: { artists: number; tracks: number; videos: number } }`
  - `type SnapArtist = Omit<ArtistInfo, "key"> & { checkedAt: number }`; widok gatunków policzony przy budowaniu.
  - `type SnapTrack = Omit<TrackInfo, "artistKey" | "title"> & { checkedAt: number }`, kluczem jest `artistKey|titleKey`.
  - `type SnapVideo = [sec: number, fetchedAt: number]`
  - `shardPath(kind: "a" | "t" | "v", n: number): string`: `memory/a/03f.json`, numer jako 3 cyfry hex.
- `memoryPath(argv: string[]): string`: reguła ścieżki z Global Constraints.
- `buildSnapshot(db: Db, outDir: string, now: number): Promise<Manifest>`.
- CLI: `pnpm memory:build [--db …] [--out dist/memory] [--force]`.

**Liczba plików:** najmniejsza potęga dwójki ≥ 64, przy której średni plik wykonawców ma ≤ 16 KB; najwyżej 4096. Każdy z 3 rodzajów ma tyle samo plików, a puste też są zapisywane (`{}`).

- [ ] **Krok 1: testy** `buildSnapshot` na `sqliteDb()` z:
  - wykonawcą „ok” z tagami, wykonawcą „not-found”, utworem, filmem sprzed 2 dni i sprzed 24 dni.
  - Oczekiwane:
    - `current.json`: `taxonomyVersion === TAXONOMY_VERSION`, `shards` to potęga dwójki ≥ 64, `counts` się zgadzają;
    - wykonawca jest w `shardPath("a", await shardOf(key, shards))` z niepustym `microgenres`, a „not-found” ma swój `status`;
    - film sprzed 2 dni jest w `v/` jako `[sec, fetchedAt]`, film sprzed 24 dni nie;
    - istnieje dokładnie `3 × shards` plików;
    - dwa budowania tej samej bazy dają to samo `id` (12 znaków hex SHA-256 z zawartości plików i `TAXONOMY_VERSION`);
    - wykonawca, któremu zmieniono tagi, dostaje nowy widok, a nie stary z `artist_view`. Budowanie kasuje `artist_view` w kopii roboczej albo liczy widoki bez niej.
- [ ] **Krok 2:** testy CLI:
  - nieistniejąca ścieżka: kod wyjścia 1, komunikat „brak pamięci <ścieżka>…”, a plik nie powstaje;
  - baza z 10 wykonawcami: kod 1, „za mało wykonawców”;
  - udawany żywy manifest z `counts.artists` o 20% większym: kod 1, a z `--force` przechodzi. Pobieranie żywego manifestu jest wstrzykiwane; w testach nie ma sieci.
  - `memoryPath`: kolejność `--db`, `BOOTLEG_MEMORY`, domyślna.
- [ ] **Krok 3:** FAIL. **Krok 4:** implementacja. `outDir` jest czyszczony przed zapisem. Kolejka i `usage` nie trafiają do zdjęcia.
- [ ] **Krok 5:** PASS. Na prawdziwej bazie: `pnpm memory:build --db ~/.cache/bootleg-seed/memory.sqlite --out <scratchpad>` wypisuje `counts`, `shards`, największy plik i łączny rozmiar. Zapisz to w ledgerze. Commit.

### Zadanie 2: Wdrożenie buduje zdjęcie

**Pliki:** `package.json`, `wrangler.jsonc`

- [ ] **Krok 1:** `"deploy": "pnpm build:release && pnpm memory:build && wrangler deploy"`. Sprawdź, że `run_worker_first` nie obejmuje `/memory/*`.
- [ ] **Krok 2:** w dokumentacji Static Assets (headers) sprawdź, jak ustawić `cache-control` dla `/memory/*`: pliki z `?v=` mogą być długo w cache, `current.json` nie. Jeśli potrzebny jest plik `_headers` w `dist`, generuje go `memory:build`. Zapisz `Ruling:` w ledgerze ze źródłem.
- [ ] **Krok 3:** `pnpm build:release && pnpm memory:build --db <prawdziwa baza>` zostawia w `dist/memory` manifest i `3 × shards` plików. Commit.

### Zadanie 3: Czytnik zdjęcia w przeglądarce

**Pliki:**
- Utwórz: `src/lib/enrich/snapshot.ts`, `src/lib/enrich/snapshot.test.ts`

**Interfejsy (produkuje):**
- `interface Snapshot { manifest: Manifest | null; artists(keys: string[]): Promise<Map<string, SnapArtist>>; tracks(keys: string[]): Promise<Map<string, SnapTrack>>; videos(ids: string[]): Promise<Map<string, SnapVideo>> }`
- `loadSnapshot(f: typeof fetch, base = ""): Promise<Snapshot>`:
  - manifest pobierany z `no-store`; brak albo nie-JSON daje puste zdjęcie;
  - pliki pobierane z `?v=<id>`, najwyżej 6 naraz, każdy raz (pamięć w obiekcie);
  - nie-JSON albo błąd pliku przy obecnym manifeście daje `SnapshotUnavailable` (`retryable`, jak `ApiError`).
- `emptySnapshot(): Snapshot`

- [ ] **Krok 1: testy** z udawanym `fetch`:
  - 300 kluczy z 3 plików daje 1 pobranie manifestu i 3 plików; drugie wywołanie nie pobiera nic nowego;
  - manifest jako `text/html` (strona SPA) daje puste mapy;
  - plik jako `text/html` przy obecnym manifeście daje `SnapshotUnavailable`;
  - nigdy więcej niż 6 pobrań naraz.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** PASS, commit.

### Zadanie 4: Klient uzupełnia postęp z plików przed pytaniem workera

**Pliki:**
- Zmień: `src/lib/enrich/client.ts` (`EnricherDeps.snapshot?: () => Promise<Snapshot>`, domyślnie `loadSnapshot(fetch)`), test `src/lib/enrich/client.test.ts`

**Interfejsy:**
- Konsumuje: `Snapshot` z zadania 3.

**Kolejność w `run()`:**
1. Wczytaj zdjęcie.
2. Pobierz `known` jak dziś.
3. Przed etapem wykonawców wpisz do `p.artists` każdego kandydata, którego jeszcze tam nie ma, a który jest w zdjęciu. Warunek: `manifest.taxonomyVersion === known.taxonomyVersion`; inaczej pomiń wykonawców ze zdjęcia. Wykonawca „not-found” sprzed ponad 30 dni nie liczy się jako trafienie.
4. Przed etapem utworów uzupełnij `p.tracks` po `memoryKey`, z tytułem prawdziwego utworu i z długościami Deezera dla filmów (jak przy odpowiedzi serwera).
5. Przed etapem filmów uzupełnij `p.durations` dla filmów ze zdjęcia, których `fetchedAt` mieści się w 30 dniach. Długość 0 znaczy „YouTube nie zna”: oznacz jak dziś przy `sec = 0` z serwera.
6. Dalej bez zmian: worker dostaje tylko to, czego brak.

- [ ] **Krok 1: testy** (udawane `api` liczy wysłane pozycje, udawane zdjęcie):
  - wszyscy wykonawcy w zdjęciu: `api.artists` nie jest wołane, a `p.artists` jest pełne;
  - połowa w zdjęciu: do `api.artists` trafia tylko druga połowa plus przynęty, a przynęty pochodzą wyłącznie z `known.artists`;
  - `taxonomyVersion` różny: zdjęcie nieużyte dla wykonawców;
  - utwór w zdjęciu: `p.tracks` z prawdziwym tytułem i długością Deezera dla jego filmów;
  - film sprzed 31 dni w zdjęciu idzie do `api.videos`;
  - `SnapshotUnavailable` przechodzi do zwykłego ekranu błędu, a `api.artists` nie dostaje całej historii.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** pełny zestaw, `npx tsc -b`. Commit.

### Zadanie 5: Teksty o przynętach i plikach (po akceptacji decyzji)

**Pliki:** `src/i18n/pl.ts`, `src/i18n/en.ts`, brief `docs/brief-teksty-pamiec.md`

- [ ] **Krok 1:** brief dla ChatGPT z faktami z sekcji „Decyzja do akceptacji” i z kluczami `privacy.covers.items` (punkty o przynętach i o tym, co trafia do serwera) oraz `setup.coversHelp`. Uruchomienie: `codex exec -m gpt-6-luna -s read-only "…" < /dev/null`.
- [ ] **Krok 2:** teksty do akceptacji Sebastiana w pliku w folderze notatek; po akceptacji wpisz PL i EN. Commit.

### Zadanie 6: Zagęszczanie (`pnpm memory:compact`)

**Pliki:**
- Utwórz: `scripts/memory-compact.ts`, `scripts/memory-compact.test.ts`
- Zmień: `package.json` (`"memory:compact": "tsx scripts/memory-compact.ts"`)

**Interfejsy (produkuje):**
- `compact(remote: Db, local: Db, o: { deploy: () => Promise<void>; deleteRemote: (sql: string) => Promise<void>; backup: () => Promise<void>; now: number }): Promise<{ artists: number; tracks: number; videos: number; channels: number }>`
- `deleteSql(moved: Moved, cutoff: number): string`: instrukcje `DELETE` z literałami (apostrofy podwojone), po 90 kluczy na instrukcję.
- CLI:
  - `remote` to tymczasowe SQLite z `wrangler d1 export bootleg-enrich --remote --no-schema --output <tmp>.sql` wczytanym na schemat z migracji. Przed implementacją sprawdź flagi w `npx wrangler d1 export --help`.
  - `deleteRemote` to `wrangler d1 execute bootleg-enrich --remote --file <tmp>.sql`;
  - `deploy` to `pnpm run deploy`;
  - `backup` to `VACUUM INTO memory-YYYY-MM-DD.sqlite` obok bazy, z czterema ostatnimi kopiami;
  - blokada: plik `memory.lock` z PID; żywy PID kończy z kodem 1.

**Kolejność:**
1. `cutoff = now`.
2. Różnica z `remote`:
   - wykonawcy z `checked_at <= cutoff` wraz z tagami i podobnymi;
   - utwory z `checked_at <= cutoff`;
   - filmy z `fetched_at` w ostatnich 23 dniach i `<= cutoff`;
   - wszystkie kanały.
3. `backup()`.
4. Upsert do `local`:
   - wykonawca nadpisuje się razem z tagami i podobnymi, stare tagi kasujemy;
   - jego `artist_view` w `local` też kasujemy.
5. `deploy()`.
6. `deleteRemote(deleteSql(moved, cutoff))`:
   - wiersze z D1 tylko dla przeniesionych kluczy i tylko z `checked_at`/`fetched_at <= cutoff`;
   - kanały tylko przeniesione `channel_id`;
   - tagi, podobni i `artist_view` tylko dla wykonawców faktycznie skasowanych.
   - Filmy starsze niż 23 dni zostają w D1 do codziennego sprzątania (`process.ts`, 30 dni).

- [ ] **Krok 1: testy** na dwóch `sqliteDb()` (`deleteRemote` wykonuje SQL na `remote`):
  - wykonawca z tagami, podobnymi i `artist_view`, utwór, film i kanał trafiają do `local`, a z `remote` znikają;
  - wiersz z `checked_at > cutoff` zostaje w `remote` i nie trafia do `local`;
  - `deploy` rzuca: `remote` nietknięte; drugie `compact` kończy pracę i nie dubluje;
  - wykonawca już w `local` dostaje nowe tagi, starych nie ma, a jego `artist_view` znika;
  - `deleteSql` z kluczem `rock'n'roll` daje poprawny SQL (wykonany na sqlite);
  - kopie: piąta kasuje najstarszą (`backup` z udawanym zegarem na pliku w tmp);
  - blokada: drugi `compact` przy żywym PID kończy z kodem 1.
- [ ] **Krok 2:** FAIL. **Krok 3:** implementacja. **Krok 4:** PASS, pełny zestaw. Commit.

### Zadanie 7: Przejście na zdjęcie (produkcja, za zgodą Sebastiana)

Bez zmian w kodzie.

- [ ] **Krok 1:** `pnpm local-queue` skończony (w logu „koniec”). `mkdir -p ~/.local/share/bootleg && mv ~/.cache/bootleg-seed/memory.sqlite ~/.local/share/bootleg/`.
- [ ] **Krok 2:** `pnpm memory:compact`. Przenosi też wiersze z D1 z 7.12 i wdraża stronę ze zdjęciem.
- [ ] **Krok 3:** na żywo:
  - `/memory/current.json` zwraca JSON z `counts`;
  - wgranie eksportu z 4.12 w przeglądarce: zapytania do `/api/enrich/artists` tylko dla wykonawców spoza zdjęcia (widać w zakładce sieci);
  - kolejka D1 bez nowych wpisów dla znanych.
- [ ] **Krok 4:** po północy UTC, przy świeżym budżecie:
  - `DELETE FROM queue` na produkcji; `rows_written` z odpowiedzi zapisz w ledgerze;
  - usuń `QUEUE_PAUSED` z `wrangler.jsonc` i wdróż.
- [ ] **Krok 5:** dzień później zapisz w ledgerze odczyty i zapisy z `wrangler d1 info`.

### Zadanie 8: Harmonogram zagęszczania (za zgodą Sebastiana)

- [ ] **Krok 1:** Sebastian wybiera maszynę (VPS albo swój Mac z launchd) i zakłada token API Cloudflare z uprawnieniami Workers Scripts edit i D1 edit na koncie kolbusz.xyz.
- [ ] **Krok 2:** na tej maszynie: Node 24, pnpm, klon repo na gałęzi `main` (wdrażamy tylko to, co Sebastian scalił), `memory.sqlite`, token w `~/.config/bootleg/env` (uprawnienia 600).
- [ ] **Krok 3:** cron albo launchd w każdą niedzielę o 4:00: `git pull --ff-only && pnpm i --frozen-lockfile && pnpm memory:compact >> ~/.local/share/bootleg/compact.log 2>&1`.
- [ ] **Krok 4:** strażnik zagęszczania:
  - worker w dziennym logu `d1-daily` dopisuje wiek zdjęcia (z `builtAt` z manifestu, pobranego przez `ASSETS` raz dziennie w `cleanup`);
  - przy wieku powyżej 10 dni loguje `event: "snapshot-stale"`.
  - Test w `process.test.ts`. Pierwsze uruchomienie zagęszczania ręcznie, wynik w ledgerze.

## Kolejność i zależności

1 → 2 → 3 → 4 → 6 → 7 → 8. Zadanie 5 można robić równolegle po akceptacji decyzji o przynętach; musi być gotowe przed 7. Zadania 1–6 nie dotykają produkcji, a 7 czeka na koniec lokalnego przebiegu.
