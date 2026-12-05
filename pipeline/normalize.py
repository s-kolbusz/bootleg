import re

KNOWN_ARTIST_ALIASES = {
    "fred again . .": "Fred again..",
    "fred again .": "Fred again..",
    "fred again..": "Fred again..",
    "hewra ₪": "Hewra",
    "hewra": "Hewra",
    "kaacee komacasper official": "KaaCee",
    "cudowne archiwum": "Cudowne Archiwum",
    "dawid podsiadlo": "Dawid Podsiadło",
    "dawid podsiadło": "Dawid Podsiadło",
    "dannyho": "DannyHO",
    "kacper hta": "Kacper HTA",
    "pro8l3m": "PRO8L3M",
    "taco hemingway": "Taco Hemingway",
    "malik montana": "Malik Montana",
    "kaz bałagane": "Kaz Bałagane",
    "louis villain": "Louis Villain",
    "vito bambino": "Vito Bambino",
    "kaśka sochacka": "Kaśka Sochacka",
    "kwiat jabłoni": "Kwiat Jabłoni",
    "młody west": "Młody West",
    "miły atz": "Miły ATZ",
    "rów babicze": "Rów Babicze",
    "jan-rapowanie": "Jan-rapowanie",
    "barry can’t swim": "Barry Can't Swim",
    "barry can't swim": "Barry Can't Swim",
    "męskie granie orkiestra": "Męskie Granie Orkiestra",
    "240 km/h": "240 KM/H",
    "kitschkreig": "KITSCHKRIEG",
    "kitschkrieg": "KITSCHKRIEG",
    "dj heartstring": "DJ HEARTSTRING",
    "dj dreckisch": "DJ DRECKISCH",
    "theweeknd": "The Weeknd",
    "avaion": "AVAION",
    "guzior": "Guzior",
    "milky chance": "Milky Chance",
    "tameimpala": "Tame Impala",
    "lolayoung": "Lola Young",
    "tomwalker": "Tom Walker",
    "sonreal": "SonReal",
}

UPLOADER_CHANNELS = {
    "polska niegotowa",
    "asfaltrecords",
    "sbm",
    "sb maffija",
    "dziadziortv",
    "quequalitypl",
    "samogon records",
    "holy hills tv",
    "#gm2ltv",
    "kexp",
    "f2f digital tv",
    "sofar sounds",
    "tln records",
    "cudowne archiwum",
    "barnaton",
    "stuktv",
    "the dub rebellion",
    "ultra tunes",
    "retro - manieczki dj team",
    "wielkie ilości piorunów na raz",
    "release",
    "various artists",
    "step records",
    "sep records",
    "maxflorec tv",
    "moya label",
    "koka beats",
    "chillwagon",
    "gm2l",
    "2020",
    "internaziomale",
    "hashashins",
    "rap news",
    "popkiller",
    "newonce",
    "bozon records",
    "brain dead familia",
    "def jam recordings poland",
    "universal music polska",
    "sony music poland",
    "warner music poland",
    "hyperspace",
    "electronic gems",
    "selected.",
    "hate",
    "hor",
    "hör berlin",
    "boiler room",
    "cercle",
    "colors",
}

GENERIC_RELEASE_CHANNELS = {
    "release - topic",
    "various artists - topic",
    "release",
    "various artists",
}

TITLE_SUFFIX_JUNK = re.compile(
    r"\s*(?:\|\s*Sofar\s+Warsaw|\(Official\s*(?:Music\s*)?Video\)|\[Official\s*(?:Music\s*)?Video\]|\(Official\s*Audio\)|\[Official\s*Audio\]|\(Lyric\s*Video\)|\[Lyric\s*Video\]|\(Prod\.[^)]*\)|\[Prod\.[^\]]*\])\s*$",
    re.I,
)


def clean_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def normalize_artist_name(name: str) -> str:
    cleaned = clean_whitespace(name)
    if not cleaned:
        return ""
    cleaned = re.sub(r"\s*-\s*Topic$", "", cleaned, flags=re.I).strip()
    cleaned = re.sub(r"(?<=\w{2})VEVO$", "", cleaned, flags=re.I).strip()
    cleaned = re.sub(r"\s+Official$", "", cleaned, flags=re.I).strip()
    cleaned = clean_whitespace(cleaned)
    low = cleaned.lower()
    if low in KNOWN_ARTIST_ALIASES:
        return KNOWN_ARTIST_ALIASES[low]
    return cleaned


def is_uploader_channel(raw_channel: str) -> bool:
    base = re.sub(r"\s*-\s*Topic$", "", clean_whitespace(raw_channel), flags=re.I).lower()
    return base in UPLOADER_CHANNELS


def is_generic_release_channel(raw_channel: str) -> bool:
    return clean_whitespace(raw_channel).lower() in GENERIC_RELEASE_CHANNELS


def clean_track_title(title: str) -> str:
    t = clean_whitespace(title)
    # Strip leading "Obejrzano: " if ever leaked
    t = re.sub(r"^Obejrzano:\s*", "", t, flags=re.I)
    for _ in range(3):
        t_new = TITLE_SUFFIX_JUNK.sub("", t).strip()
        if t_new == t:
            break
        t = t_new
    return clean_whitespace(t)


def split_artist_title_from_raw(raw_title: str) -> tuple[str, str] | None:
    """Parse 'Artist - Title' from uploader channels or embedded title strings."""
    cleaned = clean_track_title(raw_title)
    m = re.match(r"^([^|-]{2,48}?)\s+[-–—]\s+(.+)$", cleaned)
    if not m:
        return None
    left, right = clean_whitespace(m.group(1)), clean_whitespace(m.group(2))
    # Strip trailing '| Sofar Warsaw' or similar pipe suffixes on the right
    right = re.sub(r"\s*\|.*$", "", right).strip()
    right = clean_track_title(right)
    # Handle "Artist1 x Artist2" or "Artist feat. X" on left side gracefully
    primary_artist = re.split(r"\s+(?:feat\.|ft\.|featuring)\s+", left, maxsplit=1, flags=re.I)[0].strip()
    primary_artist = normalize_artist_name(primary_artist)
    if not primary_artist or not right:
        return None
    return primary_artist, right


def slugify(text: str) -> str:
    s = (text or "").lower().strip()
    replacements = {
        "ą": "a", "ć": "c", "ę": "e", "ł": "l", "ń": "n",
        "ó": "o", "ś": "s", "ź": "z", "ż": "z",
        "ä": "a", "ö": "o", "ü": "u", "ß": "ss", "é": "e", "è": "e", "ê": "e",
    }
    for k, v in replacements.items():
        s = s.replace(k, v)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "item"
