# Spec: aplikacja wokół kart (landing, konfiguracja, odtwarzacz)

Decyzje właściciela (5.12.2026):
- Narzędzie publiczne: każdy wgrywa swój Takeout.
- Karty (`src/cards/*`) zostają w obecnym stylu. Każda zmiana na karcie, nawet tekstu albo liczby, którą karta pokazuje, wymaga akceptacji. Zmiany kart zbieram osobno w `docs/do-akceptacji-karty.md`.
- Ton: zabawne, kreatywne nawiązanie do tego, że tegoroczny recap YouTube to żart w porównaniu ze Spotify Wrapped.
- Nazwa: propozycje do wyboru. Wariant awaryjny: otwarcie nazywamy YouTube i Spotify.

## Zasada przewodnia
**Karty są produktem, aplikacja jest sceną.** Powłoka jest cicha, neutralna i nie konkuruje z kartą.
Kolor daje karta (ambient z jej palety), a nie przyciski i plakietki. Każdy ekran ma jedno główne działanie.
Fonty zostają te same co na kartach (Outfit + Plus Jakarta), żeby scena i karty były jednym produktem.
Slop usuwamy strukturą, hierarchią i tekstem, a nie zmianą krojów.

## Diagnoza obecnej konfiguracji (ze zrzutów)
1. Prawdziwa ścieżka użytkownika jest **asynchroniczna**: idzie do Takeout, czeka minuty albo godziny na maila, wraca. Kreator wciska instrukcję i upload w jeden gęsty ekran i nie zakłada powrotu.
2. Użytkownik, który **ma już plik**, i tak dostaje 4-zakładkową instrukcję. Na telefonie pole uploadu jest dopiero pod nią.
3. Krok 2 „Dopasuj wygląd” pokazuje **fałszywy podgląd** (53 243 z demo), a nie dane użytkownika. Personalizacja idzie przed liczeniem, więc nie da się jej sprawdzić na sobie.
4. Imię „pod Blend” jest zbierane, ale nie pojawia się nigdzie poza porównaniem.
5. Przełącznik „muzyka ze zwykłego YouTube” trzeba ustawić przed parsowaniem, bez wiedzy, co zmienia.
6. Postęp to obracająca się ikona z komunikatami, które się nie odświeżają (główny wątek jest zablokowany).
7. „100% lokalnie”, a okładki idą przez iTunes. Brak zgody i brak informacji.
8. 6 równorzędnych zakładek, kolorów i plakietek (TYLKO TO!, DOMYŚLNY, 1/4, KROK 1 Z 3) naraz.

## Nowy przepływ
```
Landing ──► [Mam plik] ──────────────────────────► Wgraj ─► Liczenie ─► Odsłona ─► Odtwarzacz
        └─► [Nie mam pliku] ─► Instrukcja Takeout ─┘                      (personalizacja w odtwarzaczu)
        └─► [Zobacz przykład] ─────────────────────────────────────────────────────► Odtwarzacz (demo)
```

### 1. Landing
- Jeden ekran, jedna obietnica, ironiczny haczyk wobec oficjalnego recapu (warianty tekstu w osobnej sekcji do akceptacji).
- Po prawej (desktop) albo pod nagłówkiem (telefon) **żywa karta demo**: prawdziwy `StoryCanvas` w skali, sam przewija 3 karty. Zamiast atrapy z wpisanymi liczbami.
- CTA główne: „Zrób swoje podsumowanie”. Drugie: „Zobacz przykład”.
- Prawda o prywatności jedną linijką pod CTA: „Historia nie opuszcza Twojej przeglądarki.” Link „Jak to działa” otwiera szczegóły: co liczymy, co jest szacunkiem, okładki z iTunes jako opcja.
- Usuwamy eyebrow z kropką, boksy 01/02/03, czerwone świecenie i przechylone telefony.
- Stopka: autor, linki, „Projekt niezależny, niezwiązany z Google ani YouTube”.

### 2. Rozwidlenie „Masz już plik z Takeout?”
Pierwszy ekran konfiguracji to **pole wgrywania** (na telefonie przycisk „Wybierz plik”), a pod nim jedna linijka:
„Nie masz jeszcze pliku? Pokażę Ci, jak go zdobyć w 2 minuty →”.
Kto ma plik, wgrywa go od razu. Kto nie ma, przechodzi do instrukcji.

### 3. Instrukcja Takeout (dla tych bez pliku)
- **Lista kontrolna**, nie zakładki: 3 kroki pionowo, każdy z ilustracją (zostaje `TakeoutGuideMockup`) i jednym zdaniem.
  1. Otwórz Takeout z gotowym filtrem (przycisk otwiera link w nowej karcie).
  2. W „Wszystkie dane YouTube” zostaw tylko **historię**.
  3. Utwórz eksport. Mail przychodzi zwykle po kilku minutach.
- Na końcu jasne „co teraz”: „Gdy przyjdzie mail, pobierz ZIP i wróć tutaj. Nie rozpakowuj go.”
  Plus „Zapamiętaj, że czekam” (localStorage): po powrocie od razu pole wgrywania z tekstem „Witaj z powrotem, wrzuć ZIP”.
- Na telefonie: wskazówka, gdzie iOS i Android chowają pobrany plik.

### 4. Wgrywanie i liczenie
- Przyjmuje .zip (też wieloczęściowy: można wskazać kilka plików), .html i .json.
- Walidacja od razu: zły plik → konkretny komunikat po ludzku („To ZIP bez historii YouTube. Zaznaczyłeś »historia« w kroku 2?”) z linkiem do właściwego kroku instrukcji.
- Liczenie w Web Workerze z **prawdziwym postępem** w etapach: Rozpakowuję → Czytam historię (N zdarzeń) → Liczę rok → Gotowe. Pasek z procentem, przycisk Anuluj.
- Okładki: przełącznik „Dociągnij okładki i lata wydania z iTunes” z uczciwym opisem, co wychodzi z urządzenia (tylko nazwy top 10 utworów i 15 artystów). Domyślnie włączony, ale widoczny przed startem.
- Przełącznik „muzyka ze zwykłego YouTube” przenosimy **po** liczeniu, do personalizacji (przeliczenie z pamięci, bez ponownego czytania ZIP-a), z liczbą: „+1382 klipy i sety”.

### 5. Odsłona
Krótki moment po liczeniu (ok. 1,5 s, pomijalny): jedna duża liczba **ich** minut odlicza się do wartości, pod nią „Twój rok jest gotowy”, potem płynne wejście w pierwszą kartę.
Z reduced-motion: bez odliczania.

### 6. Odtwarzacz
- **Telefon:** karta na pełny ekran jak story na IG. Tap lewo/prawo, przytrzymanie = pauza, swipe. U dołu jeden pasek: `Udostępnij` (główny) · `Dostosuj` · `•••`.
- **Desktop:** karta na środku. Po prawej cienka kolumna z miniaturami 12 kart zamiast listy tytułów. Pod kartą ten sam pasek akcji.
- Nagłówek: znak + nazwa i nic więcej. Język, ton, pełne statystyki, porównanie, nowy plik idą do `•••` albo `Dostosuj`.
- **Dostosuj** (arkusz od dołu na telefonie, panel na desktopie) z podglądem na żywo na prawdziwej karcie:
  imię (jeśli puste, nie pokazujemy), ton (Na ostro / Łagodnie), paleta, „muzyka ze zwykłego YouTube”.
- **Udostępnij:** aktualna karta (natywne udostępnianie albo PNG). „Wybierz karty” trafia do środka arkusza. Format 9:16 / 4:5 jako przełącznik w arkuszu, nie w nagłówku.
- Główny przycisk ma zawsze to samo wypełnienie, niezależnie od palety karty (naprawa ghost-buttona).
- Stany: pusty (za mało danych w roku), błąd (ErrorBoundary z „Spróbuj inny plik”), ładowanie.

## Ruch
- Przejścia między ekranami: View Transitions API, gdzie jest, z fallbackiem na motion. Wspólny element: karta demo z landingu rośnie do odtwarzacza.
- Arkusze: sprężyna bez odbicia, 260 ms, krzywa `cubic-bezier(0.32,0.72,0,1)`.
- Żadnych dekoracyjnych animacji w pętli (obracający się dysk znika).
- `prefers-reduced-motion` wszędzie.

## Technika
- Parser i JSZip/fflate w Workerze, ładowane dynamicznie. Dialogi i eksport przez `lazy()`. Cel: pierwszy JS < 250 KB gzip.
- i18n: teksty powłoki w jednym słowniku zamiast `lang === "pl" ? … : …`. Karty bez zmian (zamrożone).
- ErrorBoundary wokół odtwarzacza.
- Porównanie: kod w `#fragment`, nie w `?query`.
- Fonty: tylko podzbiory latin + latin-ext, tylko woff2.

## Kolejność wykonania
1. Fundament parsera (worker, odczyt ZIP-a strumieniowo, rok z danych, bez list właściciela, uczciwe flagi) z zachowaniem kontraktu `WrappedDataset`.
2. Powłoka i i18n, nowy odtwarzacz z paskiem akcji i arkuszami.
3. Konfiguracja: wgrywanie, instrukcja, liczenie, odsłona.
4. Landing z żywą kartą i nowym tekstem.
5. Ruch, bundle, stany brzegowe.
6. Przegląd świeżym agentem, zrzuty, pokaz właścicielowi.

## Poprawki po recenzji UX (wiążące, mają pierwszeństwo przed sekcjami wyżej)
1. **Przejście między urządzeniami.** Koniec instrukcji: „Skopiuj link” / „Wyślij sobie link” (Web Share z `/#wracam`). `#wracam` otwiera od razu wgrywanie z „Witaj z powrotem”. Na ekranie wgrywania linijka: „ZIP przyszedł na telefon? Możesz go wgrać stąd, liczymy go na tym urządzeniu.”
2. **Powrót z przymrużeniem oka:** zapisany znacznik czasu startu eksportu. Po powrocie: „Przesyłka dotarła. Minęło 14 min. Spotify robi to w 0.” (bez form zależnych od płci).
3. **iOS:** `accept` szeroki, typ pliku rozpoznawany po zawartości. Konkretna wskazówka: „Mail → przytrzymaj załącznik → Zachowaj w Plikach → wróć i wybierz plik”.
4. **Za duży plik / za mało pamięci:** osobny stan „Na tym telefonie się nie zmieści, spróbuj na komputerze” z linkiem do przeniesienia.
5. **Niepełny eksport:** po liczeniu, gdy dane pokrywają < 10 miesięcy roku albo brak historii, pokazujemy wyraźne ostrzeżenie z podpowiedzią (część -002.zip, zły format).
6. **Trwałość:** ostatni wynik (dataset + ustawienia) w IndexedDB. Odświeżenie strony wraca do odtwarzacza. W `•••` jest „Usuń moje dane z tej przeglądarki”.
7. **Język:** PL/EN widoczny na landingu i w konfiguracji. W odtwarzaczu na górze arkusza Dostosuj. Kolejność w Dostosuj: Ton, Imię (z opisem, gdzie się pojawia), Paleta, Muzyka ze zwykłego YouTube, Język.
8. **Pasek nawigacji kart na desktopie:** pionowy stos numerów 01–12 z tytułem aktualnej karty i tooltipem, a nie żywe miniatury.
9. **Gesty na telefonie:** strefy tap 30/70, `overscroll-behavior: none`, `touch-action` na karcie, `-webkit-touch-callout: none`, pasek akcji nad `safe-area-inset-bottom`.
10. **Udostępnianie:** PNG renderowany zawczasu przy wejściu na kartę (cache), żeby `navigator.share` szło w tym samym kliknięciu. Bez obsługi plików: „Zapisz obraz” + podpowiedź. Etykieta „Udostępnij kartę 6”. Na desktopie „Pobierz wszystkie (ZIP)”.
11. **iTunes:** obietnica brzmi uczciwie: „Historia zostaje w Twojej przeglądarce. Okładki dociągamy z iTunes po samych tytułach top utworów, możesz to wyłączyć.” Przełącznik jest widoczny przed startem liczenia.
12. **Demo** ma w odtwarzaczu plakietkę „Dane przykładowe”.
13. **Dostępność:** prawdziwe przyciski Poprzednia/Następna, strzałki, Spacja, przełącznik autoodtwarzania (WCAG 2.2.2), `role=progressbar` + `aria-live` tylko na zmianę etapu, arkusze z focus trap / Escape / `inert`, odliczanie z `aria-label` końcowej liczby, kontrast tekstów pomocniczych ≥ 4.5:1.
14. **Anuluj** kończy Workera. „Spróbuj inny plik” zachowuje język i ton.
