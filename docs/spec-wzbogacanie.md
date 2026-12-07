# Specyfikacja: wzbogacanie (etap 2, Worker `/api/enrich`), wersja 1

Stan: **zaakceptowana przez Sebastiana 6.12.2026** (razem z propozycjami z rozdziału 12). Linear: SEB-505. Następny krok: pomiar źródeł (rozdział 6), potem plan.

Źródła ustaleń:
- `docs/audit/diagnoza-i-architektura.md`, części 3.2–3.5;
- `docs/audit/ekstrakcja-decyzje.md`, decyzje D13, D15, D19, D26, D27, D30, D31, D35;
- `docs/spec-ekstrakcja.md`, rozdziały 11, 12 i 15;
- grillowanie 6.12.2026 (rozdział 2).

## 1. Cel i zakres

Dodać to, czego Takeout nie zawiera:
- mikrogatunki;
- miasta brzmień;
- zdjęcia artystów;
- okładki i albumy utworów;
- prawdziwe długości filmów, a po nich poprawne minuty, długie formy i pętle.

Dziś tego brakuje na kartach. Sebastian 6.12: „nie widzę mikrogatunków, zdjęć, okładek”.

**W zakresie:**
- Worker `/api/enrich`;
- wspólna pamięć w D1;
- taksonomia przeniesiona z Pythona;
- klient wzbogacania w przeglądarce, który zastępuje iTunes;
- blokada przy limitach;
- pierwsze zasilenie pamięci;
- test odbioru.

**Poza zakresem:**
- statystyki roku i pula kart (etap 3, SEB-507);
- zmiany wyglądu kart, bo są zamrożone;
- polskie teksty: pisze je ChatGPT, a spec mówi tylko, gdzie są potrzebne.

## 2. Decyzje z grillowania (6.12.2026)

| # | Decyzja |
|---|---|
| E1 | ~~**Last.fm odpada.**~~ Zastąpione przez E11. API poza scrobblingiem wymaga konta Pro i jest tylko dla małych prywatnych projektów ([last.fm/api/tos](https://www.last.fm/api/tos)). |
| E2 | **Pomiar źródeł przed wyborem** (rozdział 6): każde darmowe źródło, m.in. MusicBrainz, Deezer, Discogs, Wikidata, iTunes, YouTube Data API i Spotify. Zanim cokolwiek odpytamy, czytamy warunki na stronie źródła i cytujemy je. Do stosu wchodzą tylko źródła, które Sebastian zatwierdzi po pomiarze. |
| E3 | **Taksonomia: wariant C.** Serwer pamięta surowe fakty, a taksonomię (tagi → mikrogatunek → scena → miasto) stosuje przy odpowiedzi. Poprawka działa od razu u wszystkich, bez przeliczania pamięci. Tabela z ręczną wiedzą nie trafia do kodu strony. |
| E4 | **Pamięć: D1**, nie KV. KV ma darmowo tylko 1 000 zapisów dziennie, a D1 100 000 wierszy. |
| E5 | **Gdy darmowy Cloudflare nie wystarczy,** projekt przechodzi na VPS. D1 to SQLite, więc bazę da się przenieść jako plik. |
| E6 | **Po wyczerpaniu dziennego limitu** (YouTube, Worker, D1) domyślnie **czekamy**: analiza dokończy się po północy UTC i wznowi sama. Mniej widoczny przycisk „pokaż teraz z częściową analizą” pokazuje karty z szacunkami i informacją, że minuty się poprawią. |
| E7 | **Długie wzbogacanie** (wielu nieznanych artystów, MusicBrainz przyjmuje 1 zapytanie/s) działa tak samo jak E6: czekamy z paskiem postępu i wznawianiem, a przycisk „pokaż teraz” jest dostępny. |
| E8 | **Gdy limity kończą się regularnie,** Sebastian decyduje, czy wstrzymujemy nowe analizy, czy przechodzimy na płatny plan pokrywający koszty API. Aplikacja sama nic w tej sprawie nie robi. |
| E10 | **Deezer mimo regulaminu (6.12, po pomiarze źródeł).** Regulamin Deezera zakazuje budowania osobnej bazy z jego danych i lokalnych kopii (`docs/audit/pomiar-zrodel.md`). Sebastian świadomie to akceptuje: wspólna pamięć trzyma dane z Deezera tak, jak opisuje rozdział 7. Ryzyko: blokada Workera przez Deezer. |
| E11 | **Last.fm na czas aktywnego konta Pro (6.12, po pomiarze 2).** Last.fm podnosi pokrycie gatunkiem z ok. 50% do 80–92% odsłuchów (`docs/audit/pomiar-zrodel.md`). Sebastian wykupił Pro na miesiąc. W tym czasie Last.fm zasila pamięć (pierwsze zasilenie z rozdziału 11) i obsługuje nowych artystów. Po wygaśnięciu Pro Worker przestaje pytać Last.fm, a tagi w pamięci zostają. To świadoma decyzja, jak przy Deezerze (E10), bo warunki pozwalają tylko na tymczasowe przechowywanie. Wymóg: logo „powered by Last.fm” z linkiem. Limit: średnio 2 zapytania/s i 50 000 zapytań miesięcznie. Klucz trzyma `~/.config/bootleg/env` lokalnie i sekret Workera na produkcji. |
| E12 | **Stos źródeł po pomiarze:** Deezer (zdjęcia, okładki, albumy, długości, goście, podobni), MusicBrainz i Wikidata (tagi, gatunki, kraj), Last.fm (tagi, E11), YouTube Data API (długości filmów, przechowywane 30 dni zgodnie z warunkami YouTube). Odpadają: Spotify (konto Premium, najwyżej 5 użytkowników, zakaz baz danych) i iTunes (okładki tylko przy przycisku „Download on iTunes”). Discogs: warunków nie dało się przeczytać, więc nie wchodzi. |
| E9 | **Wzorzec służy do porównania, a nie jest celem.** Kolejność miast i minuty liczymy z danych. Różnica względem wzorca jest dopuszczalna, jeśli ma uzasadnienie w danych. Nic nie dopasowujemy na siłę (rozdział 13). |

**Poprawka szacunku z rozmowy:** przynęty (D27) prawie nie zwiększają kosztu API.
- Losujemy je ze spisu znanych artystów i filmów oraz z ostatnio zakolejkowanych, a na takie Worker nie pyta źródeł drugi raz.
- **Granica ochrony, uczciwie:** nazwa, której serwer jeszcze nigdy nie widział, zostanie do kolejki dopisana i wtedy wiadomo, że ktoś jej słucha. Nie wiadomo natomiast kto, bo serwer nie przechowuje IP, sesji ani czasu zapytania (rozdział 7).
- Przynęty sprawiają, że ze zbioru znanych nazw w partii nie da się wyczytać profilu konkretnej osoby.

## 3. Przepływ danych

```
przeglądarka                                   Worker /api/enrich                źródła
────────────                                   ──────────────────                ──────
ExtractResult (IndexedDB)
 ├─ enrichQueue, enrichQueueBackground
 │
 ├─ GET  /api/enrich/known ──────────────────► spis kluczy znanych artystów
 │                                             i filmów (bez danych)
 ├─ POST /api/enrich/artists  (partie, tasowane, z przynętami)
 │      znani     ──────────────────────────► D1 → taksonomia → odpowiedź
 │      nieznani  ──────────────────────────► kolejka → Deezer, MusicBrainz, …
 │                                             → weryfikacja → D1
 ├─ POST /api/enrich/tracks   (wykonawca + tytuł, partie, z przynętami)
 │                                          ► D1 albo kolejka → Deezer → D1
 ├─ POST /api/enrich/videos   (ID filmów, partie, z przynętami)
 │                                          ► D1 albo YouTube Data API → D1
 │
 ├─ retime(result, durations)  → nowy ExtractResult
 └─ statystyki i karty liczone na urządzeniu
```

Zasada z diagnozy 3 zostaje. Historia (kiedy, ile, w jakiej kolejności) nie wychodzi z przeglądarki. Do serwera trafiają tylko nazwy artystów, ID kanałów, do 3 tytułów na artystę i ID filmów, bez liczb, dat i kolejności (spec ekstrakcji, rozdział 11).

## 4. API Workera

Wszystkie zapytania z danymi idą metodą POST z treścią w body, nigdy w adresie. Dzięki temu Workers Logs, które w `wrangler.jsonc` są włączone, nie zapisują nazw.

### 4.1 `GET /api/enrich/known`
- **Odpowiedź:**
  - `artists`: klucze artystów znanych i zakolejkowanych;
  - `videos`: ID filmów ze znaną długością albo zakolejkowanych;
  - `channels`: ID kanałów wykonawców (D31);
  - `taxonomyVersion`.

  Bez gatunków, zdjęć i miast, czyli bez ręcznej wiedzy (E3).
- **Pamięć podręczna:** w cache Cloudflare na 1 h. Spis służy przeglądarce do wyboru, o kogo pytać, i do losowania przynęt (D19, D27). Z tego samego spisu ekstrakcja bierze kanały wykonawców (D31).
- **Rozmiar:** spis rośnie z każdym użytkownikiem. Powyżej ok. 1 MB dzielimy go na części według pierwszego znaku klucza, a przeglądarka pobiera tylko części, których potrzebuje.

### 4.2 `POST /api/enrich/artists`
```ts
// zapytanie
{ items: { key: string; name: string; channelIds: string[]; sampleTitles: string[] }[] }   // ≤ 50 (z przynętami)
// odpowiedź
{
  taxonomyVersion: string;
  done: ArtistInfo[];            // znani: od razu
  pending: string[];             // klucze w kolejce do źródeł
  retryAfterSec?: number;        // kiedy zapytać ponownie
  limit?: Limit | null;          // E6
}
interface Limit { kind: "youtube" | "cloudflare"; resetsAt: string }   // UTC ISO; rozdział 9
interface ArtistInfo {
  key: string;
  name: string;                  // nazwa z wiarygodnego źródła
  image: string | null;          // zdjęcie artysty, nie okładka albumu
  fans: number | null;           // Deezer
  microgenres: { id: string; pl: string; en: string; weight: number }[];
  scene: string | null;
  city: string | null;
  approximate: boolean;          // gatunek z sąsiadów (D15)
  status: "ok" | "not-found" | "ambiguous";
}
```

### 4.3 `POST /api/enrich/tracks`
Okładki, albumy, goście (D23) i długości z Deezera dla nagrań.
```ts
// zapytanie: nagrania z roku podsumowania, których okładki są potrzebne (najpierw top 100 utworów, potem sampleTitles kolejki)
{ items: { artistKey: string; artistName: string; title: string }[] }   // ≤ 50 (z przynętami)
// odpowiedź
{ done: { artistKey: string; title: string; album: string | null; cover: string | null; durationSec: number | null; guests: string[]; status: "ok" | "not-found" | "ambiguous" }[];
  pending: string[]; limit?: Limit | null }
```
Przeglądarka sama przypisuje wynik do nagrania po (wykonawca, tytuł). Długość z Deezera trafia do `KnownDurations` dla wszystkich `videoIds` tego nagrania jako `source: "deezer"`.

### 4.4 `POST /api/enrich/videos`
- **Zapytanie:** `{ ids: string[] }`, najwyżej 500.
- **Odpowiedź:** `{ durations: Record<string, { sec: number; source: "youtube" }>; pending: string[]; limit?: Limit | null }`.
- **Pierwszeństwo długości:** YouTube (długość tego konkretnego filmu), potem Deezer (długość nagrania), potem mediany. To zastępuje kolejność z D20 zgodnie z D35.

### 4.5 Ochrona
- **Pochodzenie zapytania:** Worker przyjmuje tylko zapytania z `bootleg.kolbusz.xyz` (nagłówek `Origin`) i lokalnego `wrangler dev`. To chroni tylko przed przypadkowym użyciem przez kopie strony, bo `curl` łatwo to obejdzie.
- **Limit tempa:** wiązanie Workers Rate Limiting, kluczowane adresem IP tylko w pamięci limitera, bez zapisu. Ma utrudnić hurtowe wyciąganie pamięci. Czy jest w darmowym planie: rozdział 14.
- **Bez logowania treści zapytań.** Logowane są tylko liczby: ilu znanych, ilu w kolejce, ile jednostek YouTube zużyto.

## 5. Źródła i weryfikacja trafień

- **Stan wstępny, do potwierdzenia pomiarem (E2):**
  - Deezer: zdjęcie artysty, okładka, album, długość, liczba fanów, podobni artyści i goście utworu (D23);
  - MusicBrainz: tagi i kraj;
  - YouTube Data API: długości filmów (D35).
- **Weryfikacja:** wykonawca z wyniku musi pasować do szukanego. Przenosimy `artist_matches` i `norm_key` z `pipeline/enrich_metadata.py`. MusicBrainz sprawdzamy przez znany utwór (`fetch_mb_verified_tags`).
  - Gdy jest kilku kandydatów i żaden nie pasuje do tytułu: `ambiguous`, bez zdjęcia. Puste miejsce jest lepsze niż cudza twarz.
- **Zdjęcie artysty** pochodzi z profilu artysty, nigdy z okładki albumu (wada wersji online).
- **Okładka utworu:** z Deezera, potem z iTunes (jeśli przejdzie pomiar), na końcu miniatura z oEmbed (D5).
- **Tempo:** MusicBrainz najwyżej 1 zapytanie/s dla całego serwisu, Deezer według swojego limitu. Kolejkę z ogranicznikiem obsługuje jeden Durable Object z alarmem albo zadanie cron z kolejką w D1. Wybór w planie, po sprawdzeniu w dokumentacji, co jest w darmowym planie i jaki jest limit czasu crona.
- **Przepustowość:** weryfikacja MusicBrainz to ok. 3 zapytania na artystę (artysta, nagranie, tagi), czyli przy 1 zapytaniu/s ok. 20 artystów na minutę. Liczba zostanie zmierzona w pomiarze (rozdział 6).
- **Ograniczenia Workera:** 50 podzapytań i 10 ms CPU na zapytanie. Dlatego zapytanie przeglądarki tylko czyta D1 i dopisuje nieznanych do kolejki, a źródła odpytuje kolejka.

## 6. Pomiar źródeł (pierwszy krok po akceptacji)

1. **Warunki:** dla każdego kandydata czytamy stronę warunków API (nie streszczenie z wyszukiwarki) i zapisujemy cytat:
   - czy wolno użyć w darmowym, niekomercyjnym, publicznym narzędziu;
   - czy wolno przechowywać dane we wspólnej pamięci;
   - jaki jest wymóg podania źródła i jakie są limity.
2. **Próba:** top 100 artystów Sebastiana z 2026 i ich najczęstsze utwory. Dla każdego źródła mierzymy:
   - ilu artystów ma użyteczne tagi;
   - ilu ma zdjęcie właściwego artysty;
   - ile utworów ma okładkę;
   - ile wyników było cudzych.
3. **Wynik:** tabela w `docs/audit/pomiar-zrodel.md` z cytatami z warunków. Sebastian decyduje, które źródła wchodzą.

Skrypt pomiaru jest jednorazowy, uruchamiany lokalnie. Nie trafia do aplikacji.

## 7. Wspólna pamięć (D1)

Tabele (szkic, ostateczny kształt w planie):

| Tabela | Zawartość |
|---|---|
| `artists` | klucz, nazwa, źródłowe ID (Deezer, MusicBrainz, …), zdjęcie, fani, kraj, status, data sprawdzenia |
| `artist_tags` | klucz artysty, źródło (musicbrainz, wikidata, lastfm), tag, waga. **Surowe tagi**, bez taksonomii (E3) |
| `artist_similar` | klucz artysty, klucz podobnego, kolejność. Do gatunku z sąsiadów (D15) |
| `tracks` | klucz artysty, tytuł, album, okładka, długość, goście |
| `artist_view` | klucz artysty, `taxonomyVersion`, gotowe przypisanie (mikrogatunki, scena, miasto, przybliżony). **Pamięć podręczna**, nie źródło prawdy: zmiana wersji sama ją unieważnia, a liczy się leniwie przy pierwszym pytaniu. Zgodne z E3, bo nic nie trzeba przeliczać hurtem |
| `videos` | ID filmu, długość w sekundach, data pobrania. Odświeżane albo usuwane po 30 dniach (E12) |
| `channels` | ID kanału, klucz artysty. Spis kanałów wykonawców (D31) |
| `queue` | klucz, rodzaj (artysta, film), dane wejściowe, próby, następna próba |
| `usage` | dzień, jednostki YouTube, zapytania do źródeł |

- **Nie zapisujemy,** kto pytał: bez IP, bez identyfikatora sesji i bez czasu zapytania przy wierszu.
- **Odświeżanie:** wpisy `not-found` sprawdzamy ponownie po 30 dniach. Długości filmów z YouTube: po 30 dniach wpis wygasa i przy następnym pytaniu pobieramy go ponownie (E12; do potwierdzenia przez Sebastiana przy planie).
- **Szacunek odczytów:**
  - użytkownik podobny do Sebastiana to ok. 2 000 artystów i 11 525 filmów, z przynętami ok. 30 tys. wierszy przy gotowym `artist_view`;
  - pierwsze liczenie przypisania z sąsiadami (D15) czyta tagi ok. 10 podobnych artystów, czyli kilkaset wierszy na artystę;
  - zmiana wersji taksonomii może więc jednorazowo kosztować kilka milionów odczytów;
  - przy codziennym ruchu darmowe 5 mln odczytów wystarcza na kilkudziesięciu takich użytkowników dziennie.
  - Pomiar odczytów i czasu CPU wejdzie do planu.
- **D1 przyjmuje najwyżej 100 parametrów w zapytaniu,** więc partie są dzielone na zapytania po ≤100 kluczy.

## 8. Taksonomia w Workerze (E3, SEB-506)

- **Przeniesienie do TypeScriptu** w `worker/taxonomy/`, poza kodem strony:
  - `taxonomy.py`: `MICROGENRE_DEFS`, `ARTIST_MICROGENRES`, `API_TAG_TO_MICROGENRE`;
  - `microgenres_v2.py`: `ARTIST_CITY`, `CITY_DEFS`, `ARTIST_GRANULAR_GENRES`, `TAG_TRANSLATE_PL`, `HEADLINE_SCENES`, `GENERIC_MACRO_TAGS`, `JUNK_EXTRA`;
  - `enrich_metadata.py`: `JUNK_MB_TAGS`, `TAG_CANONICAL`.
- **Kolejność:** ręczna wiedza o artyście, potem tagi ze źródeł, potem sąsiedzi z oznaczeniem „przybliżony”, a gdy nic nie zadziała: „nie wiemy”.
- **Miasto** wynika z mikrogatunku i sceny, nie z miejsca urodzenia (Malik Montana → Warszawa, nie Hamburg).
- **`taxonomyVersion`** to skrót z zawartości tabel. Przeglądarka zapisuje go przy wyniku i po zmianie wersji pobiera przypisania na nowo, bez ponownej ekstrakcji.
- **Ważenie odsłuchami** (mikrogatunki ze wszystkich wzbogaconych artystów, nie tylko z top 15) dzieje się w przeglądarce, bo tylko ona zna odsłuchy. Należy do etapu 3. Etap 2 dostarcza przypisania.
- **Etap 3, mikrogatunki (decyzja Sebastiana 7.12.2026, szczegóły w komentarzu SEB-507):**
  - szeroka lista mikrogatunków bez sztucznego zawyżania: próg odsłuchów, zanim mikrogatunek liczy się do „ilu gatunków”;
  - łączenie tagów tylko według danych (≥ ok. 90% wspólnych wykonawców), z listą par do zatwierdzenia przez Sebastiana; rap ≠ hip hop;
  - szersze sceny dla gatunków spoza obecnego gustu.
- **Uczciwie o ochronie:** reguły i ręczne tabele zostają na serwerze. Przypisania dla pytanych artystów (np. „Ski Aggu → berliński rap imprezowy”) i tak widać na kartach. Limit tempa z 4.5 utrudnia hurtowe wyciąganie.

## 9. Limity i blokada (E6, E7, E8)

| Limit (darmowy plan, strony Cloudflare 6.12.2026) | Wartość |
|---|---|
| Zapytania do Workera | 100 000 dziennie |
| Odczyty D1 | 5 mln wierszy dziennie |
| Zapisy D1 | 100 000 wierszy dziennie |
| D1, jedna baza | 500 MB |
| YouTube Data API | 10 000 jednostek dziennie, 1 jednostka za 50 filmów |

- **Odnowienie limitów:** Cloudflare (Worker, D1) o 00:00 UTC, YouTube Data API o północy czasu pacyficznego, czyli ok. 9:00 w Polsce. Tabela `usage` liczy jednostki YouTube według dnia pacyficznego. `Limit.resetsAt` podaje właściwą godzinę.
- **Kolejność filmów do YouTube** (gdy limit może nie wystarczyć):
  1. kandydaci na długie formy i pętle;
  2. utwory top wykonawców;
  3. reszta.

  W obrębie każdej z tych grup filmy i kolejność partii są tasowane. Ujawnia to tylko tyle, że pierwsze partie są ważniejsze. To świadomy kompromis: bez niego blokada z E6 częściej obejmowałaby minuty.
- **Gdy limit się skończy:**
  - przeglądarka zapisuje postęp i pokazuje ekran oczekiwania z godziną z `Limit.resetsAt`, podaną w strefie użytkownika;
  - przy następnej wizycie wznawia się sama;
  - przycisk „pokaż teraz z częściową analizą” daje karty na medianach (`estimated: true`) z informacją, że minuty się poprawią.
- **Długie wzbogacanie** (E7): ekran oczekiwania z paskiem „artyści: x z y” i szacunkiem czasu, z tym samym przyciskiem. Zamknięcie karty nie gubi postępu.
- **Liczniki:** Worker zapisuje w tabeli `usage` dzienne zużycie. Gdy blokady zdarzają się kilka dni z rzędu, Sebastian dostaje sygnał w Workers Logs, a decyzja należy do niego (E8).

## 10. Klient wzbogacania (przeglądarka)

- **Nowy moduł** `src/lib/enrich/` zastępuje iTunes w `src/lib/enrichDatasetBrowser.ts`, łącznie z limitem 2,6 s, który był podejrzewany o braki okładek.
- **Wejście:**
  - `enrichQueue`, potem `enrichQueueBackground` (spec ekstrakcji, rozdział 11);
  - **filmy:** `videoIds` kandydatów plus filmy z roku podsumowania bez wykonawcy (`artist = -1`) i zapisane bez wykonawcy. Bez tego nie dostałyby długości.
- **Partie:** każdą tasujemy i mieszamy ok. 1:1 z przynętami ze spisu znanych i zakolejkowanych (D27). Przynęty dla filmów i utworów działają tak samo.
- **Wyniki** zapisujemy w IndexedDB obok `ExtractResult`, z `taxonomyVersion`.
- **Wznawianie:** po każdej partii. Postęp zapisujemy jako zbiór kluczy już załatwionych, a nie jako pozycję w kolejce, bo `retime` przebudowuje kolejki.
- **Długości:** nowe długości scalamy z `knownDurationsOf(result)`, zanim wywołamy `retime(result, scalone)`. Sama nowa partia zgubiłaby wcześniejsze długości.
  - `retime` wywołujemy co kilka partii i na końcu, poza głównym wątkiem (Web Worker).
  - Rodzaje wpisów (odtworzenie, przewinięcie, pętla, długa forma) liczą się wtedy ponownie (D35).
- **Tło:** `enrichQueueBackground` idzie po pokazaniu kart i nie blokuje. Blokuje tylko główna kolejka (E6, E7).
- **Przełącznik okładek z ustawień:** jego tekst i rola są do ustalenia z Sebastianem (rozdział 12).

## 11. Pierwsze zasilenie pamięci (D26, D30)

1. **Ręczna taksonomia zostaje w kodzie Workera** (`worker/taxonomy/`, E3), a nie w D1. Do kolejki trafiają tylko artyści z ręcznych tabel (klucz i nazwa), żeby mieli zdjęcia i dane z Deezera. Artyści spoza ręcznych tabel dostają przypisanie z tagów.
2. **Cała historia Sebastiana:**
   - `pnpm extract … --seed-all` daje 4 963 artystów i ok. 30 tys. filmów (30 205 unikalnych ID w `raw_events_clean.json`);
   - narzędzie wysyła je do Workera tymi samymi endpointami, z tokenem administratora, bez przynęt;
   - zapisuje tylko Worker (D26);
   - YouTube: ok. 600 jednostek;
   - MusicBrainz: ok. 4–5 h (ok. 3 zapytania na artystę przy 1 zapytaniu/s), w tle.
3. **Zrzut MusicBrainz** (D26): sprawdzamy w planie licencję tagów i rozmiar. Wchodzi tylko, jeśli zmieści się w 500 MB i warunki pozwalają.

## 12. Zmiany w działaniu aplikacji i tekstach (do Twojej zgody)

Etap 2 zmienia działanie aplikacji, więc każda z tych rzeczy wymaga Twojego „tak”:

1. **Strona prywatności przestanie być prawdziwa.** Dziś opisuje iTunes: do 25 zapytań, przełącznik „Pobierz okładki z iTunes”. Po etapie 2 nazwy artystów, tytuły i ID filmów trafiają do naszego Workera, a on pyta źródła. Nowy tekst pisze ChatGPT według faktów z rozdziałów 2, 3, 4.5 i 7.
2. **Przełącznik okładek:** proponuję, żeby stał się przełącznikiem „wzbogacanie”. Wyłączony oznacza karty bez gatunków, miast, zdjęć i dokładnych minut. Alternatywa: usunąć go, bo bez wzbogacania karty są ubogie. Tekst pisze ChatGPT.
3. **Nowe ekrany:**
   - oczekiwanie przy limicie (E6);
   - oczekiwanie przy długim wzbogacaniu (E7);
   - przycisk „pokaż teraz z częściową analizą”;
   - informacja „minuty się poprawią”.

   Teksty pisze ChatGPT.
4. **Podanie źródeł**, jeśli wymagają tego warunki z pomiaru: linijka w stopce albo na stronie prywatności.

## 13. Kryterium odbioru (E9)

**Test:** eksport Sebastiana z 4.12, wgrany przez przeglądarkę na żywej stronie, przy zasilonej pamięci. Wzorzec `wrapped-2026.json` służy do porównania. Każdą różnicę pokazujemy z uzasadnieniem w danych, np. „Londyn wyżej, bo 3 artystów przeszło z garage na UK rap”.

1. **Gatunki i miasta:**
   - odsłuchy z gatunkiem co najmniej 50%, z miastem co najmniej 45% (D29); gatunek przybliżony raportowany osobno;
   - liczba mikrogatunków i ranking miast z danych, zestawione ze wzorcem: 260 mikrogatunków, w tym 238 z co najmniej 10 odsłuchami; Warszawa 76,7%, Berlin 11,2%, Londyn 7,6%, Atlanta i USA 4,5%.
2. **Top 50 artystów i utworów:**
   - narzędzie zapisuje CSV ze zdjęciem i okładką każdej pozycji;
   - Sebastian raz oznacza błędne; cel: co najmniej 46/50 i zero cudzych;
   - poprawiona lista zostaje wzorcem do wykrywania przyszłych pomyłek. To test, nie ostateczna decyzja o kartach.
3. **Minuty po dojściu długości:** z danych, zestawione z 53 243. Różnica ponad 5% wymaga uzasadnienia. Długie formy i pętle są raportowane osobno.
4. **Długie formy i pętle:** lista do oceny Sebastiana (wszystkie długie formy i 20 losowych pętli). Po ocenie zostaje nowym wzorcem.
5. **Top 5 wykonawców i utworów** po dojściu długości (ranking wykonawców po minutach, D28): z danych, zestawione ze wzorcem, różnice z uzasadnieniem.
6. **Czas pierwszego przebiegu:** mierzony przy pustej i zasilonej pamięci.
7. **Stabilność:** eksport z 6.12, miary ±3%.

„Gotowe” mówimy dopiero po tym teście, ze zrzutami.

## 14. Do sprawdzenia w planie (fakty, nie decyzje)

- **Durable Objects (SQLite, z alarmem) czy cron + D1:** co jest w darmowym planie i jaki jest limit czasu crona (dokumentacja Cloudflare).
- **Limity Deezera i MusicBrainz:** strony źródłowe, z cytatem.
- **Zrzut MusicBrainz:** licencja tagów i rozmiar.
- **Workers Rate Limiting:** czy jest w darmowym planie; jeśli nie, czy potrzebny jest Turnstile.
- **Lokalna praca:** `wrangler dev` z lokalną bazą D1.
