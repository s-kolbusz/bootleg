# Pomiar źródeł wzbogacania (spec-wzbogacanie, rozdział 6), 6.12.2026

Próba: top 100 artystów Sebastiana z 2026. To 39,2% odsłuchów roku.
- Dla każdego artysty sprawdzany jest jego najczęstszy utwór.
- Procent w nawiasie to udział odsłuchów top 100, które dane źródło pokrywa.
- W pliku są same liczby. Nazwy artystów ani inne dane z Takeoutu nie trafiają do repozytorium.
- Weryfikacja trafień: `artist_matches` z `pipeline/enrich_metadata.py`. „Zweryfikowany” oznacza, że wykonawca wyniku pasuje do szukanego.
- Czas przebiegu: 945 s, wszystkie źródła równolegle. Ogranicza go MusicBrainz (1 zapytanie/s) i iTunes (ok. 20 zapytań/min).

## Wyniki

| Źródło | Miara | Wynik |
|---|---|---|
| Deezer | artysta po nazwie | 100/100 (100%) |
| Deezer | zdjęcie artysty (nie domyślne) | 98/100 (99%) |
| Deezer | utwór zweryfikowany wykonawcą | 98/100 (99%) |
| Deezer | okładka utworu | 98/100 (99%) |
| Deezer | długość utworu | 98/100 (99%) |
| Deezer | konflikt: artysta z nazwy ≠ artysta utworu (możliwy homonim) | 3/100 (1%) |
| MusicBrainz | artysta znaleziony | 91/100 (93%) |
| MusicBrainz | zweryfikowany przez nagranie | 58/100 (55%) |
| MusicBrainz | kraj albo obszar | 85/100 (88%) |
| MusicBrainz | ≥1 użyteczny tag | 35/100 (33%) |
| MusicBrainz | ≥3 użyteczne tagi | 18/100 (21%) |
| MusicBrainz | ≥1 gatunek (`genres`) | 34/100 (33%) |
| Wikidata (przez ID z MusicBrainz) | encja | 55/100 (65%) |
| Wikidata | ≥1 gatunek (P136) | 39/100 (53%) |
| Wikidata | zdjęcie (P18) | 41/100 (43%) |
| Wikidata | miejsce pochodzenia (P740 albo P19) | 45/100 (54%) |
| iTunes (sklep US, domyślny) | utwór zweryfikowany i okładka | 46/100 (34%) |
| MusicBrainz albo Wikidata | ≥1 tag lub gatunek | 50/100 (63%) |
| Ręczna taksonomia z `pipeline/` | artysta ma przypisany mikrogatunek | 100/100 (100%) |

**Wnioski:**
- **Zdjęcia, okładki i długości:** Deezer pokrywa praktycznie wszystko. Pozostałe źródła wypadają znacznie słabiej.
- **Gatunki:** to najsłabsze miejsce. Tagi i gatunki z MusicBrainz i Wikidata ma połowa top 100 (63% odsłuchów).
  - U Sebastiana lukę zakrywa ręczna taksonomia. Pokrywa całe top 100, bo powstała na jego danych.
  - U innych słuchaczy gatunek będzie zależał od źródeł i od sąsiadów (D15).
- **Ograniczenia pomiaru:**
  - iTunes pytany był w sklepie US. Sklep PL dałby pewnie więcej trafień, ale tego nie mierzono.
  - Pomiar nie obejmuje YouTube Data API, Discogs ani Spotify, bo nie ma kluczy.
  - „Cudze” trafienia mierzy tylko zgodność nazw. Prawdziwą ocenę daje przegląd top 50 przez Sebastiana (spec, rozdział 13).

## Warunki korzystania (przeczytane 6.12.2026)

| Źródło | Co mówią warunki | Skutek dla spec |
|---|---|---|
| **Deezer** ([termsofuse](https://developers.deezer.com/termsofuse), aktualizacja 27.10.2026) | „The Developer is not authorised to extract Content in order to make a separate database […] nor to make any local copy of any Content”. Dostęp „reserved to Developers who have been expressly selected and approved by DEEZER”. Tylko „private, personal and non-commercial use”. „The Developer shall not combine any Content with visual or audiovisual images.” | **Sprzeczne ze wspólną pamięcią** danych z Deezera w D1 (rozdział 7 spec) |
| **YouTube Data API** ([developer policies](https://developers.google.com/youtube/terms/developer-policies), III.E.4) | Dane można przechowywać „not longer than 30 calendar days”, potem „delete or refresh”. Wymagane oznaczenie YouTube jako źródła. Limit 10 000 jednostek dziennie, odnawiany o północy czasu pacyficznego. `videos.list` kosztuje 1 jednostkę | Długości w D1 najwyżej 30 dni, potem odświeżenie albo usunięcie |
| **MusicBrainz** ([Data License](https://wiki.musicbrainz.org/About/Data_License), [Rate Limiting](https://wiki.musicbrainz.org/MusicBrainz_API/Rate_Limiting)) | Dane podstawowe: CC0. Dane uzupełniające: CC BY-NC-SA 3.0, „non-commercial use […] as long as MusicBrainz is given credit and that derivative works […] are also made available under the same license”. Średnio 1 zapytanie/s, nadmiar dostaje 503 | **Zgodne**: przechowywanie wolno, trzeba podać źródło. Tagi należą najpewniej do danych uzupełniających, więc przypisania z nich (dzieło zależne) idą na tej samej licencji |
| **Wikidata** ([Licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)) | Dane strukturalne: CC0. Wymagany własny nagłówek User-Agent | **Zgodne** |
| **iTunes** ([Search API](https://performance-partners.apple.com/search-api)) | Ok. 20 zapytań/min. Okładki tylko „for the purposes of promoting” i „proximate to a 'Download on iTunes' badge” | Do kart raczej się nie nadaje |
| **Spotify** ([quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes), [terms](https://developer.spotify.com/terms)) | Tryb deweloperski wymaga konta Premium i ma najwyżej 5 użytkowników. Rozszerzenie tylko dla organizacji z co najmniej 250 tys. MAU. „You may not store, aggregate or create compilations or databases of Spotify Content” | **Odpada** |
| **Discogs** | Strony z warunkami zwróciły 403. Nie przeczytane | Nieznane |

## Decyzje po pomiarze

- **Deezer (6.12):** Sebastian świadomie akceptuje złamanie regulaminu. Dane z Deezera zostają we wspólnej pamięci zgodnie ze spec (E10).
- **Last.fm:** warunki ([api/tos](https://www.last.fm/api/tos)) wymagają aktywnego konta Pro przez cały czas używania API i są tylko dla „small, non-commercial, personal projects”. Pozwalają jedynie na „temporarily store (cache)”. Wymagają podania źródła („powered by AudioScrobbler and Last.fm”). Limit: średnio 2 zapytania/s i 50 000 zapytań miesięcznie.

## Pomiar 2: Last.fm kontra MusicBrainz i Wikidata (6.12.2026)

Próba: top 100 oraz 200 losowych artystów z miejsc 101–1000 (ziarno 42). Dla Last.fm liczą się tagi z wagą co najmniej 10. „Szczegółowy” oznacza tag inny niż ogólne (hip hop, rap, pop, electronic, house, techno, trap itp.). Czas: 2 988 s.

| Miara | Top 100 | 101–1000 (200) |
|---|---|---|
| Ręczna taksonomia | 100/100 (100%) | 36/200 (36%) |
| Last.fm: artysta rozpoznany | 98/100 (98%) | 199/200 (100%) |
| Last.fm: ≥1 użyteczny tag | 87/100 (91%) | 151/200 (78%) |
| Last.fm: ≥1 szczegółowy tag | 60/100 (65%) | 124/200 (66%) |
| MusicBrainz lub Wikidata: ≥1 tag lub gatunek | 49/100 (51%) | 93/200 (46%) |
| MusicBrainz: ≥1 szczegółowy tag | 23/100 (26%) | 74/200 (36%) |
| **MusicBrainz, Wikidata lub Last.fm** | **89/100 (92%)** | **155/200 (80%)** |
| Last.fm tam, gdzie MusicBrainz i Wikidata nie dają nic | 40/100 (41%) | 62/200 (34%) |

Procent w nawiasie to udział odsłuchów danej grupy.

**Wniosek:** Last.fm podnosi pokrycie gatunkiem z ok. 50% do 80–92% odsłuchów. Ma to znaczenie zwłaszcza u słuchaczy bez ręcznej taksonomii (miejsca 101–1000 to dobre przybliżenie innych użytkowników).

**Zastrzeżenia:**
- Przez ok. minutę równolegle szedł drugi przebieg. MusicBrainz mógł wtedy odrzucać zapytania, więc wynik MusicBrainz i Wikidata dla top 100 (51%) jest niższy niż w pomiarze 1 (63%).
- „Artysta rozpoznany” w Last.fm opiera się na zgodności nazwy po autokorekcie. Homonimów to nie wyklucza.
