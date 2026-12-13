/**
 * Synthetic Takeout fixtures. Every artist, title and id here is made up or a
 * public artist name; no real listening history.
 */
import { zipSync, strToU8 } from "fflate";

export interface FixturePlay {
  app: "ytm" | "yt";
  title: string;
  channel: string;
  videoId: string;
  /** Raw timestamp as Takeout would print it. */
  time: string;
  ad?: boolean;
  shorts?: boolean;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const HEAD =
  '<html><head><style>.mdl-typography--title{font-size:20px}</style></head><body><div class="mdl-grid">';

/** My Activity HTML, same structure as the real export. */
export function makeHtml(plays: FixturePlay[], watchedWord = "Watched"): string {
  const cells = plays.map((p) => {
    const url = p.shorts ? `https://www.youtube.com/shorts/${p.videoId}` : `https://www.youtube.com/watch?v=${p.videoId}`;
    const header = p.app === "ytm" ? "YouTube Music" : "YouTube";
    const details = p.ad ? "<b>Details:</b><br>&emsp;From Google Ads<br>" : "";
    return (
      '<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid">' +
      `<div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">${header}<br></p></div>` +
      `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">${watchedWord}&nbsp;<a href="${url}">${esc(p.title)}</a><br>` +
      `<a href="https://www.youtube.com/channel/UC${p.videoId}">${esc(p.channel)}</a><br>${esc(p.time)}<br></div>` +
      '<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1 mdl-typography--text-right"></div>' +
      `<div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption"><b>Products:</b><br>&emsp;YouTube<br>${details}<b>Why is this here?</b><br>&emsp;Because.</div>` +
      "</div></div>"
    );
  });
  return HEAD + cells.join("") + "</div></body></html>";
}

/** Search history in the same HTML shell (must never be taken for watch history). */
export function makeSearchHtml(queries: string[], time: string): string {
  const cells = queries.map(
    (q) =>
      '<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid">' +
      '<div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">YouTube<br></p></div>' +
      `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Searched for&nbsp;<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">${esc(q)}</a><br>${time}<br></div>` +
      "</div></div>"
  );
  return HEAD + cells.join("") + "</div></body></html>";
}

/** Search history with a time per query (the same shell as makeSearchHtml). */
export function makeSearchesHtml(items: { query: string; time: string }[]): string {
  const cells = items.map(
    ({ query, time }) =>
      '<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid">' +
      '<div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">YouTube<br></p></div>' +
      `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Searched for&nbsp;<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(query)}">${esc(query)}</a><br>${time}<br></div>` +
      "</div></div>"
  );
  return HEAD + cells.join("") + "</div></body></html>";
}

/** JSON export. `title` gets the localized "Watched" affix like the real export. */
export function makeJson(plays: FixturePlay[], affix: (t: string) => string = (t) => `Watched ${t}`): string {
  return JSON.stringify(
    plays.map((p) => ({
      header: p.app === "ytm" ? "YouTube Music" : "YouTube",
      title: affix(p.title),
      titleUrl: p.shorts ? `https://www.youtube.com/shorts/${p.videoId}` : `https://www.youtube.com/watch?v=${p.videoId}`,
      subtitles: [{ name: p.channel, url: `https://www.youtube.com/channel/UC${p.videoId}` }],
      time: p.time,
      products: ["YouTube"],
      ...(p.ad ? { details: [{ name: "From Google Ads" }] } : {}),
    })),
    null,
    2
  );
}

export function makeZip(files: Record<string, string | Uint8Array>): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  for (const [k, v] of Object.entries(files)) input[k] = typeof v === "string" ? strToU8(v) : v;
  return zipSync(input, { level: 6 });
}

export function asFile(data: string | Uint8Array, name: string): File {
  return new File([data as BlobPart], name);
}

// ---- timestamp formatters (wall clock)
const p2 = (n: number) => String(n).padStart(2, "0");
const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmt = {
  pl: (d: Date) => `${d.getDate()} ${PL[d.getMonth()]} ${d.getFullYear()}, ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())} CET`,
  en: (d: Date) => {
    const h = d.getHours() % 12 || 12;
    return `${EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${h}:${p2(d.getMinutes())}:${p2(d.getSeconds())} ${d.getHours() < 12 ? "AM" : "PM"} CET`;
  },
  de: (d: Date) => `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}, ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())} MEZ`,
  iso: (d: Date) => d.toISOString(),
};

export const ARTISTS = ["Nova Fjord", "The Paper Lanterns", "Kizo", "Sabrina Carpenter", "Patrick Watson"];

/**
 * A listening history: `count` plays starting at `start`, one every `gapSec`
 * seconds, cycling through ARTISTS (each with 3 made-up tracks), YT Music app.
 */
export function makePlays(opts: {
  start: Date;
  count: number;
  gapSec?: number;
  format?: (d: Date) => string;
  app?: "ytm" | "yt";
  idPrefix?: string;
}): FixturePlay[] {
  const { start, count, gapSec = 200, format = fmt.en, app = "ytm", idPrefix = "vid" } = opts;
  const out: FixturePlay[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getTime() + i * gapSec * 1000);
    const artist = ARTISTS[i % ARTISTS.length];
    const track = (Math.floor(i / ARTISTS.length) % 3) + 1;
    out.push({
      app,
      title: `${artist} Song ${track}`,
      channel: `${artist} - Topic`,
      videoId: `${idPrefix}${String(i % (ARTISTS.length * 3)).padStart(4, "0")}`,
      time: format(d),
    });
  }
  return out;
}

/** Spread `perDay` plays per day over `days` days starting at `start`. */
export function makeDays(start: Date, days: number, perDay: number, format = fmt.en): FixturePlay[] {
  const out: FixturePlay[] = [];
  for (let d = 0; d < days; d++) {
    const dayStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, 18, 0, 0);
    out.push(...makePlays({ start: dayStart, count: perDay, format }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Several years (year switch, channel exclusions)

/** `perDay` YT Music plays a day by the given (made-up) artists, from `start`. */
export function musicDays(start: Date, n: number, perDay: number, artists: string[]): FixturePlay[] {
  const out: FixturePlay[] = [];
  for (let d = 0; d < n; d++) {
    for (let i = 0; i < perDay; i++) {
      const at = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, 18, 0, 0);
      at.setSeconds(i * 200);
      const a = artists[i % artists.length];
      out.push({ app: "ytm", title: `${a} Song ${i % 3}`, channel: `${a} - Topic`, videoId: `${a.slice(0, 4).replace(/\W/g, "x")}${String(i % 3).padStart(7, "0")}`, time: fmt.en(at) });
    }
  }
  return out;
}

/** One regular-YouTube video with a music signal (rule 5) on a non-artist channel, played once a day at `hour`. */
export function suspectVideo(start: Date, n: number, channel: string, videoId: string, hour = 12): FixturePlay[] {
  return Array.from({ length: n }, (_, d) => ({
    app: "yt" as const,
    title: `Late Night Mix ${channel} (Official Video)`,
    channel,
    videoId,
    time: fmt.en(new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, hour, 0, 0)),
  }));
}

/** Made-up artists of the older and the recent year in multiYearHistory(). */
export const MULTI_YEAR = { older: ["Moss Choir", "Velvet Kettle"], recent: ["Nova Fjord", "Kizo"] };
const OLD = MULTI_YEAR.older;
const NEW = MULTI_YEAR.recent;

/** 2024 too thin, 2025 and 2026 full, plus two regular-YouTube channels found only by rule 5. */
export function multiYearHistory(): FixturePlay[] {
  return [
    ...musicDays(new Date(2024, 5, 1), 2, 3, OLD), // 6 plays: too few
    ...musicDays(new Date(2025, 2, 1), 30, 4, OLD), // 120 plays
    ...suspectVideo(new Date(2025, 2, 1), 5, "Chill Corner", "chillcorn01"),
    ...musicDays(new Date(2026, 0, 10), 40, 5, NEW), // 200 plays
    ...suspectVideo(new Date(2026, 0, 10), 12, "Chill Corner", "chillcorn01"),
    ...suspectVideo(new Date(2026, 0, 10), 7, "Bass Vault", "bassvault01", 9),
  ];
}

// ---------------------------------------------------------------------------
// Listening profiles: realistic-looking synthetic histories for the card
// gallery (scripts/gallery). Deterministic for a given seed. Made-up names or
// public artist names only; no real listening history.

/** Small deterministic PRNG (mulberry32) seeded from a string. */
export function seededRng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProfileArtist {
  name: string;
  /** Relative share of plays. */
  weight: number;
  tracks: string[];
  /** Only active between these ISO days (inclusive), e.g. a summer crush. */
  from?: string;
  to?: string;
}

export interface ProfileSet {
  title: string;
  channel: string;
  /** Minutes until the next entry (a long DJ set / concert). */
  minutes: number;
}

export interface ListeningProfile {
  seed: string;
  /** First and last day, "YYYY-MM-DD". */
  from: string;
  to: string;
  /** Approximate number of YouTube Music entries to generate. */
  plays: number;
  /** Chance a given day has any listening. */
  activeDayProb: number;
  /** Multiplier on activeDayProb per weekday, 0 = Monday. */
  weekdayWeights?: number[];
  /** Relative weight of each hour 0..23 for session starts. */
  hourWeights?: number[];
  artists: ProfileArtist[];
  /** Chance a play is skipped within a few seconds. */
  skipProb?: number;
  /** Chance the next play repeats the same track. */
  repeatProb?: number;
  /** Chance a play is looped 3-6 times in one entry (the next entry comes after k track lengths). */
  loopProb?: number;
  /** Regular-YouTube music: chance per session to insert a set or a music video. */
  regularYt?: { prob: number; sets: ProfileSet[] };
  /**
   * Sets and concerts played in YouTube Music: chance per session to start with
   * one. Their lengths come back in `knownDurations` (the extraction calls an
   * entry "long" only when the length is known).
   */
  longForms?: { prob: number; sets: ProfileSet[] };
  /** Chance a play was searched for first (the artist's name, typed 40 s before). */
  searchProb?: number;
}

export interface ProfileHistory {
  plays: FixturePlay[];
  searches: { query: string; time: string }[];
  /** Video id → length in seconds, for the profile's long forms. */
  knownDurations: Map<string, number>;
}

const DEFAULT_HOURS = [1, 0.5, 0.3, 0.2, 0.1, 0.2, 0.6, 1.5, 2, 2, 2, 2, 2.2, 2, 2, 2.2, 2.5, 3, 3.2, 3.2, 3, 2.6, 2, 1.4];

function pickWeighted<T>(items: T[], weights: number[], rnd: () => number): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let x = rnd() * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i];
    if (x <= 0) return items[i];
  }
  return items[items.length - 1];
}

function idFor(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `g${(h >>> 0).toString(36).padStart(7, "0")}`.slice(0, 11);
}

/** Generate a play history for a profile, sorted oldest first. */
export function makeProfilePlays(p: ListeningProfile): FixturePlay[] {
  return makeProfileHistory(p).plays;
}

/** The play history with the profile's searches and the lengths of its long forms. */
export function makeProfileHistory(p: ListeningProfile): ProfileHistory {
  const searches: ProfileHistory["searches"] = [];
  const knownDurations = new Map<string, number>();
  const rnd = seededRng(p.seed);
  const hours = p.hourWeights ?? DEFAULT_HOURS;
  const wd = p.weekdayWeights ?? [1, 1, 1, 1, 1, 1, 1];
  const durOf = new Map<string, number>();
  const dur = (key: string) => {
    let d = durOf.get(key);
    if (!d) {
      d = 140 + Math.floor(seededRng(key)() * 160);
      durOf.set(key, d);
    }
    return d;
  };

  const [fy, fm, fd] = p.from.split("-").map(Number);
  const [ty, tm, td] = p.to.split("-").map(Number);
  const first = new Date(fy, fm - 1, fd);
  const last = new Date(ty, tm - 1, td);
  const days: Date[] = [];
  for (let d = new Date(first); d <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const weekday = (d.getDay() + 6) % 7;
    if (rnd() < Math.min(1, p.activeDayProb * wd[weekday])) days.push(d);
  }
  if (days.length === 0) days.push(first);
  const perDay = p.plays / days.length;
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const out: FixturePlay[] = [];
  const hourIdx = Array.from({ length: 24 }, (_, i) => i);
  let cursor = 0;
  for (const day of days) {
    const dayIso = iso(day);
    const pool = p.artists.filter((a) => (!a.from || a.from <= dayIso) && (!a.to || a.to >= dayIso));
    if (pool.length === 0) continue;
    let n = Math.max(1, Math.round(perDay * (0.4 + rnd() * 1.2)));
    const sessions = Math.max(1, Math.min(4, Math.round(n / 18)));
    const starts = Array.from({ length: sessions }, () => pickWeighted(hourIdx, hours, rnd)).sort((a, b) => a - b);
    for (let s = 0; s < sessions && n > 0; s++) {
      const want = new Date(day.getFullYear(), day.getMonth(), day.getDate(), starts[s], Math.floor(rnd() * 60), Math.floor(rnd() * 60)).getTime();
      // sessions never overlap (a later session waits for the previous one to end)
      cursor = Math.max(cursor + 25 * 60000, want);
      const len = s === sessions - 1 ? n : Math.max(1, Math.round(n / (sessions - s)));
      n -= len;
      let prev: { artist: ProfileArtist; track: string } | null = null;
      // drawn only when the profile has long forms, so the other profiles keep their histories
      if (p.longForms && rnd() < p.longForms.prob) {
        const set = p.longForms.sets[Math.floor(rnd() * p.longForms.sets.length)];
        const id = idFor(`long#${set.title}`);
        knownDurations.set(id, set.minutes * 60);
        out.push({ app: "ytm", title: set.title, channel: set.channel, videoId: id, time: fmt.en(new Date(cursor)) });
        // played to the end most of the time, sometimes left halfway
        cursor += Math.round(set.minutes * 60000 * (rnd() < 0.7 ? 1 : 0.4 + rnd() * 0.4));
      }
      for (let i = 0; i < len; i++) {
        if (p.regularYt && rnd() < p.regularYt.prob / Math.max(1, len)) {
          const set = p.regularYt.sets[Math.floor(rnd() * p.regularYt.sets.length)];
          out.push({ app: "yt", title: set.title, channel: set.channel, videoId: idFor(set.title), time: fmt.en(new Date(cursor)) });
          cursor += set.minutes * 60000 + Math.floor(rnd() * 120000);
        }
        let pick: { artist: ProfileArtist; track: string };
        if (prev && rnd() < (p.repeatProb ?? 0)) pick = prev;
        else {
          const artist = pickWeighted(pool, pool.map((a) => a.weight), rnd);
          const tw = artist.tracks.map((_, k) => 1 / (k + 1));
          pick = { artist, track: pickWeighted(artist.tracks, tw, rnd) };
        }
        if (p.searchProb && pick !== prev && rnd() < p.searchProb) searches.push({ query: pick.artist.name.toLowerCase(), time: fmt.en(new Date(cursor - 40000)) });
        prev = pick;
        const key = `${pick.artist.name}|${pick.track}`;
        const ytMv = p.regularYt && rnd() < p.regularYt.prob * 0.08;
        out.push({
          app: ytMv ? "yt" : "ytm",
          title: ytMv ? `${pick.artist.name} - ${pick.track} (Official Music Video)` : pick.track,
          channel: `${pick.artist.name} - Topic`,
          videoId: idFor(key + (ytMv ? "#mv" : "")),
          time: fmt.en(new Date(cursor)),
        });
        const skipped = rnd() < (p.skipProb ?? 0.05);
        // drawn only when the profile loops, so the other profiles keep their histories
        const loops = !skipped && p.loopProb && rnd() < p.loopProb ? 3 + Math.floor(rnd() * 4) : 1;
        cursor += skipped ? (3 + Math.floor(rnd() * 5)) * 1000 : (dur(key) * loops + Math.floor(rnd() * 3)) * 1000;
      }
    }
  }
  return { plays: out, searches, knownDurations };
}
