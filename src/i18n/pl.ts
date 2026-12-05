import { BRAND } from "../config/brand";

const nf = new Intl.NumberFormat("pl-PL");
/** Polish thousands separator as a non-breaking space (matches the cards). */
const n = (v: number) => nf.format(v).replace(/\s/g, " ");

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
    noFile: "Nie masz jeszcze pliku? Pokażę, jak go zdobyć w 2 minuty",
    phoneHint: "ZIP przyszedł na telefon? Możesz go wgrać stąd, liczymy go na tym urządzeniu.",
    iosHint: "iPhone: Mail → przytrzymaj załącznik → Zachowaj w Plikach → wróć i wybierz plik.",
    androidHint: "Android: pobrany ZIP jest w aplikacji Pliki, w folderze Pobrane.",
    tooLargeWarn: "To duży plik. Na telefonie liczenie może się nie zmieścić w pamięci.",
  },
  guide: {
    title: "Jak zdobyć plik z Takeout",
    intro: "Trzy kroki u Google, potem czekasz na maila. Zwykle kilka minut.",
    steps: [
      {
        t: "Otwórz Takeout z gotowym filtrem",
        d: "Link od razu zaznacza tylko YouTube, bez Zdjęć, Dysku i Gmaila.",
      },
      {
        t: "Zostaw tylko historię",
        d: "Kliknij „Uwzględniono wszystkie dane YouTube”, potem „Odznacz wszystko” i zaznacz samą „historię”. Paczka waży wtedy kilka MB zamiast gigabajtów.",
      },
      {
        t: "Utwórz eksport",
        d: "Przewiń na dół: „Następny krok”, potem „Utwórz eksport”. Mail od Google przychodzi zwykle po kilku minutach.",
      },
    ],
    openTakeout: "Otwórz Google Takeout",
    nowTitle: "Co teraz",
    nowBody: "Gdy przyjdzie mail, pobierz ZIP i wróć tutaj. Nie rozpakowuj go.",
    remember: "Zapamiętaj, że czekam",
    remembered: "Zapamiętane. Po powrocie od razu zobaczysz pole na plik.",
    copyLink: "Skopiuj link",
    sendLink: "Wyślij sobie link",
    shareTitle: "Wróć tu, gdy przyjdzie mail z Takeout",
    haveFile: "Mam już plik",
    mobileTitle: "Na telefonie",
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
    stats: "Pełne statystyki",
    compare: "Porównaj ze znajomym",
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
  loading: "Wczytuję…",
  demoFailed: "Nie udało się wczytać przykładowych danych.",
};

export type Dict = typeof pl;
