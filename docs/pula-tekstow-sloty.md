# Pula tekstów: katalog slotów

Wejście dla osób (i modeli) piszących pulę tekstów ze spec etapu 3, rozdział 10. Dla każdej z 20 kart środkowych: sloty, fakty do `when`, wstawki do `text`, obecny tekst zapasowy (PL i EN, oba tony) i limit długości.

Źródło prawdy to kod: `CARD_COPY` i `CARD_FACTS` w `src/lib/cards/copyPool.ts`. Test `src/lib/cards/copyPool.test.ts` pilnuje, żeby ten dokument wymieniał każdy slot i każdy fakt z kodu. Karty `intro` i `summary` nie biorą tekstów z puli.

## 1. Format wariantu

Pliki: `src/i18n/pool.pl.ts` i `src/i18n/pool.en.ts`. Każdy eksportuje tablicę wariantów:

```ts
{ card: "top-guest", slot: "headline", tone: "both", when: { plays: { min: 50 }, guestOnly: true }, weight: 2,
  text: "{guest}: {plays} {plays|raz|razy|razy} w cudzych utworach" }
```

| Pole | Znaczenie |
|---|---|
| `card` | identyfikator karty (nagłówki rozdziału 4) |
| `slot` | slot tej karty |
| `tone` | `"classic"`, `"roast"` albo `"both"` |
| `when` | warunki na faktach karty; muszą być spełnione wszystkie; `{}` pasuje zawsze |
| `weight` | dopasowanie; wygrywa najwyższa waga wśród pasujących |
| `text` | tekst ze wstawkami |

### `when`

| Zapis | Znaczenie | Dla faktów |
|---|---|---|
| `true` / `false` | fakt tak/nie ma dokładnie tę wartość | flaga |
| `12` | liczba równa | liczba, ułamek, rok |
| `{ min: 5 }`, `{ max: 9 }`, `{ min: 5, max: 9 }` | liczba w przedziale, końce wliczone | liczba, ułamek, rok |
| `"techno"` | słowo równe | słowo |
| `{ in: ["techno", "house"] }`, `{ in: [1, 2, 3] }` | jedna z listy | słowo, liczba, ułamek, rok |

Fakt, który u danego słuchacza nie ma wartości (w tabelach: „może nie mieć wartości”), nie spełnia żadnego warunku. Nazw i dat (rodzaj „tekst”) nie można użyć w `when`.

### Wstawki w `text`

| Zapis | Znaczenie |
|---|---|
| `{nazwa}` | wartość faktu: liczba, ułamek, rok albo tekst. Liczby są zapisane tak jak na kartach: `12 345` po polsku, `12,345` po angielsku, ułamki z jednym miejscem (`34,6` / `34.6`). Rok bez odstępów: `2026`. |
| `{nazwa\|a\|b\|c}` | tylko PL: forma słowa dla liczby `nazwa` przez `plPlural` (1 \| 2–4 \| 5 i więcej), np. `{plays} {plays\|odsłuch\|odsłuchy\|odsłuchów}` |
| `{nazwa\|a\|b}` | tylko EN: liczba pojedyncza \| mnoga przez `enPlural`, np. `{plays} {plays\|play\|plays}` |

Forma słowa nie wypisuje liczby: liczbę wstawia osobne `{nazwa}`. Formy słowa działają tylko z liczbą całkowitą: faktu rodzaju „ułamek” (godziny, część udziałów) nie da się odmienić, więc `{hours|godzina|godziny|godzin}` jest błędem puli. Po `{hours}` pisz skrót („godz.”, „h”).

Godziny nie mają wartości poniżej jednej godziny, bo karty piszą wtedy minuty („12 min”). Wariant z `{hours}` wtedy odpada; na ten przypadek pisz osobny wariant z `{minutes}` (albo `{minutesPerDay}`). Flag i słów nie można wstawiać do tekstu. Wariant, którego wstawka nie ma wartości u danego słuchacza, nie bierze udziału w wyborze.

### Wybór

Jedno przejście po kartach wyniku w kolejności opowieści:

1. warianty danej karty, slotu i tonu, których `when` pasuje i których tekst da się wypełnić;
2. najpierw najwyższa `weight`;
3. przy równej wadze kolejność ustala skrót danych słuchacza (rok, klucze 3 pierwszych wykonawców, liczba odsłuchów w roku) zmieszany z kartą, slotem i tekstem wariantu;
4. tekst użyty już w tym wyniku (po wypełnieniu wstawek, bez rozróżniania wielkości liter) jest pomijany i wchodzi następny;
5. gdy nic nie zostaje, karta pokazuje swój obecny tekst zapasowy.

### Sprawdzenie puli

`validatePool(pool, lang)` zwraca listę błędów; test wymaga pustej listy dla obu plików. Błędem jest: nieznana karta, slot, ton, fakt albo wstawka; warunek niepasujący do rodzaju faktu; zła liczba form słowa (PL: 3, EN: 2); formy słowa na fakcie rodzaju „ułamek”; pusty tekst; niedomknięta klamra; tekst dłuższy niż limit slotu.

### Limity długości

Limit to liczba znaków gotowego tekstu, po wypełnieniu wstawek. `validatePool` liczy tylko znaki poza wstawkami, więc na wstawkę trzeba zostawić miejsce samemu: nazwa wykonawcy albo tytuł to zwykle 10–25 znaków, a bywa 40 i więcej. Limity wynikają z układu (karta 1080 px, pole tekstu 936 px):

| Miejsce | Krój i wielkość | Limit |
|---|---|---|
| nagłówek nowych kart (`CardHeader`) | 60 px, najwyżej 3 wiersze, potem ucięcie | 64 |
| dopisek nowych kart (`CardHeader`) | 25 px, najwyżej 2 wiersze, potem ucięcie | 120 |
| nagłówek starych kart | 68 px, bez ucinania: dłuższy tekst zabiera miejsce reszcie karty | 40–56, przy karcie |
| pozostałe | przy karcie | przy karcie |

## 2. Fakty wspólne

Dostępne na każdej karcie.

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `year` | rok | podsumowywany rok |
| `yearPlays` | liczba | odsłuchy w roku (`overview.valid_plays`) |
| `topArtist` | tekst | wykonawca nr 1 roku; może nie mieć wartości |
| `topGenre` | słowo | główny gatunek wykonawcy nr 1, po angielsku, małymi literami (`primary_genre_en`); może nie mieć wartości |
| `nightSharePct` | ułamek | udział odsłuchów nocnych 23:00–05:00 w procentach |
| `firstYear` | flaga | historia obejmuje tylko jeden rok |

Wskaźnika zamiaru (spec rozdział 7) nie ma w zbiorze danych karty, więc nie ma takiego faktu.

## 3. Rodzaje faktów

| Rodzaj | W `when` | W `text` |
|---|---|---|
| liczba | tak (równość, przedział, lista) | tak, także formy słowa |
| ułamek | tak (jak liczba) | tak, bez form słowa; najwyżej jedno miejsce po przecinku |
| rok | tak (jak liczba) | tak, bez form słowa |
| flaga | tak (`true` / `false`) | nie |
| słowo | tak (równość, lista) | nie |
| tekst | nie | tak |

## 4. Karty

W tekstach zapasowych `{…}` oznacza wartość wstawianą dziś przez kartę; nazwy w klamrach odpowiadają faktom karty tam, gdzie taki fakt istnieje. Gdy ton `roast` nie jest wymieniony osobno, oba tony mają ten sam tekst.

### first-track

Sloty: `headline` (nagłówek, limit 64), `sub` (dopisek, limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `title` | tekst | tytuł pierwszego utworu roku |
| `artist` | tekst | jego wykonawca |
| `date` | tekst | dzień odtworzenia; po polsku dzień i miesiąc w dopełniaczu, małą literą („1 stycznia”), po angielsku „Jan 1” |
| `hour` | liczba | godzina odtworzenia, 0–23 |
| `laterPlays` | liczba | odtworzenia tego utworu później w roku |
| `replayed` | flaga | utwór zagrał później jeszcze raz (`laterPlays` > 0) |
| `months` | liczba | miesiące roku z odtworzeniem utworu |
| `artistRank` | liczba | miejsce wykonawcy w rankingu roku, od 1; nie ma wartości, gdy karta nie pokazuje kafelka z miejscem (wykonawca poza rankingiem) |
| `firstDayPlays` | liczba | odtworzenia w tym pierwszym dniu |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | `replayed` | `{year} zaczął się od utworu „{title}”` | `{year} started with {title}` |
| `headline` | classic | nie `replayed` | `Na początku {year}: {title}` | `Played once to open {year}: {title}` |
| `headline` | roast | `replayed` | `Postanowienie nr 1: {title}` | `Resolution no. 1: {title}` |
| `headline` | roast | nie `replayed` | `Raz i koniec: {title}` | `Played once, then ghosted: {title}` |
| `sub` | oba | `replayed` | `{artist}: pierwszy utwór roku, a potem jeszcze {laterPlays} raz/razy/razy.` | `{artist} got the first play of the year and {laterPlays} more after it.` |
| `sub` | oba | nie `replayed` | `{artist}: pierwszy utwór roku i ani jednego odtworzenia więcej.` | `{artist} got the first play of the year and not one after it.` |

### minutes

Slot: `sub` (zdanie pod wielką liczbą minut i napisem „MINUT W SŁUCHAWKACH”, 25 px, limit 120). Karta nie ma nagłówka tekstowego: jej nagłówkiem jest liczba.

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `minutes` | liczba | minuty słuchania w roku |
| `hours` | liczba | to samo w godzinach, zaokrąglone |
| `nonstopDays` | liczba | to samo w dobach, zaokrąglone |
| `hoursPerDay` | ułamek | średnio godzin w dniu ze słuchaniem; nie ma wartości poniżej jednej godziny (karta pisze wtedy minuty) |
| `minutesPerDay` | liczba | to samo w minutach, zawsze ma wartość |
| `activeDays` | liczba | dni ze słuchaniem |
| `ytmMinutes` | liczba | minuty w YouTube Music |
| `ytMinutes` | liczba | minuty setów i klipów w zwykłym YouTube (0, gdy brak) |
| `peakMonth` | tekst | nazwa miesiąca z największą liczbą odsłuchów, w mianowniku: po polsku małą literą („marzec”), po angielsku wielką („March”). Polskiej nazwy nie da się odmienić, więc pasuje tylko tam, gdzie mianownik jest poprawny („Rekord: marzec”, nie „w marzec”); może nie mieć wartości |
| `peakMonthNo` | liczba | numer tego miesiąca, 1–12; może nie mieć wartości |

Tekst zapasowy (oba tony ten sam), złożony z dwóch części:

| Część | Warunek | PL | EN |
|---|---|---|---|
| 1 | `ytMinutes` > 0 | `{ytmMinutes} min w YouTube Music + {ytMinutes} min setów i klipów na YouTube.` | `{ytmMinutes} min on YouTube Music + {ytMinutes} min of YouTube sets & clips.` |
| 1 | `ytMinutes` = 0 | `{ytmMinutes} min w YouTube Music.` | `{ytmMinutes} min on YouTube Music.` |
| 2 | co najmniej jedna doba | ` Łącznie {nonstopDays} doba/doby/dób bez wyjmowania słuchawek.` | ` That is {doby z jednym miejscem po przecinku} nonstop day/days.` |
| 2 | mniej niż doba | ` Łącznie {hours} godzina/godziny/godzin muzyki.` | ` That is {hours} hour/hours of sound in total.` |

Uwaga: to zdanie niesie podział na YouTube Music i zwykły YouTube (zasada zachowania informacji, spec rozdział 9). Wariant z puli zastępuje je w całości.

### microgenres

Slot: `sub` (zdanie pod liczbą mikrogatunków, 25 px, limit 110). Napis przy liczbie („mikrogatunków”) to jednostka i zostaje.

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `scenes` | liczba | rozpoznane mikrogatunki (0 = żaden) |
| `artists` | liczba | różni wykonawcy w roku |
| `ghostingPct` | liczba | procent wykonawców odtworzonych tylko raz |
| `scene` | tekst | nazwa największego mikrogatunku w języku karty; może nie mieć wartości |
| `sceneId` | słowo | jego identyfikator; może nie mieć wartości |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | zawsze | `Mikrogatunki rozpoznane. Algorytm wciąż składa Twoje brzmienia w całość.` | `The algorithm still has no clue what your actual genre is.` |
| roast | `ghostingPct` = 0 | `Każdy wykonawca dostał drugą szansę. Algorytm może odwołać terapię.` | `Not one artist left after a single play. Everybody got a second listen.` |
| roast | `ghostingPct` 1–14 | `Tylko {ghostingPct}% wykonawców na jeden raz. Algorytm może odwołać terapię.` | `Only {ghostingPct}% one-play artists. You know what you like and you are not taking questions.` |
| roast | `ghostingPct` od 15 | `{ghostingPct}% wykonawców na jeden raz. Twój algorytm potrzebuje terapii.` | `{ghostingPct}% one-play artists. Even your algorithm gave up predicting you.` |

### cities

Slot: `headline` (nagłówek 68 px, limit 56).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `cities` | liczba | miasta pokazane na karcie, 0–3 |
| `city` | tekst | pierwsze miasto w języku karty; może nie mieć wartości |
| `city2` | tekst | drugie miasto; może nie mieć wartości |
| `cityId` | słowo | identyfikator pierwszego miasta; może nie mieć wartości |
| `mappedPct` | ułamek | procent odsłuchów przypisanych do miasta |
| `quietNights` | flaga | w nocy prawie cisza (udział poniżej 5% albo mniej niż 10 odsłuchów) |
| `nightPlays` | liczba | odsłuchy 23:00–05:00 |
| `peakHour` | liczba | godzina szczytu, 0–23 |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | `cities` od 2 | `{city} w roli głównej, {city2} gościnnie` | `Mostly {city}, with detours to {city2}` |
| classic | `cities` = 1 | `Mapa brzmień ma faworyta: {city}` | `All roads lead to {city}` |
| classic | `cities` = 0 | `Mapa brzmień: pinezki w drodze.` | `Your sound map is still being drawn` |
| roast | `cities` od 2 | `{city} w roli głównej, {city2} gościnnie` | `Passport stamped in {city}, weekend trips to {city2}` |
| roast | `cities` = 1 | `Mapa brzmień wskazuje: {city}` | `All roads lead to {city}` |
| roast | `cities` = 0 | `Mapa brzmień {year}: kierunek nieznany` | `Your {year} sound escapes` |

### eras

Slot: `headline` (nagłówek 68 px, limit 40).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `seasons` | liczba | sezony roku ze słuchaniem, 1–3 |
| `listeningAge` | liczba | „wiek słuchania” w latach; może nie mieć wartości |
| `freshPct` | liczba | procent utworów wydanych w tym i poprzednim roku |
| `throwbackArtist` | tekst | wykonawca najstarszego utworu; może nie mieć wartości |
| `throwbackYear` | rok | rok wydania tego utworu; może nie mieć wartości |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | `seasons` od 3 | `Trzy sezony, jedna obsesja` | `Three eras, zero chill` |
| classic | `seasons` = 2 | `Dwie fazy, ta sama obsesja` | `Two eras, zero chill` |
| classic | `seasons` do 1 | `Jedna faza, zero negocjacji` | `One era, zero chill` |
| roast | `seasons` od 3 | `Trzy fazy jednej obsesji` | `Three phases of one obsession` |
| roast | `seasons` = 2 | `Dwie fazy jednej obsesji` | `Two phases of one obsession` |
| roast | `seasons` do 1 | `Jedna faza, zero negocjacji` | `One season, one obsession` |

### long-forms

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `count` | liczba | długie słuchania w roku (ponad 20 minut) |
| `distinct` | liczba | różne sety i koncerty |
| `minutes` | liczba | minuty słuchania długich form, zawsze ma wartość |
| `hours` | ułamek | to samo w godzinach; nie ma wartości poniżej 60 minut (karta pisze wtedy minuty) |
| `avgMinutes` | liczba | średnio minut na jedno słuchanie |
| `title` | tekst | tytuł najdłużej słuchanego seta |
| `channel` | tekst | kanał z największą liczbą długich form; może nie mieć wartości |

Tekst zapasowy:

| Slot | Ton | PL | EN |
|---|---|---|---|
| `headline` | classic | `Jeden utwór to było za mało` | `When one song wasn't enough` |
| `headline` | roast | `Set do końca. I jeszcze raz.` | `You sat through the whole set. Again.` |
| `sub` | oba | `W tym roku odbyło się {count} długie słuchanie/długie słuchania/długich słuchań — każde trwało ponad 20 minut.` | `{count} time/times this year you pressed play on something over 20 minutes long.` |

### top-artist

Slot: `sub` (zdanie pod nazwą wykonawcy na zdjęciu, 23 px, biały tekst, szerokość 820 px, limit 130). Nagłówkiem karty jest nazwa wykonawcy. Ekran quizu (przed wyborem) ma własne stałe teksty i nie bierze ich z puli.

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | wykonawca nr 1 |
| `plays` | liczba | jego odsłuchy w roku |
| `activeDays` | liczba | dni z jego odsłuchem |
| `hours` | ułamek | godziny z nim; nie ma wartości poniżej jednej godziny (karta pisze wtedy minuty) |
| `minutes` | liczba | minuty z nim (ta sama liczba co na kafelku „minut”), zawsze ma wartość |
| `sharePct` | ułamek | jego udział we wszystkich odsłuchach roku, w procentach. `{sharePct}` jest zapisane tak jak na plakietce karty: po polsku „16,9” albo „17”, po angielsku zawsze z jednym miejscem („16.9”, „17.0”) |
| `returning` | flaga | słuchany już przed tym rokiem |
| `genre` | tekst | jego główny gatunek w języku karty; może nie mieć wartości |
| `track` | tekst | jego najczęściej grany utwór; może nie mieć wartości |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | zawsze | `{plays} odsłuch/odsłuchy/odsłuchów w {activeDays} dzień/dni/dni roku ({hours} godz.). Abonament bez okresu próbnego.` | `{plays} play/plays across {activeDays} active day/days ({hours} hours logged - basically a committed relationship).` |
| roast | `sharePct` poniżej 8 | `{plays} odsłuch/odsłuchy/odsłuchów w {activeDays} dzień/dni/dni ({hours} godz.). Nawet lider nie gra solo.` | `{plays} plays across {activeDays} days ({hours}h). On top, but the rest of the queue put up a fight.` |
| roast | `sharePct` od 8 | `{plays} odsłuch/odsłuchy/odsłuchów w {activeDays} dzień/dni/dni ({hours} godz.). Reszta kolejki dostała miejsca stojące.` | `{plays} play/plays across {activeDays} day/days ({hours}h). Everybody else in your queue was just filler.` |

Czas poniżej godziny karta zapisuje w minutach („12 min”); `{hours}` nie ma wtedy wartości.

### top-artists

Slot: `headline` (nagłówek 68 px, limit 48).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `count` | liczba | wykonawcy na liście, 1–5 |
| `artist` | tekst | pierwszy na liście |
| `artist2` | tekst | drugi na liście; może nie mieć wartości |
| `artists` | liczba | wszyscy różni wykonawcy w roku |
| `top10SharePct` | ułamek | udział pierwszej dziesiątki w odsłuchach, w procentach |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | zawsze | `Oni rządzili w {year}` | `Your {year} Heavyweights` |
| roast | `count` = 5 | `Piątka z zakazem opuszczania kolejki` | `Five names locked in your queue` |
| roast | `count` poniżej 5 | `{count} wykonawca/wykonawców/wykonawców z kluczem do kolejki` | `{count} name/names locked in your queue` |

### top-guest

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `guest` | tekst | gość roku |
| `plays` | liczba | odtworzenia utworów, w których jest gościem |
| `tracks` | liczba | różne utwory, w których gości |
| `hosts` | liczba | wykonawcy, u których gościł |
| `host` | tekst | wykonawca, u którego gościł najczęściej; może nie mieć wartości |
| `ownPlays` | liczba | jego odtworzenia jako głównego wykonawcy |
| `guestOnly` | flaga | nie ma własnych odtworzeń (`ownPlays` = 0) |
| `guestSharePct` | ułamek | procent odtworzeń roku z jakimkolwiek gościem |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | zawsze | `Gość roku: {guest}` | `Guest of the year: {guest}` |
| `headline` | roast | zawsze | `{guest}: zawsze wpadnie, nigdy nie gospodarzy` | `Never hosts, always shows up: {guest}` |
| `sub` | oba | nie `guestOnly` | `Bez własnych utworów: {guest} tylko w roli gościa.` | `Not counting their own tracks: these are only the ones where {guest} is the guest.` |
| `sub` | oba | `guestOnly` | `Nie na pierwszym planie w {year}, a i tak pojawia się wszędzie.` | `Never the main artist in your {year}, and still all over it.` |

### top-tracks

Slot: `headline` (nagłówek 68 px, limit 48).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `count` | liczba | utwory na liście, 1–5 |
| `title` | tekst | utwór nr 1 |
| `artist` | tekst | jego wykonawca |
| `plays` | liczba | odsłuchy utworu nr 1 |
| `days` | liczba | dni z odsłuchem utworu nr 1 |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | `count` = 5 | `Piątka numerów, które robiły cały rok` | `Five tracks that showed zero mercy` |
| classic | `count` poniżej 5 | `{count} utwór/utwory/utworów bez prawa do pauzy` | `{count} track/tracks that showed zero mercy` |
| roast | `count` = 5 | `Rok miał te pięć refrenów` | `Five tracks you refused to let rest` |
| roast | `count` poniżej 5 | `{count} utwór/utwory/utworów bez prawa do pauzy` | `{count} track/tracks you refused to let rest` |

### year-long-track

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `title` | tekst | utwór obecny w największej liczbie miesięcy |
| `artist` | tekst | jego wykonawca |
| `months` | liczba | miesiące roku z jego odtworzeniem |
| `monthsInYear` | liczba | miesiące roku z jakimkolwiek słuchaniem |
| `missed` | liczba | miesiące bez niego (`monthsInYear` − `months`) |
| `plays` | liczba | jego odtworzenia w roku |
| `streak` | liczba | najwięcej miesięcy z rzędu |
| `sameAsCard08` | flaga | to także utwór nr 1 z karty `top-tracks`. Liczone z samych danych, tym samym warunkiem co tekst zapasowy karty, także gdy karty `top-tracks` nie ma w wyniku |
| `tied` | flaga | inny utwór ma tyle samo miesięcy (nie wolno pisać, że ten jest jedyny) |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | `sameAsCard08` | `Numer jeden też nie odpuszczał: {title}` | `Your #1 also stayed all year: {title}` |
| `headline` | classic | nie `sameAsCard08` | `Nie odpuszczał przez cały rok: {title}` | `It stayed all year: {title}` |
| `headline` | roast | `sameAsCard08` | `Twój numer jeden, a i tak nie wychodzi: {title}` | `Your #1, and it never went home: {title}` |
| `headline` | roast | nie `sameAsCard08` | `Nie chciał wyjść: {title}` | `Refused to leave: {title}` |
| `sub` | oba | `sameAsCard08` | `To Twój najczęściej grany utwór. Łącznie {plays} odtworzenie/odtworzenia/odtworzeń w roku.` | `You know it as your most played track: here is how its {plays} plays spread over the year.` |
| `sub` | oba | nie `sameAsCard08`, `tied` | `To nie Twój najczęściej grany utwór, ale wracał przez {months} z {monthsInYear} miesiąca/miesięcy/miesięcy.` | `Not your most played track, but it came back in {months} of your {monthsInYear} months.` |
| `sub` | oba | nie `sameAsCard08`, nie `tied` | `Nie numer jeden, ale żaden inny utwór nie wracał w tylu miesiącach.` | `Not your most played track, but no other came back in as many months.` |

### searched

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | najczęściej wyszukiwany wykonawca |
| `searches` | liczba | potwierdzone wyszukania tego wykonawcy |
| `count` | liczba | wszystkie potwierdzone wyszukania w roku |
| `artists` | liczba | różni wyszukiwani wykonawcy |
| `track` | tekst | utwór najczęściej włączany po wyszukaniu; może nie mieć wartości |

Tekst zapasowy:

| Slot | Ton | PL | EN |
|---|---|---|---|
| `headline` | classic | `Najczęściej w wyszukiwarce: {artist}` | `You went looking for {artist}` |
| `headline` | roast | `Wpisane z własnej woli: {artist}` | `Typed in on purpose: {artist}` |
| `sub` | oba | `Tu nic nie wpadło samo: każde wyszukanie skończyło się odtworzeniem w ciągu 10 minut.` | `Nothing here was served to you: each search ended in a play within ten minutes.` |

### obsessions

Sloty: `headline` (nagłówek 68 px, limit 48), `marathonSub` (trzeci slot: zdanie pod liczbą godzin najdłuższej sesji, 38 px, obok kolumny z liczbą utworów, limit 48).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `date` | tekst | dzień najdłuższej sesji, a bez sesji dzień rekordowy; po polsku w dopełniaczu, małą literą („14 marca”), po angielsku „Mar 14” |
| `hours` | ułamek | godziny tej sesji albo tego dnia; nie ma wartości poniżej jednej godziny (karta pisze wtedy minuty) |
| `minutes` | liczba | to samo w minutach, zawsze ma wartość |
| `tracks` | liczba | utwory w tej sesji albo tego dnia |
| `hasSession` | flaga | jest najdłuższa sesja (inaczej karta pokazuje rekordowy dzień) |
| `shortSession` | flaga | krócej niż 2 godziny: żart o „braku ciszy” nie pasuje |
| `streakDays` | liczba | najdłuższa seria dni ze słuchaniem |
| `marathonArtist` | tekst | wykonawca z największą liczbą odsłuchów jednego dnia; może nie mieć wartości |
| `marathonPlays` | liczba | te odsłuchy; może nie mieć wartości |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | `hasSession`, `shortSession` | `{date}: sesja bez przerwy` | `{date}: your longest stretch` |
| `headline` | classic | `hasSession`, nie `shortSession` | `{date}: dzień bez ciszy. Serio.` | `{date}: zero silence` |
| `headline` | classic | nie `hasSession` | `{date}: rekordowy dzień` | `{date}: peak 24 hours` |
| `headline` | roast | `shortSession` | `{date}: sesja bez przerwy` | `{date}: your longest stretch` |
| `headline` | roast | nie `shortSession` | `{date}: dzień bez ciszy (dosłownie)` | `{date}: allergic to silence` |
| `marathonSub` | classic | `shortSession` | `bez ani jednej przerwy` | `without a single break` |
| `marathonSub` | classic | nie `shortSession` | `Słuchawki właśnie składają wniosek o urlop.` | `nonstop until the battery begged` |
| `marathonSub` | roast | `shortSession` | `bez ani jednej przerwy` | `without a single break` |
| `marathonSub` | roast | nie `shortSession` | `Słuchawki prosiły o przerwę. Nie dostały jej.` | `nonstop listening until the battery quit` |

### loop-of-year

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `title` | tekst | utwór z największą liczbą powtórek w roku |
| `artist` | tekst | jego wykonawca |
| `extraPlays` | liczba | dodatkowe powtórki w roku |
| `loopDays` | liczba | dni z pętlą tego utworu |
| `bestDayExtra` | liczba | powtórki w najlepszym dniu |
| `longestRun` | liczba | najwięcej odtworzeń z rzędu; może nie mieć wartości |
| `sameAsCard09` | flaga | to także jednodniowa pętla z karty `obsessions`. Liczone z samych danych, tym samym warunkiem co tekst zapasowy karty, także gdy karty `obsessions` nie ma w wyniku |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | `sameAsCard09` | `Jeden dzień to za mało` | `Not just one day on repeat` |
| `headline` | classic | nie `sameAsCard09` | `Tego nie dało się wyłączyć` | `The one you couldn't skip` |
| `headline` | roast | `sameAsCard09` | `To nie był wybryk. To styl życia.` | `Not a one-off. A lifestyle.` |
| `headline` | roast | nie `sameAsCard09` | `Jeden utwór, zero hamulców` | `One song, zero self-control` |
| `sub` | oba | `sameAsCard09` | `Jednego dnia padł rekord — i jeszcze było mało.` | `Your one-day loop record, and it kept coming back.` |
| `sub` | oba | nie `sameAsCard09` | `Co najmniej 3 odtworzenia z rzędu. I tak w kółko.` | `Played 3+ times in a row, again and again.` |

### comebacks

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | wykonawca z listy powrotów, pierwszy |
| `returns` | liczba | jego powroty w roku (po co najmniej tygodniu przerwy) |
| `gapDays` | liczba | najdłuższa przerwa w dniach |
| `plays` | liczba | jego odtworzenia w roku |
| `date` | tekst | dzień powrotu po najdłuższej przerwie; po polsku w dopełniaczu, małą literą („3 maja”), po angielsku „May 3” |

Tekst zapasowy:

| Slot | Ton | PL | EN |
|---|---|---|---|
| `headline` | classic | `{artist} wciąż do Ciebie wraca` | `You kept coming back to {artist}` |
| `headline` | roast | `{artist}: niby koniec, a wciąż wraca na playlistę` | `{artist}: the ex you keep texting` |
| `sub` | oba | `Powrót liczy się po co najmniej tygodniu bez ani jednego odtworzenia.` | `A comeback counts after a week or more without a single play.` |

### personality

Sloty: `sub` (zdanie pod nazwą archetypu, 24 px, limit 110), `redFlag` (trzeci slot: tekst w czerwonym polu, 36 px, limit 120), `greenFlag` (czwarty slot: tekst w zielonym polu, 36 px, limit 120). Nagłówkiem karty jest nazwa archetypu z danych i ona zostaje.

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `code` | słowo | kod archetypu (ten z plakietki na karcie) |
| `archetype` | tekst | nazwa archetypu w języku karty |
| `topTrack` | tekst | utwór nr 1 roku; może nie mieć wartości |
| `artists` | liczba | różni wykonawcy w roku |
| `onePlayArtists` | liczba | wykonawcy odtworzeni tylko raz |
| `brutalSkips` | liczba | pominięcia przed 5. sekundą |
| `completionPct` | ułamek | procent utworów słuchanych ponad 30 s |
| `top10SharePct` | ułamek | udział pierwszej dziesiątki wykonawców, w procentach |
| `ghostingPct` | liczba | procent wykonawców odtworzonych tylko raz |

Tekst zapasowy, ton classic: wszystkie trzy sloty biorą gotowe zdania ze zbioru danych (`listening_personality.pl.tagline` / `.en.tagline`, `flags.red_flag_pl` / `_en`, `flags.green_flag_pl` / `_en`), układane dla archetypu w `src/lib/takeout/copy.ts`.

Tekst zapasowy, ton roast (`{N}` = liczba pierwszych miejsc, najwyżej 10):

| Slot | Warunek | PL | EN |
|---|---|---|---|
| `sub` | `brutalSkips` poniżej 10 | `Przy „{topArtist}” rzadko wciskasz „dalej”. Pełny kredyt zaufania.` | `You almost never skip. {topArtist} gets your full, undivided attention.` |
| `sub` | `brutalSkips` od 10 | `{brutalSkips} utwór pominięty/utwory pominięte/utworów pominiętych przed 5. sekundą, a potem powrót do „{topArtist}”. Kolejka lubi dramy.` | `You skipped {brutalSkips} tracks under 5 seconds just to run back to {topArtist}.` |
| `redFlag` | `onePlayArtists` od 5 i `brutalSkips` od 10 | `{onePlayArtists} wykonawca/wykonawców/wykonawców na jedną randkę; {brutalSkips} szybkie pominięcie/szybkie pominięcia/szybkich pominięć przed 5. sekundą. Casting bez dogrywek.` | `{onePlayArtists} artists ghosted after one play and {brutalSkips} tracks killed under 5 seconds. Brutal audience.` |
| `redFlag` | inaczej, garstka wykonawców | `Cały rok z {artists} wykonawcą/wykonawcami/wykonawcami. Lista gości zamknięta.` | `{artists} artist/artists all year. Your queue is a private club with no waiting list.` |
| `redFlag` | inaczej, słuchanie rozproszone | `{artists} wykonawców, a top 10 zgarnęło tylko {top10SharePct}%. Każdy dostaje swoją szansę, nikt nie dostaje pierścionka.` | `{artists} artists, and your top 10 shared just {top10SharePct}%. Commitment issues, but with great taste.` |
| `redFlag` | pozostałe przypadki | `Pierwsze {N} miejsc zgarnęło {top10SharePct}% odsłuchów. Nowi muszą wziąć numerek.` | `Your top {N} took {top10SharePct}% of your year. New artists need an appointment.` |
| `greenFlag` | zawsze | `{completionPct}% utworów gra u Ciebie ponad 30 s. „{topTrack}” ma stałą rezerwację.` | `{completionPct}% of tracks clear 30 seconds, and "{topTrack}" actually kept your attention.` |

„Garstka wykonawców” i „słuchanie rozproszone” to reguły `isTinyCircle` i `isScattered` z `src/lib/takeout/copy.ts`.

### rise

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | wykonawca z największym awansem |
| `plays` | liczba | jego odtworzenia w tym roku |
| `prevPlays` | liczba | jego odtworzenia rok wcześniej |
| `delta` | liczba | różnica odtworzeń, zawsze dodatnia |
| `prevYear` | rok | poprzedni rok |
| `rank` | liczba | jego miejsce w tym roku; może nie mieć wartości |
| `prevRank` | liczba | jego miejsce rok wcześniej; może nie mieć wartości |

Tekst zapasowy:

| Slot | Ton | PL | EN |
|---|---|---|---|
| `headline` | classic | `{artist}: z supportu na główną scenę` | `{artist} went from side act to headliner` |
| `headline` | roast | `{artist}: miało być na chwilę, a zostaje na dobre` | `{artist} moved in and never left` |
| `sub` | oba | `To nie nowe zauroczenie — {artist} ma u Ciebie staż jeszcze z {prevYear}.` | `Not a new crush: you already knew {artist} in {prevYear}.` |

### drop

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | wykonawca z największym spadkiem |
| `plays` | liczba | jego odtworzenia w tym roku |
| `prevPlays` | liczba | jego odtworzenia rok wcześniej |
| `delta` | liczba | różnica odtworzeń, zawsze dodatnia |
| `prevYear` | rok | poprzedni rok |
| `rank` | liczba | jego miejsce w tym roku; może nie mieć wartości |
| `prevRank` | liczba | jego miejsce rok wcześniej; może nie mieć wartości |
| `silent` | flaga | w tym roku ani jednego odtworzenia (`plays` = 0) |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | zawsze | `{artist}: coraz rzadziej na Twoich słuchawkach` | `You drifted away from {artist}` |
| `headline` | roast | zawsze | `{artist}: cisza po Twojej stronie` | `{artist} got left on read` |
| `sub` | oba | `silent` | `W {year} — absolutna cisza. Zero odtworzeń.` | `Not a single play of {artist} in {year}.` |
| `sub` | oba | nie `silent` | `{plays} odtworzenie/odtworzenia/odtworzeń w {year} — rok wcześniej było ich {prevPlays}.` | `{plays} play/plays in {year}, down from {prevPlays}.` |

### discoveries

Slot: `headline` (nagłówek 68 px, limit 48).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `breakthroughs` | liczba | nowi wykonawcy pokazani na karcie, 0–3 |
| `newArtist` | tekst | pierwszy z nich; może nie mieć wartości |
| `veterans` | liczba | weterani pokazani na karcie, 0–3 (0 = karta pokazuje stałych bywalców roku) |
| `veteran` | tekst | pierwszy weteran; może nie mieć wartości |
| `veteranYears` | liczba | najdłuższy staż weterana w latach, co najmniej 3; może nie mieć wartości |
| `historyYears` | liczba | lata w historii słuchacza |

Tekst zapasowy:

| Ton | Warunek | PL | EN |
|---|---|---|---|
| classic | `veterans` od 1 | `Nowe odkrycia, stali ulubieńcy` | `New flames vs {veteranYears}-year OGs` |
| classic | `veterans` = 0 | `Nowe odkrycia, stali ulubieńcy` | `New flames vs the regulars` |
| roast | `veterans` od 1 | `Świeże zauroczenia kontra stare nawyki` | `New obsessions vs old habits` |
| roast | `veterans` = 0 | `Nowe zauroczenia kontra stali bywalcy` | `New obsessions vs the daily regulars` |

### most-loyal

Sloty: `headline` (limit 64), `sub` (limit 120).

| Fakt | Rodzaj | Znaczenie |
|---|---|---|
| `artist` | tekst | najwierniejszy wykonawca (cała historia) |
| `months` | liczba | miesiące z co najmniej 3 jego odsłuchami |
| `monthsWithData` | liczba | miesiące z jakimikolwiek danymi |
| `sharePct` | liczba | `months` jako procent `monthsWithData` |
| `plays` | liczba | jego odsłuchy w całej historii |
| `streak` | liczba | najwięcej takich miesięcy z rzędu; może nie mieć wartości |
| `years` | liczba | lata, w których go słuchano |
| `sameAsCard11` | flaga | to także pierwszy weteran z karty `discoveries` (U5). Liczone z samych danych, tym samym warunkiem co tekst zapasowy karty, także gdy karty `discoveries` nie ma w wyniku |

Tekst zapasowy:

| Slot | Ton | Warunek | PL | EN |
|---|---|---|---|---|
| `headline` | classic | `sameAsCard11` | `{artist}: miesiąc w miesiąc` | `{artist}: still here, month after month` |
| `headline` | classic | nie `sameAsCard11` | `{artist} nigdzie się nie wybiera` | `{artist} never really left` |
| `headline` | roast | `sameAsCard11` | `{artist}: znowu tutaj? Widzimy to.` | `{artist} again. Yes, we noticed.` |
| `headline` | roast | nie `sameAsCard11` | `{artist} ma już klucze do Twojego mieszkania` | `{artist} has a key to your place` |
| `sub` | oba | zawsze | `{artist} pojawia się w {sharePct}% miesięcy.` | `{artist} was there in {sharePct}% of your months.` |
