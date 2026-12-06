# Test złoty ekstrakcji (S14)

6.12.2026, gałąź `polish`. Narzędzie: `pnpm extract … --year 2026 --golden public/data/wrapped-2026.json`, strefa urządzenia Europe/Warsaw, bez sieci (bez oEmbed, bez spisu kanałów, bez znanych długości utworów). Wyniki i `top50-review.csv` leżą poza repozytorium.

Przebiegi:

| Przebieg | Pliki |
|---|---|
| 4.12 | ZIP z 4.12 (HTML, z playlistami) |
| 6.12 HTML | ZIP z 6.12, część z historią w HTML (bez playlist) |
| 6.12 JSON | ZIP z 6.12, część z historią w JSON (z playlistami) |
| razem | wszystkie trzy ZIP-y naraz |

Złoty przebieg znalazł trzy błędy w kodzie. Wszystkie trzy są już poprawione, każdy z testem, który najpierw nie przechodził. Wyniki niżej pochodzą z przebiegów po poprawkach.

1. **Tytuł „Kanał feat. X & Y - T” na znanym kanale wykonawcy zostawał w całości.** Potem czyszczenie tytułu ucinało go na „feat.” i 22 różne utwory jednego wykonawcy zlały się w jedno nagranie nazwane jak kanał. To nagranie było pierwsze w top utworów z 60 odtworzeniami.
2. **Eksport JSON zapisuje „=” w adresach jako `=`,** więc historia wyszukiwania w JSON nie była w ogóle rozpoznawana (0 wyszukań). Historia oglądania w JSON przechodziła tylko dzięki nazwie pliku.
3. **To samo wyszukanie z dwóch eksportów liczyło się dwa razy.** Teraz wspólny klucz to zapytanie plus sekunda UTC, tak samo jak przy historii oglądania.

## Miary z S14

| Miara | Oczekiwane | 4.12 | 6.12 HTML | 6.12 JSON | razem | Werdykt |
|---|---|---|---|---|---|---|
| Top 5 wykonawców | top 5 wzorca w pierwszej 7, pozycje 1–2 identyczne | tak | tak | tak | tak | PASS |
| Top 5 utworów | jw. | 1–2 tak, brak 2 z 5 | jw. | jw. | jw. | FAIL (1) |
| Minuty roku (bez długich form i pętli) | 53 243 ±5% | 46 913 (−11,9%) | 47 731 (−10,4%) | 47 731 | 48 235 (−9,4%) | FAIL (2) |
| Odtworzenia | 16 835 ±3% | 16 305 (−3,1%) | 16 605 (−1,4%) | 16 605 | 16 824 (−0,1%) | PASS dla 6.12 i razem, 4.12 o 0,1 pkt za progiem |
| Przewinięcia | 1 208 ±10% | 1 244 (+3,0%) | 1 249 (+3,4%) | 1 249 | 1 284 (+6,3%) | PASS |
| YT Music 29.03–24.10, godziny 0–4 | 784 ±3% | 785 | 784 | 784 | 794 (+1,3%) | PASS |
| 6.12 względem 4.12 | miary ±3%, pozycje 1–2 te same | | odtworzenia +1,8%, przewinięcia +0,4%, minuty +1,7%, pozycje 1–2 te same | | | PASS |
| HTML 6.12 i JSON 6.12 | identyczne `events` | | 59 125 | 59 125, te same `t` i `kind` | | PASS |
| Wpisy historii po połączeniu | 76 169 (oba eksporty) | 74 178 | 74 448 | 74 448 | 76 129 (−40) | PASS (−0,05%) |
| Sesje | 763 | 754 | 769 | 769 | 770 | FAIL (3) |
| Film w tle | 65 | 92 | 96 | 96 | 99 | FAIL (3) |
| „Release - Topic” | 114 | 125 w roku, 364 łącznie | 128 / 369 | 128 / 369 | 130 / 375 | FAIL (4) |
| Teledysk połączony z audio | co najmniej 781 | 687 w roku, 2 681 łącznie | 691 / 2 676 | 691 / 2 676 | 699 / 2 740 | PASS łącznie, FAIL w roku (4) |
| Pozycje z importów hurtowych | 457 | 0 w roku, 411 łącznie | brak playlist w tej części ZIP-a | 0 / 411 | 0 / 411 | FAIL (5) |
| Potwierdzone wyszukania | 141 | 293 w roku, 1 558 łącznie | 300 / 1 558 | 300 / 1 558 | 301 / 1 593 | FAIL (5) |
| Kandydaci w `enrichQueue` | 1 913 | 1 739 | 1 763 | 1 763 | 1 781 | FAIL (5) |
| Rozmiar wyniku (JSON) | poniżej 6 MB | 18,09 MB | 18,10 MB | 18,22 MB | 18,50 MB | FAIL (6) |
| Czas (odczyt i ekstrakcja, Node, M-series) | poniżej 15 s | 1,5 s | 1,3 s | 0,9 s | 2,7 s | PASS |

## Wyjaśnienia przy FAIL

Żadnej reguły nie zmieniałem pod test. Każdy punkt niżej czeka na Twoją decyzję.

**(1) Top 5 utworów (liczby z 4.12).** Pozycje 1–2 są identyczne (Plain Jane — Malik Montana, Five — Pat). Wzorzec ma na miejscach 4–5 „Rain Tonight” (Schrotthagen, 21) i „Polsilver” (PRO8L3M, 20). U nas te utwory mają 20 i 19 odtworzeń i są na miejscach 9–10. Przed nimi weszły dwa utwory Fred again.. („Talk of the Town” 24, „Lights Burn Dimmer” 21). Utwór to suma wszystkich jego nagrań i teledysków (D32), a wzorzec liczył osobno każdy tytuł. Miejsca 3–10 dzieli od 1 do 5 odtworzeń. Ta różnica wynika więc z reguły, nie z błędu przypisania.

**(2) Minuty.** Przebieg jest bez sieci, więc żaden utwór nie ma znanej długości. Czas słuchania to wtedy odstęp do następnego wpisu, przycięty medianą słuchacza (S9). Wersje kontrolne dla 4.12: przycięte do 5 min 51 071 (−4,1%), do 10 min 56 818 (+6,7%). Po wzbogaceniu, kiedy będą znane długości, miarę trzeba zmierzyć jeszcze raz.

**(3) Sesje i film w tle.** Sesje różnią się o 0,8% w 6.12 (769 wobec 763). Filmów w tle jest 96 wobec 65 (+48%). Liczby wzorcowe pochodzą ze starszego audytu. Nie wiem, czy liczono je dla roku, czy dla całej historii, ani przy jakiej definicji przerwy, więc nie oceniam, która strona się myli.

**(4) „Release - Topic” i teledysk z audio.** Kanałów o nazwie „Release - Topic” jest kilka (różne ID), a narzędzie liczy je razem. 114 nie zgadza się z żadnym zakresem: rok daje 125–130, cała historia 364–375. Połączeń teledysku z audio jest co najmniej 781 tylko w całej historii. W roku jest ich 687–699.

**(5) Importy hurtowe, wyszukania, kolejka.**
- **Importy hurtowe:** 411 wobec 457. Wszystkie są sprzed 2026, więc w roku jest 0.
- **Wyszukania:** potwierdzonych jest 1 558 w całej historii i ok. 300 w roku, wobec 141. Definicja w spec to wszystkie słowa nazwy wykonawcy albo tytułu, potwierdzone odtworzeniem tego wykonawcy w ciągu 10 min. Wzorcowe 141 musiało być liczone węziej.
- **Kolejka:** 1 763 wobec 1 913 kandydatów (−8%).

Wszystkie trzy liczby pochodzą ze starszych audytów o innym zakresie. Proponuję uznać tegoroczny przebieg za nowy wzorzec dla tych trzech miar.

**(6) Rozmiar.** Wynik ma 18 MB JSON. Zdarzenia są kolumnowe i zajmują 6,1 MB, a większość reszty to:
- tablice obiektów: `recordings` (27 286 obiektów, 7,1 MB), `songs` (1,4 MB), `artists` (1,3 MB), w których nazwy pól powtarzają się w każdym obiekcie;
- napisy zamiast kodów w kolumnach `durationSource` (1,1 MB) i `kind`;
- powtórzony klucz utworu przy każdym nagraniu.

Spakowany (deflate) wynik ma 4,0 MB. Są dwie drogi:
- pakować wynik przed zapisem;
- zmienić schemat S12: nagrania kolumnowo, kody zamiast napisów, bez powtórzeń.

Obie zmieniają format zapisany w spec, więc decyzja należy do Ciebie.

## Nowy wzorzec (6.12, rok 2026)

| Miara | Wynik |
|---|---|
| Sesje | 769 |
| Pętle | 17 |
| Próba kontrolna pętli | 6 |
| Długie formy | 0 (bez znanych długości nie da się ich rozpoznać) |
| Usunięte filmy w roku | 26 |
| Wpisy bez wykonawcy w roku | 139 |

## Top 5 (6.12, rok 2026)

| # | Wykonawcy | Utwory |
|---|---|---|
| 1 | Malik Montana | Plain Jane — Malik Montana |
| 2 | Kizo | Five — Pat |
| 3 | Fred again.. | Talk of the Town — Fred again.. |
| 4 | Taco Hemingway | Wendy Darling — Pezet |
| 5 | Louis Villain | High Road — Fort Minor |

Lista top 50 do oceny przypisań (`top50-review.csv`) idzie do Sebastiana. Jej nie oceniam.
