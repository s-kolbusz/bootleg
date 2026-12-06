# Wzbogacanie (etap 2): plan implementacji

> **Dla agentów wykonawczych:** WYMAGANY SKILL: `subagent-driven-development` albo `executing-plans`. Zadania wykonujesz po kolei. Kroki mają pola wyboru (`- [ ]`) do śledzenia.

**Stan:** zaakceptowany przez Sebastiana 6.12.2026. Wykonanie: jeden wykonawca, na końcu przegląd świeżym agentem.

**Cel:** Worker `/api/enrich` ze wspólną pamięcią w D1, taksonomia na serwerze i klient w przeglądarce zamiast iTunes. Karty dostają zdjęcia, okładki, mikrogatunki, miasta i prawdziwe długości.

**Architektura:**
- **Worker** (`worker/`) tylko czyta D1 i dopisuje nieznanych do kolejki.
- **Kolejka:** jeden Durable Object `EnrichQueue` z alarmem co ok. 1 s pyta źródła i zapisuje surowe fakty do D1.
- **Taksonomia** (`worker/taxonomy/`) zamienia surowe tagi na przypisanie przy odpowiedzi. Wynik trzyma pamięć podręczna `artist_view` per `taxonomyVersion`.
- **Przeglądarka** (`src/lib/enrich/`) wysyła partie z przynętami, scala długości i wywołuje `retime`, a przypisania podaje do `buildDataset`.

**Stack:** TypeScript strict, Cloudflare Workers + D1 + Durable Objects (SQLite) + Workers Rate Limiting, vitest, `node:sqlite` (Node 24) jako D1 w testach, tsx do narzędzi.

**Specyfikacja:** `docs/spec-wzbogacanie.md` (zaakceptowana 6.12.2026, decyzje E1–E12), cytowana jako „W3”, „W7” itd. Pomiar źródeł: `docs/audit/pomiar-zrodel.md`. Ekstrakcja: `docs/spec-ekstrakcja.md` („S11”, „S12”).

## Ograniczenia globalne

- **Wyjście z przeglądarki:** tylko klucze, nazwy, ID kanałów, ≤3 tytuły na artystę, (wykonawca, tytuł) dla okładek i ID filmów. Bez liczb, dat i kolejności (W3). Każda partia jest tasowana i zmieszana ok. 1:1 z przynętami ze spisu `known` (D27).
- **Treść zapytań:** dane wyłącznie w body POST. Worker loguje tylko liczby. Nigdzie nie zapisujemy IP, sesji ani czasu zapytania (W4.5, W7).
- **Zapis do D1** robi tylko Worker i Durable Object (D26). Narzędzia wiersza poleceń piszą przez endpointy z `ADMIN_TOKEN`.
- **Taksonomia:** tylko w `worker/`, nigdy w `src/` (E3). `taxonomyVersion` to skrót SHA-256 z zawartości tabel.
- **Tempo:** MusicBrainz najwyżej 1 zapytanie/s na cały serwis, Last.fm średnio ≤2/s i ≤50 000 miesięcznie. Last.fm działa tylko przy ustawionym sekrecie `LASTFM_API_KEY` (E11).
- **YouTube:** `videos.list` po 50 ID za 1 jednostkę. Dzień kwoty liczony w strefie `America/Los_Angeles`. Długości wygasają po 30 dniach (E12).
- **Pierwszeństwo długości:** YouTube, potem Deezer, potem mediany (W4.4).
- **Limit wyczerpany:** domyślnie czekamy, a przycisk „pokaż teraz” daje szacunki (E6, E7). Godzina z `Limit.resetsAt`.
- **Weryfikacja trafień:** `artistMatches` z portu `pipeline/enrich_metadata.py`. Bez dopasowania zwracamy `ambiguous`, bez zdjęcia.
- **Teksty:** wygląd kart się nie zmienia. Polskie teksty pisze wyłącznie ChatGPT (`codex exec … < /dev/null`), a przed wdrożeniem akceptuje je Sebastian.
- **Commity:** po każdym zadaniu, w osobnym wywołaniu Bash. Wiadomość kończy się linią `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Bez push.
- **Dane i klucze:** dane z Takeoutu i odpowiedzi API z danymi Sebastiana nie trafiają do repozytorium. Fixture'y są syntetyczne. Klucze lokalnie w `~/.config/bootleg/env`, na produkcji jako sekrety Workera.

## Na co patrzeć przy przeglądzie

1. **Homonim:** dwóch artystów o tej samej nazwie w Deezerze (np. „Igo”). Wynik ma być zweryfikowany przez utwór albo `ambiguous` bez zdjęcia, nigdy cudza twarz. Test w zadaniu 3.
2. **Przerwanie w połowie** (zamknięta karta przy partii 7 z 23): po powrocie nic nie jest wysłane dwa razy, a wcześniejsze długości nie giną. Test w zadaniu 7.
3. **Limit YouTube kończy się w środku partii:** długości już pobrane zostają zapisane, reszta wraca jako `pending` z `Limit { kind: "youtube", resetsAt }` o północy czasu pacyficznego, a nie UTC. Test w zadaniu 6.
4. **Zmiana `taxonomyVersion` w trakcie wzbogacania jednego użytkownika:** klient pobiera przypisania na nowo, nie miesza wersji. Test w zadaniu 7.
5. **Artysta spoza ręcznej taksonomii, bez tagów, z podobnymi znanymi:** przypisanie `approximate: true`. Bez podobnych: puste przypisanie, nie błąd. Test w zadaniu 5.
6. **Ktoś zalewa kolejkę zmyślonymi nazwami przez `curl`:**
   - pola są walidowane (nazwa i tytuł ≤200 znaków, ≤3 tytuły, ID filmu `^[A-Za-z0-9_-]{11}$`);
   - kolejka ma limit 20 000 oczekujących, powyżej którego nowe trafiają do `pending` bez zapisu, z `retryAfterSec`;
   - D1 nie rośnie bez końca.

   Test w zadaniu 6.
7. **Dwie karty przeglądarki albo drugi eksport:** blokada `navigator.locks` na wzbogacanie, a postęp jest kluczowany `createdAt` wyniku. Test w zadaniu 7.

---

## Mapa plików

| Plik | Odpowiada za |
|---|---|
| `worker/index.ts` (zmiana) | router: `/badge.svg` jak dziś i `/api/enrich/*` |
| `worker/db/schema.sql` | tabele z W7 |
| `worker/db/db.ts` | interfejs `Db` (podzbiór D1) i pomocnik `inChunks` (≤100 parametrów) |
| `worker/enrich/match.ts` | `normKey`, `artistMatches`, `cleanTitle`, `cleanTag` (port z Pythona) |
| `worker/sources/{deezer,musicbrainz,wikidata,lastfm,youtube}.ts` | klienci źródeł, `fetch` wstrzykiwany |
| `worker/queue/EnrichQueue.ts` | Durable Object: kolejka, ogranicznik tempa, zapis faktów |
| `worker/taxonomy/data.ts` | tabele wygenerowane z `pipeline/*.py` |
| `worker/taxonomy/resolve.ts` | przypisanie z faktów, wersja |
| `worker/api/{known,artists,tracks,videos,limits,guard}.ts` | endpointy, limity, ochrona |
| `worker/test/sqlite.ts` | `Db` na `node:sqlite` do testów |
| `scripts/port-taxonomy.py` | jednorazowy generator `data.ts` |
| `src/lib/enrich/{api,batches,client,store}.ts` | klient w przeglądarce |
| `src/lib/takeout/engine.ts`, `build.ts` (zmiana) | podpięcie przypisań i długości |
| `src/lib/enrichDatasetBrowser.ts` | usunięty (iTunes) |
| `scripts/enrich.ts` | zasilanie i raport odbioru (W11, W13) |

---

### Zadanie 1: Szkielet Workera, D1 i baza testowa

**Pliki:** `wrangler.jsonc`, `worker/index.ts`, `worker/db/schema.sql`, `worker/db/db.ts`, `worker/test/sqlite.ts`, `worker/api/guard.ts`, test `worker/api/guard.test.ts`, `vitest.config.ts` (dodać `worker/**/*.test.ts`), `tsconfig.worker.json`.

**Interfejsy:**
- **Tworzy:**
  - `interface Db { all<T>(sql: string, ...p: unknown[]): Promise<T[]>; run(sql: string, ...p: unknown[]): Promise<void>; batch(stmts: [string, unknown[]][]): Promise<void>; rowsRead(): number }`. `rowsRead()` sumuje `meta.rows_read` z D1 od utworzenia obiektu; w `sqliteDb` liczy zwrócone wiersze;
  - `d1Db(d1: D1Database): Db`;
  - `sqliteDb(): Db` (schemat wczytany z `schema.sql`);
  - `inChunks<T>(items: T[], size = 100): T[][]`;
  - `guard(req: Request, env: Env): Response | null` (zwraca odpowiedź 403/405/429 albo `null`).
- **`Env`:** `{ ASSETS; DB: D1Database; QUEUE: DurableObjectNamespace; RATE: RateLimit; LASTFM_API_KEY?: string; YOUTUBE_API_KEY: string; ADMIN_TOKEN: string }`.

- [ ] **Krok 1: sprawdzić dokumentację.** Na stronach developers.cloudflare.com sprawdź, że w darmowym planie są dostępne:
  - Durable Objects z SQLite i alarmem;
  - wiązanie Rate Limiting;
  - konfiguracja `d1_databases` i `migrations` w `wrangler.jsonc`.

  Zapisz cytaty w opisie commita. Jeśli Rate Limiting nie jest dostępne w darmowym planie, `guard` ma tylko sprawdzanie `Origin`, a w `docs/audit/pomiar-zrodel.md` dopisz to jako lukę do decyzji Sebastiana. Jeśli Durable Objects nie są dostępne, zatrzymaj się i zgłoś: plan wymaga wtedy decyzji.
- [ ] **Krok 2: testy `guard`.**
  - `GET /api/enrich/artists` → 405;
  - `POST` z `Origin: https://evil.example` → 403;
  - `POST` z `Origin: https://bootleg.kolbusz.xyz` → `null`;
  - `POST` z `Origin: http://localhost:8787` → `null`;
  - `GET /api/enrich/known` bez `Origin` → `null`, bo spis jest publiczny i trzymany w cache;
  - Rate Limiting zwraca `success: false` → 429.
- [ ] **Krok 3:** test `sqliteDb()`: tabele z W7 istnieją, a `inChunks` dzieli 250 elementów na 100 + 100 + 50.
- [ ] **Krok 4:** implementacja.
  - `schema.sql` według W7: `artists`, `artist_tags`, `artist_similar`, `tracks`, `artist_view`, `videos`, `channels`, `queue`, `usage`. Bez kolumn na IP i sesję.
  - Router w `index.ts`: `/badge.svg` bez zmian, `/api/enrich/*` przez `guard`.
  - `wrangler.jsonc`: `run_worker_first: ["/badge.svg", "/api/*"]`, `d1_databases`, `durable_objects`, `migrations`, `ratelimits`.
- [ ] **Krok 5:** `pnpm test` przechodzi i `pnpm exec wrangler dev --local` startuje.
- [ ] **Krok 6:** commit `worker: D1 schema, router and request guard for /api/enrich`.

### Zadanie 2: Dopasowanie i czyszczenie (port z Pythona)

**Pliki:** `worker/enrich/match.ts`, test `worker/enrich/match.test.ts`.

**Interfejsy:**
- **Tworzy:**
  - `normKey(s: string): string`;
  - `artistMatches(expected: string, candidate: string): boolean`;
  - `cleanTitle(t: string): string`;
  - `cleanTag(tag: string, artist: string): string | null`.

  Zachowanie 1:1 z `pipeline/enrich_metadata.py` (`norm_key`, `artist_matches`, `clean_search_title`, `clean_mb_tag`, `JUNK_MB_TAGS`, `TAG_CANONICAL`), a w `cleanTag` dodatkowo listy `JUNK` z pomiaru (`male vocalists`, `seen live`, rok, nazwa artysty).

- [ ] **Krok 1:** testy:
  - `artistMatches("Malik Montana", "MALIK MONTANA") === true`;
  - `artistMatches("Tyler, The Creator", "Tyler The Creator") === true`;
  - `artistMatches("Igo", "Igor Herbut") === false`;
  - `artistMatches("Ski Aggu", "Ski") === false`;
  - `artistMatches("Kaz Bałagane", "Kaz Balagane") === true`;
  - `cleanTitle("Plain Jane (feat. X) [Official Video]") === "Plain Jane"`;
  - `cleanTag("Hip-Hop", "x") === "hip hop"`;
  - `cleanTag("seen live", "x") === null`;
  - `cleanTag("2019", "x") === null`;
  - `cleanTag("Fred again..", "Fred again..") === null`.
- [ ] **Krok 2:** uruchom testy i sprawdź, że nie przechodzą.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5:** commit.

### Zadanie 3: Klienci źródeł

**Pliki:** `worker/sources/{deezer,musicbrainz,wikidata,lastfm,youtube}.ts`, testy obok, fixture'y w `worker/sources/__fixtures__/` (syntetyczne JSON-y w kształcie prawdziwych odpowiedzi).

**Interfejsy:**
- **Wspólny typ:** `type Fetch = (url: string, init?: RequestInit) => Promise<Response>`.
- **Funkcje:** każda przyjmuje `fetch: Fetch` jako pierwszy parametr i zwraca `null`, gdy nic nie pasuje.
  - `deezerArtist(f, name, sampleTitles): Promise<{ id: number; name: string; image: string | null; fans: number; status: "ok" | "ambiguous" } | null>`. Reguły:
    - utwór z `sampleTitles` wskazuje wykonawcę → ten wykonawca, `ok`, nawet jeśli wyszukiwanie po nazwie dało innego;
    - bez potwierdzenia utworem i dokładnie jeden kandydat zgodny z `artistMatches` → `ok`;
    - bez potwierdzenia i kilku zgodnych → `ambiguous`, `image: null`;
    - brak zgodnych → `null`, a kolejka zapisuje `not-found`. `image` = `picture_xl`, a domyślny obrazek Deezera (adres z `/artist//`) to `null`.
  - `deezerTrack(f, artist, title): Promise<{ artistId: number; album: string | null; cover: string | null; durationSec: number | null; guests: string[] } | null>`. `guests` = `contributors` bez głównego wykonawcy.
  - `deezerSimilar(f, artistId): Promise<string[]>`, czyli nazwy, najwyżej 10.
  - `mbArtist(f, name, sampleTitles): Promise<{ mbid: string; verified: boolean; country: string | null; tags: { tag: string; count: number }[] } | null>`. Kolejność jak w `fetch_mb_verified_tags`: nagranie, potem zapas po nazwie z wynikiem ≥95 (`verified: false`). Funkcja nie czeka na tempo, robi to kolejka.
  - `wdGenres(f, mbid): Promise<{ genres: string[] } | null>` przez `haswbstatement:P434`, etykiety gatunków po angielsku.
  - `lastfmTags(f, key, name): Promise<{ tag: string; count: number }[] | null>`: `artist.getTopTags`, `autocorrect=1`, tagi z `count ≥ 10`, `null`, gdy poprawiona nazwa nie pasuje.
  - `ytDurations(f, key, ids: string[]): Promise<Record<string, number>>`: najwyżej 50 ID, `contentDetails.duration` ISO 8601 → sekundy.
  - **User-Agent we wszystkich klientach:** `Bootleg/1.0 ( https://bootleg.kolbusz.xyz )`.

- [ ] **Krok 1:** testy na fixture'ach:
  - homonim w Deezerze: dwóch „Igo”, utwór wskazuje drugiego → ID drugiego, `status: "ok"`;
  - homonim bez utworu (dwóch zgodnych) → `ambiguous`, `image: null`;
  - jeden zgodny kandydat bez `sampleTitles` → `ok` ze zdjęciem;
  - domyślny obrazek → `image: null`;
  - `ytDurations` z `PT1H2M3S` → 3723, a `P0D` (transmisja na żywo) → ID pominięte;
  - `lastfmTags` z poprawioną nazwą innego artysty → `null`;
  - `mbArtist` z nagraniem innego wykonawcy → zapas po nazwie z `verified: false`.
- [ ] **Krok 2:** testy nie przechodzą.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5:** commit.

### Zadanie 4: Kolejka (Durable Object `EnrichQueue`)

**Pliki:** `worker/queue/EnrichQueue.ts`, `worker/queue/process.ts`, test `worker/queue/process.test.ts`.

**Interfejsy:**
- **Korzysta z:** `Db` (zadanie 1) i klientów źródeł (zadanie 3).
- **Tworzy:**
  - `enqueue(db: Db, items: { kind: "artist" | "track" | "video"; key: string; input: unknown }[]): Promise<void>` (idempotentne po `(kind, key)`);
  - `processOne(db: Db, f: Fetch, env, now: number): Promise<"done" | "idle" | "limit">` (jeden element kolejki, najstarszy z `next_try ≤ now`);
  - klasa `EnrichQueue` z `alarm()`, która woła `processOne` i ustawia następny alarm za `max(1100 ms, potrzeba ogranicznika)`, a przy `idle` za 30 s.
- **Artysta:**
  - Deezer: artysta, podobni, utwory z `sampleTitles`;
  - MusicBrainz: `mbArtist`;
  - `wdGenres`, jeśli jest `mbid`;
  - `lastfmTags`, jeśli jest klucz.

  Zapis w jednym `batch`: `artists`, `artist_tags` (źródło `musicbrainz | wikidata | lastfm`), `artist_similar`, `tracks` oraz `channels` (każde `channelIds` z wejścia zweryfikowanego artysty, D31). Zapytania MusicBrainz są rozdzielone o ≥1,1 s, Last.fm o ≥0,5 s (stan ogranicznika w pamięci DO). Last.fm ma licznik miesięczny w `usage`: przy 49 000 zapytań w miesiącu kalendarzowym przestaje być pytany do końca miesiąca.
- **Wideo:** zbiera do 50 ID z kolejki i robi jedno `ytDurations`. Jednostkę dopisuje do `usage` pod dniem z `America/Los_Angeles`. Przy 403 `quotaExceeded` zwraca `"limit"`, a elementy zostają w kolejce z `next_try` = najbliższa północ czasu pacyficznego.
- **Błąd źródła:** `tries + 1`, kolejna próba po `2^tries` min, po 5 próbach `status: "not-found"`.
- **Sprzątanie** `cleanup(db, now)`, raz na dobę z alarmu:
  - usuwa `videos` starsze niż 30 dni (E12, warunki YouTube);
  - przenosi `not-found` starsze niż 30 dni z powrotem do kolejki, gdy ktoś o nie zapyta (znacznik `recheck`);
  - zapisuje do `usage` dzienną liczbę odczytów D1 z `db.rowsRead()`;
  - gdy limit Cloudflare albo YouTube zadziałał 3 dni z rzędu, loguje `{"event":"limit-streak","kind":…,"days":3}` (E8).

- [ ] **Krok 1:** testy na `sqliteDb()` i fałszywym `fetch`:
  - artysta z kolejki → wiersze w `artists`, `artist_tags` z trzech źródeł i `artist_similar`, a kolejka pusta;
  - dwa wywołania MusicBrainz w czasie krótszym niż 1,1 s → drugie czeka (sprawdzane przez wstrzyknięty zegar);
  - 120 filmów → 3 wywołania YouTube i `usage.youtube_units = 3`;
  - `quotaExceeded` → `"limit"` i `next_try` = północ PT, np. dla `now` = 2026-12-06T20:00Z to 2026-12-07T08:00Z;
  - `enqueue` tego samego klucza dwa razy → jeden wiersz;
  - brak `LASTFM_API_KEY` → zero wywołań Last.fm;
  - dwa wywołania Last.fm w czasie krótszym niż 0,5 s → drugie czeka, a licznik 49 000 w miesiącu → zero wywołań do 1. dnia następnego miesiąca;
  - artysta z `channelIds` → wiersze w `channels`;
  - `cleanup`: wideo sprzed 31 dni usunięte, z 29 dni zostaje, a 3 dni limitu z rzędu → jeden wpis `limit-streak` w logu.
- [ ] **Krok 2:** testy nie przechodzą.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5:** commit.

### Zadanie 5: Taksonomia na serwerze

**Pliki:** `scripts/port-taxonomy.py`, `worker/taxonomy/data.ts` (wygenerowany i zatwierdzany w repozytorium), `worker/taxonomy/resolve.ts`, test `worker/taxonomy/resolve.test.ts`.

**Interfejsy:**
- **Tworzy:**
  - `TAXONOMY_VERSION: string`;
  - `resolveArtist(facts: { key: string; name: string; tags: { source: string; tag: string; count: number }[]; similar: { tags: { tag: string; count: number }[] }[] }): ArtistView`.
- **`ArtistView`:** `{ microgenres: { id: string; pl: string; en: string; weight: number }[]; scene: string | null; city: string | null; approximate: boolean }`, czyli pola z `ArtistInfo` w W4.2.
- **Kolejność (W8), semantyka 1:1 z `resolve_artist_microgenres`, `get_granular_tags` i `get_artist_city` z `pipeline/`:**
  1. ręczna wiedza (`ARTIST_MICROGENRES`, `ARTIST_GRANULAR_GENRES`, `ARTIST_CITY` po `normKey`) wygrywa w całości, gdy artysta jest w tabelach, bez łączenia z tagami;
  2. tagi przez `API_TAG_TO_MICROGENRE` i `TAG_TRANSLATE_PL`, z wagą (Last.fm `count`/100, MusicBrainz i Wikidata 1);
  3. gdy nic: suma tagów podobnych artystów, `approximate: true`;
  4. inaczej puste.
- **Miasto:** z mikrogatunku i sceny (`CITY_DEFS`, `HEADLINE_SCENES`), nigdy z kraju.
- **Waga i liczba:** wagi mikrogatunków sumowane i znormalizowane do 1, najwyżej 5 mikrogatunków, malejąco.
- **Scena:** pierwsza scena z `HEADLINE_SCENES`, do której należy mikrogatunek o największej wadze.

- [ ] **Krok 1:** `scripts/port-taxonomy.py` importuje słowniki z `pipeline/taxonomy.py` i `microgenres_v2.py` przez `ast.literal_eval` tam, gdzie się da. `ARTIST_CITY` z wyrażeniem logicznym (linia ok. 627) wymaga ręcznego rozpisania w skrypcie. Skrypt zapisuje `worker/taxonomy/data.ts`, a `TAXONOMY_VERSION` liczy z SHA-256 posortowanego JSON-a.
- [ ] **Krok 2:** testy:
  - Malik Montana bez tagów, z krajem DE → `city: "warsaw"`, a mikrogatunki zawierają `polski street trap`;
  - syntetyczny artysta spoza tabel („Testowy Garage”) z tagami `uk garage`, `house` → mikrogatunek UK garage, `city: "london"`, czyli ścieżka tagów;
  - artysta z tabel z tagami sprzecznymi z tabelą → wynik tylko z tabeli;
  - artysta spoza tabel z tagiem `deutschrap` → `city: "berlin"`;
  - artysta bez tagów, z 3 podobnymi z tagiem `polish hip hop` → `approximate: true`, `city: "warsaw"`;
  - bez tagów i podobnych → `microgenres: []`, `city: null`;
  - `TAXONOMY_VERSION` stały przy dwóch uruchomieniach generatora.
- [ ] **Krok 3:** testy nie przechodzą.
- [ ] **Krok 4:** implementacja.
- [ ] **Krok 5:** testy przechodzą.
- [ ] **Krok 6:** `grep -r "ARTIST_MICROGENRES\|taxonomy" src/` nie znajduje nic.
- [ ] **Krok 7:** commit.

### Zadanie 6: Endpointy, limity, pamięć `artist_view`

**Pliki:** `worker/api/{known,artists,tracks,videos,limits}.ts`, testy obok.

**Interfejsy:**
- **Korzysta z:** `Db`, `enqueue`, `resolveArtist`, `TAXONOMY_VERSION`.
- **Tworzy:** odpowiedzi dokładnie jak w W4.1–W4.4 (typy `ArtistInfo`, `Limit` przenieś do `worker/api/types.ts` i eksportuj dla klienta). Dodatkowo:
  - `limitFor(db, now): Promise<Limit | null>`: Cloudflare, gdy suma odczytów D1 z dnia UTC (licznik w `usage`, zwiększany po każdym zapytaniu o `db.rowsRead()`) przekroczy 4,5 mln z 5 mln; YouTube po `quotaExceeded`;
  - `resetsAt`: Cloudflare na 00:00 UTC, YouTube na północ PT.
- **`known`:** odpowiedź z `Cache-Control: public, max-age=3600`. Kształt odpowiedzi:
  - zawsze `{ taxonomyVersion, parts: number, artists, videos, channels }`;
  - przy `parts > 1` pierwsza odpowiedź ma puste tablice, a klient pobiera `?part=0..parts-1`;
  - część to pierwszy znak szesnastkowy SHA-1 klucza: odchodzimy od „pierwszego znaku klucza” z W4.1, bo litery w kluczach są nierówno rozłożone;
  - podział włącza się powyżej 1 MB.
- **Walidacja i kolejka:** pola jak w punkcie 6 „Na co patrzeć”. Kolejka ma najwyżej 20 000 oczekujących, a powyżej tego nowe idą do `pending` bez zapisu.
- **`artists`:**
  - znani → `ArtistInfo` z `artist_view` dla bieżącej wersji, a brak wiersza → `resolveArtist` i zapis;
  - nieznani → `enqueue` i trafiają do `pending`;
  - `retryAfterSec` = szacunek z długości kolejki × 3,3 s;
  - na partię najwyżej 50 elementów, inaczej 413.
- **`tracks`:** znane z `tracks` po `(artistKey, normKey(cleanTitle(title)))`, nieznane do kolejki.
- **`videos`:** znane z `videos`, jeśli młodsze niż 30 dni. Starsze i nieznane do kolejki. Najwyżej 500 ID.
- **Admin:** nagłówek `Authorization: Bearer ${ADMIN_TOKEN}` zdejmuje limit partii (do 1 000) i limit tempa. Służy do zasilania.

- [ ] **Krok 1:** testy:
  - partia 50 (25 znanych + 25 nowych) → 25 w `done` i 25 w `pending`, w kolejce 25;
  - drugie pytanie o tę samą partię → kolejka nadal 25;
  - zmiana `TAXONOMY_VERSION` (wstrzyknięta) → nowe wiersze `artist_view`, stare ignorowane;
  - wideo starsze niż 30 dni → `pending`;
  - YouTube w limicie → `limit.kind === "youtube"` i `resetsAt` = północ PT;
  - partia 51 bez tokena → 413;
  - `known` nie zawiera pól `microgenres`, `city`, `image`;
  - licznik odczytów ponad 4,5 mln → `limit.kind === "cloudflare"` i `resetsAt` = najbliższe 00:00 UTC;
  - nazwa 201 znaków albo ID filmu `abc` → 400;
  - kolejka z 20 000 oczekujących → nowy artysta w `pending`, kolejka bez zmian.
- [ ] **Krok 2:** testy nie przechodzą.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5:** commit.

### Zadanie 7: Klient wzbogacania w przeglądarce

**Pliki:** `src/lib/enrich/{api,batches,client,store}.ts`, testy obok.

**Interfejsy:**
- **Korzysta z:** typów z `worker/api/types.ts` (import tylko typów), `retime` i `knownDurationsOf` z `src/lib/extract/extract.ts`, `KvStore` z `src/lib/extract/store.ts`.
- **Tworzy:**
  - `mixWithDecoys<T>(real: T[], pool: T[], rnd: () => number): T[]` (≈1:1, potasowane);
  - `videoWork(result: ExtractResult): { tier: 1 | 2 | 3; ids: string[] }[]`. Tier 1 to kandydaci na długie formy i pętle (wpis `kind` `long` lub `loop`, albo `gapSec` ≥ 20 min), tier 2 to `videoIds` z `enrichQueue`, tier 3 to reszta wpisów roku, także z `artist = -1`, i zapisane bez wykonawcy;
  - `trackWork(result)`: top 100 nagrań roku plus `sampleTitles` kolejki;
  - `createEnricher(deps: { api: EnrichApi; store: KvStore; rnd: () => number; now: () => number }): { run(result: ExtractResult, onState: (s: EnrichState) => void, signal?: AbortSignal): Promise<Enrichment> }`.
- **Typy:**
  - `EnrichState = { phase: "artists" | "tracks" | "videos" | "waiting-limit" | "waiting-queue" | "error" | "done"; done: number; total: number; resetsAt?: string; etaSec?: number }`;
  - `Enrichment = { taxonomyVersion: string; artists: Record<string, ArtistInfo>; tracks: Record<string, TrackInfo>; result: ExtractResult }`, gdzie `result` jest już po `retime`.
- **Postęp:** zapisany w `store` pod `enrich-progress:${result.createdAt}` po każdej partii, w jednym zapisie:
  - zbiory kluczy załatwionych;
  - **mapa wszystkich otrzymanych długości** `durations: Record<videoId, { sec; source }>`.

  Starsze klucze postępu usuwamy przy nowym wyniku.
- **Długości:** `retime(result, merge(knownDurationsOf(result), durations))` co 5 partii filmów i na końcu. `durations` jest pełne, więc przerwanie między wywołaniami `retime` nic nie gubi, a filmy bez wykonawcy też trafiają do `retime`.
- **Pierwszeństwo:** długość z Deezera z `tracks` trafia do `durations` dla wszystkich `videoIds` nagrania jako `deezer`, ale nie nadpisuje `youtube`.
- **Okładka zapasowa:** gdy Deezer nie ma okładki, klient bierze miniaturę z oEmbed dla najczęstszego `videoId` nagrania (D5). iTunes odpada (E12).
- **Błędy:** 429, 5xx i brak sieci to 3 ponowienia po 2, 4 i 8 s, potem stan `error` z przyciskiem „spróbuj ponownie”. 413 i 400 to błąd programu: zgłaszamy, bez ponowień.
- **Blokada:** `navigator.locks.request("bootleg-enrich", …)`. Druga karta czeka i nie wysyła nic równolegle.
- **Zapis wyniku:** `Enrichment` (bez `result`) w `store` pod `enrichment:${createdAt}` razem z `taxonomyVersion`.
- **`taxonomyVersion`:** gdy przyjdzie inna niż zapisana, czyścimy przypisania artystów i pobieramy je ponownie, bez filmów.

- [ ] **Krok 1:** testy z fałszywym `api` i `createMemoryStore()`:
  - każda wysłana partia ma ≥40% przynęt i inną kolejność niż wejście;
  - przerwanie po 7 partiach, potem nowe `run` → żadne ID nie jest wysłane drugi raz, a długości z pierwszego przebiegu są w wyniku;
  - `limit` → stan `waiting-limit` z `resetsAt` i `run` kończy się bez wyjątku z częściowym `Enrichment`;
  - zmiana wersji w połowie → przypisania tylko z nowej wersji;
  - film bez wykonawcy trafia do `videoWork` w tierze 3;
  - `retime` wywołany ≤ ceil(liczba partii/5)+1 razy;
  - przerwanie po partii 7 przy `retime` po partii 5 → po wznowieniu długości z partii 6 i 7 są w wyniku, choć nie pobrano ich drugi raz;
  - długość z Deezera nie nadpisuje YouTube dla tego samego ID; nagranie z 3 filmami bez YouTube → 3 wpisy `deezer`;
  - 503 dwa razy, potem 200 → sukces; 503 cztery razy → stan `error`;
  - dwa równoległe `run` (z blokadą w fałszywym `locks`) → partie nie nakładają się;
  - inny `createdAt` → nowy postęp, stary usunięty.
- [ ] **Krok 2:** testy nie przechodzą.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5:** commit.

### Zadanie 8: Podpięcie do aplikacji i teksty

**Pliki:**
- zmiana: `src/lib/takeout/engine.ts` (nowa metoda `enrich`), `src/lib/takeout/build.ts` (opcja `artistInfo`), `src/setup/SetupFlow.tsx` i `src/App.tsx` (zamiast `enrichDatasetInBrowser`), `src/lib/takeout.worker.ts` (wywołanie w workerze), `src/i18n/pl.ts`, `src/i18n/en.ts`;
- usunięcie: `src/lib/enrichDatasetBrowser.ts`;
- testy: `build.test.ts`, `engine.test.ts`.

**Interfejsy:**
- `buildDataset(events, opts: { includeRegularYt; year?; artistInfo?: Map<string, ArtistInfo>; tracks?: Map<string, TrackInfo> })`.
  - Gdy jest `artistInfo[name]`, to on daje `image`, `microgenres`, `primary_genre_*` i miasto do `sound_cities`. `classifyScene` jest tylko zapasem.
  - Okładka utworu przychodzi z `tracks`.
- `TakeoutEngine.enrich(onState: (s: EnrichState) => void, onDataset: (d: WrappedDataset) => void, signal?: AbortSignal): Promise<void>`: `createEnricher`, a potem `buildDataset` na wyniku po `retime`. `onDataset` jest wołane przy „pokaż teraz” i po zakończeniu.
- **Ekran oczekiwania** (`waiting-limit`, `waiting-queue`): pasek „artyści x z y”, godzina z `resetsAt` w strefie urządzenia i przycisk „pokaż teraz z częściową analizą”. Wygląd przez istniejące komponenty z `src/setup/parts.tsx`, bez nowych wzorów.
- **Przełącznik:** `covers` zmienia się w przełącznik wzbogacania (W12 pkt 2), domyślnie włączony. Wyłączony oznacza zero zapytań do `/api/enrich`.
- **Wznawianie przy otwarciu:**
  - aplikacja z zapisanym wynikiem i niepełnym `enrich-progress` wznawia wzbogacanie w tle;
  - przy otwarciu porównuje `taxonomyVersion` zapisanego `Enrichment` z `known` i przy różnicy pobiera przypisania na nowo.
- **„Pokaż teraz”:** karty pokazują się od razu z częściowym `Enrichment`. Wzbogacanie biegnie dalej, a po zakończeniu dataset jest przebudowany i karty odświeżają dane bez zmiany ekranu.
- **Podanie źródeł:** linia z linkami do MusicBrainz, Wikidata, Deezer i YouTube oraz logo „powered by AudioScrobbler and Last.fm” z linkiem (wymóg warunków Last.fm, E11). Miejsce: strona prywatności i stopka aplikacji, nie karty.

- [ ] **Krok 1:** testy:
  - `buildDataset` z `artistInfo` (Malik Montana → warsaw) daje `sound_cities[0].id === "warsaw"`, a artysta ma `image` z `ArtistInfo`;
  - bez `artistInfo` wynik taki jak dziś (istniejące testy bez zmian);
  - `engine.enrich` przy `waiting-limit` przekazuje stan i nie rzuca;
  - przełącznik wyłączony → fałszywy `fetch` nie dostaje ani jednego zapytania;
  - start aplikacji z zapisanym wynikiem i postępem 40% → `enrich` startuje sam;
  - „pokaż teraz”, potem koniec wzbogacania → drugi dataset z obrazkami, wywołanie `onDataset` dwa razy.
- [ ] **Krok 2:** testy nie przechodzą.
- [ ] **Krok 3:** implementacja. iTunes znika z kodu: `grep -ri itunes src/lib` zwraca tylko i18n przed krokiem 5.
- [ ] **Krok 4:** testy przechodzą.
- [ ] **Krok 5: teksty.** Brief dla ChatGPT w `docs/brief-teksty-wzbogacanie.md` ma zawierać:
  - fakty z W3, W4.5, W7, E10–E12;
  - listę miejsc: strona prywatności (sekcja iTunes, przepisana według tych faktów), przełącznik i jego opis, ekran oczekiwania przy limicie, ekran oczekiwania przy kolejce, przycisk „pokaż teraz”, informacja „minuty się poprawią”, podanie źródeł (MusicBrainz, Last.fm, Wikidata, Deezer, YouTube).

  Uruchom `codex exec "$(cat docs/brief-teksty-wzbogacanie.md)" < /dev/null` i sprawdź, że proces żyje. Wklej teksty PL do `pl.ts`. Wersje EN napisz sam według zasad z `CLAUDE.md` („Angielski”).
- [ ] **Krok 6:** zatrzymaj się i pokaż Sebastianowi teksty PL. Dalej dopiero po jego akceptacji.
- [ ] **Krok 7:** commit.

### Zadanie 9: Narzędzie zasilania i raport odbioru

**Pliki:** `scripts/enrich.ts`, `package.json` (skrypt `"enrich": "tsx scripts/enrich.ts"`).

**Interfejsy:**
- `pnpm enrich seed <result.json> --api <url>`:
  - czyta wynik `pnpm extract --seed-all` i artystów z ręcznych tabel (`worker/taxonomy/data.ts`);
  - wysyła wszystko z `ADMIN_TOKEN` partiami po 1 000;
  - wypisuje długość kolejki.
- `pnpm enrich report <result.json> --api <url> --golden public/data/wrapped-2026.json --out raport-wzbogacania.md`. Robi pełny przebieg klienta z zadania 7 (Node, prawdziwy `fetch`, `createMemoryStore`) i zapisuje:
  - miary z W13 pkt 1, 3 i 5 obok wartości wzorca, z kolumną „różnica”; gatunek przybliżony w osobnym wierszu;
  - czas przebiegu; dla W13.6 uruchamiamy raport dwa razy: na lokalnym `wrangler dev` z pustą bazą i na produkcji po zasileniu;
  - opcja `--compare <inny-raport.json>`: raport zapisuje też `.json` z miarami, a przy porównaniu dopisuje kolumnę „różnica %” i zaznacza miary poza ±3% (W13.7);
  - `top50-media.csv`: 100 wierszy (50 artystów, 50 utworów). Kolumny: rodzaj, pozycja, wykonawca, tytuł, adres zdjęcia albo okładki, źródło, `ok` do wypełnienia;
  - `longforms-loops.csv`: wszystkie długie formy i 20 losowych pętli.

  Pliki raportu trafiają obok `--out`, poza repozytorium.

- [ ] **Krok 1:** test `report` na syntetycznym wyniku i fałszywym API:
  - raport zawiera wiersze „odsłuchy z gatunkiem”, „w tym przybliżony”, „odsłuchy z miastem”, „mikrogatunki ≥10 odsłuchów” i „minuty”;
  - `top50-media.csv` ma 100 wierszy;
  - `longforms-loops.csv` ma wszystkie długie formy i dokładnie 20 pętli (albo wszystkie, gdy jest ich mniej);
  - `--compare` z miarą różną o 5% → ta miara zaznaczona.
- [ ] **Krok 2:** test nie przechodzi.
- [ ] **Krok 3:** implementacja.
- [ ] **Krok 4:** test przechodzi.
- [ ] **Krok 5:** commit.

### Zadanie 10: Wdrożenie, zasilenie, test odbioru

To zadanie nie zmienia kodu. Każdy krok, który działa na koncie Cloudflare, wymaga zgody Sebastiana na start.

- [ ] **Krok 1: Sebastian zakłada klucz YouTube Data API** (Google Cloud: projekt, „YouTube Data API v3”, Credentials, API key, ograniczenie do tego API). Wpisuje go do `~/.config/bootleg/env` jako `YOUTUBE_API_KEY=…`. Instrukcja krok po kroku w wiadomości do niego.
- [ ] **Krok 2: produkcja.**
  - `wrangler d1 create bootleg-enrich` i migracja schematu;
  - sekrety: `wrangler secret put LASTFM_API_KEY`, `YOUTUBE_API_KEY`, `ADMIN_TOKEN` (losowy, 32 bajty);
  - `pnpm run deploy`.
- [ ] **Krok 3: zasilenie.**
  - `pnpm extract <eksport 6.12> --seed-all --out <poza repo>`;
  - `pnpm enrich seed … --api https://bootleg.kolbusz.xyz`;
  - postęp kolejki sprawdzany co godzinę z `GET /api/enrich/known`, bez pętli odpytywania. Szacunek: 4–5 h.
- [ ] **Krok 4: odbiór.**
  - `pnpm enrich report` na eksporcie z 4.12 i z 6.12 (stabilność ±3%);
  - wgranie eksportu z 4.12 na żywej stronie w przeglądarce, z czasem przy zasilonej pamięci i zrzutami kart: miasta, mikrogatunki, top artyści, top utwory.
- [ ] **Krok 5:** Sebastian ocenia `top50-media.csv` i `longforms-loops.csv`. Po jego ocenie poprawione listy stają się wzorcem: liczby w `docs/audit/`, bez danych z Takeoutu.
- [ ] **Krok 6:** „gotowe” dopiero po krokach 4 i 5. Komentarze w Linear przy zadaniach etapu 2.

## Poza tym planem

- **Zrzut MusicBrainz (W11.3):** zasilenie przez API z kolejką wystarcza dla historii Sebastiana. Zrzut dopiero, gdy kolejka okaże się za wolna. Osobne zadanie po decyzji Sebastiana.
- **Ważenie mikrogatunków odsłuchami na kartach** i minuty na kartach liczone z `retime`, a nie z `buildDataset`: etap 3 (W8).

## Kolejność i zależności

1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10.
- Zadanie 5 zależy tylko od zadania 2, więc może iść równolegle z 3 i 4, jeśli Sebastian zechce.
- Zadanie 7 potrzebuje typów z zadania 6.
- Zadanie 8 potrzebuje zadań 6 i 7.
- Zadanie 10 potrzebuje klucza YouTube od Sebastiana, a Last.fm musi działać przed końcem miesiąca Pro (E11).
