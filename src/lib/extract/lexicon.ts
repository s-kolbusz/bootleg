/**
 * Every word and name list the extraction rules use (spec S2). Rules import
 * from here; no list lives inside a rule. Values come from docs/spec-ekstrakcja.md.
 */

/**
 * Timezone label → possible fixed offsets in minutes (S4). Ambiguous labels
 * list every meaning; the device zone picks one.
 */
export const TZ_OFFSETS: Record<string, number[]> = {
  UTC: [0],
  GMT: [0],
  Z: [0],
  WET: [0],
  WEST: [60],
  WEZ: [0],
  WESZ: [60],
  CET: [60],
  CEST: [120],
  MEZ: [60],
  MESZ: [120],
  HEC: [60],
  HAEC: [120],
  EET: [120],
  EEST: [180],
  OEZ: [120],
  OESZ: [180],
  MSK: [180],
  TRT: [180],
  BST: [60, 360],
  IST: [330, 60, 120],
  CST: [-360, 480],
  CDT: [-300],
  EST: [-300],
  EDT: [-240],
  MST: [-420],
  MDT: [-360],
  PST: [-480],
  PDT: [-420],
  AKST: [-540],
  AKDT: [-480],
  HST: [-600],
  AST: [-240],
  ADT: [-180],
  NST: [-210],
  NDT: [-150],
  BRT: [-180],
  ART: [-180],
  AEST: [600],
  AEDT: [660],
  ACST: [570],
  ACDT: [630],
  AWST: [480],
  NZST: [720],
  NZDT: [780],
  JST: [540],
  KST: [540],
  HKT: [480],
  SGT: [480],
  PHT: [480],
  WIB: [420],
  ICT: [420],
  PKT: [300],
  SAST: [120],
  CAT: [120],
  EAT: [180],
  WAT: [60],
};

/** Watch later playlist names in export languages (S3, D4). */
export const WATCH_LATER_NAMES = [
  "Watch later",
  "Do obejrzenia",
  "Später ansehen",
  "À regarder plus tard",
  "Ver más tarde",
  "Guarda più tardi",
  "Assistir mais tarde",
  "Later bekijken",
];

/** Channels whose name is not an artist: compilations (S7). Compared by artist key, with or without " - Topic". */
export const COLLECTIVE_CHANNELS = [
  "Release",
  "Various Artists",
  "Verschiedene Interpreten",
  "Różni wykonawcy",
  "Unknown Artist",
  "Artistes divers",
  "Varios artistas",
  "Artisti vari",
  "Vários artistas",
];

/** Long-form / live-set channels: the artist is the title part before " | " or ": " (S7). */
export const SET_CHANNELS = ["Boiler Room", "HÖR BERLIN", "Cercle", "NPR Music", "KEXP", "F2F DIGITAL TV", "Mixmag", "The Lot Radio", "COLORS"];

/** Words that mark a channel as a label or uploader rather than an artist (S7). */
export const LABEL_WORDS = ["Records", "Music", "TV", "Tracks", "Recordings", "Official Channel"];

/** Label and uploader channels without a label word in the name (S7). */
export const KNOWN_LABELS = [
  "Prime Video Polska",
  "SBM Label",
  "SBM",
  "SwagyTracks",
  "AsfaltRecords",
  "QueQuality",
  "Step Records",
  "Proximity",
  "MrSuicideSheep",
  "Majestic Casual",
  "Trap Nation",
  "Chill Nation",
  "Bass Nation",
  "TrapCity",
  "Monstercat Uncaged",
  "Monstercat Instinct",
  "NoCopyrightSounds",
  "UKF",
  "UKF Drum & Bass",
  "Lofi Girl",
  "the bootleg boy",
  "Cloudkid",
  "xKito Music",
  "Netflix",
  "HBO",
  "HBO Max",
  "Polskie Radio",
  "BBC Radio 1",
  "Spinnin' Records",
  "Defected Records",
  "Armada Music",
  "Ultra Music",
  "Selected.",
];

/** Words that make a regular-YouTube entry not music, only in rules 4 and 5 (S6). */
export const NON_MUSIC_WORDS = [
  "podcast",
  "wywiad",
  "interview",
  "reakcja",
  "reaction",
  "recenzja",
  "review",
  "vlog",
  "gameplay",
  "zwiastun",
  "trailer",
  "wykład",
  "lecture",
  "tutorial",
  "stand-up",
];

/** Title signals that a regular-YouTube video is music (S6 rule 5). */
export const MUSIC_TITLE_SIGNALS = [
  "Official Video",
  "Official Audio",
  "Official Music Video",
  "Lyric Video",
  "Visualizer",
  "Visualiser",
  "Teledysk",
  "Oficjalny teledysk",
  "Offizielles Video",
  "Offizielles Musikvideo",
  "Musikvideo",
];

/** Words removed from artist keys (S7). */
export const ARTIST_KEY_DROP = ["vevo", "official"];

/** Title noise removed when cleaning (S8). */
export const TITLE_NOISE = ["Official Music Video", "Official Video", "Official Audio", "Lyric Video", "Visualizer", "Visualiser", "[LEAK]"];

/**
 * Version markers (S8). A bracket or trailing " - " part is a version when it
 * contains one of these words; "<word> mix" is matched by the rule itself.
 */
export const VERSION_WORDS = [
  "remix",
  "rmx",
  "edit",
  "bootleg",
  "flip",
  "rework",
  "vip",
  "mix",
  "extended",
  "version",
  "live",
  "session",
  "sped up",
  "slowed",
  "nightcore",
  "acoustic",
  "instrumental",
  "cover",
  "demo",
  "freestyle",
  "preview",
  "remaster",
  "remastered",
  "wersja",
  "na żywo",
  "akustycznie",
  "akustyczna",
  "akustisch",
  "unplugged",
];

/** Parts dropped without trace: the same recording (S8). Whole bracket content, normalized. */
export const DROP_SUFFIXES = ["original mix", "original version", "album version", "bonus track", "explicit", "clean"];

/** Bracket contents starting with these are dropped ("from …", "z filmu …"). */
export const DROP_PREFIXES = ["from ", "z filmu ", "aus dem film ", "du film "];

/** Guest markers inside brackets (S7). */
export const GUEST_MARKERS = ["feat.", "feat", "ft.", "ft", "featuring", "with"];
