# Brief: teksty PL o publicznej pamięci i przynętach

Jesteś autorem polskich tekstów interfejsu aplikacji **Bootleg** (podsumowanie roku słuchania z historii YouTube Music, liczone w przeglądarce). Piszesz tylko teksty. Nie zmieniasz kodu i nie zapisujesz plików.

## Przeczytaj najpierw (tylko do odczytu)
- `src/i18n/pl.ts`: `setup.coversHelp` (ok. linia 99) i `privacy.covers.items` (ok. linie 461–468). Trzymaj ich ton: rzeczowy, spokojny, krótkie zdania, „Ty” małą literą w środku zdania.

## Co się zmienia (fakty, nie dodawaj nic ponad nie)
- Wspólna pamięć (fakty o wykonawcach, utworach i filmach zebrane z MusicBrainz, Wikidaty, Deezera, Last.fm i YouTube) jest teraz publikowana jako publiczne pliki na naszej stronie bootleg.kolbusz.xyz. Każdy może je pobrać.
- Przy włączonym wzbogacaniu przeglądarka pobiera **całą** pamięć (wszystkie pliki, ok. kilku MB, raz na wersję; potem z pamięci podręcznej) i sama szuka w niej wykonawców, utworów i filmów z Twojej historii. Pobiera zawsze całość, żeby zestaw pobranych plików nie zdradzał, czego słuchasz.
- O to, co jest w pamięci, przeglądarka **w ogóle nie pyta serwera**.
- O pozostałe pozycje (nowe dla pamięci) pyta nasz serwer jak dotąd: pełna nazwa wykonawcy, do 3 tytułów utworów, ID kanałów; wykonawca i tytuł utworu; ID filmów z YouTube. Dane są w treści zapytania, nie w adresie.
- Każda taka paczka zawiera co najmniej tyle przynęt, ile prawdziwych pozycji (przynęty to klucze i ID, o które pytali inni). Te same pozycje przy ponownej próbie dostają te same przynęty. Gdy przynęt jest mało, aplikacja wysyła mniejsze paczki, a nie paczki z mniejszą liczbą przynęt.
- Pobieranie plików, jak każdego pliku strony, widzi Cloudflare (adres IP, czas). Nie zapisujemy, kto pobierał.
- Bez zmian: nie wysyłamy liczby odtworzeń, dat ani godzin; serwer nie zapisuje IP ani tego, kto pytał; źródła i 30 dni dla długości z YouTube jak dotąd; wzbogacanie można wyłączyć.

## Lista tekstów do napisania
Zwróć **wyłącznie** obiekt JSON (bez komentarzy, bez markdownu):
1. `setup.coversHelp`: 2–3 zdania (zastępuje obecny): przeglądarka pobiera publiczną pamięć i szuka w niej sama; o nowe pozycje pyta serwer, z przynętami; można wyłączyć.
2. `privacy.covers.item0`: zastępuje pierwszy punkt (co i kiedy przeglądarka wysyła): najpierw pobranie całej pamięci i wyszukanie lokalne, potem wysyłka tylko pozycji nowych dla pamięci, z wyliczeniem tego, co wysyłamy, i po co (gatunki, sceny i miasta, zdjęcia, okładki, rok wydania, dokładniejsze minuty). 2–4 zdania.
3. `privacy.covers.item2`: zastępuje trzeci punkt (przynęty): co najmniej tyle przynęt co prawdziwych pozycji, te same przynęty przy ponowieniu, mniejsze paczki gdy przynęt mało. Uczciwie: pozycje nowe dla pamięci mogą się wyróżniać, bo przynęty pochodzą ze znanych pozycji. 2–3 zdania.
4. `privacy.covers.newItem`: nowy punkt: pamięć to publiczne pliki na naszej stronie; pobieramy zawsze całość, żeby zestaw plików nie zdradzał, czego słuchasz; Cloudflare widzi adres IP i czas pobrania jak przy każdym pliku strony, my tego nie zapisujemy. 2–3 zdania.

Pisz poprawną polszczyzną, bez kalek z angielskiego, bez wykrzykników i emotek.
