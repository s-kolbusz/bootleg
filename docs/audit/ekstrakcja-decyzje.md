# Ekstrakcja z Takeoutu: ustalenia (grillowanie, 6.12.2026)

Fakty o pliku: [takeout-historia-fakty.md](takeout-historia-fakty.md).

## Decyzje Sebastiana

1. **Co jest muzyką:** YT Music plus te wpisy ze zwykłego YouTube, które na pewno są muzyką:
   - kanał „- Topic”;
   - film grany też w YT Music;
   - kanał wykonawcy znanego z YT Music.

   W aplikacji jest przełącznik, **domyślnie włączony**.
2. **Playlisty, jeśli są w ZIP-ie, wchodzą do analizy** (najważniejsze są polubienia, zobacz 11). Wszystkie łączymy w jeden zbiór „zapisane”, bez powtórzeń. Liczy się liczba zapisań i ich rozkład w czasie. Nazwy playlist nie są potrzebne.
3. **Biblioteka** (`music library songs.csv`), jeśli jest: źródło albumu dla zapisanych utworów i sygnał polubienia. Opcjonalna, niewymagana. *(Goście: zobacz 23; polubienia: zobacz 11.)*
4. **„Do obejrzenia” (Watch later) pomijamy w całości.**
5. **Zapisane, ale niepuszczone:** przeglądarka pobiera tytuł i kanał z oEmbed YouTube, bezpośrednio, nie przez Worker (zobacz 19), (bez klucza, wysyłane tylko ID filmów). Zapisane zasilają też wykonawców i gatunki.
   - oEmbed nie podaje gatunków. Służy do ustalenia, kto to jest; gatunki dają dopiero Deezer i MusicBrainz.
   - Miniatura z oEmbed może być awaryjną okładką.
6. **Kilku wykonawców w utworze:** odtworzenie w rankingu idzie do głównego wykonawcy. Goście trafiają do osobnej statystyki współprac.
   - Kolejność ustalania wykonawcy (pomiar 2026): kanał „Topic” (91,6%), kanał znanego wykonawcy (3,0%), tytuł „A - T” (4,6%), wyszukiwanie w Deezerze dla reszty (0,8%).
   - Nierozpoznane liczą się do minut, nie do rankingu.
7. **Odtworzenie to co najmniej 30 s słuchania.**
   - Krótsze to przewinięcie: zasila statystyki przewinięć i flagi, nie wchodzi do rankingów ani liczby odtworzeń.
   - Ostatni utwór sesji liczy się jako odtworzenie o długości utworu (z Deezera, inaczej mediana).
   - Minuty liczymy z odstępów przyciętych do długości utworu; zasady przycinania: zobacz 20, długie formy: zobacz 28.
8. **Lata:** skrypt wyciąga wszystkie lata.
   - Podsumowanie dotyczy jednego roku: bieżącego, a przy eksporcie w styczniu poprzedniego.
   - Wcześniejsze lata to tło: odkrycia, weterani, porównanie z zeszłym rokiem.
   - Przy krótkiej historii aplikacja mówi wprost, od kiedy ma dane, a karty porównań się chowają.
9. **Zapis w przeglądarce:** zapisujemy wynik ekstrakcji (odtworzenia, utwory, zapisane), nie surowy plik.
   - Wynik zostaje tylko na urządzeniu i usuwa go ten sam przycisk co dziś.
   - Po poprawkach analiza i karty przeliczają się bez ponownego wgrywania.

## Decyzje po przeglądzie Fable (przeglad-fable.md)

10. **Reguła 3 dla zwykłego YouTube zostaje.** NPR Music i Boiler Room to dla Sebastiana muzyka. Uwaga Fable odrzucona.
11. **Playlisty:** jedyna, którą aktualizuje, to „Polubione” (łapka w górę), wyłącznie do muzyki.
    - Takeout nie eksportuje jej jako playlisty: w eksporcie z 4.12 nie ma takiego pliku.
    - Polubione utwory YT Music trafiają do biblioteki, więc `music library songs.csv` to najpewniej polubione plus dodane, ale bez dat. Do sprawdzenia.
    - Wniosek: polubienie służy jako sygnał zamiaru, bez rozkładu w czasie.
12. **Serwer tylko na to, co niezbędne.** Jeśli darmowy Cloudflare jest za mały albo za słaby, większość pracy robi urządzenie, a serwer trzyma tylko wspólną pamięć tego, czego nie da się zrobić lokalnie.
    - O długim przetwarzaniu informujemy z góry.
    - Analiza działa w tle, z dobrym paskiem postępu i wznawianiem po przerwaniu.
13. **Wzbogacamy 1000–2000 artystów na osobę**, a nie 150. Pomiar 2026: 150 artystów to 45% odsłuchów, 1000 to 74%.
14. **Wskaźnik zamiaru: tak.** Powroty, wyszukiwania i polubienia odróżniają wybór od autoplay i ważą odkrycia oraz gatunki.
15. **Gatunek dla nieznanych artystów:** po sąsiadach z Deezera („podobni artyści”), z oznaczeniem „przybliżony”. Gdy to nie wystarcza: „nie wiemy”.
    - Opis przez model językowy (B) rozważymy tylko przy darmowym dostępie przez API, np. Gemma albo DeepSeek.
    - Kandydaci do sprawdzenia: Cloudflare Workers AI (darmowy dzienny limit, w ofercie m.in. Gemma i DeepSeek) i darmowy plan Google AI Studio.
    - Przed decyzją pomiar: ile kosztuje i jak często zmyśla gatunki u artystów, których gatunek znamy.
16. **Test złoty na eksporcie z 4.12** *(progi zastąpione przez 29)* (z niego powstał wzorzec). Miarą jest pokrycie, nie liczby:
    - top 5 artystów i utworów zgodne z wzorcem;
    - minuty ±5%, przy czym każda różnica wynikająca z nowych zasad (próg 30 s, strefa) musi być wyjaśniona;
    - gatunek u co najmniej 70% odsłuchów (wzorzec 50%), miasto u co najmniej 50% (wzorzec 45%);
    - zdjęcia i okładki u wszystkich z top 50 artystów i utworów, każda od właściwego wykonawcy.

    Eksport z 6.12 to test stabilności z tolerancją ok. 3%. Pomiar: każdy eksport gubi inne ~2,2% wpisów historii, równo we wszystkich latach.
17. **Słuchacze bez YT Music są wspierani od pierwszej wersji.**
    - Muzyka rozpoznawana po kanałach „Topic” i VEVO, tytułach „Official Video/Audio” i wspólnej pamięci kanałów wykonawców.
    - Aplikacja mówi, ile wpisów uznała za muzykę, i pozwala jednym kliknięciem wykluczyć kanał.
    - Przy zbyt małej ilości muzyki: jasny komunikat zamiast pustych kart.
18. **Historia wyszukiwania jest czytana wyłącznie w przeglądarce.**
    - Wyszukiwania porównujemy tylko z wykonawcami i utworami z historii słuchania. Dopasowania służą jako wskaźnik zamiaru i materiał na kartę.
    - Wszystko inne odrzucamy od razu: nie zapisujemy, nie pokazujemy, nie wysyłamy.
    - Na stronie prywatności jedno zdanie o tym.
19. **Co wychodzi z przeglądarki:**
    - przeglądarka pobiera publiczny spis artystów znanych wspólnej pamięci i pyta serwer tylko o brakujących;
    - brakujący idą w mieszanych partiach: nazwy lub ID kanałów, bez liczby odsłuchów, kolejności i dat;
    - serwer nie zapisuje, kto pytał;
    - oEmbed idzie prosto z przeglądarki do YouTube, z pominięciem naszego serwera.
20. **Liczenie minut (poprawki Fable, przyjęte):**
    - odstęp liczymy do następnego wpisu dowolnego rodzaju; filmy w tle w środku ciągłego słuchania nie przerywają;
    - przycinanie: długość z Deezera, potem typowy odstęp dla utworu, potem typowy odstęp słuchacza; nie sztywne 10 min.
21. **Pętle:** minuty z pętli doliczamy. W rankingu pętla to jedno odtworzenie. Pętle mają własną statystykę i kartę.
22. **Wersje:** teledysk i audio tego samego nagrania to jedna pozycja. Remix, live i sped up to osobne nagrania w rankingu, połączone wspólnym „utworem” (karta „ten numer w 3 wersjach”).
23. **Goście:** z Deezera (wykonawcy utworu, bez producentów), uzupełnieni o gości z tytułu („feat.”, „x”, „&”). Biblioteka nie jest źródłem gości, tylko sygnałem polubienia. Zastępuje to część decyzji 3 i 6.
24. **Format:** instrukcja zostaje przy domyślnym HTML. Skrypt czyta HTML i JSON.
    - ~~Instrukcja informuje, że przełączenie na JSON daje dokładniejsze wyniki.~~ Nieaktualne, zobacz niżej.
    - Sprawdzone 6.12: JSON ma dokładnie te same wpisy co HTML, a przewagą jest tylko jawne UTC. Informacji „dokładniejsze wyniki” nie publikujemy w tej formie. Decyzja 6.12: instrukcja w ogóle nie wspomina o JSON, a aplikacja działa z oboma formatami.
25. **Kilka eksportów:** aplikacja przyjmuje kilka plików naraz, także stare eksporty, i łączy je bez powtórzeń.
    - Główna instrukcja o tym nie mówi.
    - Krótka uwaga stoi w sekcji „dokładniejsze wyniki”, bez wzmianki o JSON.

## Decyzje po drugiej ocenie Fable

26. **Do wspólnej pamięci zapisuje tylko serwer.** Przeglądarka podaje nazwy, a Worker sam pyta Deezer i MusicBrainz i zapisuje wynik. Urządzenie robi ekstrakcję, statystyki i karty. Przed startem pamięć jest zasilana ze zrzutu MusicBrainz i z ręcznej taksonomii z `pipeline/`.
27. **Ochrona rzadkich artystów:** przeglądarka miesza każdą partię rzadkich nazw z losowymi nazwami z publicznego spisu (ok. 1:1), więc serwer nie wie, które są prawdziwe. Do tego brak logów i zdanie na stronie prywatności.
28. **Długie formy** (set, mix, Boiler Room, HÖR, Cercle, live at…), rozpoznawane po tytule i długim odstępie:
    - minuty do następnego wpisu, maksymalnie 3 h, bez przycinania;
    - nie wchodzą do rankingu utworów, mają własną statystykę i kartę;
    - minuty idą do wykonawcy seta (ranking wykonawców po minutach, nie po odtworzeniach).
29. **Progi testu złotego (zastępują progi z decyzji 16):**
    - odsłuchy z gatunkiem co najmniej 50% i z miastem co najmniej 45% (poziom wzorca). Gatunek przybliżony się wlicza, ale jest raportowany osobno;
    - zdjęcia i okładki w top 50 co najmniej 46/50 (96%, poziom wzorca) i zero cudzych;
    - czas pierwszego przebiegu mierzony przy pustej i zasilonej pamięci;
    - bez zmian: top 5 zgodne, minuty ±5% z wyjaśnieniem różnic, stabilność względem eksportu z 6.12.

## Decyzje po przeglądzie specyfikacji (przeglad-spec-fable.md)

30. **Wzbogacamy artystów z roku podsumowania** (u Sebastiana 1 913), a nie z całej historii. Wyjątek: pierwsze zasilenie wspólnej pamięci robimy na całej jego historii (4 963 artystów), żeby serwer miał pełniejsze dane. Zastępuje próg z decyzji 13.
31. **Słuchacze bez YT Music korzystają ze wspólnej pamięci kanałów wykonawców już przy rozpoznawaniu muzyki.** Ekstrakcja pobiera publiczny spis znanych kanałów (ten sam co w D19). Bez sieci działa na samych regułach.
32. **Wersje utworu to warianty-ciekawostki.** Ranking prowadzi utwór, a jako główna pokazuje się wersja słuchana najczęściej, np. remix, jeśli grany był więcej niż oryginał. Pozostałe wersje są wariantami. Zmienia to decyzję 22, gdzie remix był osobną pozycją. Pozycja w rankingu liczy sumę odtworzeń wszystkich wersji (potwierdzone 6.12).
33. **Dryfu historii nie mierzymy osobno.** Wartość dla produktu jest niska. Jeśli Sebastian zrobi kolejny eksport przy innej okazji, porównamy go przy okazji.
34. **Poprawki techniczne z przeglądu specyfikacji** (każda rozstrzygnięta osobno przez Sebastiana 6.12):
    - długie formy: ODRZUCONE w tej postaci. Sebastian: słowo w tytule i odstęp to za mało, potrzebna prawdziwa długość filmu ze wzbogacania (zobacz 35);
    - pętle: PRZYJĘTE w zmienionej formie (6.12). Minuty z pętli liczą się do roku tylko przy długości z YouTube albo Deezera i odstępie co najmniej 3× tej długości; pętle z median są tylko ciekawostką. Test złoty mierzy liczbę pętli i odsetek przypadkowych;
    - łączenie eksportów: PRZYJĘTE (6.12), tylko identyczne ID filmu i identyczna sekunda;
    - kryteria testu złotego: PRZYJĘTE (6.12) w wersji z przeglad-spec-fable.md, część D. Top 5 wzorca w pierwszej 7 i pozycje 1–2 identyczne; minuty 53 243 ±5% bez długich form i pętli; odtworzenia 16 835 ±3%; przewinięcia 1 208 ±10%; godziny 0–4 latem 784 ±3%; lista top 50 do ręcznej oceny; eksport 6.12 ±3%; liczby kontrolne 114 i 76 169. Pytanie o „Extended Mix” nieaktualne po D32;
    - sesja: PRZYJĘTE (6.12), koniec sesji po przerwie ponad 30 min, na stałe;
    - wyszukiwania: PRZYJĘTE (6.12), do zamiaru i do karty tylko potwierdzone odtworzeniem tego wykonawcy w 10 min (141 w 2026);
    - ten sam tytuł, różne nagrania: PRZYJĘTE (6.12). Długość różna o ponad 8 s = osobne nagrania (wersje jednego utworu wg D32). Wyjątek: teledysk z kanału wykonawcy z „Official Video” zostaje połączony z audio;
    - wykluczenia niemuzyczne: PRZYJĘTE (6.12), lista słów (podcast, wywiad, reakcja itd.) działa tylko dla warunków 4 i 5; YT Music i kanały „Topic” nie są nią filtrowane. Podcasty w YT Music to osobny otwarty pomiar.
35. **YouTube Data API jako źródło długości wszystkich filmów** (przez Worker, darmowy klucz po stronie serwera, wspólna pamięć, ID filmów z przynętami jak w D27).
    - Długa forma = film dłuższy niż ok. 20 min. Minuty = min(odstęp, długość filmu).
    - Przycinanie i pętle opierają się na prawdziwej długości. Mediany zostają tylko jako zapas.
    - Skutek dla architektury: rodzaj wpisu (odtworzenie, przewinięcie, pętla, długa forma) liczymy ponownie, gdy dojdą długości. Ekstrakcja daje wersję wstępną.
    - Do zmierzenia: darmowy limit 10 tys. jednostek dziennie przy wielu użytkownikach (50 filmów na jednostkę).

## Ustalone pomiarem

- **Strefa czasowa historii to stałe UTC+1, oznaczone „CET” przez cały rok.**
  - Dowód: utwory dodane do playlisty (znacznik czasu w UTC) i puszczone w tej samej chwili. Przesunięcie +1 h wyszło latem w 55 przypadkach i zimą w 35.
  - Skutek: latem prawdziwy czas lokalny (CEST) jest o godzinę późniejszy niż w pliku.
  - Skrypt ma odczytać oznaczenie strefy jako stałe przesunięcie i przeliczyć czas na strefę użytkownika z uwzględnieniem czasu letniego.
  - U innych użytkowników oznaczenie może być inne, np. „PST”.
