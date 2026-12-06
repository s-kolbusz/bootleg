# Jak wygląda historia w Takeoucie (pomiar na eksporcie z 6.12.2026)

Plik: `Takeout/YouTube i YouTube Music/historia/historia oglądania.html` (76 MB). Obok jest `historia_wyszukiwania.html`, której nie potrzebujemy. Eksport zawierał tylko historię, tak jak każe instrukcja w aplikacji.

## Jeden wpis = jedno rozpoczęcie odtwarzania

Każdy wpis to „Obejrzano” i zawiera tylko:
- produkt: `YouTube Music` albo `YouTube`;
- ID filmu i tytuł;
- nazwę i ID kanału;
- datę z dokładnością do sekundy.

**Wpisy nie zawierają:**
- czasu trwania utworu;
- informacji, czy utwór został dosłuchany albo przewinięty;
- urządzenia;
- albumu;
- gości (feat.).

To trzeba wywnioskować albo dociągnąć z zewnątrz.

## Liczby

| | YouTube Music | YouTube |
|---|---|---|
| Wpisy | 52 798 | 21 682 |
| Lata | 2022–2026 (2026: 16 479) | 2020–2026 (2026: 5 948) |

- **91,4% wpisów YT Music** ma kanał „Wykonawca - Topic”, czyli oficjalne audio. Wykonawca i tytuł są tu czyste, ale to tylko główny wykonawca, bez gości.
- **8,6% wpisów YT Music** pochodzi z kanałów artystów, wytwórni i uploaderów, np. Taco Hemingway, SBM, AsfaltRecords, SwagyTracks, KITSCHKRIEG, „Fred again . .”. Tu wykonawcę trzeba wyciągnąć z tytułu albo z nazwy kanału.
- **862 wpisy to usunięte filmy**: tytuł jest adresem URL i brak kanału. Nie da się ich przypisać bez zewnętrznego źródła.
- Reklamy: 5 wpisów. Wpisy bez linku do filmu: 27.
- **Zwykły YouTube też zawiera muzykę:**
  - 1 476 wpisów na kanałach „- Topic”;
  - 2 079 wpisów z filmami, które były też grane w YT Music.

## Odstępy między kolejnymi odtworzeniami (YT Music, 2026)

| Odstęp | Liczba | Co znaczy |
|---|---|---|
| < 60 s | 1 565 | przewinięcie albo szybka zmiana |
| 1–2 min | 1 094 | krótki utwór albo przerwane słuchanie |
| 2–5 min | 12 343 | typowa długość utworu, czyli wysłuchane |
| 5–30 min | 892 | długi utwór albo przerwa |
| > 30 min | 584 | koniec sesji |

Z odstępów da się więc wiarygodnie wyznaczyć przewinięcia, sesje i przybliżone minuty. Dokładne minuty dałby czas trwania z Deezera.

## Do sprawdzenia

- **Strefa czasowa.** Wszystkie wpisy są oznaczone „CET”, także latem.
  - Rozkład godzin latem wygląda wiarygodnie: szczyt 15–18, minimum o 4.
  - **Rozstrzygnięte:** to stałe UTC+1, a latem godziny są o godzinę za wcześnie. Dowód: daty playlist w UTC (decyzje, „Ustalone pomiarem”) oraz eksport JSON (niżej).
- **Plik biblioteki** (`music library songs.csv`):
  - nie ma go w eksporcie zrobionym według obecnej instrukcji;
  - obejmuje tylko zapisane utwory, nie wszystkie odtworzenia;
  - nie ma w nim dat. Według decyzji 3, 11 i 23 służy jako źródło albumu i sygnał „w bibliotece”, jest opcjonalny.

## Eksport JSON (6.12.2026, 02:34) a HTML (6.12.2026, 00:32)

- **Te same wpisy, co do sztuki.** Oba eksporty mają 74 480 wpisów, a po przeliczeniu czasu HTML na UTC każda para (ID filmu, sekunda) się zgadza. Różnic jest 0.
- **Strefa w HTML potwierdzona na całości.** Czas w HTML to UTC+1 dla wszystkich 74 480 wpisów, w tym 19 658 letnich.
- **Budowa wpisu JSON:**
  - `header`: „YouTube Music” albo „YouTube”;
  - `title`: „Obejrzano: …”;
  - `titleUrl`;
  - `subtitles[{name, url}]`: kanał;
  - `time`: UTC z milisekundami;
  - `products`, `activityControls`;
  - reklamy mają `details: [{"name": "Z Reklam Google"}]`.
- **Wniosek: JSON nie daje dokładniejszych danych.** Ma te same wpisy co HTML. Jego jedyna przewaga to jawne UTC, co ma znaczenie przy eksportach w innych językach i strefach, gdzie skrót strefy w HTML może być niejednoznaczny.
- **Różnica 2,2% między eksportem z 4.12 a 6.12 nie jest losowa przy każdym eksporcie.** Dwa eksporty zrobione w odstępie dwóch godzin są identyczne. Historia zmienia się więc po stronie Google w ciągu dni, a przyczyna jest nieznana.
- W tym eksporcie są też playlisty i biblioteka. Playlisty „Polubione” znowu nie ma.
