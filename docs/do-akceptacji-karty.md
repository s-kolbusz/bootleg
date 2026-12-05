# Zmiany na kartach do akceptacji

Karty (`src/cards/*`, `StoryCanvas`) są zamrożone. Poniżej to, co wyszło przy pracy nad powłoką
(5.12.2026). Nic z tego nie zostało wprowadzone.

## 1. Formy męskie na kartach (wszyscy użytkownicy)
- **Gdzie:** `Slide01Intro.tsx:51` i `Slide06TopArtistHero.tsx:104`.
- **Teraz:** „Przez 330 dni nakręciłeś 9900 odsłuchów w YouTube Music i dorzuciłeś 0 klipów…”;
  „Trafione! Dobrze wiesz, komu oddałeś głośnik.”
- **Propozycja:** „Przez 330 dni: 9900 odsłuchów w YouTube Music i 1382 klipy oraz sety ze zwykłego YouTube.”;
  „Trafione! Dobrze wiadomo, komu należy się głośnik.”
- **Dlaczego:** narzędzie jest publiczne, powłoka jest już neutralna płciowo, karty jeszcze nie.

## 2. „i dorzuciłeś 0 klipów” przy braku muzyki ze zwykłego YouTube
- **Gdzie:** `Slide01Intro.tsx:51`.
- **Teraz:** zdanie zawsze wymienia klipy, także gdy jest ich 0 (widać na danych testowych).
- **Propozycja:** gdy `yt_music_plays` = 0, pominąć drugą część zdania.

## 3. „+0% rok do roku” bez danych z poprzedniego roku
- **Gdzie:** `Slide01Intro.tsx` (plakietka i znaczek przy wykresie).
- **Teraz:** przy eksporcie z jednym rokiem karta pokazuje „+0% ROK DO ROKU” i wykres z jednym słupkiem.
- **Propozycja:** gdy `multi_year` ma jeden rok, ukryć plakietkę i znaczek albo napisać „pierwszy rok w historii”.

## 4. Marka w nagłówku i stopce karty
- **Gdzie:** `StoryCanvas.tsx` (logo `YtMusicDisc`, „YouTube Music / 2026 Wrapped”, stopka „YOUTUBE MUSIC WRAPPED · 2026”).
- **Teraz:** czerwone kółko z trójkątem podobne do logo YT Music, słowo „Wrapped” (Spotify) i rok 2026 wpisany na sztywno.
  Powłoka ma już własny znak (`src/components/shell/Wordmark.tsx`, nazwa z `src/config/brand.ts`).
- **Propozycja:** w nagłówku karty znak powłoki + `BRAND.name`, podpis „Twój rok {data.meta.year}”, w stopce
  „{BRAND.name} · {rok} · dla słuchaczy YouTube Music”. Rok brać z `data.meta.year`.
- **Dlaczego:** ryzyko zgłoszenia znaku towarowego i niespójność z powłoką; w styczniu 2027 karta podpisze dane jako 2026.

## Z pracy nad parserem (dane są już uczciwe, karty jeszcze nie)
Parser liczy teraz prawdziwe wartości. Poniżej miejsca, gdzie karta pokaże coś dziwnego, dopóki jej nie poprawimy.

5. **„% rozpoznanych scen”** (`Slide04SoundCities.tsx:48-49`): było zawsze 100, teraz to prawda (u Ciebie 25,5%, u obcych często blisko 0).
   `sound_cities` może być puste albo mieć jedno miasto, a nagłówek ma wpisane „2026” (`:33, :37`).
   **Propozycja:** ukryć procent poniżej 40%, przy 0–1 mieście pokazać wariant „Twoja mapa jeszcze się rysuje”.
6. **Wiek muzyczny = 0, gdy nieznany** (`Slide05Eras.tsx:33-34`, `Slide12MasterSummary.tsx:101-102`): karta pokazałaby „0 lat”. **Propozycja:** ukryć kafelek przy 0.
7. **Podstawa wieku muzycznego** (`Slide05Eras.tsx:52-53`): bez okładek z iTunes jest tekst „Brak danych o latach wydania”, a zapasowy tekst ma wpisane „2025-26”.
8. **Breakout artist** (`Slide05Eras.tsx:68,124`): teraz prawdziwy (≥60% odsłuchów w danej porze roku) albo brak. Wcześniej był kopią artysty #1. Karta musi obsłużyć brak.
9. **Udział dni w roku** (`Slide01Intro.tsx:80`): liczony do dnia ostatniego odsłuchu w eksporcie, a podpis mówi „do 4 grudnia”. **Propozycja:** brać datę z danych.
10. **Flagi** (`Slide10Personality.tsx:91,100`): nowe, neutralne płciowo brzmienie. Zielona flaga nie twierdzi już, że nie było przewinięć, gdy były.
11. **Quiz** (`Slide06TopArtistHero.tsx:59`): kolejność odpowiedzi jest tasowana (stała dla danej osoby). Wcześniej zwycięzca zawsze był w środku.
12. **Gatunek artysty** (`Slide06:146`, `Slide07:90`, `Slide11:64`): artyści spoza słownika mają pusty gatunek, dopóki iTunes go nie uzupełni. „Personal Mix” zniknął. **Propozycja:** przy pustym gatunku nie rysować etykiety.
13. **Mikrogatunki = 0** (`Slide03Microgenres.tsx:35`, `Slide12:228`): u obcych bez okładek może wyjść 0. **Propozycja:** wariant karty 3 dla małej liczby gatunków.
14. **Rok w trybie „na ostro”** (`Slide11:19`, `Slide04:19`): trzeba przekazać `data.meta.year` do `getDiscoveriesRoast` i `getCitiesRoast`, inaczej wychodzi „NOWI W TYM ROKU”. Weterani: „CO NAJMNIEJ 3 LATA”.
15. **Teksty „na ostro”**: zmieniony wstęp na karcie 1, `Slide08:35` „Pięć numerów, które zajechały głośnik”, role na `Slide07:58`.
16. **Rok wpisany na sztywno** na kartach: `Slide01:30-35,125`, `Slide06:110,215`, `Slide07:49`, `Slide11:29,47,88,109`, `Slide12:69-73,111`, `Slide02:141`.
17. **Nazwy archetypów** („Koneser”, „Pustelnik”, „Kierownik”…) są rodzaju męskiego. Do decyzji: nazwy neutralne (np. „Kolekcja jednej randki”) albo zostawiamy.

## Moja rekomendacja
Punkty 1–3, 5–9, 12–14 i 16 to poprawki poprawności, bez zmiany wyglądu: proponuję je zaakceptować hurtem.
Punkt 4 (marka na karcie) zależy od wyboru nazwy. Punkt 17 to decyzja o tonie.
