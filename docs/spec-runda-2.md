# Runda 2: uwagi właściciela (5.12.2026) i co z nimi robimy

## Uwagi
1. Konfiguracja jest mniej czytelna niż w wersji z MVP. Ma prowadzić za rękę, tak żeby każdy przeszedł kroki, bez kroków ukrytych pod przyciskiem. Cel: maksymalna konwersja.
2. Pobieranie danych z konta i wrzucanie ich „gdzieś” budzi podejrzenia. Flow ma budować zaufanie i być przejrzysty, żeby ludzie nie bali się tego zrobić.
3. Porównanie ze znajomym i statystyki zostały schowane w „•••”. Mają być widoczne. Wygląd modali nie został poprawiony.
4. Nazwę wybiera właściciel: **Bootleg**.
5. Polskie teksty aplikacji są złe. Pisze je ChatGPT (Codex, `gpt-6-luna`, najlepszy dostępny na tym koncie), nie Claude. Implementacja używa kluczy, a teksty PL powstają osobno.

## A. Konfiguracja: kreator krok po kroku
Wszystkie kroki są zawsze widoczne, z numerami i bieżącym krokiem. Nic nie jest ukryte za linkiem.

Kroki:
0. **Jak to działa i co z Twoimi danymi.** Trzy krótkie fakty z ikonami (treść niżej) i przycisk „Zaczynamy”.
   Obok, równie widoczne: „Mam już plik, przejdź do wgrania”.
1. **Otwórz Google Takeout.** Duży przycisk otwierający link z filtrem YouTube w nowej karcie i duża makieta ekranu. Po kliknięciu kreator sam przechodzi dalej z pytaniem „Otworzyło się?”.
2. **Zostaw zaznaczoną tylko historię.** Duża makieta z zaznaczonym polem.
   Wyjaśnienie: co jest w tym pliku (lista obejrzanych filmów i wyszukiwań z datami) i czego tam nie ma (hasła, maile, zdjęcia, wiadomości).
3. **Utwórz eksport i poczekaj na maila.** Makieta maila. „Mail zwykle przychodzi po kilku minutach.”
   Opcje: zapamiętaj, że czekam (powrót „Przesyłka dotarła”); wyślij sobie link na telefon.
4. **Wgraj plik.** Duże pole wgrywania, przełącznik okładek z iTunes z uczciwym opisem, wskazówka dla iPhone'a.
   **Dowód lokalności:** „Chcesz mieć pewność? Wyłącz internet i wgraj plik. Wszystko się policzy.”
   Przed tym krokiem wczytujemy z wyprzedzeniem kod workera i parsera, żeby działało offline. Offline przełącznik okładek jest wyłączony z wyjaśnieniem.
5. **Liczenie, potem odsłona.** Prawdziwy postęp i przycisk Anuluj.

Układ:
- **Desktop (≥1024 px):** po lewej pionowa lista wszystkich kroków (numer, tytuł, stan: zrobione / bieżący / dalej). Bieżący krok rozwinięty, z dużą makietą.
  Po prawej przyklejony panel „Twoje dane” z trzema faktami zaufania i polem wgrywania, **zawsze widocznym** (jak w MVP, które było czytelniejsze).
- **Telefon:** jeden krok na ekran. U góry pasek „Krok 2 z 5” z kropkami, u dołu przyklejony przycisk „Dalej” (min. 52 px), „Wstecz” obok.
  Link „Mam już plik” na każdym kroku, pod przyciskiem.
- Stan kroków zapisany w localStorage. Powrót wraca do tego samego kroku.

Fakty zaufania (tylko prawdziwe, sprawdzone w kodzie):
- Plik czyta się na Twoim urządzeniu. Nie mamy serwera, na który mógłby trafić.
- Nie trzeba się logować ani podawać maila. Brak analityki i ciasteczek śledzących.
- Do iTunes idą tylko nazwy około 25 najczęściej słuchanych utworów i artystów, żeby dociągnąć okładki. Można to wyłączyć.
- Można to sprawdzić: wyłącz internet przed wgraniem.
- Twój wynik zostaje tylko w tej przeglądarce. Jednym przyciskiem go usuniesz.

## B. Odtwarzacz: funkcje na wierzchu
- Pasek akcji ma 4 widoczne przyciski z podpisami: **Udostępnij** (główny) · **Porównaj** · **Statystyki** · **Dostosuj**.
  Na telefonie 4 kolumny z ikoną nad podpisem, Udostępnij wyróżniony.
- W „•••” zostają tylko rzadkie rzeczy: wgraj inny plik, autoodtwarzanie, usuń moje dane.

## C. Statystyki: pełny ekran, nie lista w modalu
„Twój rok w liczbach” jako pełnoekranowy widok z przyciskiem zamknięcia, nie mały dialog. Na telefonie pełny ekran z przewijaniem.
- Nagłówek: 4 duże liczby (minuty, odsłuchy, artyści, dni aktywne) i rok.
- Wykresy: odsłuchy miesiąc po miesiącu (słupki), pora dnia (24 słupki albo pasek ciepła), dni tygodnia.
  Zasady wizualizacji ze skilla `dataviz` (jedna barwa + akcent na maksimum, czytelne osie, tabular-nums, dostępne podpisy).
- Rankingi w zakładkach Artyści / Utwory / Gatunki: duża pozycja, zdjęcie, nazwa, liczba odsłuchów i godzin, cienki pasek udziału.
  Pierwsza trójka wyróżniona większym rzędem. Wyszukiwarka.
- „Jak liczymy?” jako czytelny panel: co jest szacunkiem (minuty, przewinięcia), co jest dokładne.

## D. Porównanie: doświadczenie „duet”, nie formularz
- Wizualnie dwie strony: Ty (inicjał albo imię, Twoje top 3 okładki) i pusty slot znajomego z „?”.
- Trzy jasne kroki z ilustracją:
  1. Wyślij zaproszenie: główny przycisk przez Web Share, z kopiowaniem jako zapasem.
  2. Znajomy otwiera link i wgrywa swój plik.
  3. Widzicie wspólną kartę z % dopasowania.
- Podgląd, jak wygląda wynik (przykładowa karta z rozmytymi danymi).
- „Masz link od znajomego? Wklej go tutaj” jako druga, wyraźna ścieżka.
- Po sparowaniu: duża karta wyniku i Udostępnij.
- Prywatność: link niesie tylko top 25 artystów, top 10 utworów, minuty i archetyp. Mówimy to wprost przed wysłaniem.

## E. Marka
`BRAND.name = "Bootleg"`. Znak i favicon dopasowane do nazwy. Tagline i opisy pisze ChatGPT.

## F. Teksty
- Implementacja: każdy tekst przez klucz i18n. `en.ts` pisze implementer.
  W `pl.ts` przy nowych lub zmienionych kluczach zostaje tymczasowo tekst angielski oznaczony `/* TODO-PL */`.
- Potem osobny przebieg: Codex (`gpt-6-luna`, wysoki poziom rozumowania) przepisuje **cały** `pl.ts`.
  Dostaje kontekst ekranów, ton (lekko ironiczny wobec oficjalnego podsumowania YouTube'a, bez form zależnych od płci) i ograniczenia długości.
- Claude nie pisze polskich tekstów dla użytkownika.
