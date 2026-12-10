# Brief: teksty PL strony „Prywatność i informacje” po etapie 2

Jesteś autorem polskich tekstów interfejsu aplikacji **Bootleg** (podsumowanie roku słuchania z historii YouTube Music, liczone w przeglądarce). Piszesz tylko teksty. Nie zmieniasz kodu i nie zapisujesz plików.

## Przeczytaj najpierw (tylko do odczytu)
- `src/i18n/pl.ts`, blok `privacy` (linie ok. 434–510): obecne teksty. Trzymaj ich ton: rzeczowy, spokojny, krótkie zdania, „Ty” małą literą w środku zdania.
- `docs/brief-teksty-wzbogacanie.md`: fakty o wzbogacaniu (już opisane w sekcji `privacy.covers`, jej nie zmieniasz).

## Fakty (nie dodawaj nic ponad nie)
- Plik historii nigdy nie opuszcza przeglądarki. Od etapu 2 aplikacja ma serwer (Cloudflare Worker pod bootleg.kolbusz.xyz), ale tylko do wzbogacania. Nie dostaje pliku historii ani wyniku.
- Strona to pliki statyczne plus ten Worker. Cloudflare, jak każdy hosting, może trzymać standardowe logi techniczne zapytań (adres IP, czas, adres zapytania). Treści zapytań (nazw wykonawców, tytułów) nie zapisujemy.
- Przy włączonym wzbogacaniu przeglądarka sama pobiera zdjęcia wykonawców i okładki z serwerów Deezera, a miniatury filmów z serwerów YouTube (i.ytimg.com). Te firmy widzą wtedy adres IP, jak przy każdym obrazku z internetu. Obrazy są zapisywane w wyniku, więc karty działają potem bez internetu.
- W tej przeglądarce (IndexedDB) zapisuje się postęp wzbogacania: odpowiedzi serwera o wykonawcach i utworach oraz długości filmów. Dzięki temu przerwane wzbogacanie wraca przy następnej wizycie. W localStorage jest znacznik „wzbogacanie w toku”. Przycisk „Usuń moje dane” usuwa jedno i drugie.
- Źródła danych i licencje:
  - MusicBrainz: tagi na licencji CC BY-NC-SA 3.0. Przypisania gatunków zbudowane z tych tagów są udostępniane na tej samej licencji.
  - Wikidata: dane na licencji CC0.
  - Deezer: zdjęcia wykonawców, okładki, albumy, długości utworów, rok wydania, goście.
  - Last.fm: tagi. Warunki Last.fm wymagają dokładnie tego dopisku po angielsku, bez tłumaczenia: „powered by AudioScrobbler and Last.fm”.
  - YouTube: aplikacja korzysta z usług YouTube API (YouTube API Services), żeby poznać prawdziwe długości filmów. Korzystając z wzbogacania, użytkownik akceptuje Warunki korzystania z YouTube. Dotyczy go też Polityka prywatności Google. (Linki do obu dokumentów dodaje kod, Ty piszesz tylko zdania, w których padają te nazwy.)
- Aplikacja nie jest powiązana z Google, YouTube, Spotify, Deezer, Last.fm, MusicBrainz ani Wikidata. Nie korzysta już z iTunes ani Apple.

## Lista tekstów do napisania

Zwróć **wyłącznie** obiekt JSON (bez komentarzy, bez markdownu), z tymi kluczami. Wartości to stringi albo tablice stringów, tam gdzie zaznaczono.

1. `privacy.sources.t`: tytuł nowej sekcji o źródłach danych i licencjach (do 40 znaków).
2. `privacy.sources.items`: tablica 5 stringów, po jednym na źródło w kolejności: MusicBrainz, Wikidata, Deezer, Last.fm, YouTube. Każdy 1–2 zdania. W punkcie Last.fm dopisek „powered by AudioScrobbler and Last.fm” w tej dokładnej formie.
3. `privacy.file.items[1]`: nowa wersja drugiego punktu sekcji „Odczyt pliku” (obecny mówi, że aplikacja nie ma serwera; to już nieprawda). 2–3 zdania.
4. `privacy.stored.newItem`: nowy punkt sekcji „Dane w tej przeglądarce” o postępie wzbogacania i znaczniku. 1–2 zdania.
5. `privacy.none.items[3]`: nowa wersja czwartego punktu sekcji „Bez konta, śledzenia i reklam” (obecny mówi, że do innych firm idą tylko zapytania o okładki). Uwzględnij nasz serwer i obrazy pobierane prosto z Deezera i YouTube. 2–3 zdania.
6. `privacy.host.body`: nowa wersja sekcji „Logi serwera”. 2–3 zdania.
7. `privacy.independent.body`: nowa wersja sekcji „Niezależny projekt”. Zacznij od `${BRAND.name}` dokładnie w tej postaci (to wstawka w kodzie). Usuń iTunes i Apple, dodaj Deezer, Last.fm, MusicBrainz i Wikidata.

Pisz poprawną polszczyzną, bez kalek z angielskiego. Odmieniaj nazwy własne naturalnie (Deezera, Wikidaty). Bez wykrzykników i emotek.
