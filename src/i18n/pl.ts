import { BRAND } from "../config/brand";

const nf = new Intl.NumberFormat("pl-PL");
/** Polish thousands separator as a non-breaking space (matches the cards). */
const n = (v: number) => nf.format(v).replace(/\s/g, " ");

/** TODO-PL: English plural helper used by the untranslated keys below; drop it in the copy pass. */
const s = (v: number, one: string, many: string) => (v === 1 ? one : many);

function plural(v: number, one: string, few: string, many: string) {
  const a = Math.abs(v);
  if (a === 1) return one;
  const m10 = a % 10;
  const m100 = a % 100;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return few;
  return many;
}

/**
 * Shell copy (everything around the cards). Polish is gender-neutral on purpose:
 * no "dałeś/zrobiłaś" forms. The cards keep their own copy.
 */
export const pl = {
  locale: "pl-PL",
  num: n,
  brand: {
    name: BRAND.name as string,
    tagline: BRAND.taglinePl as string,
    description: BRAND.descriptionPl as string,
    disclaimer: BRAND.disclaimerPl as string,
    home: `${BRAND.name}: strona główna`,
  },
  common: {
    language: "Język",
    close: "Zamknij",
    back: "Wróć",
    done: "Gotowe",
    copied: "Skopiowano",
  },
  slideTitles: [
    "Rok bez cenzury",
    "Minuty w przeliczeniu",
    "Mikrogatunki i zwroty akcji",
    "Miasta i nocna zmiana",
    "Wiek muzyczny i fazy roku",
    "Quiz i artysta numer 1",
    "Pierwsza piątka roku",
    "Pięć numerów na pętli",
    "Maratony i rekordy",
    "Archetyp i czerwone flagi",
    "Odkrycia i stała ekipa",
    "Karta podsumowania",
  ],
  landing: {
    titleA: "Spotify ma Wrapped.",
    titleB: "YouTube Music ma… no właśnie.",
    sub: "Wrzuć plik z Google Takeout i dostań 12 kart ze swojego roku: minuty, obsesje, pętle, archetyp. Wszystko liczy się w Twojej przeglądarce.",
    cta: "Zrób swoje podsumowanie",
    example: "Zobacz przykład",
    privacy: "Plik z historią nie opuszcza Twojej przeglądarki.",
    how: "Jak to działa",
    howItems: [
      {
        t: "Co liczymy",
        d: "Odtworzenia, artystów, utwory, pory dnia, serie i pętle z pliku historii z Google Takeout. Plik czyta Twoja przeglądarka, nic nie trafia na żaden serwer.",
      },
      {
        t: "Co jest szacunkiem",
        d: "Minuty. Takeout zapisuje, kiedy coś zostało włączone, a nie jak długo grało, więc czas liczymy z przerw między kolejnymi odtworzeniami. Archetyp i wiek muzyczny to zabawa na tych liczbach, nie diagnoza.",
      },
      {
        t: "Okładki z iTunes (opcja)",
        d: "Żeby karty miały okładki i lata wydania, wysyłamy do iTunes same tytuły top 10 utworów i nazwy 15 artystów. Wyłączasz to jednym przełącznikiem przed liczeniem.",
      },
      {
        t: "Porównanie ze znajomym",
        d: "Działa przez link. Skrót Twojego roku (top artyści, archetyp, kilka liczb) jest zapisany w samym linku, za znakiem #, więc nie trafia do logów serwera.",
      },
    ],
    resume: "Twoje podsumowanie jest zapisane w tej przeglądarce.",
    resumeCta: "Otwórz je",
    blendInvite: "Ktoś wysłał Ci porównanie gustów. Zrób swoje podsumowanie, żeby zobaczyć wynik.",
    demoCaption: "Prawdziwe karty, przykładowe dane",
    demoPick: (i: number, title: string) => `Pokaż kartę ${i}: ${title}`,
    footerAuthor: `${BRAND.author}, 2026`,
    footerLinks: "Linki autora",
  },
  setup: {
    title: "Wrzuć plik z Google Takeout",
    titleBack: "Witaj z powrotem. Wrzuć ZIP z Takeout.",
    returnLine: (min: string) => `Przesyłka dotarła. Minęło ${min}. Spotify robi to w 0.`,
    elapsed: (mins: number) =>
      mins < 60
        ? `${n(Math.max(1, mins))} min`
        : mins < 60 * 48
          ? `${n(Math.round(mins / 60))} ${plural(Math.round(mins / 60), "godzina", "godziny", "godzin")}`
          : `${n(Math.round(mins / 1440))} ${plural(Math.round(mins / 1440), "dzień", "dni", "dni")}`,
    dropTitle: "Przeciągnij tutaj ZIP z Takeout",
    dropTitleTouch: "Wybierz plik ZIP",
    dropOr: "albo kliknij, żeby wybrać z dysku",
    dropFormats: "ZIP z Takeout (także kilka części naraz) albo sam plik historii .html lub .json. Nie rozpakowuj ZIP-a.",
    dropActive: "Upuść, żeby dodać",
    filesCount: (c: number) => `${c} ${plural(c, "plik", "pliki", "plików")}`,
    replace: "Zmień",
    removeFile: (name: string) => `Usuń ${name}`,
    covers: "Dociągnij okładki z iTunes",
    coversHelp:
      "Historia zostaje w Twojej przeglądarce. Okładki dociągamy z iTunes po samych tytułach top utworów, możesz to wyłączyć.",
    start: "Policz mój rok",
    phoneHint: "ZIP przyszedł na telefon? Możesz go wgrać stąd, liczymy go na tym urządzeniu.",
    iosHint: "iPhone: Mail → przytrzymaj załącznik → Zachowaj w Plikach → wróć i wybierz plik.",
    androidHint: "Android: pobrany ZIP jest w aplikacji Pliki, w folderze Pobrane.",
    remember: "Zapamiętaj, że czekam",
    remembered: "Zapamiętane. Po powrocie od razu zobaczysz pole na plik.",
    copyLink: "Skopiuj link",
    sendLink: "Wyślij sobie link",
    shareTitle: "Wróć tu, gdy przyjdzie mail z Takeout",
    dockTitle: "Add your file", /* TODO-PL */
    coversOffline: "You're offline, so no covers this time. The cards work without them.", /* TODO-PL */
    tooLargeWarn: "To duży plik. Na telefonie liczenie może się nie zmieścić w pamięci.",
  },
  processing: {
    title: "Liczę Twój rok",
    stages: {
      unzip: "Rozpakowuję archiwum",
      read: "Czytam historię",
      compute: "Liczę rok",
      covers: "Dociągam okładki",
      done: "Gotowe",
    },
    events: (c: number) => `${n(c)} ${plural(c, "zdarzenie", "zdarzenia", "zdarzeń")}`,
    cancel: "Anuluj",
    progressLabel: "Postęp liczenia",
    stillLocal: "Wszystko dzieje się na tym urządzeniu.",
  },
  errors: {
    "no-history": {
      t: "W tym ZIP-ie nie ma historii YouTube",
      d: "Najczęściej znaczy to, że w kroku 2 „historia” została odznaczona. Zrób eksport jeszcze raz i zostaw zaznaczoną tylko ją.",
      action: "Pokaż krok 2",
    },
    "not-takeout": {
      t: "To nie wygląda na plik z Takeout",
      d: "Potrzebny jest ZIP od Google Takeout albo plik watch-history (.html lub .json) z jego środka.",
      action: "Jak zdobyć plik",
    },
    "unsupported-format": {
      t: "Nie umiemy odczytać tego formatu",
      d: "Takeout bywa w różnych językach i formatach. Spróbuj eksportu historii w formacie JSON: w Takeout „Wiele formatów”, przy „historii” wybierz JSON.",
      action: "Pokaż instrukcję",
    },
    "too-few-plays": {
      t: "Za mało muzyki na 12 kart",
      d: "W historii jest za mało odtworzeń muzyki z tego roku. Jeśli to niespodzianka, sprawdź, czy wgrany jest cały eksport (wszystkie części ZIP).",
      action: "Pokaż instrukcję",
    },
    "read-failed": {
      t: "Nie udało się odczytać pliku",
      d: "Plik mógł się nie pobrać do końca. Pobierz go jeszcze raz z maila od Google i spróbuj ponownie.",
      action: "Jak zdobyć plik",
    },
    "too-large": {
      t: "Na tym telefonie się nie zmieści",
      d: "Plik jest za duży dla pamięci tego urządzenia. Otwórz tę stronę na komputerze i wgraj go tam.",
      action: "Skopiuj link do komputera",
    },
    aborted: { t: "Przerwano", d: "", action: "" },
    tryAnother: "Spróbuj inny plik",
  },
  warning: {
    title: "Ten eksport wygląda na niepełny",
    months: (m: number, year: number) =>
      `Dane obejmują tylko ${m} ${plural(m, "miesiąc", "miesiące", "miesięcy")} z ${year} roku.`,
    hint: "Jeśli Takeout przysłał kilka części (…-001.zip, …-002.zip), wgraj je wszystkie naraz. Karty i tak się zrobią, ale liczby będą niższe.",
    showAnyway: "Pokaż mimo to",
    addParts: "Dodaj brakujące części",
  },
  reveal: {
    unit: (year: number) => `minut z muzyką w ${year}`,
    ready: "Twój rok jest gotowy",
    skip: "Dalej",
    aria: (min: string, year: number) => `${min} minut z muzyką w ${year}. Twój rok jest gotowy.`,
  },
  player: {
    prev: "Poprzednia karta",
    next: "Następna karta",
    cardOf: (i: number, total: number, title: string) => `Karta ${i} z ${total}: ${title}`,
    cards: "Karty",
    share: (i: number) => `Udostępnij kartę ${i}`,
    shareShort: "Udostępnij",
    compare: "Compare", /* TODO-PL */
    stats: "Stats", /* TODO-PL */
    actions: "Card actions", /* TODO-PL */
    customize: "Dostosuj",
    more: "Więcej",
    sample: "Dane przykładowe",
    pause: "Wstrzymaj",
    play: "Wznów",
    progress: "Postęp karty",
    loaded: (plays: string) => `Gotowe: ${plays} odtworzeń w Twoim roku.`,
  },
  customize: {
    title: "Dostosuj",
    tone: "Ton",
    toneRoast: "Na ostro",
    toneClassic: "Łagodnie",
    name: "Imię",
    nameHelp: "Pojawia się tylko na karcie porównania ze znajomym.",
    namePlaceholder: "np. Ola",
    palette: "Paleta",
    regularYt: "Muzyka ze zwykłego YouTube",
    regularYtHelp: (c: number) => `Teledyski, sety i kanały Topic: +${n(c)} ${plural(c, "odtworzenie", "odtworzenia", "odtworzeń")}.`,
    regularYtUnavailable: "Żeby to zmienić, wgraj plik jeszcze raz.",
    recomputing: "Przeliczam…",
    language: "Język",
    paletteNames: { "wrapped-mix": "Mix", "yt-crimson": "Karmin", "acid-lime": "Limonka", ultraviolet: "Ultrafiolet", "cobalt-night": "Kobalt", "solar-cream": "Krem" } as Record<string, string>,
  },
  more: {
    title: "Więcej",
    newFile: "Wgraj inny plik",
    clear: "Usuń moje dane z tej przeglądarki",
    cleared: "Dane usunięte z tej przeglądarki.",
    autoAdvance: "Automatyczne przewijanie kart",
  },
  share: {
    title: "Udostępnij",
    format: "Format",
    stories: "Stories 9:16",
    feed: "Post 4:5",
    shareCard: (i: number) => `Udostępnij kartę ${i}`,
    saveImage: "Zapisz obraz",
    saveHint: "Ta przeglądarka nie udostępnia plików. Zapisz obraz i wrzuć go z galerii.",
    preparing: "Przygotowuję obraz…",
    preview: (i: number) => `Podgląd karty ${i}`,
    pickCards: "Wybierz karty",
    selected: (c: number) => `Zaznaczone: ${c} z 12`,
    shareSelected: (c: number) => `Udostępnij zaznaczone (${c})`,
    downloadSelected: (c: number) => `Pobierz zaznaczone (${c})`,
    downloadAll: "Pobierz wszystkie (ZIP)",
    rendering: (c: number, t: number) => `Renderuję ${c} z ${t}…`,
    shared: "Udostępniono.",
    saved: "Obraz zapisany.",
    zipped: "Pobrano ZIP z kartami.",
    failed: "Nie udało się przygotować obrazu. Spróbuj jeszcze raz.",
  },
  boundary: {
    title: "Coś się wysypało przy tej karcie",
    body: "To błąd po naszej stronie, nie w Twoim pliku.",
    retry: "Spróbuj jeszcze raz",
    another: "Spróbuj inny plik",
  },
  wizard: {
    stepsLabel: "Steps to your recap", /* TODO-PL */
    progress: (i: number, total: number) => `Step ${i} of ${total}`, /* TODO-PL */
    beforeStart: "Before you start", /* TODO-PL */
    announce: (i: number, total: number, title: string) => `Step ${i} of ${total}: ${title}`, /* TODO-PL */
    announceIntro: (title: string) => `Before you start: ${title}`, /* TODO-PL */
    stateDone: "Done", /* TODO-PL */
    stateCurrent: "You are here", /* TODO-PL */
    stateNext: "Up next", /* TODO-PL */
    next: "Next", /* TODO-PL */
    back: "Back", /* TODO-PL */
    haveFile: "I already have the file", /* TODO-PL */
    goTo: (title: string) => `Go to: ${title}`, /* TODO-PL */
    titles: [
      "How it works", /* TODO-PL */
      "Open Google Takeout", /* TODO-PL */
      "Keep only your history", /* TODO-PL */
      "Create the export", /* TODO-PL */
      "Add your file", /* TODO-PL */
      "Count and reveal", /* TODO-PL */
    ],
    intro: {
      title: "Your YouTube Music year, counted on your own device", /* TODO-PL */
      body: "You download your history from Google, then add the file here. Takes about 5 minutes, most of it waiting for Google's email. Before you start, here's what happens to your data.", /* TODO-PL */
      start: "Let's start", /* TODO-PL */
    },
    open: {
      body: "This link opens Google Takeout with only YouTube selected, so Photos, Drive and Gmail stay out of the export. It opens in a new tab and this page stays here.", /* TODO-PL */
      cta: "Open Google Takeout", /* TODO-PL */
      signIn: "Google may ask you to sign in. That's Google's own page.", /* TODO-PL */
    },
    keep: {
      opened: "Did Takeout open in a new tab?", /* TODO-PL */
      openAgain: "Open it again", /* TODO-PL */
      body: "Click “All YouTube data included”, then “Deselect all”, tick “history” on its own and press OK. The export shrinks from gigabytes to a few MB.", /* TODO-PL */
      inTitle: "What's in this file", /* TODO-PL */
      inBody: "A list of the videos and songs you played and what you searched for, each with a date and time. We only read the list of plays.", /* TODO-PL */
      outTitle: "What isn't", /* TODO-PL */
      outBody: "Passwords, emails, photos, messages, contacts. None of that is part of this export.", /* TODO-PL */
    },
    export: {
      body: "Scroll to the bottom, click “Next step”, then “Create export”. Google sends you an email when it's ready, usually within a few minutes. Download the ZIP from it and keep it zipped.", /* TODO-PL */
      wait: "The email usually arrives within a few minutes.", /* TODO-PL */
    },
    upload: {
      body: "Pick the ZIP from Google's email. Several parts are fine, so is the history file on its own (.html or .json).", /* TODO-PL */
      dockHint: "Add the file in the panel on the right.", /* TODO-PL */
      proofTitle: "Want proof?", /* TODO-PL */
      proofBody: "Turn off Wi-Fi and mobile data, then add the file. It still gets counted, because nothing here needs the internet.", /* TODO-PL */
      proofOffline: "You're offline right now. Go ahead: counting works without a connection.", /* TODO-PL */
    },
    count: {
      body: "Your browser reads the file and counts your year. Then the first card appears.", /* TODO-PL */
      idle: "This starts when you add your file in step 4.", /* TODO-PL */
    },
  },
  trust: {
    title: "Your data", /* TODO-PL */
    items: [
      {
        t: "Read on this device", /* TODO-PL */
        d: "Your browser opens the file and does all the counting. This app has no server that could receive it.", /* TODO-PL */
      },
      {
        t: "No account, no tracking", /* TODO-PL */
        d: "No sign-up and no email address. No analytics and no tracking cookies.", /* TODO-PL */
      },
      {
        t: "Covers are optional", /* TODO-PL */
        d: "To fetch album art, only the names of your top 10 tracks and top 15 artists go to Apple's iTunes search. You can switch that off.", /* TODO-PL */
      },
    ],
    check: "Check it yourself: turn off the internet before you add the file.", /* TODO-PL */
    stays: "Your result stays in this browser. One button deletes it.", /* TODO-PL */
  },
  stats: {
    title: "Your year in numbers", /* TODO-PL */
    close: "Close stats", /* TODO-PL */
    kpiMinutes: "minutes of music", /* TODO-PL */
    kpiPlays: "plays", /* TODO-PL */
    kpiArtists: "artists", /* TODO-PL */
    kpiDays: "days with music", /* TODO-PL */
    estimate: "estimate", /* TODO-PL */
    monthly: "Plays by month", /* TODO-PL */
    hours: "Plays by hour of the day", /* TODO-PL */
    weekdays: "Plays by day of the week", /* TODO-PL */
    peak: (label: string) => `Peak: ${label}`, /* TODO-PL */
    hourLabel: (h: number) => `${String(h).padStart(2, "0")}:00`, /* TODO-PL */
    showTable: "Show as a table", /* TODO-PL */
    hideTable: "Hide table", /* TODO-PL */
    colLabel: "When", /* TODO-PL */
    colPlays: "Plays", /* TODO-PL */
    barValue: (label: string, v: string) => `${label}: ${v} plays`, /* TODO-PL */
    rankings: "Your rankings", /* TODO-PL */
    tabArtists: (c: number) => `Artists (${c})`, /* TODO-PL */
    tabTracks: (c: number) => `Tracks (${c})`, /* TODO-PL */
    tabGenres: (c: number) => `Genres (${c})`, /* TODO-PL */
    searchArtists: "Search artists or genres", /* TODO-PL */
    searchTracks: "Search tracks or artists", /* TODO-PL */
    searchGenres: "Search genres or artists", /* TODO-PL */
    clearSearch: "Clear search", /* TODO-PL */
    results: (c: number) => `${n(c)} ${s(c, "result", "results")}`, /* TODO-PL */
    noResults: (q: string) => `Nothing matches “${q}”.`, /* TODO-PL */
    plays: (c: number) => `${n(c)} ${s(c, "play", "plays")}`, /* TODO-PL */
    hoursValue: (h: number) => `${h} h`, /* TODO-PL */
    minutesValue: (m: number) => `${n(m)} min`, /* TODO-PL */
    tracksValue: (c: number) => `${n(c)} ${s(c, "track", "tracks")}`, /* TODO-PL */
    shareOfTop: "Share compared with #1", /* TODO-PL */
    loopsTitle: "Songs you looped", /* TODO-PL */
    loopsBody: (sessions: number, extra: number) =>
      `${n(sessions)} ${s(sessions, "session", "sessions")} on repeat, about ${n(extra)} extra plays that Takeout doesn't list.`, /* TODO-PL */
    how: {
      title: "How we count", /* TODO-PL */
      exactTitle: "Counted exactly", /* TODO-PL */
      exact: [
        "Plays: every song start in your history that lasted at least 10 seconds.", /* TODO-PL */
        "Artists, tracks, days with music and streaks.", /* TODO-PL */
        "Hour and weekday, from each play's timestamp.", /* TODO-PL */
      ],
      estimateTitle: "Estimated", /* TODO-PL */
      estimate: [
        "Minutes. Takeout records when a song started, not how long it played, so time comes from the gap before the next play.", /* TODO-PL */
        "Skips: a play followed by another one within 10 seconds.", /* TODO-PL */
        "Songs on repeat. Takeout writes a looped song once, so repeats are inferred from gaps that match the song's length.", /* TODO-PL */
        "Genres, from a built-in list of artists and scenes (plus iTunes genres when covers are on).", /* TODO-PL */
      ],
      sources: (ytm: string, yt: string) =>
        `This year: ${ytm} plays from YouTube Music and ${yt} music plays from regular YouTube (music videos, DJ sets, Topic channels).`, /* TODO-PL */
    },
  },
  compare: {
    title: "Compare with a friend", /* TODO-PL */
    close: "Close comparison", /* TODO-PL */
    you: "You", /* TODO-PL */
    friendSlot: "Your friend", /* TODO-PL */
    yourName: "Your name on the card", /* TODO-PL */
    namePlaceholder: "e.g. Alex", /* TODO-PL */
    defaultName: "Me", /* TODO-PL */
    steps: [
      { t: "Send an invite", d: "A link with a short summary of your year." }, /* TODO-PL */
      { t: "They add their file", d: "Your friend opens it and makes their own recap." }, /* TODO-PL */
      { t: "See your match", d: "You both get a card with your match score." }, /* TODO-PL */
    ],
    invite: "Send invite", /* TODO-PL */
    copyLink: "Copy link", /* TODO-PL */
    linkCopied: "Link copied", /* TODO-PL */
    shareTitle: "How close are our music tastes?", /* TODO-PL */
    shareText: "Open this, add your YouTube Music year and see how we match.", /* TODO-PL */
    containsTitle: "What the link carries", /* TODO-PL */
    contains: [
      "The name you typed above", /* TODO-PL */
      "Your top 25 artists and top 10 tracks, with play counts", /* TODO-PL */
      "Your minutes and a few totals: plays, daily average, completion rate, music age, skip rate", /* TODO-PL */
      "Your listener archetype", /* TODO-PL */
    ],
    containsNote: "Nothing else from your history. It all sits in the link after the #, which browsers don't send to any server.", /* TODO-PL */
    example: "Example", /* TODO-PL */
    exampleCaption: "What you'll both see", /* TODO-PL */
    pasteTitle: "Got a link from a friend?", /* TODO-PL */
    pasteBody: "Paste it here to see your match right away.", /* TODO-PL */
    pasteLabel: "Friend's link or code", /* TODO-PL */
    pastePlaceholder: "Paste the link or code", /* TODO-PL */
    pasteCta: "Compare", /* TODO-PL */
    pasteError: "That doesn't look like a comparison link. Check that you copied all of it.", /* TODO-PL */
    sample: "Try it with a sample friend", /* TODO-PL */
    match: "match", /* TODO-PL */
    matchAria: (pct: number, a: string, b: string) => `${a} and ${b}: ${pct}% match`, /* TODO-PL */
    sharedArtists: "Artists you share", /* TODO-PL */
    noShared: "No artists in common in your top 25.", /* TODO-PL */
    share: "Share the card", /* TODO-PL */
    save: "Save the card", /* TODO-PL */
    rendering: "Preparing the card…", /* TODO-PL */
    again: "Compare with someone else", /* TODO-PL */
    shared: "Comparison card shared.", /* TODO-PL */
    saved: "Comparison card saved.", /* TODO-PL */
    copyFailed: "Couldn't copy. Select the link and copy it by hand.", /* TODO-PL */
    failed: "Couldn't prepare the card. Please try again.", /* TODO-PL */
  },

  loading: "Wczytuję…",
  demoFailed: "Nie udało się wczytać przykładowych danych.",
};

export type Dict = typeof pl;
