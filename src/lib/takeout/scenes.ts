/**
 * Offline scene dictionary: well-known artists → a scene and a "sound city".
 *
 * Matching is exact on a normalized artist name (or on one named part of a
 * collaboration like "A & B" / "A feat. B"), never by substring, so "Sabrina
 * Carpenter" can't hit "sb" and "Patrick Watson" can't hit "pat". Artists the
 * dictionary does not know get no scene; callers report coverage honestly.
 */

export interface Scene {
  id: string;
  city: string;
  pl: string;
  en: string;
}

export interface CityMeta {
  pl: string;
  en: string;
  subPl: string;
  subEn: string;
}

export const CITY_META: Record<string, CityMeta> = {
  warsaw: { pl: "Warszawa", en: "Warsaw", subPl: "Rap, pop i alternatywa", subEn: "Rap, Pop & Alt" },
  berlin: { pl: "Berlin", en: "Berlin", subPl: "Techno i niemiecki rap", subEn: "Techno & Deutschrap" },
  london: { pl: "Londyn", en: "London", subPl: "UK garage, drill i house", subEn: "UK Garage, Drill & House" },
  atlanta: { pl: "Atlanta", en: "Atlanta", subPl: "Trap i hip-hop z USA", subEn: "Trap & Hip-Hop" },
  los_angeles: { pl: "Los Angeles", en: "Los Angeles", subPl: "Pop i R&B", subEn: "Pop & R&B" },
  paris: { pl: "Paryż", en: "Paris", subPl: "Rap i pop z Francji", subEn: "French Rap & Pop" },
  seoul: { pl: "Seul", en: "Seoul", subPl: "K-pop", subEn: "K-Pop" },
  san_juan: { pl: "San Juan", en: "San Juan", subPl: "Reggaeton i muzyka latynoska", subEn: "Reggaeton & Latin" },
  lagos: { pl: "Lagos", en: "Lagos", subPl: "Afrobeats", subEn: "Afrobeats" },
};

const SCENE_DEFS: { scene: Scene; artists: string[] }[] = [
  {
    scene: { id: "pl-rap", city: "warsaw", pl: "Polski rap i nowa fala", en: "Polish Rap & New Wave" },
    artists: [
      "Malik Montana", "Kizo", "Kaz Bałagane", "Taco Hemingway", "Bedoes", "Bedoes 2115", "Mata", "Pezet",
      "PRO8L3M", "Quebonafide", "OKI", "Kukon", "Szpaku", "Guzior", "Białas", "Żabson", "SB Maffija",
      "Young Multi", "Chivas", "Gibbs", "Kabe", "Sentino", "Paluch", "Sobel", "Tede", "O.S.T.R.", "Peja",
      "Sokół", "Otsochodzi", "Young Leosia", "Hodak", "White 2115", "Kękę", "Ten Typ Mes", "Belmondawg",
    ],
  },
  {
    scene: { id: "pl-pop", city: "warsaw", pl: "Polski pop i alternatywa", en: "Polish Pop & Alternative" },
    artists: [
      "Dawid Podsiadło", "sanah", "Daria Zawiałow", "Ralph Kaminski", "Vito Bambino", "Kaśka Sochacka",
      "Brodka", "Męskie Granie Orkiestra", "Krzysztof Zalewski", "Margaret", "Sanah", "Artur Rojek",
      "Kortez", "Myslovitz", "Organek", "Bitamina",
    ],
  },
  {
    scene: { id: "de-rap-techno", city: "berlin", pl: "Berlińskie techno i niemiecki rap", en: "Berlin Techno & Deutschrap" },
    artists: [
      "Kitschkrieg", "Kraftklub", "Bonez MC", "RAF Camora", "Ufo361", "RIN", "Bausa", "Apache 207", "Ski Aggu",
      "Klangkuenstler", "Kobosil", "Ben Klock", "Marcel Dettmann", "Paul Kalkbrenner", "Boys Noize",
      "Ellen Allien", "Charlotte de Witte", "Amelie Lens", "Capital Bra", "Luciano", "Cro", "Sido",
    ],
  },
  {
    scene: { id: "uk-garage-drill", city: "london", pl: "UK garage, drill i house", en: "UK Garage, Drill & House" },
    artists: [
      "Fred again", "Central Cee", "Dave", "Stormzy", "Skepta", "AJ Tracey", "Headie One", "Sammy Virji",
      "Overmono", "Four Tet", "Barry Can't Swim", "Bicep", "Disclosure", "Jamie xx", "Burial", "Little Simz",
      "Joy Orbison", "Skrillex", "Chase & Status", "Pa Salieu", "Jorja Smith", "PinkPantheress",
    ],
  },
  {
    scene: { id: "us-trap", city: "atlanta", pl: "Trap i hip-hop z USA", en: "US Trap & Hip-Hop" },
    artists: [
      "Playboi Carti", "Future", "Metro Boomin", "Lil Baby", "Gunna", "21 Savage", "Young Thug", "Ken Carson",
      "Migos", "Offset", "Quavo", "Gucci Mane",
    ],
  },
  {
    // US rap from outside Atlanta: the scene, no city (Atlanta is a scene, not a bucket for the whole US).
    scene: { id: "us-trap", city: "", pl: "Trap i hip-hop z USA", en: "US Trap & Hip-Hop" },
    artists: [
      "Travis Scott", "Drake", "Kendrick Lamar", "Kanye West", "Ye", "Don Toliver", "Lil Uzi Vert", "Yeat",
      "Eminem", "Fort Minor", "J. Cole", "Tyler, The Creator", "A$AP Rocky", "Lil Wayne", "Nicki Minaj",
      "Doja Cat", "Megan Thee Stallion", "Post Malone",
    ],
  },
  {
    scene: { id: "us-pop-rnb", city: "los_angeles", pl: "Pop i R&B", en: "Pop & R&B" },
    artists: [
      "Taylor Swift", "Sabrina Carpenter", "Billie Eilish", "Olivia Rodrigo", "Ariana Grande", "The Weeknd",
      "Chappell Roan", "SZA", "Lana Del Rey", "Frank Ocean", "Beyoncé", "Rihanna", "Bruno Mars", "Lady Gaga",
      "Miley Cyrus", "Doechii", "Tate McRae", "Benson Boone", "Gracie Abrams", "Justin Bieber", "Selena Gomez",
    ],
  },
  {
    scene: { id: "fr-rap", city: "paris", pl: "Rap i pop z Francji", en: "French Rap & Pop" },
    artists: [
      "PNL", "Jul", "Ninho", "Aya Nakamura", "Gazo", "SDM", "Tiakola", "Booba", "Damso", "Nekfeu", "Orelsan",
      "Stromae", "Angèle", "Werenoi", "Niska", "SCH",
    ],
  },
  {
    scene: { id: "k-pop", city: "seoul", pl: "K-pop", en: "K-Pop" },
    artists: [
      "BTS", "BLACKPINK", "NewJeans", "Stray Kids", "TWICE", "SEVENTEEN", "aespa", "LE SSERAFIM", "IVE",
      "Jung Kook", "Jungkook", "ROSÉ", "JENNIE", "LISA", "ILLIT", "ENHYPEN", "TOMORROW X TOGETHER", "ATEEZ",
    ],
  },
  {
    scene: { id: "latin", city: "san_juan", pl: "Reggaeton i muzyka latynoska", en: "Reggaeton & Latin" },
    artists: [
      "Bad Bunny", "KAROL G", "Peso Pluma", "Feid", "J Balvin", "ROSALÍA", "Shakira", "Rauw Alejandro",
      "Myke Towers", "Daddy Yankee", "Ozuna", "Anuel AA", "Bizarrap", "Quevedo", "Young Miko",
    ],
  },
  {
    scene: { id: "afrobeats", city: "lagos", pl: "Afrobeats", en: "Afrobeats" },
    artists: ["Burna Boy", "Wizkid", "Rema", "Tems", "Asake", "Davido", "Ayra Starr", "Tyla", "CKay", "Omah Lay"],
  },
];

export function normalizeArtist(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/\$/g, "s")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const INDEX = new Map<string, Scene>();
for (const def of SCENE_DEFS) {
  for (const a of def.artists) INDEX.set(normalizeArtist(a), def.scene);
}

const COLLAB_SPLIT = /\s*(?:,|&|\+|\/|\s(?:x|feat\.?|ft\.?|with|and|i|und|et|y)\s)\s*/i;

/** Exact scene lookup; tries the full name, then each credited part. */
export function classifyScene(artist: string): Scene | null {
  if (!artist) return null;
  const full = INDEX.get(normalizeArtist(artist));
  if (full) return full;
  const parts = artist.split(COLLAB_SPLIT);
  if (parts.length < 2) return null;
  for (const p of parts) {
    const hit = INDEX.get(normalizeArtist(p));
    if (hit) return hit;
  }
  return null;
}

/**
 * Channel names that strongly suggest an official music upload. Word-bounded,
 * label-agnostic (no owner-specific labels).
 */
export const LABEL_CHANNEL_RE =
  /(vevo|\brecords?\b|\brecordings\b|\bmusic\b|\blabel\b|\bofficial\b|\bentertainment\b|\bsessions?\b|\bboiler room\b|\bcercle\b|\bdef jam\b|\buniversal\b|\bwarner\b|\bsony\b|\batlantic\b|\binterscope\b|\bcolumbia\b|\bcapitol\b)/i;
