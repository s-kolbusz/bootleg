# Brief: podpis o zgodzie przy przycisku „Policz mój rok”

Jesteś autorem polskich tekstów interfejsu aplikacji **Bootleg**. Piszesz tylko teksty, nie zmieniasz plików.

Przeczytaj (tylko do odczytu) blok `setup` w `src/i18n/pl.ts`, żeby trzymać ton: rzeczowy, spokojny, krótko, „Ty” małą literą w środku zdania.

## Fakty
- Pod przyciskiem „Policz mój rok” stoi drobny podpis. Kliknięcie przycisku oznacza akceptację zasad prywatności aplikacji (strona „Prywatność i informacje”).
- Gdy przełącznik wzbogacania jest włączony, aplikacja korzysta z usług YouTube API, więc kliknięcie oznacza też akceptację Warunków korzystania z YouTube (wymóg Google). Polityka prywatności Google jest opisana na stronie prywatności, tu jej nie wymieniamy.
- Kod wstawia linki w miejsce znaczników `{privacy}` i `{youtube}`. Tekst linku podajesz osobno.

## Zwróć wyłącznie obiekt JSON (bez markdownu):
1. `setup.consent`: podpis przy włączonym wzbogacaniu, jedno zdanie ze znacznikami `{privacy}` i `{youtube}`.
2. `setup.consentOff`: podpis przy wyłączonym wzbogacaniu, jedno zdanie ze znacznikiem `{privacy}`.
3. `setup.consentPrivacy`: tekst linku do strony prywatności (w formie pasującej gramatycznie do zdań 1 i 2).
4. `setup.consentYoutube`: tekst linku do Warunków korzystania z YouTube (pasujący gramatycznie do zdania 1).

Zdania zaczynają się od kliknięcia przycisku, np. „Klikając…” albo „Rozpoczynając…”. Poprawna polszczyzna, bez kalek z angielskiego, bez wykrzykników.
