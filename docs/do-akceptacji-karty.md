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
