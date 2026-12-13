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
  /** Card titles by card id (src/lib/cards/pool.ts STORY_ORDER). */
  slideTitles: {
    "intro": "Rok bez filtra",
    "minutes": "Minuty, które się uzbierały",
    "microgenres": "Mikrogatunki i nagłe zwroty",
    "cities": "Miasta i nocne odsłuchy",
    "eras": "Wiek muzyczny i muzyczne epoki",
    "top-artist": "Quiz i numer jeden",
    "top-artists": "Twoja top piątka",
    "top-tracks": "Pięć utworów na pętli",
    "obsessions": "Maratony i rekordy",
    "personality": "Archetyp i czerwone flagi",
    "discoveries": "Nowe odkrycia i starzy znajomi",
    "summary": "Rok w jednej karcie",
  } as Record<string, string>,
  landing: {
    titleA: "Spotify ma Wrapped.",
    titleB: "YouTube Music ma… no właśnie.",
    sub: "Wybierz historię z Google Takeout i zobacz 12 kart o swoim roku: minuty, muzyczne obsesje, utwory na pętli i Twój archetyp. Wszystko liczy się w przeglądarce.",
    cta: "Zobacz swój rok",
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
        t: "Wzbogacanie danych (opcjonalne)",
        d: "Plik historii zostaje w przeglądarce, a podsumowanie liczy się na urządzeniu. Przy włączonym wzbogacaniu wysyłamy do naszego serwera nazwy wykonawców, tytuły utworów i wybrane ID, aby pobrać gatunki, zdjęcia, okładki i dokładniejsze minuty. Możesz wyłączyć tę opcję.",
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
    returnLine: (min: string) => `Eksport już jest. Czas czekania: ${min}. Spotify robi podsumowanie od ręki.`,
    elapsed: (mins: number) =>
      mins < 60
        ? `${n(Math.max(1, mins))} min`
        : mins < 60 * 48
          ? `${n(Math.round(mins / 60))} ${plural(Math.round(mins / 60), "godzina", "godziny", "godzin")}`
          : `${n(Math.round(mins / 1440))} ${plural(Math.round(mins / 1440), "dzień", "dni", "dni")}`,
    dropTitle: "Przeciągnij tu ZIP z Takeout",
    dropTitleTouch: "Wybierz plik",
    dropOr: "albo wybierz plik z urządzenia",
    dropFormats: "Wybierz ZIP z Takeout (może składać się z kilku części) albo sam plik historii .html lub .json. ZIP-a nie rozpakowuj.",
    dropActive: "Upuść plik",
    filesCount: (c: number) => `${n(c)} ${plural(c, "plik", "pliki", "plików")}`,
    replace: "Zmień",
    removeFile: (name: string) => `Usuń ${name}`,
    covers: "Wzbogacaj danymi z internetu",
    coversHelp: "Przeglądarka pobiera publiczną bazę i sama szuka w niej wykonawców, utworów i filmów z Twojej historii. O brakujące pyta serwer, mieszając je z losowymi pozycjami. Wzbogacanie możesz wyłączyć.",
    start: "Policz mój rok",
    consent: "Klikając „Policz mój rok”, akceptujesz {privacy} i — jeśli wzbogacanie jest włączone — {youtube}.",
    consentOff: "Klikając „Policz mój rok”, akceptujesz {privacy}.",
    consentPrivacy: "zasady prywatności Bootleg",
    consentYoutube: "Warunki korzystania z YouTube",
    phoneHint: "Masz ZIP na telefonie? Wybierz go tutaj. Plik zostanie odczytany na tym urządzeniu.",
    iosHint: "iPhone: w Mail przytrzymaj załącznik, wybierz „Zachowaj w Plikach”, a potem wróć i wskaż plik.",
    androidHint: "Android: pobrany ZIP znajdziesz w aplikacji Pliki, w folderze Pobrane.",
    remember: "Zapamiętaj oczekiwanie",
    remembered: "Gotowe. Gdy wrócisz, będzie tu czekać wybór pliku.",
    copyLink: "Kopiuj link",
    sendLink: "Wyślij link na telefon",
    shareTitle: "Wróć tutaj, gdy Google wyśle maila z Takeout",
    dockTitle: "Wybierz plik",
    coversOffline: "Bez internetu wzbogacanie nie zadziała, ale karty i tak działają.",
    tooLargeWarn: "Duży plik może nie zmieścić się w pamięci telefonu.",
  },
  enrich: {
    limitTitle: "Skończył się dzienny limit zapytań",
    limitBody: (time: string) => `Wzbogacanie wznowi się o ${time}. Postęp jest zapisany — przy następnej wizycie wzbogacanie wróci samo.`,
    queueTitle: "Sprawdzamy nowych wykonawców",
    queueBody: (minutes: number) => `To może potrwać jeszcze ok. ${minutes} min. Postęp jest zapisany.`,
    errorTitle: "Nie udało się połączyć z serwerem",
    errorBody: "Po trzech próbach nadal brak połączenia. Spróbuj ponownie.",
    retry: "Spróbuj ponownie",
    showNow: "Pokaż teraz z częściową analizą",
    minutesNote: "Minuty na kartach są teraz szacowane i poprawią się po zakończeniu wzbogacania.",
    progress: (done: number, total: number) => `${done} z ${total}`,
    sourcesLabel: "Dane o muzyce: ",
  },
  processing: {
    title: "Podliczamy Twój rok",
    stages: {
      unzip: "Otwieranie pliku ZIP",
      read: "Odczytywanie historii",
      compute: "Podliczanie roku",
      covers: "Wzbogacanie danych",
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
    year: "Rok",
    yearHelp: "Na liście są tylko lata z wystarczającą liczbą odtworzeń.",
    enriching: "Pobieranie zdjęć i gatunków…",
    enrichLater: "Zdjęcia i gatunki z tego roku pojawią się później.",
    channels: "Kanały liczone jako muzyka",
    channelsHelp: "Wybraliśmy kanały ze zwykłego YouTube, które wyglądają na muzyczne. Wyłącz te, które nie pasują.",
    channelPlays: (c: number, year: number) => `${n(c)} ${plural(c, "odtworzenie", "odtworzenia", "odtworzeń")} w ${year} roku`,
    loading: "Wczytywanie…",
    reupload: "Aby zmienić rok lub kanały, wgraj plik ponownie.",
    reuploadButton: "Wgraj plik",
    changeFailed: "Nie udało się wprowadzić zmiany. Spróbuj ponownie.",
    cards: "Cards", // PL-TODO
    cardsHelp: "Cards without enough data this year are skipped. Switch any card on or off.", // PL-TODO
    cardNoData: "No data this year", // PL-TODO
    cardTopUp: "Added so you get at least 5 cards", // PL-TODO
    /** Why a card is skipped or greyed out, by reason key from src/lib/cards/pool.ts. */
    cardReasons: {
      "minutes.none": "No listening time this year", // PL-TODO
      "microgenres.none": "No genre data", // PL-TODO
      "microgenres.low": "Not enough genre data", // PL-TODO
      "cities.none": "No city data", // PL-TODO
      "cities.low": "Not enough city data", // PL-TODO
      "eras.none": "Music in fewer than two seasons", // PL-TODO
      "eras.low": "Too few release years", // PL-TODO
      "top-artist.none": "Not enough artists", // PL-TODO
      "top-artists.none": "Not enough artists", // PL-TODO
      "top-tracks.none": "Not enough tracks", // PL-TODO
      "obsessions.none": "No listening sessions", // PL-TODO
      "obsessions.low": "No long listening sessions", // PL-TODO
      "personality.none": "No archetype data", // PL-TODO
      "personality.low": "Too few plays for an archetype", // PL-TODO
      "discoveries.none": "No new artists this year", // PL-TODO
      "discoveries.low": "Few new artists this year", // PL-TODO
      "discoveries.firstYear": "First year on record, so every artist is new", // PL-TODO
    } as Record<string, string>,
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
    selected: (c: number, total: number) => `Wybrane: ${n(c)} z ${n(total)}`,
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
    title: "Coś poszło nie tak z tą kartą",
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
      body: "Pobierz historię z Google i wgraj ją tutaj. Zwykle zajmuje to około 5 minut, głównie przez czekanie na e-mail od Google. Zobacz, co dzieje się z plikiem.",
      start: "Zaczynamy",
    },
    open: {
      body: "Otwórz Google Takeout. Eksport obejmie tylko dane YouTube, bez Zdjęć Google, Dysku i Gmaila. Google Takeout otworzy się w nowej karcie, a instrukcja zostanie tutaj.",
      cta: "Otwórz Google Takeout",
      signIn: "Google może poprosić o zalogowanie. To oficjalna strona Google.",
    },
    keep: {
      opened: "Czy Google Takeout otworzył się w nowej karcie?",
      openAgain: "Otwórz ponownie",
      body: "Kliknij „Wszystkie dane YouTube są uwzględnione”, a potem „Odznacz wszystko”. Zaznacz tylko „Historię” i kliknij „OK”. Dzięki temu eksport zmniejszy się z gigabajtów do kilku megabajtów.",
      inTitle: "Co znajdzie się w pliku",
      inBody: "Lista obejrzanych filmów i słuchanych utworów oraz wyszukiwań, z datą i godziną. Odczytujemy tylko listę odtworzeń.",
      outTitle: "Czego w nim nie ma",
      outBody: "Haseł, maili, zdjęć, wiadomości ani kontaktów. Ten eksport ich nie obejmuje.",
    },
    export: {
      body: "Przewiń na dół i kliknij „Następny krok”, a potem „Utwórz eksport”. Google wyśle e-mail, gdy plik będzie gotowy — zwykle po kilku minutach. Pobierz ZIP z wiadomości. Nie rozpakowuj go.",
      wait: "Mail zwykle przychodzi po kilku minutach.",
    },
    upload: {
      body: "Wybierz ZIP z e-maila od Google. Jeśli eksport ma kilka części, zaznacz je wszystkie. Możesz też wybrać sam plik historii (.html lub .json).",
      dockHint: "Wybierz plik w panelu po prawej.",
      proofTitle: "Chcesz to sprawdzić?",
      proofBody: "Wyłącz Wi-Fi i transmisję danych, a potem wgraj plik. Historia nadal się policzy — do tego nie potrzeba internetu.",
      proofOffline: "Nie ma połączenia z internetem. Liczenie działa także offline.",
    },
    count: {
      body: "Przeglądarka odczyta plik i podliczy Twój rok. Potem pokaże pierwszą kartę.",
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
        t: "Wzbogacanie jest opcjonalne",
        d: "Plik historii zostaje w przeglądarce, a podsumowanie liczy się na urządzeniu. Przy włączonym wzbogacaniu wysyłamy nazwy wykonawców, tytuły utworów i wybrane ID do naszego serwera — paczki zawierają też przynęty. Możesz wyłączyć tę opcję.",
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
        "Gatunki pochodzą ze wspólnej pamięci tworzonej na podstawie źródeł, a gdy ich brakuje — z wbudowanej listy artystów i scen muzycznych.",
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
    noShared: "Nie macie wspólnych artystów w Top 25.",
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
    title: "Prywatność i informacje",
    linkLabel: "Prywatność i informacje",
    more: "Więcej o prywatności",
    close: "Zamknij stronę prywatności",
    contents: "Na tej stronie",
    intro: "Co aplikacja robi z Twoimi danymi? W skrócie: plik historii jest odczytywany w Twojej przeglądarce i nie trafia do nas.",
    who: {
      t: "Kto prowadzi projekt",
      body: `${BRAND.name} to projekt autorstwa ${BRAND.author}.`,
      contact: "Pytania i prośby:",
    },
    file: {
      t: "Odczyt pliku",
      items: [
        "Odczytywana jest tylko historia oglądania YouTube i YouTube Music. Z każdego wpisu odczytywane są: tytuł, kanał lub wykonawca, link, data i godzina oraz informacja, czy była to reklama. Pozostałe pliki w ZIP-ie nie są otwierane.",
        "Odczyt i obliczenia odbywają się w Twojej przeglądarce, w wątku działającym w tle (Web Worker). Plik historii ani wynik nie są wysyłane na nasz serwer. Serwer służy wyłącznie do wzbogacania danych.",
        "Odczytana historia pozostaje w pamięci, gdy ta karta jest otwarta, aby można było ponownie obliczyć wyniki. Znika po zamknięciu lub ponownym wczytaniu karty.",
        "Możesz to sprawdzić: wyłącz internet przed dodaniem pliku. Obliczenia nadal będą działać.",
      ],
    },
    covers: {
      t: "Wzbogacanie danych (opcjonalne)",
      items: [
        "Przy włączonym wzbogacaniu przeglądarka pobiera całą wspólną pamięć i sama sprawdza, których pozycji w niej nie ma. Do serwera wysyła tylko nowe pozycje: pełną nazwę wykonawcy, do 3 tytułów utworów i ID kanałów, wykonawcę i tytuł utworu oraz ID filmów z YouTube. Służy to do pobrania gatunków, scen i miast, zdjęć, okładek, roku wydania i dokładniejszych minut.",
        "Wysyłane dane trafiają do Cloudflare Workera pod adresem bootleg.kolbusz.xyz. Są w treści zapytania, nie w adresie.",
        "Każda paczka zawiera co najmniej tyle przynęt, ile prawdziwych pozycji; przy ponowieniu te same pozycje dostają te same przynęty. Gdy przynęt jest mało, aplikacja wysyła mniejsze paczki. Pozycje nowe dla pamięci mogą się wyróżniać, bo przynęty pochodzą ze znanych pozycji.",
        "Wspólna pamięć jest opublikowana jako publiczne pliki na naszej stronie i każdy może je pobrać. Przeglądarka pobiera całość, żeby zestaw plików nie zdradzał, czego słuchasz. Cloudflare widzi adres IP i czas pobrania, jak przy każdym pliku strony; my nie zapisujemy, kto pobierał.",
        "Nie wysyłamy liczby odtworzeń, dat ani godzin. Serwer nie zapisuje adresu IP ani tego, kto pytał — ogranicznik tempa używa IP tylko w pamięci, bez zapisu. Fakty o wykonawcach, utworach i filmach trafiają do wspólnej pamięci dla wszystkich, bez informacji, kto o nie pytał.",
        "Dane pochodzą z MusicBrainz (tagi na licencji CC BY-NC-SA), Wikidaty, Deezera (zdjęcia, okładki, albumy, długości, rok wydania i goście), Last.fm (tagi, tylko przez pierwszy miesiąc) oraz YouTube Data API (prawdziwe długości filmów). Długości z YouTube są przechowywane najwyżej 30 dni.",
        "Wzbogacanie wyłączysz przełącznikiem — zmiana zadziała przy następnym liczeniu roku, a zapisany wynik z danymi zostanie, dopóki go nie usuniesz. Bez wzbogacania karty działają, ale bez gatunków, miast, zdjęć i dokładnych minut (minuty są wtedy szacowane).",
      ],
      switchHelp: "Zmiana zadziała przy następnym liczeniu roku, a zapisany wynik z danymi zostanie, dopóki go nie usuniesz.",
    },
    sources: {
      t: "Źródła danych i licencje",
      items: [
        "MusicBrainz: tagi są dostępne na licencji CC BY-NC-SA 3.0. Przypisania gatunków zbudowane z tych tagów udostępniamy na tej samej licencji.",
        "Wikidata: dane są dostępne na licencji CC0.",
        "Deezer: źródło zdjęć wykonawców, okładek, albumów, długości utworów, roku wydania i informacji o gościach.",
        "Last.fm: źródło tagów. Materiały Last.fm są powered by AudioScrobbler and Last.fm.",
        "YouTube: korzystamy z YouTube API Services, aby poznać prawdziwe długości filmów. Korzystając ze wzbogacania, akceptujesz Warunki korzystania z YouTube; obowiązuje Cię też Polityka prywatności Google.",
      ],
      ytTerms: "Warunki korzystania z YouTube",
      googlePrivacy: "Polityka prywatności Google",
    },
    stored: {
      t: "Dane w tej przeglądarce",
      items: [
        "Twój wynik: obliczone podsumowanie, na podstawie którego powstają karty i statystyki (sumy, rankingi, wykresy i ewentualne okładki). Jest przechowywane w IndexedDB tej przeglądarki, aby strona mogła je ponownie otworzyć. Sam plik historii nie jest zapisywany.",
        "Twoje ustawienia w localStorage: język, ton, paleta, wpisana nazwa, automatyczne przechodzenie dalej, format obrazu oraz opcje okładek i muzyki ze zwykłego YouTube.",
        "Miejsce w konfiguracji w localStorage: aktualny krok oraz czas poproszenia aplikacji o zapamiętanie, że czekasz na e-mail od Google.",
        "Postęp wzbogacania zapisuje się w IndexedDB tej przeglądarki: odpowiedzi o wykonawcach i utworach oraz długości filmów. W localStorage zapisuje się znacznik „wzbogacanie w toku”; opcja „Usuń moje dane” usuwa oba te zapisy.",
        "Te dane nie są nigdzie wysyłane.",
      ],
      deleteBody: "Opcja „Usuń moje dane z tej przeglądarki” jest dostępna tutaj lub w menu ••• i wymaga jednego kliknięcia. Usuwa Twój wynik, nazwę i miejsce w konfiguracji. Ustawienia, takie jak język i paleta, pozostają. Usunięcie danych tej strony w ustawieniach przeglądarki usuwa wszystko.",
      nothingSaved: "W tej przeglądarce nie ma teraz zapisanego wyniku.",
    },
    link: {
      t: "Link do porównania",
      items: [
        "Wysyłany link zawiera wpisaną przez Ciebie nazwę, 25 najpopularniejszych artystów i 10 najpopularniejszych utworów wraz z liczbą odtworzeń, liczbę minut, kilka podsumowań (odtworzenia, średnią dzienną, wskaźnik ukończenia, wiek muzyczny i wskaźnik pomijania) oraz Twój archetyp słuchacza.",
        "Podsumowanie jest zapisane w samym linku, po znaku #. Po otwarciu linku przeglądarka nie wysyła tej części na serwer, więc nie trafia ona do nas ani do dostawcy hostingu.",
        "Link nie jest szyfrowany. Każda osoba, która go ma, może odczytać podsumowanie. Może je też odczytać aplikacja, przez którą wysyłasz link. Udostępniaj go tylko osobom, którym chcesz pokazać te dane.",
        "Po otwarciu linku znajomej osoby jej podsumowanie jest odczytywane w Twojej przeglądarce, aby utworzyć porównanie. Nie jest zapisywane.",
      ],
    },
    none: {
      t: "Bez konta, śledzenia i reklam",
      items: [
        "Nie musisz się rejestrować. Aplikacja nie prosi o Twój adres e-mail.",
        "Aplikacja nie zapisuje plików cookie ani nie wczytuje skryptów analitycznych, reklamowych ani śledzących.",
        "Czcionki i ikony są dostarczane razem z aplikacją, a nie z zewnętrznego serwera.",
        "Przy włączonym wzbogacaniu przeglądarka wysyła zapytania do naszego serwera, a zdjęcia wykonawców i okładki pobiera bezpośrednio z Deezera, zaś miniatury filmów z YouTube. Deezer i YouTube widzą wtedy Twój adres IP, tak jak przy pobieraniu każdego obrazka z internetu. Linki do Google Takeout i stron autora prowadzą do tych stron dopiero po ich kliknięciu.",
      ],
    },
    host: {
      t: "Logi serwera",
      body: "Strona składa się z plików statycznych i serwera do wzbogacania. Cloudflare, jak każdy hosting, może przechowywać standardowe logi techniczne zapytań: adres IP, czas i adres zapytania. Nie zapisujemy treści zapytań, takich jak nazwy wykonawców i tytuły utworów; plik historii ani wynik nie trafiają na serwer.",
    },
    estimates: {
      t: "Wyniki szacunkowe",
      body: "Liczba minut i kilka innych wartości to szacunki, ponieważ Takeout zapisuje moment rozpoczęcia odtwarzania, a nie jego długość. Niektóre dane są liczone dokładnie, a inne wyliczane.",
    },
    independent: {
      t: "Niezależny projekt",
      body: `${BRAND.name} to niezależny projekt. Nie jest powiązany z Google, YouTube, Spotify, Deezerem, Last.fm, MusicBrainz ani Wikidatą. YouTube, YouTube Music, Google Takeout i Spotify są znakami towarowymi ich właścicieli.`,
    },
  },

  loading: "Wczytywanie…",
  demoFailed: "Nie udało się wczytać przykładowych danych.",
  copyNotice: "Nieoficjalna kopia. Oryginał:",
};

export type Dict = typeof pl;
