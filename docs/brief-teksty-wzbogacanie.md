# Brief: teksty PL do wzbogacania (etap 2)

Jesteś autorem polskich tekstów interfejsu aplikacji **Bootleg** (podsumowanie roku słuchania z historii YouTube Music, liczone w przeglądarce). Piszesz tylko teksty. Nie zmieniasz kodu i nie zapisujesz plików.

## Przeczytaj najpierw (tylko do odczytu)
- `docs/spec-wzbogacanie.md`, rozdziały 2 (E10–E12), 3, 4.5, 7, 9 i 12. To źródło faktów.
- `src/i18n/pl.ts`: obecne teksty pod kluczami z listy niżej. Trzymaj ich ton: rzeczowy, spokojny, bez marketingu, krótkie zdania, zwracamy się do użytkownika na „Ty” bez wielkiej litery w środku zdania, tak jak w obecnych tekstach.

## Fakty (nie dodawaj nic ponad nie)
- Plik historii nadal zostaje w przeglądarce. Liczenie roku odbywa się na urządzeniu.
- Gdy wzbogacanie jest włączone, przeglądarka wysyła do **naszego serwera** (Cloudflare Worker pod adresem bootleg.kolbusz.xyz):
  - nazwy wykonawców, po maks. 3 tytuły utworów na wykonawcę i ID kanałów wykonawców;
  - wykonawcę i tytuł najczęściej słuchanych utworów (do 100) dla okładek;
  - ID filmów z YouTube dla prawdziwych długości.
- Każda paczka jest wymieszana mniej więcej po równo z przynętami (nazwami i ID, o które pytali inni), więc serwer nie wie, które pozycje są Twoje. Nie wysyłamy liczby odtworzeń, dat ani godzin.
- Dane idą w treści zapytania, nie w adresie. Serwer nie zapisuje adresu IP ani tego, kto pytał. Ogranicznik tempa używa IP tylko w pamięci, bez zapisu.
- Serwer pyta źródła i zapamiętuje fakty o wykonawcach, utworach i filmach we wspólnej pamięci, z której korzystają wszyscy. Nigdy nie zapisuje, kto o co pytał.
- Źródła: MusicBrainz (tagi na licencji CC BY-NC-SA), Wikidata, Deezer (zdjęcia, okładki, albumy, długości, rok wydania, goście), Last.fm (tagi, tylko przez pierwszy miesiąc), YouTube Data API (prawdziwa długość filmu). Długości z YouTube są przechowywane najwyżej 30 dni.
- Co daje wzbogacanie: gatunki, sceny i miasta, zdjęcia wykonawców, okładki, rok wydania (wiek słuchania) i dokładniejsze minuty.
- Wyłączone wzbogacanie = ani jednego zapytania do naszego serwera. Karty działają, ale bez gatunków, miast, zdjęć i dokładnych minut (minuty są wtedy szacowane).
- Zmiana przełącznika działa przy następnym liczeniu roku. Zapisany wynik z danymi zostaje do czasu jego usunięcia.
- Limity: serwis YouTube daje dzienny limit zapytań. Odnawia się o północy czasu pacyficznego (ok. 9:00 w Polsce). Gdy się skończy, aplikacja czeka i pokazuje godzinę wznowienia w strefie urządzenia. Postęp jest zapisany, przy następnej wizycie wzbogacanie wraca samo.
- Długie wzbogacanie: gdy wspólna pamięć jeszcze nie zna części wykonawców, serwer najpierw ich sprawdza (kilka sekund na wykonawcę). Ekran pokazuje postęp i szacowany czas.
- Przycisk „pokaż teraz” daje karty od razu, z częściową analizą. Wzbogacanie biegnie dalej, a karty same się uzupełnią. Do tego czasu minuty są szacowane i się poprawią.
- Błąd sieci: trzy próby, potem przycisk „spróbuj ponownie”.

## Lista tekstów do napisania

Zwróć **wyłącznie** obiekt JSON (bez komentarzy, bez markdownu), z tymi kluczami. Wartości to zwykłe stringi. W tekstach z parametrami użyj dokładnie podanych znaczników w nawiasach klamrowych.

1. `landing.howItems.covers.t`, `landing.howItems.covers.d`: punkt w „Jak to działa” na stronie głównej, zastępuje obecny punkt „Okładki z iTunes (opcjonalnie)”. `d` ma 1–3 zdania.
2. `setup.covers`: etykieta przełącznika (do 40 znaków), np. o wzbogacaniu danymi z internetu.
3. `setup.coversHelp`: opis pod przełącznikiem, 2–3 zdania: co wysyłamy, że z przynętami, i że można wyłączyć.
4. `setup.coversOffline`: brak internetu, wzbogacanie się nie odbędzie, karty działają bez niego. 1 zdanie.
5. `processing.stages.covers`: nazwa etapu na liście postępu (do 30 znaków).
6. `trust.items.covers.t`, `trust.items.covers.d`: punkt na liście zaufania, zastępuje „Okładki są opcjonalne”.
7. `stats.how.estimate.genres`: jedno zdanie, skąd biorą się gatunki (wspólna pamięć ze źródeł, wbudowana lista jako zapas).
8. `privacy.covers.t`: tytuł sekcji strony prywatności (zastępuje „Okładki z Apple (opcjonalnie)”).
9. `privacy.covers.items`: tablica 5–7 stringów (to jedyny klucz z tablicą). Przepisz sekcję według faktów: co, dokąd, w jakim celu, przynęty, czego nie zapisujemy, źródła, 30 dni dla YouTube, jak wyłączyć.
10. `privacy.covers.switchHelp`: zdanie pod przełącznikiem na stronie prywatności.
11. `enrich.limitTitle`: tytuł ekranu, gdy skończył się dzienny limit (do 50 znaków).
12. `enrich.limitBody`: 1–2 zdania z godziną wznowienia `{time}` i informacją, że postęp jest zapisany.
13. `enrich.queueTitle`: tytuł ekranu, gdy serwer jeszcze sprawdza nowych wykonawców.
14. `enrich.queueBody`: 1–2 zdania z szacunkiem `{minutes}` (liczba minut; nie odmieniaj słowa „minuta” sam, użyj formy „ok. {minutes} min”).
15. `enrich.errorTitle`, `enrich.errorBody`: błąd połączenia z serwerem po trzech próbach.
16. `enrich.retry`: przycisk „spróbuj ponownie” (do 24 znaków).
17. `enrich.showNow`: przycisk „pokaż teraz z częściową analizą” (do 40 znaków).
18. `enrich.minutesNote`: 1 zdanie: karty pokazane teraz mają minuty szacowane, poprawią się po zakończeniu.
19. `enrich.progress`: krótki licznik z `{done}` i `{total}` (np. postęp sprawdzania), do 30 znaków.
20. `enrich.sourcesLabel`: wstęp do linijki z nazwami źródeł, po którym następuje lista linków (np. „Dane o muzyce: ”). Bez nazw źródeł w samym tekście.

Pisz poprawną polszczyzną, bez kalek z angielskiego. Nie używaj słowa „magia”, wykrzykników ani emotek.
