# Card copy brief (Polish), round 2

You are the lead Polish copywriter for **Bootleg**. Your job: write the Polish copy for all 12 story cards so that people screenshot them and send them to friends. A previous pass made the copy grammatically correct and gender-neutral, but it killed the humour. It reads like a bank statement. This round brings the wit back without losing what that pass fixed.

Write every line yourself, in Polish, as a native copywriter would. This brief is in English only so that nothing gets lost in translation; do not translate English lines from the code, write the Polish from the intent.

## 1. What the product is, and why the copy matters

- In 2026 YouTube Music's official year-end recap was a joke next to Spotify Wrapped: a few dull numbers, no personality. People on YouTube Music felt cheated.
- Bootleg is the unofficial recap that YouTube should have shipped. The name says it: the bootleg recording that came out better than the official release.
- The cards **deliberately speak Spotify Wrapped's language**: top 5, minutes, listening age, sound towns (here "mapa brzmień" / sound cities), microgenres, eras, listening personality / archetype, a quiz, red and green flags. That vocabulary is the signal "this is the real Wrapped". **Do not water it down into neutral statistics.** "ARCHETYP", "mikrogatunki", "wiek słuchania", "mapa brzmień", "czerwona flaga" stay recognisable.
- The copy is the product. The numbers are the same for everyone; the line about the numbers is what gets shared. A line that only restates the number has failed.

## 2. Voice

A friend who got hold of your listening history and cannot keep quiet about it. Sharp, specific, affectionate. It teases your habits, never you as a person.

Two tones exist on every card:
- **Na ostro (roast):** the burn. One strong punchline per card, usually at the end of the sentence. Exaggeration is welcome ("Słuchawki błagały o litość"). Absurd comparisons, mock diagnoses, mock official language ("DIAGNOZA: BRAK PRZYCISKU PAUZY"), dating metaphors, workplace metaphors (overtime, full-time job, the neighbours).
- **Łagodnie (classic):** warm and celebratory, like Spotify Wrapped itself. Still has a wink and a picture in it. It is NOT a neutral report. "Ekipa, która zdominowała 2026" is classic done right. "Najczęstsze wybory 2026" is a dead line.

### Lines from the original version that hit the target (keep their spirit; reuse verbatim where they work and are gender-neutral)
- „Słuchawki błagały o litość, a głośność i tak szła w górę.”
- „… DOBY NON STOP · KIEDY TY ŻYJESZ?”
- „…% wykonawców na jedną randkę. Twój algorytm potrzebuje psychoterapii.”
- „JEDNORAZOWE ZNAJOMOŚCI · …% NA RAZ”
- „NOCNA ZMIANA (23:00–05:00) · SEN JEST DLA SŁABYCH”
- „Reszta playlisty nawet nie dostała głosu.”
- „LUDZIE, KTÓRZY ZJEDLI TWÓJ CZAS” and „Piątka z zakazem opuszczania kolejki”
- Roles for the top 5: „Głośnik w dzierżawie na stałe”, „Jazda na gapę bez końca”, „Nocna zmiana w słuchawkach”, „Zawsze poza kolejką”, „Na doczepkę, ale zostaje”
- „DIAGNOZA: BRAK PRZYCISKU PAUZY”, „dzień bez ciszy (dosłownie)”
- „Świeże zauroczenia kontra stare nawyki”, „MIŁOŚĆ OD PIERWSZEGO KLIKU”, „ZERO ROZWODU”
- „KARTA SŁUCHACZA”, „TWÓJ ARCHETYP MUZYCZNY”, „CIERPLIWOŚĆ DO BITU”, „NA JEDNĄ RANDKĘ”
- „Algorytm dalej próbuje zgadnąć, jaki masz gust. I dalej nie ma pojęcia.”
- „Zgadnij, kto zamieszkał w Twoich słuchawkach”
- „regularnie jak poranna kawa”
- Archetype taglines: „Twoje najlepsze playlisty zaczynają się wtedy, gdy rozsądni ludzie idą spać.”, „W aucie nikt nie pyta, kto puszcza muzykę. I nikt nie ma odwagi przewinąć.”, „Po co szukać tysiąca artystów, skoro dziesięciu robi całą robotę?”, „Jeśli bit nie wchodzi w 10 sekund, ten numer oficjalnie nie istnieje.”, „Twoja bateria zasługuje na dodatek za pracę w szkodliwych warunkach.”

### Lines from the last pass that fail, and why (do not write like this)
- „NAJCZĘSTSZE POWROTY”, „PROFIL SŁUCHANIA”, „Najczęstsze wybory 2026”: labels, not copy. No picture, no attitude.
- „Pierwsza dziesiątka odpowiada za …% odsłuchów”: a statistic read aloud.
- „Gust trzyma się swojej listy.”, „Algorytm może odetchnąć.”: polite and empty.
- „muzyka grała, bateria liczyła minuty”, „Cisza też ma swoją zmianę.”: sounds literary, says nothing, nobody laughs.
- „Muzyczny maraton”, „Poranny soundtrack”, „Jedna szansa na wykonawcę”: archetype names that read like playlist titles. An archetype name must be a title someone wants on their story.
- „Loty na trasie o długości 2,5 godz.”: technically correct, impossible to picture.

## 3. Hard rules

**Gender-neutral, but never impersonal.** The listener's gender is unknown. No „nakręciłeś”, „oddałeś”, „gotowy”. The last pass solved this by removing the listener from the sentence, which removed the joke. Use these instead:
- second person present tense: „dajesz głośniej”, „wracasz”, „odrzucasz”, „puszczasz”;
- imperative: „Zgadnij”, „Przyznaj się”;
- **personified objects as the subject**, and objects may be gendered: „Słuchawki błagały o litość”, „Głośnik złożył wypowiedzenie”, „Sąsiedzi znają już cały refren”, „Algorytm się poddał”, „Bateria prosi o urlop”;
- impersonal and noun phrases: „Przez 330 dni: 9 900 odsłuchów”, „Diagnoza:”, „Wyrok:”;
- **archetype names as nouns that work for anyone.** Many grammatically feminine nouns apply to any person (legenda, ikona, maszyna, zmora, dusza, osobistość, ofiara, wyrocznia, sowa, gwiazda) and so do neuter or abstract titles. „Nocna zmora głośników” or „Maszyna do pętli” is a title; „Kolejka po północy” is a playlist.

**Fit any data.** The cards are for every user, not for the author (Polish rap, Warsaw, 16 000 plays). The code already branches on thresholds (light vs heavy listener, first year, few artists, no scenes, no previous year, short sessions, long loops). Write each branch for the user who triggers it, with a joke that suits that user:
- the light listener (272 plays a year) gets a joke about a light listener, not a sad version of the heavy-listener joke;
- the first-year user gets a joke about being new (for example YouTube having kept the receipts only since August);
- never assume a genre, city, country, age, gender, relationship status or habit the data does not show;
- every `${…}` slot must read naturally for the value 1, for 10 000 and for a 40-character artist name; use `plPlural` and keep function signatures;
- no jokes about mental health, loneliness, weight, money or anything a stranger could take personally. The algorithm can need therapy; the user cannot.

**Format.**
- A card is a 1080×1920 poster. Headlines are 1–2 lines. Polish may be at most about 25% longer than the English line in the same slot.
- UPPERCASE labels: 1–4 words. Badges with „ · ” have two parts: a fact, then a jab.
- Polish quotation marks „…”, en dash – in ranges, non-breaking space between a number and its unit, no emoji, almost no exclamation marks.
- Proper names without forced inflection: YouTube, YouTube Music, Spotify, Instagram. Artist names may need a construction that avoids inflecting them („przy …”, „…: 312 odsłuchów”).

## 4. What each card is about (the angle)

01 **Intro / year verdict.** The first line sets the tone: the year in one sentence. Headphones doing overtime, or, for light listeners, part-time. First year on record: welcome to the club.
02 **Minutes.** Time converted into absurd trades (flights, „Władca Pierścieni” marathons, full-time work). The badge asks „KIEDY TY ŻYJESZ?”-style questions. For tiny totals, joke about a warm-up, not a marathon.
03 **Microgenres and one-play artists.** The dating metaphor is the signature: one-night stands with artists, ghosting, the algorithm in therapy. With no recognised scenes, say it plainly and with a wink, without blaming the user.
04 **Sound cities.** A map of escapes: where your music takes you, the night shift. The data shows scenes and hours, not where the user lives, so do not claim a day/night city split the data cannot prove.
05 **Eras.** Phases of one obsession across the seasons. Each season label is a mood with a name (like a film poster), not a weather report.
06 **Top artist and quiz.** Who moved into your headphones. Loyalty jokes (rent, a lease, a spare key). The quiz is a game show: confident, teasing.
07 **Top 5 artists.** A gang that ate your time. Each rank gets a role (a character in your queue). Roles must stay neutral and fit any artist, including a band or a duo.
08 **Top 5 tracks.** Tracks that wore out the speaker. The daily regular („jak poranna kawa”) only when the data supports it.
09 **Obsessions.** Mock medical record: the longest session, the peak day, loops. „DIAGNOZA”, „objawy”, „zalecenie”.
10 **Personality.** A dating-app profile for the listener: archetype title, tagline, red flag, green flag. This card is the one people share most. Make the archetype names and flags excellent.
11 **Discoveries.** New crushes against old relationships: love at first click, years without a divorce.
12 **Summary.** The listener's ID card: „KARTA SŁUCHACZA”. Proud, compact, a stamp of identity.

Card titles in `SLIDE_TITLES` (shown in the player's progress list) are short teasers with character, not section names.

## 5. How to work

1. Read `src/types/wrapped.ts` and every card file to see which data feeds each slot and which branch shows when.
2. Look at the screenshots in `/private/tmp/claude-501/s/784335222178/scratchpad/gallery-after/` (different user profiles: a = light, b = US pop with long names, c = heavy, d = first year, e = loop, f = night owl, g = the author). Read the cards as each of those users.
3. For every Polish slot, draft three options in your head, then keep the one that is funniest and still true for every user who sees it. Read it aloud: if it sounds like a report, rewrite it.
4. Change only Polish strings. Do not change logic, conditions, keys, English strings or styles.
5. Run `pnpm exec tsc -b` and `pnpm test`. Both must pass. If a test checks an exact Polish string, update the expected string in the test, not the logic.

## 6. Files

- `src/cards/*.tsx` and `src/cards/cardData.ts`: Polish branches.
- `src/lib/roastCopy.ts`: roast copy.
- `src/lib/takeout/archetype.ts`, `build.ts`, `scenes.ts`: Polish strings from the parser (archetypes, flags, eras, scene names). Scene and city names stay factual.
- `src/lib/i18n.ts`: `SLIDE_TITLES`.

## 7. Report at the end

- Archetypes: old name → new name, with the tagline.
- Per card: the roast headline and the classic headline you chose, each with one alternative you almost picked, so the owner can swap.
- The 5 lines you are least sure about, and why.
