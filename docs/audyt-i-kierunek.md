# YT Wrapped: audyt i proponowany kierunek (5.12.2026)

Stan wyjściowy: commit `Baseline` na `main` w `~/Projects/yt-wrapped`. Prace idą na gałęzi `polish`
w worktree `~/Projects/yt-wrapped-polish`. Oryginał jest nietknięty.

## Co to jest, w jednym akapicie
Vite + React 19 + Tailwind 4. Użytkownik wgrywa Google Takeout, parser w przeglądarce
(`src/lib/parseTakeoutBrowser.ts`) liczy rok słuchania, z tego powstaje 12 kart 9:16 z eksportem PNG
na IG, porównanie ze znajomym i pełne statystyki. Demo to Twoje własne dane, policzone osobnym,
dużo bogatszym pipeline'em w Pythonie (`pipeline/`).

## Mocne strony (zostają)
- Realny, lokalny rdzeń parsera: HTML i JSON, daty PL/EN, rozróżnienie YT Music i zwykłego YouTube, serie, sesje, wykrywanie pętli.
- Porządny eksport: obrazy jako data URL, czekanie na fonty, natywne udostępnianie, formaty 9:16 i 4:5.
- Dobra baza dostępności: natywny `<dialog>`, reduced-motion, sterowanie klawiaturą, pauza po ukryciu karty.
- Staranne polskie liczebniki i formatowanie liczb, dobra instrukcja eksportu z Takeout.
- Czysty rejestr slajdów i system palet: na tym da się budować.

## Największe zagrożenia (P0: blokują publiczne wypuszczenie)
1. **Dla obcej osoby aplikacja kłamie.** Sceny i miasta są dopasowane do Twoich artystów
   (`KNOWN_SCENES`, dopasowanie po fragmentach nazw: „pat”, „kaz”, „sb”…). Wszystko, czego lista nie zna,
   trafia do „Warszawy”. Do tego wpisane na sztywno wartości: „100% rozpoznanych scen”, wiek muzyczny 22,
   breakout artist = artysta #1, „nie przewinąłeś ani razu” mimo przewinięć.
   Demo wygląda świetnie, bo liczy je Python, a nie parser, którego użyje odwiedzający.
2. **Obietnica prywatności jest nieprawdziwa w obecnym brzmieniu.** „Zero wysyłania / 100% lokalnie”,
   a top 10 utworów i do 15 artystów idzie do API iTunes. Link porównania niesie profil w `?blend=`
   (trafia do logów serwera).
3. **Marka.** „YouTube Music Wrapped”, logo łudząco podobne do YT Music, nagłówek „Oficjalne…”.
   „Wrapped” to słowo Spotify. Ryzyko zgłoszenia i zdjęcia strony.
4. **Duże Takeouty się wywalą.** JSZip ładuje całe ~1 GB do pamięci, liczenie idzie na głównym wątku.
   Na iPhonie to crash.
5. **Rok 2026 wpisany na sztywno w ~20 miejscach.** W styczniu ktoś dostanie niepełny 2027 podpisany jako 2026.
6. **Media w demo:** podglądy MP3 z Deezera hostowane u siebie łamią ich regulamin.

## P1: wyraźnie psuje jakość
- Minuty to szacunek, a reklamowane są jako „prawdziwe” i „uczciwe”. To samo z przewinięciami i wiekiem muzycznym.
- Teksty zakładają mężczyznę („dałeś”, „nakręciłeś”, „nie pękłeś”).
- Brak ErrorBoundary, pusty top crashuje slajd 6. Nieudane pobranie demo blokuje całą aplikację.
- Tylko Takeout po polsku i angielsku (niemiecki format daty gubi wszystkie zdarzenia).
- Imię wpisane w kreatorze nie pojawia się na żadnej karcie.

## Diagnoza wizualna („AI slop” w praktyce)
- Każda karta to ten sam szablon: lista zaokrąglonych kafelków albo bento statystyk. Dashboard zamiast plakatu.
- Outfit 900 + Plus Jakarta Sans: domyślna para „nowoczesnego SaaS”.
- Landing złożony ze wszystkich klisz 2024 naraz: kropka z eyebrow, pytanie w nagłówku, czerwony przycisk ze świeceniem, trzy boksy 01/02/03, przechylone telefony.
- 3–4 elementy chrome'u (plakietki, licznik, stopka) na każdej karcie i ok. 15% martwego miejsca u góry i u dołu, wypełnionego rozmytymi plamami.
- Ten sam sarkastyczny żart na każdej karcie, więc żaden nie działa.
- Paleta „tęczowa” zmienia kolor co slajd i talia nie ma ciągłości. Główny przycisk na części palet traci wypełnienie.
- 13 równorzędnych kontrolek w nagłówku, na telefonie 7 ikon bez podpisów.

## Co jest naprawdę aktualne na koniec 2026 (research)
- Wrapped 2026, Replay '26 i Recap 2026 wyróżniają się **artefaktem** (karty kolekcjonerskie, Audio Twin, widok all-time), nie nowym stylem.
- Platforma: View Transitions i scroll-driven animations są już Baseline. Można ich użyć jako progresywnego ulepszenia.
- Typografia jako główny obraz, layout edytorski, faktura i ziarno jako reakcja na wygładzone obrazy AI. Liquid Glass zostaje w UI systemowym i nie warto go kopiować.

## Proponowany kierunek: „Liner notes / plakat koncertowy”
Każda karta to drukowany obiekt ze świata muzyki: plakat, wkładka winylu, line-up festiwalu.
Jedna monumentalna liczba albo nazwa na kartę, metadane drobne i precyzyjne, jak na okładce płyty.
- **Krój:** wąski grotesk na liczby i tytuły (Bricolage Grotesque / Big Shoulders Display) + mono na metadane (Geist Mono). Wszystko z fontsource, z polskimi znakami.
- **Kolor:** papier `#EDE8DD` / atrament `#0E0D0C`, karty na przemian. Jeden akcent na całą talię. 6 palet zamienia się w 6 „tłoczeń” jak kolory winylu. Tęcza znika.
- **Siatka 1080×1920:** strefy bezpieczne pod UI Instagrama, jeden bohater na kartę, najwyżej 5 elementów pobocznych, tekst min. 28 px.
- **Ruch:** liczby odliczają skokowo jak licznik, line-up wjeżdża z opóźnieniem 60 ms, zmiana karty to twarde cięcie z krótkim wipe.
- **Powłoka:** logo + jedno menu. Pod kartą jeden rząd: Udostępnij · Tłoczenie · Porównaj. Pasek miniatur zamiast bocznej listy.
  Landing: jeden plakat z żywą kartą, jedno zdanie, jeden przycisk, prywatność jedną linijką.
- Alternatywy: **A. paragon / bilet** (mono, perforacja, najtańsze w budowie), **B. zin / piracka rozgłośnia** (fotokopia, wycinanki; pasuje do polskiego rapu, trudniej o czytelność).

## Proponowana kolejność prac (po Twojej decyzji)
1. Fundament prawdy: parser bez Twoich list i stałych, rok z danych, uczciwe etykiety „~szacunek”, neutralna płciowo polszczyzna, ErrorBoundary, Web Worker + odczyt tylko potrzebnego pliku z ZIP-a.
2. Prywatność: wzbogacanie przez iTunes jako jawna opcja, porównanie w `#fragment`.
3. Marka: własna nazwa i znak, „dla YouTube Music” tylko jako opis, dopisek „nieoficjalne”.
4. Nowy system wizualny, potem przeprojektowanie 12 kart, jedna po drugiej, każda z jednym bohaterem.
5. Powłoka i landing, ruch, dzielenie bundla.
6. Przegląd świeżym agentem, zrzuty, testy, potem pokazanie Tobie.
