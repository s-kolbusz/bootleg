import { BRAND } from "../config/brand";

const nf = new Intl.NumberFormat("pl-PL");
const n = (v: number) => nf.format(v).replace(/\s/g, " ");

function plural(v: number, one: string, few: string, many: string) {
  const a = Math.abs(v);
  if (a === 1) return one;
  const m10 = a % 10;
  const m100 = a % 100;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return few;
  return many;
}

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
    back: "Wstecz",
    done: "Gotowe",
    copied: "Skopiowano",
  },
  slideTitles: [
    "Rok bez filtra",
    "Minuty, które się uzbierały",
    "Mikrogatunki i nagłe zwroty",
    "Miasta i nocne odsłuchy",
    "Wiek muzyczny i muzyczne epoki",
    "Quiz i numer jeden",
    "Twoja top piątka",
    "Pięć utworów na pętli",
    "Maratony i rekordy",
    "Archetyp i czerwone flagi",
    "Nowe odkrycia i starzy znajomi",
    "Rok w jednej karcie",
  ],
  landing: {
    titleA: "Spotify ma Wrapped.",
    titleB: "YouTube Music ma… no właśnie.",
    sub: "Wybierz historię z Google Takeout i zobacz 12 kart o swoim roku: minuty, muzyczne obsesje, utwory na pętli i słuchawkowy archetyp. Wszystko liczy się w przeglądarce.",
    cta: "Zrób podsumowanie",
    example: "Zobacz przykład",
    privacy: "Plik z historią nie opuszcza Twojej przeglądarki.",
    how: "Jak to działa",
    howItems: [
      {
        t: "Co liczymy",
        d: "Odtworzenia, artystów, utwory, pory dnia, serie i pętle na podstawie historii z Google Takeout. Plik czyta Twoja przeglądarka. Historia nie trafia na serwer.",
      },
      {
        t: "Co szacujemy",
        d: "Czas słuchania. Takeout zapisuje początek odtworzenia, nie jego długość, więc minuty szacujemy na podstawie przerw między utworami. Archetyp i wiek muzyczny to zabawa, nie diagnoza.",
      },
      {
        t: "Okładki z iTunes (opcjonalnie)",
        d: "Aby pobrać okładki i lata wydań, wysyłamy do wyszukiwarki iTunes wykonawcę i tytuł 10 najczęściej słuchanych utworów oraz nazwy 15 artystów. Okładki pobierają się z serwerów Apple. Plik historii zostaje w przeglądarce. Możesz wyłączyć tę opcję przed liczeniem.", /* TODO-PL: iTunes disclosure changed in en.ts, match it exactly */
      },
      {
        t: "Porównanie ze znajomą osobą",
        d: "Wysyłasz link z podsumowaniem roku: artystami z czołówki, archetypem i kilkoma liczbami. Dane są w części linku po znaku #, której przeglądarka nie wysyła na serwer.",
      },
    ],
    resume: "Podsumowanie jest zapisane w tej przeglądarce.",
    resumeCta: "Otwórz",
    blendInvite: "Masz zaproszenie do porównania gustów. Zrób podsumowanie, żeby zobaczyć wspólną kartę.",
    demoCaption: "Prawdziwe karty, przykładowe dane",
    demoPick: (i: number, title: string) => `Pokaż kartę ${i}: ${title}`,
    footerAuthor: `${BRAND.author}, 2026`,
    footerLinks: "Linki autora",
  },
  setup: {
    title: "Wgraj plik z Google Takeout",
    titleBack: "Wróć do podsumowania. Wgraj ZIP z Takeout.",
    returnLine: (min: string) => `Eksport już jest. Czekanie: ${min}. Spotify podsumowuje rok od ręki.`,
    elapsed: (mins: number) =>
      mins < 60
        ? `${n(Math.max(1, mins))} min`
        : mins < 60 * 48
          ? `${n(Math.round(mins / 60))} ${plural(Math.round(mins / 60), "godzina", "godziny", "godzin")}`
          : `${n(Math.round(mins / 1440))} ${plural(Math.round(mins / 1440), "dzień", "dni", "dni")}`,
    dropTitle: "Przeciągnij tu ZIP z Takeout",
    dropTitleTouch: "Wybierz plik",
    dropOr: "albo wybierz plik z urządzenia",
    dropFormats: "Wybierz ZIP z Takeout (może być kilka części) albo sam plik historii .html lub .json. Nie rozpakowuj ZIP-a.",
    dropActive: "Upuść plik",
    filesCount: (c: number) => `${n(c)} ${plural(c, "plik", "pliki", "plików")}`,
    replace: "Zmień",
    removeFile: (name: string) => `Usuń ${name}`,
    covers: "Pobierz okładki z iTunes",
    coversHelp: "Plik historii zostaje w przeglądarce. Do wyszukiwarki iTunes wysyłamy wykonawcę i tytuł 10 najczęściej słuchanych utworów oraz nazwy 15 artystów. Okładki pobierają się z serwerów Apple. Możesz wyłączyć tę opcję.", /* TODO-PL: iTunes disclosure changed in en.ts, match it exactly */
    start: "Policz mój rok",
    phoneHint: "Masz ZIP na telefonie? Wybierz go tutaj. Plik zostanie odczytany na tym urządzeniu.",
    iosHint: "iPhone: w Mail przytrzymaj załącznik, wybierz „Zachowaj w Plikach”, a potem wróć i wskaż plik.",
    androidHint: "Android: pobrany ZIP znajdziesz w aplikacji Pliki, w folderze Pobrane.",
    remember: "Zapamiętaj oczekiwanie",
    remembered: "Zapamiętane. Po powrocie będzie tu pole wyboru pliku.",
    copyLink: "Kopiuj link",
    sendLink: "Wyślij link na telefon",
    shareTitle: "Wróć tutaj, gdy Google wyśle maila z Takeout",
    dockTitle: "Wybierz plik",
    coversOffline: "Brak internetu — okładki nie zostaną pobrane. Karty działają bez nich.",
    tooLargeWarn: "Duży plik może zająć za dużo pamięci telefonu.",
  },
  processing: {
    title: "Liczymy Twój rok",
    stages: {
      unzip: "Otwieranie archiwum",
      read: "Odczytywanie historii",
      compute: "Podliczanie roku",
      covers: "Pobieranie okładek",
      done: "Gotowe",
    },
    events: (c: number) => `${n(c)} ${plural(c, "zdarzenie", "zdarzenia", "zdarzeń")}`,
    cancel: "Anuluj",
    progressLabel: "Postęp",
    stillLocal: "Liczenie odbywa się na tym urządzeniu.",
  },
  errors: {
    "no-history": {
      t: "W ZIP-ie nie ma historii YouTube",
      d: "Być może w kroku 2 odznaczono „historię”. Utwórz nowy eksport i zaznacz tylko historię.",
      action: "Pokaż krok 2",
    },
    "not-takeout": {
      t: "To nie wygląda na plik z Takeout",
      d: "Wybierz ZIP pobrany z Google Takeout albo plik historii (.html lub .json) z jego wnętrza.",
      action: "Pokaż, jak pobrać plik",
    },
    "unsupported-format": {
      t: "Nie możemy odczytać tego formatu",
      d: "Takeout obsługuje różne języki i formaty. Wyeksportuj historię jako JSON: w Takeout otwórz „Wiele formatów” i wybierz JSON przy historii.",
      action: "Pokaż instrukcję",
    },
    "too-few-plays": {
      t: "Za mało muzyki na 12 kart",
      d: "W historii jest za mało odtworzeń muzyki z tego roku. Jeśli to się nie zgadza, sprawdź, czy wgrano wszystkie części ZIP-a.",
      action: "Pokaż instrukcję",
    },
    "read-failed": {
      t: "Nie udało się odczytać pliku",
      d: "Pobieranie mogło się nie zakończyć. Pobierz plik ponownie z maila od Google i spróbuj jeszcze raz.",
      action: "Pokaż, jak pobrać plik",
    },
    "too-large": {
      t: "Plik jest za duży na ten telefon",
      d: "To urządzenie ma za mało pamięci, by odczytać ten plik. Otwórz tę stronę na komputerze i wgraj go tam.",
      action: "Kopiuj link na komputer",
    },
    aborted: { t: "Przerwano", d: "", action: "" },
    tryAnother: "Wybierz inny plik",
  },
  warning: {
    title: "Eksport może być niepełny",
    months: (m: number, year: number) => `Historia obejmuje tylko ${n(m)} ${plural(m, "miesiąc", "miesiące", "miesięcy")} w ${year} roku.`,
    hint: "Jeśli Takeout podzielił eksport na części (…-001.zip, …-002.zip), wgraj je wszystkie naraz. Karty powstaną, ale wyniki mogą być zaniżone.",
    showAnyway: "Pokaż wyniki",
    addParts: "Dodaj części ZIP-a",
  },
  reveal: {
    unit: (year: number) => `minut słuchania w ${year} roku`,
    ready: "Twój rok jest gotowy",
    skip: "Dalej",
    aria: (min: string, year: number) => `${min} minut słuchania w ${year} roku. Twój rok jest gotowy.`,
  },
  player: {
    prev: "Poprzednia karta",
    next: "Następna karta",
    cardOf: (i: number, total: number, title: string) => `Karta ${i} z ${total}: ${title}`,
    cards: "Karty",
    share: (i: number) => `Udostępnij kartę ${i}`,
    shareShort: "Udostępnij",
    compare: "Porównaj",
    stats: "Statystyki",
    actions: "Akcje karty",
    customize: "Dostosuj",
    more: "Więcej",
    sample: "Dane przykładowe",
    pause: "Wstrzymaj",
    play: "Wznów",
    progress: "Postęp kart",
    loaded: (plays: string) => `Gotowe. W tym roku: ${plays} ${plural(Number(plays.replace(/\s/g, "")), "odtworzenie", "odtworzenia", "odtworzeń")}.`,
  },
  customize: {
    title: "Dostosuj",
    tone: "Ton",
    toneRoast: "Z przymrużeniem oka",
    toneClassic: "Na spokojnie",
    name: "Imię",
    nameHelp: "Pojawia się tylko na karcie porównania.",
    namePlaceholder: "np. Ola",
    palette: "Kolorystyka",
    regularYt: "Muzyka ze zwykłego YouTube",
    regularYtHelp: (c: number) => `Teledyski, sety DJ-skie i kanały Topic: +${n(c)} ${plural(c, "odtworzenie", "odtworzenia", "odtworzeń")}.`,
    regularYtUnavailable: "Aby zmienić to ustawienie, wgraj plik ponownie.",
    recomputing: "Przeliczanie…",
    language: "Język",
    paletteNames: { "wrapped-mix": "Mix", "yt-crimson": "Karmin", "acid-lime": "Limonka", ultraviolet: "Ultrafiolet", "cobalt-night": "Kobalt", "solar-cream": "Krem" } as Record<string, string>,
  },
  more: {
    title: "Więcej",
    newFile: "Wgraj inny plik",
    clear: "Usuń dane z tej przeglądarki",
    cleared: "Dane usunięto z tej przeglądarki.",
    autoAdvance: "Automatycznie zmieniaj karty",
  },
  share: {
    title: "Udostępnianie",
    format: "Format",
    stories: "Relacja 9:16",
    feed: "Post 4:5",
    shareCard: (i: number) => `Udostępnij kartę ${i}`,
    saveImage: "Zapisz obraz",
    saveHint: "Ta przeglądarka nie obsługuje udostępniania plików. Zapisz obraz, a potem opublikuj go z galerii.",
    preparing: "Przygotowywanie obrazu…",
    preview: (i: number) => `Podgląd karty ${i}`,
    pickCards: "Wybierz karty",
    selected: (c: number) => `Wybrane: ${n(c)} z 12`,
    shareSelected: (c: number) => `Udostępnij wybrane (${c})`,
    downloadSelected: (c: number) => `Pobierz wybrane (${c})`,
    downloadAll: "Pobierz wszystkie (ZIP)",
    rendering: (c: number, t: number) => `Przygotowywanie: ${c} z ${t}…`,
    shared: "Udostępniono.",
    saved: "Obraz zapisano.",
    zipped: "Pobrano ZIP z kartami.",
    failed: "Nie udało się przygotować obrazu. Spróbuj ponownie.",
  },
  boundary: {
    title: "Ta karta nie zadziałała",
    body: "To błąd po naszej stronie, nie w Twoim pliku.",
    retry: "Spróbuj ponownie",
    another: "Wybierz inny plik",
  },
  wizard: {
    stepsLabel: "Kroki do podsumowania",
    progress: (i: number, total: number) => `Krok ${i} z ${total}`,
    beforeStart: "Zanim zaczniesz",
    announce: (i: number, total: number, title: string) => `Krok ${i} z ${total}: ${title}`,
    announceIntro: (title: string) => `Zanim zaczniesz: ${title}`,
    stateDone: "Zrobione",
    stateCurrent: "Bieżący krok",
    stateNext: "Następny krok",
    next: "Dalej",
    back: "Wstecz",
    haveFile: "Mam już plik",
    goTo: (title: string) => `Przejdź do: ${title}`,
    titles: [
      "Jak to działa",
      "Otwórz Google Takeout",
      "Zostaw tylko historię",
      "Utwórz eksport",
      "Wgraj plik",
      "Policz i zobacz wyniki",
    ],
    intro: {
      title: "Podsumuj rok na swoim urządzeniu",
      body: "Pobierz historię z Google i wgraj ją tutaj. Całość zajmuje około 5 minut, głównie przez oczekiwanie na maila od Google. Zobacz, co dzieje się z plikiem.",
      start: "Zaczynamy",
    },
    open: {
      body: "Otwórz Google Takeout. Eksport obejmie tylko dane YouTube, bez Zdjęć Google, Dysku i Gmaila. Takeout otworzy się w nowej karcie, a ta instrukcja zostanie tutaj.",
      cta: "Otwórz Google Takeout",
      signIn: "Google może poprosić o zalogowanie. To oficjalna strona Google.",
    },
    keep: {
      opened: "Czy Google Takeout otworzył się w nowej karcie?",
      openAgain: "Otwórz ponownie",
      body: "Kliknij „Wszystkie dane YouTube są uwzględnione”, potem „Odznacz wszystko”. Zostaw zaznaczoną opcję „Historia” i kliknij „OK”. Eksport zmniejszy się z gigabajtów do kilku megabajtów.",
      inTitle: "Co znajdzie się w pliku",
      inBody: "Lista obejrzanych filmów i słuchanych utworów oraz wyszukiwań, z datą i godziną. Odczytujemy tylko listę odtworzeń.",
      outTitle: "Czego w nim nie ma",
      outBody: "Haseł, maili, zdjęć, wiadomości ani kontaktów. Ten eksport ich nie obejmuje.",
    },
    export: {
      body: "Przewiń na dół i kliknij „Następny krok”, a potem „Utwórz eksport”. Gdy plik będzie gotowy, Google wyśle e-mail — zwykle po kilku minutach. Pobierz ZIP z wiadomości i go nie rozpakowuj.",
      wait: "Mail zwykle przychodzi po kilku minutach.",
    },
    upload: {
      body: "Wybierz ZIP z maila od Google. Możesz wgrać kilka części naraz albo sam plik historii (.html lub .json).",
      dockHint: "Wybierz plik w panelu po prawej.",
      proofTitle: "Chcesz to sprawdzić?",
      proofBody: "Wyłącz Wi-Fi i transmisję danych, a potem wgraj plik. Historia nadal się policzy — do tego nie potrzeba internetu.",
      proofOffline: "Nie ma połączenia z internetem. Liczenie działa także offline.",
    },
    count: {
      body: "Przeglądarka odczyta plik i policzy Twój rok. Potem pojawi się pierwsza karta.",
      idle: "Ten krok rozpocznie się po wgraniu pliku w kroku 4.",
    },
  },
  trust: {
    title: "Twoje dane",
    items: [
      {
        t: "Odczyt na tym urządzeniu",
        d: "Przeglądarka otwiera plik i wykonuje wszystkie obliczenia. Nie mamy serwera, na który mogłaby trafić historia.",
      },
      {
        t: "Bez konta i śledzenia",
        d: "Nie prosimy o rejestrację ani adres e-mail. Nie używamy analityki ani ciasteczek śledzących.",
      },
      {
        t: "Okładki są opcjonalne",
        d: "Plik historii zostaje w przeglądarce. Do wyszukiwarki iTunes wysyłamy wykonawcę i tytuł 10 najczęściej słuchanych utworów oraz nazwy 15 artystów; okładki pobierają się z serwerów Apple. Możesz wyłączyć tę opcję.", /* TODO-PL: iTunes disclosure changed in en.ts, match it exactly */
      },
    ],
    check: "Sprawdź: wyłącz internet przed wgraniem pliku.",
    stays: "Wynik zostaje w tej przeglądarce. Możesz go usunąć jednym przyciskiem.",
  },
  stats: {
    title: "Twój rok w liczbach",
    close: "Zamknij statystyki",
    kpiMinutes: "minut słuchania",
    kpiPlays: "odtworzeń",
    kpiArtists: "artystów",
    kpiDays: "dni z muzyką",
    estimate: "szacunek",
    monthly: "Odtworzenia w miesiącach",
    hours: "Odtworzenia według godziny",
    weekdays: "Odtworzenia w dni tygodnia",
    peak: (label: string) => `Najwięcej: ${label}`,
    hourLabel: (h: number) => `${String(h).padStart(2, "0")}:00`,
    showTable: "Pokaż tabelę",
    hideTable: "Ukryj tabelę",
    colLabel: "Kiedy",
    colPlays: "Odtworzenia",
    barValue: (label: string, v: string) => `${label}: ${v} ${plural(Number(v.replace(/\s/g, "")), "odtworzenie", "odtworzenia", "odtworzeń")}`,
    rankings: "Twoje rankingi",
    tabArtists: (c: number) => `Artyści (${n(c)})`,
    tabTracks: (c: number) => `Utwory (${n(c)})`,
    tabGenres: (c: number) => `Gatunki (${n(c)})`,
    searchArtists: "Szukaj artystów lub gatunków",
    searchTracks: "Szukaj utworów lub artystów",
    searchGenres: "Szukaj gatunków lub artystów",
    clearSearch: "Wyczyść wyszukiwanie",
    results: (c: number) => `${n(c)} ${plural(c, "wynik", "wyniki", "wyników")}`,
    noResults: (q: string) => `Brak wyników dla „${q}”.`,
    plays: (c: number) => `${n(c)} ${plural(c, "odtworzenie", "odtworzenia", "odtworzeń")}`,
    hoursValue: (h: number) => `${n(h)} godz.`,
    minutesValue: (m: number) => `${n(m)} min`,
    tracksValue: (c: number) => `${n(c)} ${plural(c, "utwór", "utwory", "utworów")}`,
    shareOfTop: "Wynik względem lidera",
    loopsTitle: "Utwory słuchane w kółko",
    loopsBody: (sessions: number, extra: number) =>
      `${n(sessions)} ${plural(sessions, "sesja", "sesje", "sesji")} powtarzania. Około ${n(extra)} dodatkowych odtworzeń, których Takeout nie zapisuje.`,
    how: {
      title: "Jak liczymy",
      exactTitle: "Dane bez szacowania",
      exact: [
        "Odtworzenia: każde rozpoczęcie utworu zapisane w historii, trwające co najmniej 10 sekund.",
        "Artyści, utwory, dni z muzyką i serie odtworzeń.",
        "Pora dnia i dzień tygodnia na podstawie daty każdego odtworzenia.",
      ],
      estimateTitle: "Szacunki",
      estimate: [
        "Minuty. Takeout zapisuje początek utworu, nie czas słuchania. Szacujemy go na podstawie przerwy do kolejnego odtworzenia.",
        "Pominięcia: odtworzenie, po którym w ciągu 10 sekund zaczyna się kolejne.",
        "Powtórki. Takeout zapisuje utwór odtworzony w pętli raz, więc szacujemy liczbę powtórek na podstawie przerw odpowiadających długości utworu.",
        "Gatunki na podstawie wbudowanej listy artystów i scen muzycznych, a przy włączonych okładkach także danych iTunes.",
      ],
      sources: (ytm: string, yt: string) =>
        `W tym roku: ${ytm} odtworzeń z YouTube Music i ${yt} muzycznych odtworzeń ze zwykłego YouTube (teledyski, sety DJ-skie, kanały Topic).`,
    },
  },
  compare: {
    title: "Porównaj gust ze znajomą osobą",
    close: "Zamknij porównanie",
    you: "Ty",
    friendSlot: "Znajoma osoba",
    yourName: "Imię na karcie",
    namePlaceholder: "np. Ola",
    defaultName: "Ja",
    steps: [
      { t: "Wyślij zaproszenie", d: "Link zawiera krótkie podsumowanie Twojego roku." },
      { t: "Druga osoba wgrywa plik", d: "Otwiera link i tworzy własne podsumowanie." },
      { t: "Zobaczcie wynik", d: "Wspólna karta pokaże, jak dobrze pasują do siebie Wasze gusta." },
    ],
    invite: "Wyślij zaproszenie",
    copyLink: "Kopiuj link",
    linkCopied: "Link skopiowany",
    shareTitle: "Jak podobne są nasze gusta muzyczne?",
    shareText: "Otwórz link, dodaj podsumowanie z YouTube Music i porównajmy nasze gusta.",
    containsTitle: "Co zawiera link",
    contains: [
      "Podane wyżej imię",
      "25 najczęściej słuchanych artystów i 10 utworów wraz z liczbą odtworzeń",
      "Minuty i kilka podsumowań: odtworzenia, średnia dzienna, wskaźnik ukończenia, wiek muzyczny i wskaźnik pominięć",
      "Słuchawkowy archetyp",
    ],
    containsNote: "Link nie zawiera niczego więcej z historii. Dane są za znakiem #, którego przeglądarka nie wysyła na serwer.",
    example: "Przykład",
    exampleCaption: "Tak będzie wyglądać wspólna karta",
    pasteTitle: "Masz link od znajomej osoby?",
    pasteBody: "Wklej go, aby od razu zobaczyć porównanie.",
    pasteLabel: "Link lub kod od drugiej osoby",
    pastePlaceholder: "Wklej link lub kod",
    pasteCta: "Porównaj",
    pasteError: "To nie wygląda na link do porównania. Sprawdź, czy został skopiowany w całości.",
    sample: "Wypróbuj na przykładzie",
    match: "zgodności",
    matchAria: (pct: number, a: string, b: string) => `Dopasowanie gustów ${a} i ${b}: ${pct}%`,
    sharedArtists: "Wspólni artyści",
    noShared: "Brak wspólnych artystów w pierwszej 25.",
    share: "Udostępnij kartę",
    save: "Zapisz kartę",
    rendering: "Przygotowywanie karty…",
    again: "Porównaj z inną osobą",
    shared: "Kartę udostępniono.",
    saved: "Kartę zapisano.",
    copyFailed: "Nie udało się skopiować. Zaznacz link i skopiuj go ręcznie.",
    failed: "Nie udało się przygotować karty. Spróbuj ponownie.",
  },

  privacy: {
    title: "Privacy and information", /* TODO-PL */
    linkLabel: "Privacy and information", /* TODO-PL */
    more: "More about privacy", /* TODO-PL */
    close: "Close privacy page", /* TODO-PL */
    contents: "On this page", /* TODO-PL */
    intro: "What this app does with your data, in plain terms. The short version: your history file is read in your browser and is not uploaded to us.", /* TODO-PL */
    who: {
      t: "Who runs this", /* TODO-PL */
      body: `${BRAND.name} is a personal project by ${BRAND.author}.`, /* TODO-PL */
      contact: "Questions or requests:", /* TODO-PL */
    },
    file: {
      t: "What is read from your file", /* TODO-PL */
      items: [
        "Only your YouTube and YouTube Music watch history is read. For each entry that means the title, the channel or artist, the link, the date and time, and whether it was an ad. Anything else in the ZIP is left unopened.", /* TODO-PL */
        "Reading and counting happen in your browser, in a background thread (a Web Worker). The file is not uploaded to any server of ours. The app has nowhere to upload it to.", /* TODO-PL */
        "The parsed history stays in memory while this tab is open, so the numbers can be recalculated. It is gone when you close or reload the tab.", /* TODO-PL */
        "You can check this yourself: turn off your internet connection before you add the file. Counting still works.", /* TODO-PL */
      ],
    },
    covers: {
      t: "Album covers from Apple (optional)", /* TODO-PL */
      items: [
        "If the covers switch is on, your browser sends up to 25 search requests straight to Apple's iTunes Search when your year is counted. Ten of them carry the artist and title of one of your top 10 tracks. Up to fifteen carry the name of one of your top 15 artists, together with the title of your most-played track by that artist.", /* TODO-PL */
        "Apple answers with a cover image address, a release year and a genre. Your browser then downloads the cover images from Apple's servers. As with any web request, Apple sees your IP address and the address of this site.", /* TODO-PL */
        "Nothing else from your history is sent. The covers are saved with your result in this browser, so they are not fetched again when you reopen it.", /* TODO-PL */
        "The same lookup runs again if you switch “Music from regular YouTube” on or off, because that recalculates your year.", /* TODO-PL */
        "To turn it off, switch off “Fetch album covers from iTunes” here or in the upload step, before your year is counted. The cards work without covers.", /* TODO-PL */
      ],
      switchHelp: "Applies the next time your year is counted. Covers already saved with your result stay until you delete it.", /* TODO-PL */
    },
    stored: {
      t: "What stays in this browser", /* TODO-PL */
      items: [
        "Your result: the computed summary behind the cards and stats (totals, rankings, charts and any covers). It is kept in this browser's IndexedDB so the page can reopen it. The history file itself is not saved.", /* TODO-PL */
        "Your settings, in localStorage: language, tone, palette, the name you typed, auto-advance, image format, and the covers and regular-YouTube switches.", /* TODO-PL */
        "Your place in the setup, in localStorage: which step you were on, and the time you asked the app to remember that you are waiting for Google's email.", /* TODO-PL */
        "None of this is sent anywhere.", /* TODO-PL */
      ],
      deleteBody: "“Delete my data from this browser” is one click, here or in the ••• menu. It removes your result, your name and your place in the setup. Preferences such as language and palette stay. Clearing this site's data in your browser settings removes everything.", /* TODO-PL */
      nothingSaved: "No result is saved in this browser right now.", /* TODO-PL */
    },
    link: {
      t: "The comparison link", /* TODO-PL */
      items: [
        "The link you send carries the name you typed, your top 25 artists and top 10 tracks with play counts, your minutes, a few totals (plays, daily average, completion rate, music age, skip rate) and your listener archetype.", /* TODO-PL */
        "This summary is written into the link itself, after the # sign. Browsers do not send that part to a server when the link is opened, so it does not reach us or the hosting provider.", /* TODO-PL */
        "It is not encrypted. Anyone who has the link can read the summary, and so can the app you send it through. Send it only to people you are happy to show it to.", /* TODO-PL */
        "When you open a friend's link, their summary is read in your browser to build the comparison. It is not saved.", /* TODO-PL */
      ],
    },
    none: {
      t: "No account, cookies, analytics or ads", /* TODO-PL */
      items: [
        "There is no sign-up, and the app does not ask for your email address.", /* TODO-PL */
        "It sets no cookies and loads no analytics, advertising or tracking scripts.", /* TODO-PL */
        "Fonts and icons are served together with the app, not from a third party.", /* TODO-PL */
        "The only requests the app makes to other companies are the optional cover lookups described above. Links to Google Takeout and to the author's sites take you there only when you click them.", /* TODO-PL */
      ],
    },
    host: {
      t: "Server logs", /* TODO-PL */
      body: "The app is a set of static files. Like any website, the company that hosts it may keep standard technical logs of requests: IP address, time, and which file was asked for. Those logs cannot contain your history file or your result, because neither is sent.", /* TODO-PL */
    },
    estimates: {
      t: "What is an estimate", /* TODO-PL */
      body: "Minutes and a few other figures are estimates, because Takeout records when something started playing, not for how long. This is what is counted exactly and what is worked out.", /* TODO-PL */
    },
    independent: {
      t: "Independent project", /* TODO-PL */
      body: `${BRAND.name} is an independent project. It is not affiliated with, endorsed by or sponsored by Google, YouTube, Apple or Spotify. YouTube, YouTube Music, Google Takeout, iTunes, Apple and Spotify are trademarks of their respective owners.`, /* TODO-PL */
    },
  },

  loading: "Wczytywanie…",
  demoFailed: "Nie udało się wczytać przykładowych danych.",
};

export type Dict = typeof pl;
