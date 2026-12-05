import JSZip from "jszip";
import type { ArtistRecord, TrackRecord, WrappedDataset } from "../types/wrapped";

interface ParsedEvent {
  timestamp: string;
  tsMs: number;
  year: number;
  month: string;
  day: string;
  hour: number;
  weekday: number; // 0 = Mon .. 6 = Sun
  title: string;
  artist: string;
  videoId: string | null;
  source: "ytm" | "yt_music";
  gapSec: number | null;
}

const MONTHS_ANY: Record<string, number> = {
  sty: 1, jan: 1,
  lut: 2, feb: 2,
  mar: 3,
  kwi: 4, apr: 4,
  maj: 5, may: 5,
  cze: 6, jun: 6,
  lip: 7, jul: 7,
  sie: 8, aug: 8,
  wrz: 9, sep: 9,
  "paź": 10, paz: 10, oct: 10,
  lis: 11, nov: 11,
  gru: 12, dec: 12,
};

const DAYS_PL = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];
const DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const NON_MUSIC_RE =
  /\b(podcast|wywiad|rozmowa|live stream|stream|react|reaction|review|recenzja|gameplay|walkthrough|trailer|zwiastun|highlights|skrót|tutorial|poradnik|kurs|unboxing|vlog|q&a|faq|news|wiadomości|komentarz|debata|stand-?up|konferencja|wykład|audiobook|asmr|shorts|short)\b/i;

const MUSIC_TITLE_RE =
  /\b(official\s+(music\s+)?video|official\s+audio|music\s+video|teledysk|lyric\s+video|lyrics|visualizer|sped\s+up|slowed|reverb|nightcore|remix|edit|bootleg|live\s+set|dj\s+set|boiler\s+room|hor\s+berlin|mixtape|feat\.?|ft\.?|prod\.?)\b/i;

const LABEL_CHANNEL_RE =
  /(vevo|records|recordings|music|label|official|sound|session|boiler room|cercle|step records|sb maffija|2020|qmple|def jam|universal|warner|sony|maxflorec|moya|koka)/i;

const KNOWN_SCENES: { re: RegExp; city: string; pl: string; en: string }[] = [
  { re: /(malik|kizo|kaz|taco|bedoes|mata|pezet|pro8l3m|quebonafide|oki|kukon|szpaku|guzior|białas|żabson|sb|pat|young multi|chivas|bm|730|gibbs|kabe|miszel|sentino)/i, city: "warsaw", pl: "Polski rap i nowa fala", en: "Polish Rap & New Wave" },
  { re: /(schrotthagen|kitschkrieg|lucy|luciid|kraftklub|bonez|raf camora|ufo361|rin|bausa|apache|ski aggu|klangkuenstler|kobosil|ben klock|marcel dettmann)/i, city: "berlin", pl: "Berlińskie techno i deutschrap", en: "Berlin Techno & Deutschrap" },
  { re: /(fred again|central cee|dave|stormzy|skepta|aj tracey|headie one|sammy virji|interplanetary|overmono|four tet|barry can't swim|bicep|disclosure)/i, city: "london", pl: "UK Garage, Drill & House", en: "UK Garage, Drill & House" },
  { re: /(travis scott|playboi carti|future|metro boomin|lil baby|gunna|drake|kendrick|kanye|21 savage|don toliver|young thug|lil uzi|yeat|ken carson|eminem|fort minor)/i, city: "atlanta", pl: "Amerykański trap i hip-hop", en: "US Trap & Hip-Hop" },
  { re: /(david podsiadło|sanah|daria zawiałow|ralph kaminski|vito bambino|męskie granie|igo|kaśka sochacka|cortez|król|brodka)/i, city: "warsaw", pl: "Polski pop i alternatywa", en: "Polish Pop & Alternative" },
];

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function cleanArtist(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s+VEVO$/i, "")
    .replace(/\s+Official$/i, "")
    .trim();
}

function extractVideoId(url: string): string | null {
  const m = url.match(/[?&]v=([A-Za-z0-9_-]{6,20})/);
  return m ? m[1] : null;
}

function parseDateTime(raw: string): { dt: Date; iso: string } | null {
  const s = raw.trim();
  // ISO string (Google Takeout JSON)
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const mo = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      const H = String(dt.getHours()).padStart(2, "0");
      const M = String(dt.getMinutes()).padStart(2, "0");
      const S = String(dt.getSeconds()).padStart(2, "0");
      return { dt, iso: `${y}-${mo}-${d}T${H}:${M}:${S}` };
    }
  }
  // PL format: "4 gru 2026, 15:22:10 CET" / EN: "Dec 4, 2026, 3:22:10 PM"
  const mPl = s.match(/(\d{1,2})\s+([a-ząćęłńóśźż]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})/i);
  if (mPl) {
    const [, dayStr, monRaw, yrStr, hStr, mStr, sStr] = mPl;
    const mon = MONTHS_ANY[monRaw.toLowerCase().slice(0, 3)];
    if (mon) {
      const y = Number(yrStr);
      const d = Number(dayStr);
      const H = Number(hStr);
      const M = Number(mStr);
      const S = Number(sStr);
      const dt = new Date(y, mon - 1, d, H, M, S);
      return {
        dt,
        iso: `${y}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}:${String(S).padStart(2, "0")}`,
      };
    }
  }
  const mEn = s.match(/([a-z]{3,9})\s+(\d{1,2}),\s+(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (mEn) {
    const [, monRaw, dayStr, yrStr, hStr, mStr, sStr, ampm] = mEn;
    const mon = MONTHS_ANY[monRaw.toLowerCase().slice(0, 3)];
    if (mon) {
      let H = Number(hStr);
      if (ampm) {
        const up = ampm.toUpperCase();
        if (up === "PM" && H < 12) H += 12;
        if (up === "AM" && H === 12) H = 0;
      }
      const y = Number(yrStr);
      const d = Number(dayStr);
      const M = Number(mStr);
      const S = Number(sStr);
      const dt = new Date(y, mon - 1, d, H, M, S);
      return {
        dt,
        iso: `${y}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}:${String(S).padStart(2, "0")}`,
      };
    }
  }
  return null;
}

interface RawBlock {
  sourceApp: "YouTube Music" | "YouTube";
  title: string;
  artistRaw: string;
  url: string;
  timeRaw: string;
}

function parseTakeoutHtml(htmlText: string): RawBlock[] {
  const blocks = htmlText.split('<div class="outer-cell');
  const out: RawBlock[] = [];

  for (let i = 1; i < blocks.length; i++) {
    const blk = blocks[i];
    const isYtm = blk.includes('mdl-typography--title">YouTube Music');
    const isYt = !isYtm && blk.includes('mdl-typography--title">YouTube<');
    if (!isYtm && !isYt) continue;

    const bodyMatch = blk.match(/mdl-typography--body-1">(.*?)<\/div>/s);
    if (!bodyMatch) continue;
    const body = bodyMatch[1];

    const linkRe = /<a\s+[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs;
    const links: { href: string; text: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = linkRe.exec(body)) !== null) {
      links.push({ href: decodeHtml(m[1]), text: decodeHtml(m[2].replace(/<[^>]+>/g, "")) });
    }
    if (links.length === 0) continue;

    const parts = body
      .split(/<br\s*\/?>/i)
      .map((p) => decodeHtml(p.replace(/<[^>]+>/g, "")))
      .filter(Boolean);
    if (parts.length === 0) continue;

    out.push({
      sourceApp: isYtm ? "YouTube Music" : "YouTube",
      title: links[0].text.replace(/^(Watched|Obejrzano:)\s*/i, "").trim(),
      artistRaw: links[1]?.text || "",
      url: links[0].href,
      timeRaw: parts[parts.length - 1],
    });
  }
  return out;
}

function parseTakeoutJsonArray(arr: unknown[]): RawBlock[] {
  const out: RawBlock[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const header = String(rec.header || "");
    const isYtm = header === "YouTube Music";
    const isYt = header === "YouTube";
    if (!isYtm && !isYt) continue;

    const rawTitle = String(rec.title || "").replace(/^(Watched|Obejrzano:)\s*/i, "").trim();
    const url = String(rec.titleUrl || "");
    const subs = Array.isArray(rec.subtitles) ? rec.subtitles : [];
    const firstSub = subs[0] && typeof subs[0] === "object" ? String((subs[0] as Record<string, unknown>).name || "") : "";
    const timeRaw = String(rec.time || "");
    if (!rawTitle || !timeRaw) continue;

    out.push({
      sourceApp: isYtm ? "YouTube Music" : "YouTube",
      title: rawTitle,
      artistRaw: firstSub,
      url,
      timeRaw,
    });
  }
  return out;
}

function classifyEvents(rawBlocks: RawBlock[], includeRegularYt = true): ParsedEvent[] {
  const ytmVideoIds = new Set<string>();
  const ytmArtists = new Set<string>();

  for (const b of rawBlocks) {
    if (b.sourceApp !== "YouTube Music") continue;
    const vid = extractVideoId(b.url);
    if (vid) ytmVideoIds.add(vid);
    const artist = cleanArtist(b.artistRaw);
    if (artist) ytmArtists.add(artist.toLowerCase());
  }

  const events: ParsedEvent[] = [];
  for (const b of rawBlocks) {
    const parsedDt = parseDateTime(b.timeRaw);
    if (!parsedDt) continue;

    const vid = extractVideoId(b.url);
    const artist = cleanArtist(b.artistRaw);
    const isTopic = /-\s*Topic$/i.test(b.artistRaw);
    let source: "ytm" | "yt_music" | null = null;

    if (b.sourceApp === "YouTube Music") {
      source = "ytm";
    } else if (includeRegularYt) {
      if (b.url.includes("/shorts/")) continue;
      if (NON_MUSIC_RE.test(b.title) || NON_MUSIC_RE.test(artist)) continue;
      const isKnownYtmVid = Boolean(vid && ytmVideoIds.has(vid));
      const isKnownArtist = Boolean(artist && ytmArtists.has(artist.toLowerCase()));
      const isLabel = LABEL_CHANNEL_RE.test(b.artistRaw);
      const isMusicTitle = MUSIC_TITLE_RE.test(b.title);
      if (isTopic || isKnownYtmVid || (isKnownArtist && (artist.length >= 3 || isMusicTitle)) || (isLabel && isMusicTitle)) {
        source = "yt_music";
      }
    }
    if (!source || !b.title || /^https?:\/\//.test(b.title)) continue;

    const { dt, iso } = parsedDt;
    const weekday = (dt.getDay() + 6) % 7;
    events.push({
      timestamp: iso,
      tsMs: dt.getTime(),
      year: dt.getFullYear(),
      month: iso.slice(0, 7),
      day: iso.slice(0, 10),
      hour: dt.getHours(),
      weekday,
      title: b.title,
      artist,
      videoId: vid,
      source,
      gapSec: null,
    });
  }

  events.sort((a, b) => a.tsMs - b.tsMs);
  for (let i = 0; i < events.length - 1; i++) {
    const diff = (events[i + 1].tsMs - events[i].tsMs) / 1000;
    if (diff >= 0 && diff <= 21600) {
      events[i].gapSec = diff;
    }
  }
  return events;
}

function classifyScene(artist: string): { city: string; pl: string; en: string } {
  for (const s of KNOWN_SCENES) {
    if (s.re.test(artist)) return s;
  }
  return { city: "warsaw", pl: "Ulubione brzmienia", en: "Personal Mix" };
}

function computeArchetype(params: {
  uniqueArtists: number;
  validPlays: number;
  ghostingPct: number;
  top10SharePct: number;
  lateNightSharePct: number;
  morningSharePct: number;
  skipRatePct: number;
  avgHoursPerDay: number;
  streakDays: number;
  nocturnalPct: number;
}) {
  const {
    uniqueArtists,
    validPlays,
    ghostingPct,
    top10SharePct,
    lateNightSharePct,
    morningSharePct,
    skipRatePct,
    avgHoursPerDay,
    streakDays,
    nocturnalPct,
  } = params;

  const explorationScore = Math.max(15, Math.min(95, Math.round((uniqueArtists / Math.max(1, validPlays)) * 290)));
  const loyaltyScore = Math.max(20, Math.min(96, Math.round((100 - skipRatePct) * 0.72 + Math.min(streakDays, 40) * 0.65)));
  const nocturnalScore = Math.max(15, Math.min(95, Math.round(nocturnalPct * 1.65)));
  const completionRate = 100 - skipRatePct;

  const code =
    (explorationScore >= 50 ? "E" : "F") +
    "N" +
    (loyaltyScore >= 55 ? "L" : "V") +
    (nocturnalScore >= 50 ? "D" : "M");

  const candidates = [
    {
      id: "serial_ghoster",
      score:
        ghostingPct >= 55 && top10SharePct <= 24
          ? (ghostingPct - 54) * 1.4 + (25 - top10SharePct) * 0.7 + (uniqueArtists >= 1000 ? 5 : 0)
          : -10,
      pl: {
        title: "Koneser Jednej Randki",
        tagline: "Dajesz szansę tysiącom wykonawców. Drugą szansę? Tylko wybranym.",
      },
      en: {
        title: "Serial Artist Ghoster",
        tagline: "You hand out first listens like flyers. Second plays? Strictly invite-only.",
      },
    },
    {
      id: "after_hours_hunter",
      score:
        lateNightSharePct >= 18 && explorationScore >= 55
          ? (lateNightSharePct - 16) * 2.1 + (explorationScore - 50) * 0.3
          : -10,
      pl: {
        title: "Nocny Łowca Brzmień",
        tagline: "Twoje najlepsze playlisty zaczynają się wtedy, gdy rozsądni ludzie idą spać.",
      },
      en: {
        title: "After-Hours Sound Hunter",
        tagline: "Your best queues start right when sensible people go to sleep.",
      },
    },
    {
      id: "night_owl_overthinker",
      score: lateNightSharePct >= 22 ? (lateNightSharePct - 20) * 2.2 : -10,
      pl: {
        title: "Nocny Marek w Słuchawkach",
        tagline: "Po 23:00 głośnik nie cichnie - sen jest opcjonalny, kolejka nie.",
      },
      en: {
        title: "3 AM Overthinker",
        tagline: "Sleep is optional after 11 PM, the queue is not.",
      },
    },
    {
      id: "aux_dictator",
      score:
        completionRate >= 90 && avgHoursPerDay >= 2.2
          ? (completionRate - 88) * 1.5 + (avgHoursPerDay - 2.0) * 2.5
          : -10,
      pl: {
        title: "Kierownik Głośnika",
        tagline: "W aucie nikt nie pyta, kto puszcza muzykę. I nikt nie ma odwagi przewinąć.",
      },
      en: {
        title: "The AUX Dictator",
        tagline: "Nobody in the car asks who gets the cord. And nobody dares hit skip.",
      },
    },
    {
      id: "loop_hermit",
      score:
        top10SharePct >= 42 && explorationScore < 45
          ? (top10SharePct - 38) * 1.2 + (50 - explorationScore) * 0.4
          : -10,
      pl: {
        title: "Pustelnik na Pętli",
        tagline: "Po co szukać tysiąca artystów, skoro dziesięciu robi całą robotę?",
      },
      en: {
        title: "Certified Loop Hermit",
        tagline: "Why audition a thousand artists when ten handle the whole year?",
      },
    },
    {
      id: "trigger_happy_skipper",
      score: skipRatePct >= 18 ? (skipRatePct - 16) * 2.0 : -10,
      pl: {
        title: "Mistrz Przycisku Dalej",
        tagline: "Jeśli bit nie wchodzi w 10 sekund, ten numer oficjalnie nie istnieje.",
      },
      en: {
        title: "Trigger-Happy Skipper",
        tagline: "If the beat does not drop in 10 seconds, the track never existed.",
      },
    },
    {
      id: "nonstop_marathoner",
      score:
        avgHoursPerDay >= 2.8 && streakDays >= 30
          ? (avgHoursPerDay - 2.6) * 5.0 + Math.min(streakDays, 60) * 0.12
          : -10,
      pl: {
        title: "Maratończyk Bez Pauzy",
        tagline: "Twoja bateria zasługuje na dodatek za pracę w szkodliwych warunkach.",
      },
      en: {
        title: "Nonstop Marathoner",
        tagline: "Your headphone battery deserves hazard pay this year.",
      },
    },
    {
      id: "sunrise_commuter",
      score: morningSharePct >= 22 ? (morningSharePct - 20) * 1.8 : -10,
      pl: {
        title: "Poranny Rozruch",
        tagline: "Zanim zaparzysz pierwszą kawę, słuchawki już dawno robią robotę.",
      },
      en: {
        title: "Sunrise Commuter",
        tagline: "The headphones are already clocking overtime before your first coffee.",
      },
    },
  ];

  candidates.sort((a, b) => b.score - a.score);
  const winner = candidates[0].score > 0 ? candidates[0] : candidates[3];

  return {
    code,
    archetype_id: winner.id,
    pl: winner.pl,
    en: winner.en,
    axes: [
      { id: "exploration", left_pl: "Znane klasyki", right_pl: "Odkrywca", left_en: "Familiarity", right_en: "Exploration", score: explorationScore },
      { id: "loyalty", left_pl: "Szybkie zmiany", right_pl: "Bez przewijania", left_en: "Restless", right_en: "Deep Loyalty", score: loyaltyScore },
      { id: "chronotype", left_pl: "Dzienny rytm", right_pl: "Po zmroku", left_en: "Daylight", right_en: "After Hours", score: nocturnalScore },
    ],
  };
}

export async function parseTakeoutFile(
  file: File,
  onProgress?: (msg: string) => void,
  options?: { includeRegularYt?: boolean }
): Promise<WrappedDataset> {
  const includeRegularYt = options?.includeRegularYt ?? true;
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith(".json")) {
    onProgress?.("Wczytuję plik JSON...");
    const txt = await file.text();
    const parsed = JSON.parse(txt);
    if (parsed && typeof parsed === "object" && "overview" in parsed && "top_artists" in parsed) {
      return parsed as WrappedDataset;
    }
    if (Array.isArray(parsed)) {
      const blocks = parseTakeoutJsonArray(parsed);
      return buildDatasetFromBlocks(blocks, onProgress, includeRegularYt);
    }
    throw new Error("Nierozpoznany format pliku JSON.");
  }

  let rawBlocks: RawBlock[] = [];
  if (nameLower.endsWith(".zip")) {
    onProgress?.("Rozpakowuję archiwum Takeout...");
    const zip = await JSZip.loadAsync(file);
    const candidates = Object.values(zip.files).filter((zf) => {
      const low = zf.name.toLowerCase();
      return (
        !zf.dir &&
        (low.includes("watch-history") ||
          low.includes("watch history") ||
          low.includes("historia-ogl") ||
          low.includes("historia ogl") ||
          low.includes("historia/")) &&
        !low.includes("search") &&
        !low.includes("wyszukiwania") &&
        (low.endsWith(".json") || low.endsWith(".html"))
      );
    });
    if (candidates.length === 0) {
      throw new Error("Nie znaleziono pliku historii oglądania (watch-history / historia-oglądania) w archiwum .ZIP.");
    }
    const jsonCandidate = candidates.find((c) => c.name.toLowerCase().endsWith(".json"));
    const target = jsonCandidate || candidates[0];
    onProgress?.(`Przetwarzam ${target.name.split("/").pop()}...`);
    const content = await target.async("string");
    if (target.name.toLowerCase().endsWith(".json")) {
      rawBlocks = parseTakeoutJsonArray(JSON.parse(content));
    } else {
      rawBlocks = parseTakeoutHtml(content);
    }
  } else {
    onProgress?.("Analizuję historię HTML...");
    const content = await file.text();
    rawBlocks = parseTakeoutHtml(content);
  }

  return buildDatasetFromBlocks(rawBlocks, onProgress, includeRegularYt);
}

function buildDatasetFromBlocks(
  rawBlocks: RawBlock[],
  onProgress?: (msg: string) => void,
  includeRegularYt = true
): WrappedDataset {
  onProgress?.("Klasyfikuję odsłuchy YouTube Music i YouTube...");
  const events = classifyEvents(rawBlocks, includeRegularYt);
  if (events.length === 0) {
    throw new Error("Nie znaleziono żadnych odsłuchów muzycznych w tym pliku Takeout.");
  }

  const byYearCount = new Map<number, number>();
  for (const e of events) {
    if (e.gapSec === null || e.gapSec >= 10) {
      byYearCount.set(e.year, (byYearCount.get(e.year) || 0) + 1);
    }
  }
  const yearsWith50 = Array.from(byYearCount.entries())
    .filter(([, c]) => c >= 50)
    .map(([y]) => y)
    .sort((a, b) => a - b);
  const allYearsSorted = Array.from(byYearCount.keys()).sort((a, b) => a - b);
  const targetYear = yearsWith50.length > 0 ? yearsWith50[yearsWith50.length - 1] : allYearsSorted[allYearsSorted.length - 1];

  // Track normal-gap median duration per track (~190s fallback)
  const trackGaps = new Map<string, number[]>();
  for (const e of events) {
    if (e.source === "ytm" && e.artist && e.title && e.gapSec !== null && e.gapSec >= 60 && e.gapSec <= 420) {
      const k = `${e.artist}|||${e.title}`;
      const list = trackGaps.get(k);
      if (list) list.push(e.gapSec);
      else trackGaps.set(k, [e.gapSec]);
    }
  }
  const inferredDur = new Map<string, number>();
  for (const [k, arr] of trackGaps.entries()) {
    if (arr.length >= 2) {
      const sorted = [...arr].sort((a, b) => a - b);
      inferredDur.set(k, Math.round(sorted[Math.floor(sorted.length / 2)]));
    }
  }

  const yearSummary = new Map<number, { raw: number; valid: number; skips: number; sec: number; artists: Set<string> }>();
  const priorArtists = new Map<string, number>();
  const artistYears = new Map<string, Set<number>>();
  const artistAllTime = new Map<string, number>();

  for (const e of events) {
    const k = `${e.artist}|||${e.title}`;
    const knownDur = inferredDur.get(k);
    const dur = knownDur || 190;
    const nearEnd = Boolean(e.gapSec !== null && knownDur && (e.gapSec >= knownDur * 0.85 || knownDur - e.gapSec <= 10));
    const isSkip = e.gapSec !== null && e.gapSec < 10 && !nearEnd;

    let ys = yearSummary.get(e.year);
    if (!ys) {
      ys = { raw: 0, valid: 0, skips: 0, sec: 0, artists: new Set() };
      yearSummary.set(e.year, ys);
    }
    ys.raw += 1;
    if (isSkip) {
      ys.skips += 1;
    } else {
      ys.valid += 1;
      if (e.artist) {
        ys.artists.add(e.artist);
        artistAllTime.set(e.artist, (artistAllTime.get(e.artist) || 0) + 1);
        const yset = artistYears.get(e.artist) || new Set<number>();
        yset.add(e.year);
        artistYears.set(e.artist, yset);
        if (e.year < targetYear) {
          priorArtists.set(e.artist, (priorArtists.get(e.artist) || 0) + 1);
        }
      }
      const lsec = e.source === "yt_music" && e.gapSec !== null ? Math.min(1800, e.gapSec) : dur;
      ys.sec += lsec;
    }
  }

  const evYear = events.filter((e) => e.year === targetYear);
  const validEvents: (ParsedEvent & { listenedSec: number })[] = [];
  const rawStartsByArtist = new Map<string, number>();
  const skipsByArtist = new Map<string, number>();
  const brutalTracks = new Map<string, { title: string; artist: string; skips: number }>();
  const detectedLoops: { artist: string; title: string; estimated_plays: number; duration_sec: number; gap_sec: number; date: string; time: string }[] = [];
  let fastSkips = 0;
  let totalSkips = 0;
  let brutal5s = 0;

  for (const e of evYear) {
    if (e.artist) rawStartsByArtist.set(e.artist, (rawStartsByArtist.get(e.artist) || 0) + 1);
    const k = `${e.artist}|||${e.title}`;
    const knownDur = inferredDur.get(k);
    const dur = knownDur || 190;
    const nearEnd = Boolean(e.gapSec !== null && knownDur && (e.gapSec >= knownDur * 0.85 || knownDur - e.gapSec <= 10));

    if (e.gapSec !== null && e.gapSec <= 5 && !nearEnd) {
      brutal5s += 1;
      if (e.artist && e.title) {
        const cur = brutalTracks.get(k) || { title: e.title, artist: e.artist, skips: 0 };
        cur.skips += 1;
        brutalTracks.set(k, cur);
      }
    }
    if (e.gapSec !== null && e.gapSec < 10 && !nearEnd) {
      fastSkips += 1;
      totalSkips += 1;
      if (e.artist) skipsByArtist.set(e.artist, (skipsByArtist.get(e.artist) || 0) + 1);
      continue;
    }
    if (e.gapSec !== null && e.gapSec < 30 && !nearEnd) {
      totalSkips += 1;
      if (e.artist) skipsByArtist.set(e.artist, (skipsByArtist.get(e.artist) || 0) + 1);
    }

    if (e.source === "ytm" && knownDur && knownDur >= 60 && e.gapSec !== null && e.gapSec <= 1200) {
      const kNear = Math.round(e.gapSec / knownDur);
      if (kNear >= 2 && kNear <= 6 && Math.abs(e.gapSec - kNear * knownDur) <= Math.max(12, 0.1 * knownDur)) {
        detectedLoops.push({
          artist: e.artist,
          title: e.title,
          estimated_plays: kNear,
          duration_sec: knownDur,
          gap_sec: Math.round(e.gapSec),
          date: e.day,
          time: e.timestamp.slice(11, 16),
        });
      }
    }

    const listenedSec =
      e.source === "yt_music" ? (e.gapSec !== null ? Math.min(1800, Math.max(30, e.gapSec)) : dur) : dur;
    validEvents.push({ ...e, listenedSec });
  }

  onProgress?.("Buduję statystyki, maratony i archetyp...");
  const totalValid = validEvents.length;
  const totalSec = validEvents.reduce((s, e) => s + e.listenedSec, 0);
  const listenedMinutes = Math.round(totalSec / 60);
  const listenedHours = Math.round((totalSec / 3600) * 10) / 10;

  const artistCnt = new Map<string, number>();
  const artistSec = new Map<string, number>();
  const artistDays = new Map<string, Set<string>>();
  const trackCnt = new Map<string, { title: string; artist: string; plays: number; sec: number; days: Set<string> }>();
  const byHour = new Map<string, number>();
  const byWday = new Array(7).fill(0);
  const byDay = new Map<string, typeof validEvents>();
  const byMonth = new Map<string, typeof validEvents>();
  const daySec = new Map<string, number>();
  const dayArtistCnt = new Map<string, number>();
  const nightLeaders = new Map<string, number>();
  const morningLeaders = new Map<string, number>();
  const afternoonLeaders = new Map<string, number>();
  let nightTotal = 0;
  let morningTotal = 0;
  let afternoonTotal = 0;
  let nocturnalTotal = 0;

  const cityPlays = new Map<string, number>();
  const cityArtists = new Map<string, Map<string, number>>();
  const sceneCounts = new Map<string, { pl: string; en: string; plays: number; artists: Map<string, number>; tracks: Set<string> }>();

  for (const e of validEvents) {
    const hKey = String(e.hour).padStart(2, "0");
    byHour.set(hKey, (byHour.get(hKey) || 0) + 1);
    byWday[e.weekday] += 1;

    const dList = byDay.get(e.day);
    if (dList) dList.push(e);
    else byDay.set(e.day, [e]);
    daySec.set(e.day, (daySec.get(e.day) || 0) + e.listenedSec);

    const mList = byMonth.get(e.month);
    if (mList) mList.push(e);
    else byMonth.set(e.month, [e]);

    if (e.artist) {
      artistCnt.set(e.artist, (artistCnt.get(e.artist) || 0) + 1);
      artistSec.set(e.artist, (artistSec.get(e.artist) || 0) + e.listenedSec);
      const ds = artistDays.get(e.artist) || new Set<string>();
      ds.add(e.day);
      artistDays.set(e.artist, ds);
      const daKey = `${e.day}|||${e.artist}`;
      dayArtistCnt.set(daKey, (dayArtistCnt.get(daKey) || 0) + 1);

      const sc = classifyScene(e.artist);
      cityPlays.set(sc.city, (cityPlays.get(sc.city) || 0) + 1);
      const cm = cityArtists.get(sc.city) || new Map<string, number>();
      cm.set(e.artist, (cm.get(e.artist) || 0) + 1);
      cityArtists.set(sc.city, cm);

      const sr = sceneCounts.get(sc.pl) || { pl: sc.pl, en: sc.en, plays: 0, artists: new Map(), tracks: new Set() };
      sr.plays += 1;
      sr.artists.set(e.artist, (sr.artists.get(e.artist) || 0) + 1);
      sr.tracks.add(e.title);
      sceneCounts.set(sc.pl, sr);
    }

    if (e.artist && e.title) {
      const tk = `${e.title}|||${e.artist}`;
      const cur = trackCnt.get(tk) || { title: e.title, artist: e.artist, plays: 0, sec: 0, days: new Set<string>() };
      cur.plays += 1;
      cur.sec += e.listenedSec;
      cur.days.add(e.day);
      trackCnt.set(tk, cur);
    }

    if (e.hour >= 19 || e.hour < 5) nocturnalTotal += 1;
    if (e.hour >= 23 || e.hour < 5) {
      nightTotal += 1;
      if (e.artist) nightLeaders.set(e.artist, (nightLeaders.get(e.artist) || 0) + 1);
    } else if (e.hour >= 6 && e.hour < 12) {
      morningTotal += 1;
      if (e.artist) morningLeaders.set(e.artist, (morningLeaders.get(e.artist) || 0) + 1);
    } else {
      afternoonTotal += 1;
      if (e.artist) afternoonLeaders.set(e.artist, (afternoonLeaders.get(e.artist) || 0) + 1);
    }
  }

  const sortedArtists = Array.from(artistCnt.entries()).sort((a, b) => b[1] - a[1]);
  const sortedTracks = Array.from(trackCnt.values()).sort((a, b) => b.plays - a.plays);

  const fmtArtist = (name: string, rank?: number): ArtistRecord => {
    const plays = artistCnt.get(name) || 0;
    const sec = artistSec.get(name) || 0;
    const rawS = rawStartsByArtist.get(name) || plays;
    const sk = skipsByArtist.get(name) || 0;
    const sc = classifyScene(name);
    return {
      ...(rank ? { rank } : {}),
      name,
      plays,
      minutes: Math.round(sec / 60),
      hours: Math.round((sec / 3600) * 10) / 10,
      active_days: (artistDays.get(name) || new Set()).size,
      skip_rate_pct: Math.round((1000 * sk) / Math.max(1, rawS)) / 10,
      microgenres: [sc.en],
      primary_genre_pl: sc.pl,
      primary_genre_en: sc.en,
      image: null,
      alltime_plays: artistAllTime.get(name) || plays,
      years_active: Array.from(artistYears.get(name) || [targetYear]).sort(),
    };
  };

  const fmtTrack = (tr: { title: string; artist: string; plays: number; sec: number; days: Set<string> }, rank?: number): TrackRecord => {
    const sc = classifyScene(tr.artist);
    return {
      ...(rank ? { rank } : {}),
      title: tr.title,
      artist: tr.artist,
      plays: tr.plays,
      distinct_days: tr.days.size,
      minutes: Math.round(tr.sec / 60),
      year: targetYear,
      cover: null,
      preview_url: null,
      primary_genre_pl: sc.pl,
      primary_genre_en: sc.en,
    };
  };

  const topArtistsOut = sortedArtists.slice(0, 50).map(([a], i) => fmtArtist(a, i + 1));
  const topTracksOut = sortedTracks.slice(0, 50).map((t, i) => fmtTrack(t, i + 1));

  // Streaks
  const activeDates = Array.from(byDay.keys()).sort();
  let maxStreak = activeDates.length ? 1 : 0;
  let curStreak = maxStreak;
  let sStart = activeDates[0] || "";
  let sEnd = activeDates[0] || "";
  let curStart = activeDates[0] || "";
  for (let i = 1; i < activeDates.length; i++) {
    const prevD = new Date(`${activeDates[i - 1]}T12:00:00`).getTime();
    const curD = new Date(`${activeDates[i]}T12:00:00`).getTime();
    if (Math.round((curD - prevD) / 86400000) === 1) {
      curStreak += 1;
    } else {
      curStreak = 1;
      curStart = activeDates[i];
    }
    if (curStreak > maxStreak) {
      maxStreak = curStreak;
      sStart = curStart;
      sEnd = activeDates[i];
    }
  }

  // Continuous sessions (gaps <= 900s)
  const sessions: { date: string; end_date: string; start_time: string; end_time: string; hours: number; tracks: number; top_artists: [string, number][] }[] = [];
  if (validEvents.length > 0) {
    let batch = [validEvents[0]];
    const flushBatch = () => {
      const a = batch[0];
      const b = batch[batch.length - 1];
      const hrs = Math.round(((b.tsMs - a.tsMs) / 3600000) * 10) / 10;
      const ac = new Map<string, number>();
      for (const item of batch) if (item.artist) ac.set(item.artist, (ac.get(item.artist) || 0) + 1);
      const topA = Array.from(ac.entries()).sort((x, y) => y[1] - x[1]).slice(0, 3);
      sessions.push({
        date: a.day,
        end_date: b.day,
        start_time: a.timestamp.slice(11, 16),
        end_time: b.timestamp.slice(11, 16),
        hours: hrs,
        tracks: batch.length,
        top_artists: topA,
      });
    };
    for (let i = 1; i < validEvents.length; i++) {
      if ((validEvents[i].tsMs - validEvents[i - 1].tsMs) / 1000 <= 900) {
        batch.push(validEvents[i]);
      } else {
        flushBatch();
        batch = [validEvents[i]];
      }
    }
    flushBatch();
    sessions.sort((a, b) => b.tracks - a.tracks);
  }

  // Single-day artist marathons
  const topPerArtistDay = new Map<string, { date: string; plays: number }>();
  for (const [k, cnt] of dayArtistCnt.entries()) {
    const [d, a] = k.split("|||");
    const prev = topPerArtistDay.get(a);
    if (!prev || cnt > prev.plays) topPerArtistDay.set(a, { date: d, plays: cnt });
  }
  const artistMarathons = Array.from(topPerArtistDay.entries())
    .sort((a, b) => b[1].plays - a[1].plays)
    .slice(0, 4)
    .map(([artist, info]) => ({ date: info.date, artist, plays: info.plays, image: null }));

  const peakDayEntry = Array.from(byDay.entries()).sort((a, b) => b[1].length - a[1].length)[0];
  const peakDay = peakDayEntry ? peakDayEntry[0] : `${targetYear}-01-01`;
  const peakDayPlays = peakDayEntry ? peakDayEntry[1].length : 0;

  // Deduplicated loops
  detectedLoops.sort((a, b) => b.estimated_plays - a.estimated_plays || b.gap_sec - a.gap_sec);
  const seenLoop = new Set<string>();
  const detectedLoopsTop: typeof detectedLoops = [];
  for (const lp of detectedLoops) {
    const key = `${lp.artist}|||${lp.title}`;
    if (!seenLoop.has(key)) {
      seenLoop.add(key);
      detectedLoopsTop.push(lp);
      if (detectedLoopsTop.length >= 10) break;
    }
  }

  // Multi-year
  const multiYear = Array.from(yearSummary.entries())
    .sort((a, b) => a[0] - b[0])
    .filter(([, ys]) => ys.valid >= 50 || ys.sec >= 18000)
    .slice(-5)
    .map(([yr, ys]) => ({
      year: yr,
      valid_plays: ys.valid,
      skips: ys.skips,
      hours: Math.round((ys.sec / 3600) * 10) / 10,
      unique_artists: ys.artists.size,
    }));
  const prevYearH = multiYear.find((m) => m.year === targetYear - 1)?.hours || 0;
  const yoyGrowthPct = prevYearH > 0 ? Math.round(((listenedHours - prevYearH) / prevYearH) * 1000) / 10 : 0;

  const onePlayArtists = sortedArtists.filter(([, c]) => c === 1).length;
  const ghostingPct = Math.round((100 * onePlayArtists) / Math.max(1, sortedArtists.length));
  const top10SharePct = Math.round((1000 * sortedArtists.slice(0, 10).reduce((s, [, c]) => s + c, 0)) / Math.max(1, totalValid)) / 10;
  const skipRatePct = Math.round((1000 * totalSkips) / Math.max(1, evYear.length)) / 10;
  const completionRatePct = Math.round((100 - skipRatePct) * 10) / 10;
  const avgHoursPerDay = Math.round((listenedHours / Math.max(1, byDay.size)) * 10) / 10;
  const lateNightSharePct = Math.round((1000 * nightTotal) / Math.max(1, totalValid)) / 10;
  const morningSharePct = Math.round((1000 * morningTotal) / Math.max(1, totalValid)) / 10;
  const nocturnalPct = (100 * nocturnalTotal) / Math.max(1, totalValid);

  const personality = computeArchetype({
    uniqueArtists: sortedArtists.length,
    validPlays: totalValid,
    ghostingPct,
    top10SharePct,
    lateNightSharePct,
    morningSharePct,
    skipRatePct,
    avgHoursPerDay,
    streakDays: maxStreak,
    nocturnalPct,
  });

  // Flags
  const qualified = sortedArtists.filter(([a]) => (rawStartsByArtist.get(a) || 0) >= 15);
  const mostSkipped = qualified
    .map(([a]) => {
      const rs = rawStartsByArtist.get(a) || 1;
      const sk = skipsByArtist.get(a) || 0;
      return { name: a, raw_starts: rs, skips: sk, skip_rate_pct: Math.round((1000 * sk) / rs) / 10, image: null };
    })
    .filter((x) => x.skips > 0)
    .sort((a, b) => b.skip_rate_pct - a.skip_rate_pct)[0];
  const noSkipTop = qualified
    .map(([a, validP]) => {
      const rs = rawStartsByArtist.get(a) || validP;
      const sk = skipsByArtist.get(a) || 0;
      return { name: a, raw_starts: rs, valid_plays: validP, skips: sk, completion_pct: Math.round((1000 * (1 - sk / rs))) / 10, image: null };
    })
    .sort((a, b) => b.completion_pct - a.completion_pct || b.valid_plays - a.valid_plays)[0];

  const onePlayFmt = onePlayArtists.toLocaleString("pl-PL").replace(/ /g, "\u00a0");
  const compFmt = String(completionRatePct).replace(".", ",");
  const redFlagPl = mostSkipped
    ? `Przewinąłeś ${mostSkipped.name} w ${Math.round(mostSkipped.skip_rate_pct)}% podejść (${mostSkipped.skips}/${mostSkipped.raw_starts}). A ${onePlayFmt} artystów? Jedna randka i cisza w eterze.`
    : `${onePlayFmt} artystów dostało u Ciebie jedną szansę (${ghostingPct}% wszystkich) - zero sentymentów.`;
  const redFlagEn = mostSkipped
    ? `You skipped ${mostSkipped.name} ${Math.round(mostSkipped.skip_rate_pct)}% of the time (${mostSkipped.skips}/${mostSkipped.raw_starts}). And ${onePlayArtists} artists? One play, zero callbacks.`
    : `Played ${onePlayArtists} artists once (${ghostingPct}% of all artists) - zero second dates.`;
  const nsName = noSkipTop?.name || topArtistsOut[0]?.name || "Top 1";
  const nsValid = noSkipTop?.valid_plays || topArtistsOut[0]?.plays || 0;
  const nsRaw = noSkipTop?.raw_starts || nsValid;

  const monthlyOut = Array.from({ length: 12 }, (_, idx) => {
    const monKey = `${targetYear}-${String(idx + 1).padStart(2, "0")}`;
    const items = byMonth.get(monKey) || [];
    const ac = new Map<string, number>();
    for (const it of items) if (it.artist) ac.set(it.artist, (ac.get(it.artist) || 0) + 1);
    const topA = Array.from(ac.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    return {
      month: monKey,
      plays: items.length,
      minutes: Math.round(items.reduce((s, x) => s + x.listenedSec, 0) / 60),
      unique_artists: ac.size,
      top_artist: topA,
      top_track: "",
      top_genre_pl: topA ? classifyScene(topA).pl : "",
      top_genre_en: topA ? classifyScene(topA).en : "",
    };
  });

  const cityMeta: Record<string, { pl: string; en: string; subPl: string; subEn: string }> = {
    warsaw: { pl: "Warszawa", en: "Warsaw", subPl: "Rap, Pop & Alt", subEn: "Rap, Pop & Alt" },
    berlin: { pl: "Berlin", en: "Berlin", subPl: "Techno & Deutschrap", subEn: "Techno & Deutschrap" },
    london: { pl: "Londyn", en: "London", subPl: "UK Garage & House", subEn: "UK Garage & House" },
    atlanta: { pl: "Atlanta & US", en: "Atlanta & US", subPl: "US Trap & Hip-Hop", subEn: "US Trap & Hip-Hop" },
  };
  const totalCityPlays = Array.from(cityPlays.values()).reduce((s, x) => s + x, 0) || 1;
  const soundCities = Array.from(cityPlays.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cid, cnt]) => {
      const m = cityMeta[cid] || cityMeta.warsaw;
      const arts = Array.from((cityArtists.get(cid) || new Map()).entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([a]) => fmtArtist(a));
      return {
        id: cid,
        name_pl: m.pl,
        name_en: m.en,
        sub_pl: m.subPl,
        sub_en: m.subEn,
        plays: cnt,
        share_pct: Math.round((1000 * cnt) / totalCityPlays) / 10,
        top_artists: arts,
        top_tags: [],
      };
    });

  const microgenres = Array.from(sceneCounts.values())
    .sort((a, b) => b.plays - a.plays)
    .map((sc) => {
      const topA = Array.from(sc.artists.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => ({ name, image: null }));
      return {
        id: sc.en.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        label_pl: sc.pl,
        label_en: sc.en,
        desc_pl: topA.slice(0, 3).map((x) => x.name).join(", "),
        desc_en: topA.slice(0, 3).map((x) => x.name).join(", "),
        family: "scene",
        plays: sc.plays,
        artist_count: sc.artists.size,
        share_pct: Math.round((1000 * sc.plays) / Math.max(1, totalValid)) / 10,
        tracks: sc.tracks.size,
        top_artists: topA,
      };
    });

  // 3 Seasons
  const seasonRanges = [
    { id: "era_1", m: [1, 2, 3, 4], mpl: "Sty - Kwi", men: "Jan - Apr", tpl: "Zimowy rozruch · Słuchawki na mrozie", ten: "Winter Warm-Up · Cold Mornings" },
    { id: "era_2", m: [5, 6, 7, 8], mpl: "Maj - Sie", men: "May - Aug", tpl: "Letnie przegrzanie · Pełen gaz", ten: "Summer Overdrive · Peak Rotation" },
    { id: "era_3", m: [9, 10, 11, 12], mpl: "Wrz - Gru", men: "Sep - Dec", tpl: "Jesienny tryb nocny · Finisz roku", ten: "Autumn Night Mode · Final Lap" },
  ];
  const eras = seasonRanges.map((sr) => {
    const ep = validEvents.filter((e) => sr.m.includes(Number(e.month.slice(5, 7))));
    const ac = new Map<string, number>();
    const tc = new Map<string, { title: string; artist: string; plays: number; sec: number; days: Set<string> }>();
    for (const e of ep) {
      if (e.artist) ac.set(e.artist, (ac.get(e.artist) || 0) + 1);
      if (e.artist && e.title) {
        const k = `${e.title}|||${e.artist}`;
        const cur = tc.get(k) || { title: e.title, artist: e.artist, plays: 0, sec: 0, days: new Set() };
        cur.plays += 1;
        cur.sec += e.listenedSec;
        cur.days.add(e.day);
        tc.set(k, cur);
      }
    }
    const topA = Array.from(ac.entries()).sort((a, b) => b[1] - a[1])[0];
    const topT = Array.from(tc.values()).sort((a, b) => b.plays - a.plays)[0];
    return {
      id: sr.id,
      months_pl: sr.mpl,
      months_en: sr.men,
      title_pl: sr.tpl,
      title_en: sr.ten,
      plays: ep.length,
      minutes: Math.round(ep.reduce((s, x) => s + x.listenedSec, 0) / 60),
      top_genres_pl: topA ? [classifyScene(topA[0]).pl] : [],
      top_genres_en: topA ? [classifyScene(topA[0]).en] : [],
      top_artist: topA ? fmtArtist(topA[0]) : null,
      top_artist_season_plays: topA ? topA[1] : 0,
      breakout_artist: topA ? fmtArtist(topA[0]) : null,
      top_track: topT ? fmtTrack(topT) : null,
    };
  });

  let peakHour = 18;
  let peakHourPlays = 0;
  const byHourObj: Record<string, number> = {};
  for (let h = 0; h < 24; h++) {
    const k = String(h).padStart(2, "0");
    const c = byHour.get(k) || 0;
    byHourObj[k] = c;
    if (c > peakHourPlays) {
      peakHourPlays = c;
      peakHour = h;
    }
  }
  const busiestWdayIdx = byWday.indexOf(Math.max(...byWday));

  const breakthroughs = sortedArtists
    .slice(0, 80)
    .filter(([a]) => (priorArtists.get(a) || 0) <= 2)
    .slice(0, 6)
    .map(([a]) => ({ ...fmtArtist(a), prior_plays: priorArtists.get(a) || 0 }));
  const veterans = sortedArtists
    .slice(0, 80)
    .filter(([a]) => (artistYears.get(a)?.size || 0) >= 3 && (priorArtists.get(a) || 0) >= 20)
    .slice(0, 6)
    .map(([a]) => ({ ...fmtArtist(a), years_count: artistYears.get(a)?.size || 1, prior_plays: priorArtists.get(a) || 0 }));

  const ytmValid = validEvents.filter((e) => e.source === "ytm");
  const ytMusicValid = validEvents.filter((e) => e.source === "yt_music");

  return {
    meta: {
      source: "YouTube + YouTube Music (Takeout)",
      year: targetYear,
      generated_at: new Date().toISOString().slice(0, 19),
      date_range: validEvents.length ? [validEvents[0].timestamp, validEvents[validEvents.length - 1].timestamp] : [],
    },
    overview: {
      raw_starts: evYear.length,
      valid_plays: totalValid,
      ytm_plays: ytmValid.length,
      yt_music_plays: ytMusicValid.length,
      ytm_minutes: Math.round(ytmValid.reduce((s, e) => s + e.listenedSec, 0) / 60),
      yt_music_minutes: Math.round(ytMusicValid.reduce((s, e) => s + e.listenedSec, 0) / 60),
      skips_under_30s: totalSkips,
      fast_skips_under_10s: fastSkips,
      brutal_skips_5s: brutal5s,
      skip_rate_pct: skipRatePct,
      listened_minutes: listenedMinutes,
      listened_hours: listenedHours,
      nonstop_days: Math.round((totalSec / 86400) * 10) / 10,
      global_percentile: "",
      exact_duration_coverage_pct: Math.round((1000 * validEvents.filter((e) => inferredDur.has(`${e.artist}|||${e.title}`)).length) / Math.max(1, totalValid)) / 10,
      unique_tracks: trackCnt.size,
      unique_artists: sortedArtists.length,
      tagged_plays_pct: 100,
      total_microgenres: microgenres.length,
      multi_artist_scenes_count: microgenres.length,
      active_days: byDay.size,
      longest_streak_days: maxStreak,
      streak_range: sStart && sEnd ? [sStart, sEnd] : [],
      top10_artists_share_pct: top10SharePct,
      one_play_artists: onePlayArtists,
      median_release_year: targetYear,
      yoy_hours_growth_pct: yoyGrowthPct,
      avg_hours_per_active_day: avgHoursPerDay,
      active_days_pct_ytd: Math.min(100, Math.round((100 * byDay.size) / 365)),
      fresh_2025_2026_pct: 60,
      dated_tracks_count: totalValid,
      completion_rate_pct: completionRatePct,
    },
    competitive: {
      league_pl: "",
      league_en: "",
      listening_age: 22,
      mean_release_year: targetYear,
      listening_age_basis_pl: `Wyliczone z Twojej historii Takeout (${totalValid.toLocaleString("pl-PL").replace(/ /g, "\u00a0")} odsłuchów)`,
      listening_age_basis_en: `Built directly from your Takeout (${totalValid.toLocaleString("en-US")} plays)`,
      chaos_score: 50,
      aux_score: 85,
      underground_score: ghostingPct,
      ghosting_pct: ghostingPct,
      oldest_throwback: null,
    },
    time_equivalents: {
      flights_waw_lon: Math.round(listenedHours / 2.6),
      lotr_marathons: Math.round(listenedHours / 11.4),
      work_months: Math.round((listenedHours / 160) * 10) / 10,
    },
    whiplash_receipts: [],
    am_confessions: { total_plays: 0, peak_night_date: peakDay, peak_night_plays: 0, top_tracks: [] },
    flags: {
      red_flag_pl: redFlagPl,
      red_flag_en: redFlagEn,
      green_flag_pl: `${compFmt}% numerów gra u Ciebie ponad 30 s bez nerwowego „dalej”. Przy ${nsName} nie pękłeś ani razu (${nsValid}/${nsRaw}).`,
      green_flag_en: `${completionRatePct}% of tracks clear 30 seconds. For ${nsName}, you hit skip zero times (${nsValid}/${nsRaw}).`,
    },
    quiz_top_artist:
      topArtistsOut.length >= 3
        ? [
            { name: topArtistsOut[1].name, image: null, plays: topArtistsOut[1].plays, is_winner: false },
            { name: topArtistsOut[0].name, image: null, plays: topArtistsOut[0].plays, is_winner: true },
            { name: topArtistsOut[2].name, image: null, plays: topArtistsOut[2].plays, is_winner: false },
          ]
        : [],
    listening_personality: personality,
    sound_cities: soundCities,
    headline_scenes: microgenres.slice(0, 5).map((m) => ({
      id: m.id,
      label_pl: m.label_pl,
      label_en: m.label_en,
      plays: m.plays,
      share_pct: m.share_pct,
    })),
    multi_year: multiYear,
    microgenres,
    chronobiology: {
      by_hour: byHourObj,
      by_weekday: byWday.map((plays, idx) => ({ day_pl: DAYS_PL[idx], day_en: DAYS_EN[idx], plays })),
      peak_hour: peakHour,
      peak_hour_plays: peakHourPlays,
      busiest_weekday: { day_pl: DAYS_PL[busiestWdayIdx] || "Pt", day_en: DAYS_EN[busiestWdayIdx] || "Fri", plays: byWday[busiestWdayIdx] || 0 },
      night_leaders: Array.from(nightLeaders.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
      city_mapped_pct: 100,
      morning: {
        slot: "morning",
        plays: morningTotal,
        share_pct: morningSharePct,
        top_artist: morningLeaders.size ? fmtArtist(Array.from(morningLeaders.entries()).sort((a, b) => b[1] - a[1])[0][0]) : null,
        top_track: null,
        top_genre_pl: "",
        top_genre_en: "",
        top_artists_list: Array.from(morningLeaders.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3),
      },
      afternoon: {
        slot: "afternoon",
        plays: afternoonTotal,
        share_pct: Math.round((1000 * afternoonTotal) / Math.max(1, totalValid)) / 10,
        top_artist: afternoonLeaders.size ? fmtArtist(Array.from(afternoonLeaders.entries()).sort((a, b) => b[1] - a[1])[0][0]) : null,
        top_track: null,
        top_genre_pl: "",
        top_genre_en: "",
        top_artists_list: Array.from(afternoonLeaders.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3),
      },
      late_night: {
        slot: "late_night",
        plays: nightTotal,
        share_pct: lateNightSharePct,
        top_artist: nightLeaders.size ? fmtArtist(Array.from(nightLeaders.entries()).sort((a, b) => b[1] - a[1])[0][0]) : null,
        top_track: null,
        top_genre_pl: "",
        top_genre_en: "",
        top_artists_list: Array.from(nightLeaders.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3),
      },
    },
    eras,
    top_artists: topArtistsOut,
    top_tracks: topTracksOut,
    obsessions: {
      longest_loop: {
        title: detectedLoopsTop[0]?.title || topTracksOut[0]?.title || "",
        artist: detectedLoopsTop[0]?.artist || topTracksOut[0]?.artist || "",
        consecutive_plays: detectedLoopsTop[0]?.estimated_plays || 1,
        date: detectedLoopsTop[0]?.date || peakDay,
        cover: null,
      },
      biggest_day_binge: {
        date: artistMarathons[0]?.date || peakDay,
        title: topTracksOut[0]?.title || "",
        artist: artistMarathons[0]?.artist || topArtistsOut[0]?.name || "",
        plays: artistMarathons[0]?.plays || 0,
        cover: null,
      },
      artist_marathons: artistMarathons,
      peak_day: { date: peakDay, plays: peakDayPlays, minutes: Math.round((daySec.get(peakDay) || 0) / 60), top_artists: [] },
      longest_sessions: sessions.slice(0, 3),
      detected_loops: detectedLoopsTop,
      detected_loop_sessions: detectedLoops.length,
      detected_loop_extra_plays: detectedLoops.reduce((s, l) => s + (l.estimated_plays - 1), 0),
      most_consistent: topArtistsOut.slice(0, 6),
    },
    skip_insights: {
      most_skipped: mostSkipped ? [mostSkipped] : [],
      no_skip_icons: noSkipTop ? [noSkipTop] : [],
      brutal_victims: Array.from(brutalTracks.values()).sort((a, b) => b.skips - a.skips).slice(0, 3),
    },
    breakthrough_artists: breakthroughs,
    veteran_artists: veterans,
    monthly: monthlyOut,
    slide_audio: {},
  };
}
