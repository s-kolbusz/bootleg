/**
 * Build the WrappedDataset for one year from classified play events.
 *
 * Everything here is computed from the user's own history. Where we have no
 * data (release years, genres of unknown artists) we say so with an explicit
 * zero/empty value instead of inventing one; enrichment may fill it later.
 */
import type { ArtistRecord, EraRecord, TrackRecord, WrappedDataset } from "../../types/wrapped";
import { computeArchetype } from "./archetype";
import { buildFlags, seasonIntensities, seasonTitle, SEASONS } from "./copy";
import type { PlayEvent } from "./classify";
import { TakeoutError } from "./errors";
import type { ArtistInfo, TrackInfo } from "../enrich/api";
import { CITY_META, classifyScene, type Scene } from "./scenes";
import { computeHistoryCards, type HistoryEvent, type HistorySearch } from "../cards/history";

export const MIN_YEAR_PLAYS = 50;
/** Fallback track length when we cannot infer one from repeat plays. */
const DEFAULT_TRACK_SEC = 190;

/** listening_age value meaning "unknown, no release-year data". */
export const LISTENING_AGE_UNKNOWN = 0;

const DAYS_PL = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"]; // short labels for charts; sentences use weekdayPhrase() in i18n
const DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface YearCoverage {
  firstDate: string;
  lastDate: string;
  monthsInYear: number;
}

export interface BuildResult {
  dataset: WrappedDataset;
  coverage: YearCoverage;
  ytmPlays: number;
  regularYtPlays: number;
}

function roughlyValid(e: PlayEvent) {
  return e.gapSec === null || e.gapSec >= 10;
}

/**
 * Pick the year to summarize: the latest year with at least MIN_YEAR_PLAYS
 * plays. If that year has barely started (plays in < 2 months) and the year
 * before also qualifies, use the year before (an export made in early January
 * should describe the year that just ended). Returns null if no year qualifies.
 */
export function detectYear(events: PlayEvent[]): number | null {
  const counts = new Map<number, number>();
  const months = new Map<number, Set<string>>();
  for (const e of events) {
    if (!roughlyValid(e)) continue;
    counts.set(e.year, (counts.get(e.year) || 0) + 1);
    const ms = months.get(e.year) || new Set<string>();
    ms.add(e.month);
    months.set(e.year, ms);
  }
  const qualified = [...counts.entries()].filter(([, c]) => c >= MIN_YEAR_PLAYS).map(([y]) => y).sort((a, b) => a - b);
  if (qualified.length === 0) return null;
  const latest = qualified[qualified.length - 1];
  const prev = qualified[qualified.length - 2];
  if (prev === latest - 1 && (months.get(latest)?.size || 0) < 2) return prev;
  return latest;
}

function daysInYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
}

function dayOfYear(isoDay: string): number {
  const [y, m, d] = isoDay.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

/** Small deterministic PRNG (mulberry32) seeded from a string. */
function seededRandom(seed: string) {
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

export function shuffleSeeded<T>(arr: T[], seed: string): T[] {
  const out = [...arr];
  const rnd = seededRandom(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}


function topEntry<K>(m: Map<K, number>): [K, number] | undefined {
  let best: [K, number] | undefined;
  for (const e of m) if (!best || e[1] > best[1]) best = e;
  return best;
}
function sortedEntries<K>(m: Map<K, number>): [K, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
function inc<K>(m: Map<K, number>, k: K, by = 1) {
  m.set(k, (m.get(k) || 0) + by);
}

type ValidEvent = PlayEvent & { listenedSec: number };
interface TrackAgg {
  title: string;
  artist: string;
  plays: number;
  sec: number;
  days: Set<string>;
}

export function buildDataset(
  events: PlayEvent[],
  opts: {
    includeRegularYt: boolean;
    year?: number;
    /** Shared-memory answers by artist name (spec W4.2): genre, city and photo; the offline dictionary is the fallback. */
    artistInfo?: Map<string, ArtistInfo>;
    /** Shared-memory answers by `${artist}\u0000${title}`: cover and release year. */
    tracks?: Map<string, TrackInfo>;
    /**
     * Music entries of the whole history with their kinds, loops and intent
     * (cards/history.ts), for the new cards (spec etap 3, batch 1). Without it
     * those fields stay absent, as in a dataset saved before them.
     */
    history?: { events: HistoryEvent[]; monthsWithData: Record<number, number>; searches?: HistorySearch[] };
    /** createdAt of the extraction, so a saved dataset can be matched with the stored extraction. */
    extractId?: string;
  }
): BuildResult {
  const targetYear = opts.year ?? detectYear(events);
  if (targetYear === null) {
    throw new TakeoutError("too-few-plays", `No year has at least ${MIN_YEAR_PLAYS} plays (${events.length} music events total)`);
  }
  const infoOf = (name: string) => opts.artistInfo?.get(name);
  const imageOf = (name: string) => infoOf(name)?.image ?? null;
  /** Scene and city: the shared memory first, then the offline dictionary. */
  const sceneOf = (name: string): Scene | null => {
    const i = infoOf(name);
    const m = i?.microgenres[0];
    if (i && (m || i.city)) return { id: m?.id ?? `city-${i.city}`, city: i.city ?? "", pl: m?.pl ?? "", en: m?.en ?? "" };
    return classifyScene(name);
  };
  const trackOf = (artist: string, title: string) => opts.tracks?.get(`${artist}\u0000${title}`);

  // ---- per-track duration inferred from typical gaps between YTM plays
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
  for (const [k, arr] of trackGaps) {
    if (arr.length >= 2) {
      const sorted = [...arr].sort((a, b) => a - b);
      inferredDur.set(k, Math.round(sorted[Math.floor(sorted.length / 2)]));
    }
  }
  const nearEndOf = (e: PlayEvent, knownDur: number | undefined) =>
    Boolean(e.gapSec !== null && knownDur && (e.gapSec >= knownDur * 0.85 || knownDur - e.gapSec <= 10));

  // ---- all-years summary (multi-year, prior plays, veterans)
  const yearSummary = new Map<number, { valid: number; skips: number; sec: number; artists: Set<string> }>();
  const priorArtists = new Map<string, number>();
  const artistYears = new Map<string, Set<number>>();
  const artistAllTime = new Map<string, number>();
  for (const e of events) {
    const knownDur = inferredDur.get(`${e.artist}|||${e.title}`);
    const isSkip = e.gapSec !== null && e.gapSec < 10 && !nearEndOf(e, knownDur);
    let ys = yearSummary.get(e.year);
    if (!ys) {
      ys = { valid: 0, skips: 0, sec: 0, artists: new Set() };
      yearSummary.set(e.year, ys);
    }
    if (isSkip) {
      ys.skips += 1;
      continue;
    }
    ys.valid += 1;
    if (e.artist) {
      ys.artists.add(e.artist);
      inc(artistAllTime, e.artist);
      const yset = artistYears.get(e.artist) || new Set<number>();
      yset.add(e.year);
      artistYears.set(e.artist, yset);
      if (e.year < targetYear) inc(priorArtists, e.artist);
    }
    ys.sec += e.source === "yt_music" && e.gapSec !== null ? Math.min(1800, e.gapSec) : knownDur || DEFAULT_TRACK_SEC;
  }

  // ---- target year: skips, loops, valid plays
  const evYear = events.filter((e) => e.year === targetYear);
  const validEvents: ValidEvent[] = [];
  const rawStartsByArtist = new Map<string, number>();
  const skipsByArtist = new Map<string, number>();
  const brutalTracks = new Map<string, { title: string; artist: string; skips: number }>();
  const detectedLoops: NonNullable<WrappedDataset["obsessions"]["detected_loops"]> = [];
  let fastSkips = 0;
  let totalSkips = 0;
  let brutal5s = 0;

  for (const e of evYear) {
    if (e.artist) inc(rawStartsByArtist, e.artist);
    const k = `${e.artist}|||${e.title}`;
    const knownDur = inferredDur.get(k);
    const nearEnd = nearEndOf(e, knownDur);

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
      if (e.artist) inc(skipsByArtist, e.artist);
      continue;
    }
    if (e.gapSec !== null && e.gapSec < 30 && !nearEnd) {
      totalSkips += 1;
      if (e.artist) inc(skipsByArtist, e.artist);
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

    const dur = knownDur || DEFAULT_TRACK_SEC;
    const listenedSec = e.source === "yt_music" ? (e.gapSec !== null ? Math.min(1800, Math.max(30, e.gapSec)) : dur) : dur;
    validEvents.push({ ...e, listenedSec });
  }

  const totalValid = validEvents.length;
  if (totalValid < MIN_YEAR_PLAYS) {
    throw new TakeoutError("too-few-plays", `Only ${totalValid} valid plays in ${targetYear}`);
  }
  const totalSec = validEvents.reduce((s, e) => s + e.listenedSec, 0);
  const listenedMinutes = Math.round(totalSec / 60);
  const listenedHours = Math.round((totalSec / 3600) * 10) / 10;

  // ---- aggregates
  const artistCnt = new Map<string, number>();
  const artistSec = new Map<string, number>();
  const artistDays = new Map<string, Set<string>>();
  const trackCnt = new Map<string, TrackAgg>();
  const byHour = new Map<number, number>();
  const byWday = new Array(7).fill(0) as number[];
  const byDay = new Map<string, ValidEvent[]>();
  const byMonth = new Map<string, ValidEvent[]>();
  const daySec = new Map<string, number>();
  const dayArtistCnt = new Map<string, number>();
  const dayArtistTrack = new Map<string, Map<string, number>>();
  const nightLeaders = new Map<string, number>();
  const morningLeaders = new Map<string, number>();
  const afternoonLeaders = new Map<string, number>();
  const amTracks = new Map<string, { title: string; artist: string; plays: number }>();
  const amNights = new Map<string, number>();
  let nightTotal = 0;
  let morningTotal = 0;
  let afternoonTotal = 0;
  let nocturnalTotal = 0;
  let amTotal = 0;

  const cityPlays = new Map<string, number>();
  const cityArtists = new Map<string, Map<string, number>>();
  const sceneCounts = new Map<string, { pl: string; en: string; plays: number; artists: Map<string, number>; tracks: Set<string> }>();
  let playsWithArtist = 0;
  let mappedPlays = 0;

  for (const e of validEvents) {
    inc(byHour, e.hour);
    byWday[e.weekday] += 1;
    (byDay.get(e.day) || byDay.set(e.day, []).get(e.day)!).push(e);
    inc(daySec, e.day, e.listenedSec);
    (byMonth.get(e.month) || byMonth.set(e.month, []).get(e.month)!).push(e);

    if (e.artist) {
      playsWithArtist += 1;
      inc(artistCnt, e.artist);
      inc(artistSec, e.artist, e.listenedSec);
      const ds = artistDays.get(e.artist) || new Set<string>();
      ds.add(e.day);
      artistDays.set(e.artist, ds);
      const daKey = `${e.day}|||${e.artist}`;
      inc(dayArtistCnt, daKey);
      if (e.title) {
        const tm = dayArtistTrack.get(daKey) || new Map<string, number>();
        inc(tm, e.title);
        dayArtistTrack.set(daKey, tm);
      }

      const sc = sceneOf(e.artist);
      if (sc && sc.city && CITY_META[sc.city]) {
        mappedPlays += 1;
        inc(cityPlays, sc.city);
        const cm = cityArtists.get(sc.city) || new Map<string, number>();
        inc(cm, e.artist);
        cityArtists.set(sc.city, cm);
      }
      if (sc && sc.en) {
        const sr = sceneCounts.get(sc.id) || { pl: sc.pl, en: sc.en, plays: 0, artists: new Map(), tracks: new Set() };
        sr.plays += 1;
        inc(sr.artists, e.artist);
        sr.tracks.add(e.title);
        sceneCounts.set(sc.id, sr);
      }
    }

    if (e.artist && e.title) {
      const tk = `${e.title}|||${e.artist}`;
      const cur = trackCnt.get(tk) || { title: e.title, artist: e.artist, plays: 0, sec: 0, days: new Set<string>() };
      cur.plays += 1;
      cur.sec += e.listenedSec;
      cur.days.add(e.day);
      trackCnt.set(tk, cur);
    }

    if (e.hour < 5) {
      amTotal += 1;
      inc(amNights, e.day);
      if (e.artist && e.title) {
        const ak = `${e.title}|||${e.artist}`;
        const cur = amTracks.get(ak) || { title: e.title, artist: e.artist, plays: 0 };
        cur.plays += 1;
        amTracks.set(ak, cur);
      }
    }
    if (e.hour >= 19 || e.hour < 5) nocturnalTotal += 1;
    if (e.hour >= 23 || e.hour < 5) {
      nightTotal += 1;
      if (e.artist) inc(nightLeaders, e.artist);
    } else if (e.hour >= 6 && e.hour < 12) {
      morningTotal += 1;
      if (e.artist) inc(morningLeaders, e.artist);
    } else {
      afternoonTotal += 1;
      if (e.artist) inc(afternoonLeaders, e.artist);
    }
  }

  const sortedArtists = sortedEntries(artistCnt);
  const sortedTracks = [...trackCnt.values()].sort((a, b) => b.plays - a.plays);

  const fmtArtist = (name: string, rank?: number): ArtistRecord => {
    const plays = artistCnt.get(name) || 0;
    const sec = artistSec.get(name) || 0;
    const rawS = rawStartsByArtist.get(name) || plays;
    const sk = skipsByArtist.get(name) || 0;
    const sc = sceneOf(name);
    const info = infoOf(name);
    return {
      ...(rank ? { rank } : {}),
      name,
      plays,
      minutes: Math.round(sec / 60),
      hours: Math.round((sec / 3600) * 10) / 10,
      active_days: (artistDays.get(name) || new Set()).size,
      skip_rate_pct: Math.round((1000 * sk) / Math.max(1, rawS)) / 10,
      microgenres: info && info.microgenres.length > 0 ? info.microgenres.map((m) => m.en) : sc?.en ? [sc.en] : [],
      primary_genre_pl: sc?.pl ?? "",
      primary_genre_en: sc?.en ?? "",
      image: imageOf(name),
      alltime_plays: artistAllTime.get(name) || plays,
      years_active: [...(artistYears.get(name) || [targetYear])].sort((a, b) => a - b),
    };
  };

  const fmtTrack = (tr: TrackAgg, rank?: number): TrackRecord => {
    const sc = sceneOf(tr.artist);
    const ti = trackOf(tr.artist, tr.title);
    return {
      ...(rank ? { rank } : {}),
      title: tr.title,
      artist: tr.artist,
      plays: tr.plays,
      distinct_days: tr.days.size,
      minutes: Math.round(tr.sec / 60),
      year: ti?.year ?? null,
      cover: ti?.cover ?? null,
      preview_url: null,
      primary_genre_pl: sc?.pl ?? "",
      primary_genre_en: sc?.en ?? "",
    };
  };

  const topArtistsOut = sortedArtists.slice(0, 50).map(([a], i) => {
    const rec = fmtArtist(a, i + 1);
    rec.top_track_title = sortedTracks.find((t) => t.artist === a)?.title ?? null;
    return rec;
  });
  const topTracksOut = sortedTracks.slice(0, 50).map((t, i) => fmtTrack(t, i + 1));

  // ---- streaks
  const activeDates = [...byDay.keys()].sort();
  let maxStreak = activeDates.length ? 1 : 0;
  let curStreak = maxStreak;
  let sStart = activeDates[0] || "";
  let sEnd = activeDates[0] || "";
  let curStart = activeDates[0] || "";
  for (let i = 1; i < activeDates.length; i++) {
    if (dayOfYear(activeDates[i]) - dayOfYear(activeDates[i - 1]) === 1) curStreak += 1;
    else {
      curStreak = 1;
      curStart = activeDates[i];
    }
    if (curStreak > maxStreak) {
      maxStreak = curStreak;
      sStart = curStart;
      sEnd = activeDates[i];
    }
  }

  // ---- continuous sessions (gaps <= 15 min)
  const sessions: NonNullable<WrappedDataset["obsessions"]["longest_sessions"]> = [];
  if (validEvents.length > 0) {
    let batch = [validEvents[0]];
    const flush = () => {
      const a = batch[0];
      const b = batch[batch.length - 1];
      const ac = new Map<string, number>();
      for (const item of batch) if (item.artist) inc(ac, item.artist);
      sessions.push({
        date: a.day,
        end_date: b.day,
        start_time: a.timestamp.slice(11, 16),
        end_time: b.timestamp.slice(11, 16),
        hours: Math.round(((b.tsMs - a.tsMs) / 3600000) * 10) / 10,
        tracks: batch.length,
        top_artists: sortedEntries(ac).slice(0, 3),
      });
    };
    for (let i = 1; i < validEvents.length; i++) {
      if ((validEvents[i].tsMs - validEvents[i - 1].tsMs) / 1000 <= 900) batch.push(validEvents[i]);
      else {
        flush();
        batch = [validEvents[i]];
      }
    }
    flush();
    sessions.sort((a, b) => b.tracks - a.tracks);
  }

  // ---- single-day artist marathons
  const topPerArtistDay = new Map<string, { date: string; plays: number }>();
  for (const [k, cnt] of dayArtistCnt) {
    const [d, a] = k.split("|||");
    const prev = topPerArtistDay.get(a);
    if (!prev || cnt > prev.plays) topPerArtistDay.set(a, { date: d, plays: cnt });
  }
  const artistMarathons = [...topPerArtistDay.entries()]
    .sort((a, b) => b[1].plays - a[1].plays)
    .slice(0, 4)
    .map(([artist, info]) => ({ date: info.date, artist, plays: info.plays, image: imageOf(artist) }));

  const peakDayEntry = [...byDay.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const peakDay = peakDayEntry[0];
  const peakDayArtists = new Map<string, number>();
  for (const e of peakDayEntry[1]) if (e.artist) inc(peakDayArtists, e.artist);

  // biggest binge: the top single-day artist marathon, with the track of that artist played most that day
  const binge = artistMarathons[0];
  const bingeTrack = binge ? topEntry(dayArtistTrack.get(`${binge.date}|||${binge.artist}`) || new Map()) : undefined;
  const bingeCover = null;

  // ---- loops: detected repeat plays vs. literal back-to-back repeats
  detectedLoops.sort((a, b) => b.estimated_plays - a.estimated_plays || b.gap_sec - a.gap_sec);
  const seenLoop = new Set<string>();
  const detectedLoopsTop: typeof detectedLoops = [];
  for (const lp of detectedLoops) {
    const key = `${lp.artist}|||${lp.title}`;
    if (seenLoop.has(key)) continue;
    seenLoop.add(key);
    detectedLoopsTop.push(lp);
    if (detectedLoopsTop.length >= 10) break;
  }
  let bestRun = { title: "", artist: "", n: 0, date: "" };
  {
    let run = 0;
    for (let i = 0; i < validEvents.length; i++) {
      const e = validEvents[i];
      const p = validEvents[i - 1];
      run = p && p.title === e.title && p.artist === e.artist && (e.tsMs - p.tsMs) / 1000 <= 900 ? run + 1 : 1;
      if (run > bestRun.n) bestRun = { title: e.title, artist: e.artist, n: run, date: e.day };
    }
  }
  const loopTop = detectedLoopsTop[0];
  const longestLoop =
    loopTop && loopTop.estimated_plays > bestRun.n
      ? { title: loopTop.title, artist: loopTop.artist, consecutive_plays: loopTop.estimated_plays, date: loopTop.date, cover: null }
      : { title: bestRun.title, artist: bestRun.artist, consecutive_plays: bestRun.n, date: bestRun.date || peakDay, cover: null };

  // ---- multi-year
  const multiYear = [...yearSummary.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([y, ys]) => y <= targetYear && (ys.valid >= MIN_YEAR_PLAYS || ys.sec >= 18000))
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

  // ---- flags
  const qualified = sortedArtists.filter(([a]) => (rawStartsByArtist.get(a) || 0) >= 15);
  const mostSkipped = qualified
    .map(([a]) => {
      const rs = rawStartsByArtist.get(a) || 1;
      const sk = skipsByArtist.get(a) || 0;
      return { name: a, raw_starts: rs, skips: sk, skip_rate_pct: Math.round((1000 * sk) / rs) / 10, image: imageOf(a) };
    })
    .filter((x) => x.skips > 0)
    .sort((a, b) => b.skip_rate_pct - a.skip_rate_pct)[0];
  const noSkipTop = qualified
    .map(([a, validP]) => {
      const rs = rawStartsByArtist.get(a) || validP;
      const sk = skipsByArtist.get(a) || 0;
      return { name: a, raw_starts: rs, valid_plays: validP, skips: sk, completion_pct: Math.round(1000 * (1 - sk / rs)) / 10, image: imageOf(a) };
    })
    .sort((a, b) => b.completion_pct - a.completion_pct || b.valid_plays - a.valid_plays)[0];

  const flags = buildFlags({
    mostSkipped,
    noSkipTop,
    onePlayArtists,
    ghostingPct,
    top10SharePct,
    uniqueArtists: sortedArtists.length,
    completionRatePct,
  });

  // ---- monthly (only months of the target year)
  const monthlyOut = Array.from({ length: 12 }, (_, idx) => {
    const monKey = `${targetYear}-${String(idx + 1).padStart(2, "0")}`;
    const items = byMonth.get(monKey) || [];
    const ac = new Map<string, number>();
    const tc = new Map<string, number>();
    for (const it of items) {
      if (it.artist) inc(ac, it.artist);
      if (it.title) inc(tc, it.title);
    }
    const topA = topEntry(ac)?.[0] || "";
    const sc = topA ? sceneOf(topA) : null;
    return {
      month: monKey,
      plays: items.length,
      minutes: Math.round(items.reduce((s, x) => s + x.listenedSec, 0) / 60),
      unique_artists: ac.size,
      top_artist: topA,
      top_track: topEntry(tc)?.[0] || "",
      top_genre_pl: sc?.pl ?? "",
      top_genre_en: sc?.en ?? "",
    };
  });

  // ---- sound cities (only artists the dictionary knows)
  const soundCities = sortedEntries(cityPlays).map(([cid, cnt]) => {
    const m = CITY_META[cid];
    return {
      id: cid,
      name_pl: m.pl,
      name_en: m.en,
      sub_pl: m.subPl,
      sub_en: m.subEn,
      plays: cnt,
      share_pct: Math.round((1000 * cnt) / Math.max(1, mappedPlays)) / 10,
      top_artists: sortedEntries(cityArtists.get(cid) || new Map<string, number>())
        .slice(0, 3)
        .map(([a]) => fmtArtist(a)),
      top_tags: [],
    };
  });
  const mappedPct = Math.round((1000 * mappedPlays) / Math.max(1, playsWithArtist)) / 10;

  const microgenres = [...sceneCounts.entries()]
    .sort((a, b) => b[1].plays - a[1].plays)
    .map(([id, sc]) => {
      const topA = sortedEntries(sc.artists).slice(0, 4).map(([name]) => ({ name, image: imageOf(name) }));
      return {
        id,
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

  // ---- three seasons
  const seasonRanks = seasonIntensities(SEASONS.map((sr) => validEvents.filter((e) => sr.m.includes(Number(e.month.slice(5, 7)))).length));
  const eras: EraRecord[] = SEASONS.map((sr, seasonIdx) => {
    const title = seasonTitle({ id: sr.id, months_pl: sr.mpl, months_en: sr.men }, seasonRanks[seasonIdx]);
    const ep = validEvents.filter((e) => sr.m.includes(Number(e.month.slice(5, 7))));
    const ac = new Map<string, number>();
    const tc = new Map<string, TrackAgg>();
    for (const e of ep) {
      if (e.artist) inc(ac, e.artist);
      if (e.artist && e.title) {
        const k = `${e.title}|||${e.artist}`;
        const cur = tc.get(k) || { title: e.title, artist: e.artist, plays: 0, sec: 0, days: new Set<string>() };
        cur.plays += 1;
        cur.sec += e.listenedSec;
        cur.days.add(e.day);
        tc.set(k, cur);
      }
    }
    const topA = topEntry(ac);
    const topT = [...tc.values()].sort((a, b) => b.plays - a.plays)[0];
    // Breakout: an artist (not the season's #1) whose year is concentrated in this season.
    let breakout: { name: string; season: number; share: number } | null = null;
    for (const [name, season] of ac) {
      if (name === topA?.[0] || season < 5) continue;
      const share = season / Math.max(1, artistCnt.get(name) || 0);
      if (share < 0.6) continue;
      if (!breakout || season * share > breakout.season * breakout.share) breakout = { name, season, share };
    }
    const sc = topA ? sceneOf(topA[0]) : null;
    return {
      id: sr.id,
      months_pl: sr.mpl,
      months_en: sr.men,
      title_pl: title.pl,
      title_en: title.en,
      plays: ep.length,
      minutes: Math.round(ep.reduce((s, x) => s + x.listenedSec, 0) / 60),
      top_genres_pl: sc ? [sc.pl] : [],
      top_genres_en: sc ? [sc.en] : [],
      top_artist: topA ? fmtArtist(topA[0]) : null,
      top_artist_season_plays: topA ? topA[1] : 0,
      breakout_artist: breakout ? fmtArtist(breakout.name) : null,
      ...(breakout ? { breakout_season_plays: breakout.season, breakout_year_share_pct: Math.round(breakout.share * 100) } : {}),
      top_track: topT ? fmtTrack(topT) : null,
    };
  });

  // ---- chronobiology
  let peakHour = 0;
  let peakHourPlays = 0;
  const byHourObj: Record<string, number> = {};
  for (let h = 0; h < 24; h++) {
    const c = byHour.get(h) || 0;
    byHourObj[String(h).padStart(2, "0")] = c;
    if (c > peakHourPlays) {
      peakHourPlays = c;
      peakHour = h;
    }
  }
  const busiestWdayIdx = byWday.indexOf(Math.max(...byWday));

  const slot = (name: "morning" | "afternoon" | "late_night", plays: number, share: number, leaders: Map<string, number>) => {
    const sorted = sortedEntries(leaders);
    return {
      slot: name,
      plays,
      share_pct: share,
      top_artist: sorted.length ? fmtArtist(sorted[0][0]) : null,
      top_track: null,
      top_genre_pl: "",
      top_genre_en: "",
      top_artists_list: sorted.slice(0, 3),
    };
  };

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

  // ---- quiz: top 3 in a deterministic, data-seeded order
  const quiz =
    topArtistsOut.length >= 3
      ? shuffleSeeded(
          topArtistsOut.slice(0, 3).map((a, i) => ({ name: a.name, image: a.image, plays: a.plays, is_winner: i === 0 })),
          `${targetYear}|${topArtistsOut.slice(0, 3).map((a) => a.name).join("|")}`
        )
      : [];

  // ---- active-day share: days elapsed in the year so far if the data ends inside it
  const lastEventDay = events[events.length - 1]?.day ?? `${targetYear}-12-31`;
  const daysElapsed = lastEventDay.startsWith(`${targetYear}-`) ? dayOfYear(lastEventDay) : daysInYear(targetYear);

  const ytmValid = validEvents.filter((e) => e.source === "ytm");
  const ytMusicValid = validEvents.filter((e) => e.source === "yt_music");
  const amNight = topEntry(amNights);
  const yearMonths = new Set(evYear.map((e) => e.month));

  const dataset: WrappedDataset = {
    meta: {
      source: opts.includeRegularYt ? "YouTube + YouTube Music (Takeout)" : "YouTube Music (Takeout)",
      year: targetYear,
      generated_at: new Date().toISOString().slice(0, 19),
      ...(opts.extractId ? { extract_id: opts.extractId } : {}),
      date_range: [validEvents[0].timestamp, validEvents[validEvents.length - 1].timestamp],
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
      exact_duration_coverage_pct:
        Math.round((1000 * validEvents.filter((e) => inferredDur.has(`${e.artist}|||${e.title}`)).length) / Math.max(1, totalValid)) / 10,
      unique_tracks: trackCnt.size,
      unique_artists: sortedArtists.length,
      tagged_plays_pct: Math.round((1000 * mappedPlays) / Math.max(1, totalValid)) / 10,
      total_microgenres: microgenres.length,
      multi_artist_scenes_count: microgenres.filter((m) => (m.artist_count || 0) > 1).length,
      active_days: byDay.size,
      longest_streak_days: maxStreak,
      streak_range: sStart && sEnd ? [sStart, sEnd] : [],
      top10_artists_share_pct: top10SharePct,
      one_play_artists: onePlayArtists,
      // release years are unknown without enrichment
      median_release_year: 0,
      yoy_hours_growth_pct: yoyGrowthPct,
      avg_hours_per_active_day: avgHoursPerDay,
      active_days_pct_ytd: Math.min(100, Math.round((100 * byDay.size) / Math.max(1, daysElapsed))),
      fresh_2025_2026_pct: 0,
      dated_tracks_count: 0,
      completion_rate_pct: completionRatePct,
    },
    competitive: {
      league_pl: "",
      league_en: "",
      listening_age: LISTENING_AGE_UNKNOWN,
      listening_age_basis_pl: "Brakuje danych o latach wydań",
      listening_age_basis_en: "No release-year data",
      chaos_score: Math.max(0, Math.min(100, Math.round((sortedArtists.length / Math.max(1, totalValid)) * 290))),
      aux_score: Math.round(completionRatePct),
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
    am_confessions: {
      total_plays: amTotal,
      peak_night_date: amNight?.[0] ?? "",
      peak_night_plays: amNight?.[1] ?? 0,
      top_tracks: [...amTracks.values()].sort((a, b) => b.plays - a.plays).slice(0, 3),
    },
    flags,
    quiz_top_artist: quiz,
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
      busiest_weekday: { day_pl: DAYS_PL[busiestWdayIdx], day_en: DAYS_EN[busiestWdayIdx], plays: byWday[busiestWdayIdx] },
      night_leaders: sortedEntries(nightLeaders).slice(0, 5),
      city_mapped_pct: mappedPct,
      morning: slot("morning", morningTotal, morningSharePct, morningLeaders),
      afternoon: slot("afternoon", afternoonTotal, Math.round((1000 * afternoonTotal) / Math.max(1, totalValid)) / 10, afternoonLeaders),
      late_night: slot("late_night", nightTotal, lateNightSharePct, nightLeaders),
    },
    eras,
    top_artists: topArtistsOut,
    top_tracks: topTracksOut,
    obsessions: {
      longest_loop: longestLoop,
      biggest_day_binge: {
        date: binge?.date ?? peakDay,
        title: bingeTrack?.[0] ?? "",
        artist: binge?.artist ?? "",
        plays: binge?.plays ?? 0,
        cover: bingeCover,
      },
      artist_marathons: artistMarathons,
      peak_day: {
        date: peakDay,
        plays: peakDayEntry[1].length,
        minutes: Math.round((daySec.get(peakDay) || 0) / 60),
        hours: Math.round(((daySec.get(peakDay) || 0) / 3600) * 10) / 10,
        top_artists: sortedEntries(peakDayArtists).slice(0, 3),
      },
      longest_sessions: sessions.slice(0, 3),
      detected_loops: detectedLoopsTop,
      detected_loop_sessions: detectedLoops.length,
      detected_loop_extra_plays: detectedLoops.reduce((s, l) => s + (l.estimated_plays - 1), 0),
      most_consistent: [...topArtistsOut].sort((a, b) => b.active_days - a.active_days).slice(0, 6),
    },
    skip_insights: {
      most_skipped: mostSkipped ? [mostSkipped] : [],
      no_skip_icons: noSkipTop ? [noSkipTop] : [],
      brutal_victims: [...brutalTracks.values()].sort((a, b) => b.skips - a.skips).slice(0, 3),
    },
    breakthrough_artists: breakthroughs,
    veteran_artists: veterans,
    monthly: monthlyOut,
    slide_audio: {},
  };

  if (opts.tracks) applyReleaseYears(dataset);

  if (opts.history) {
    const h = computeHistoryCards(opts.history.events, targetYear, opts.history.monthsWithData, opts.history.searches);
    const withImage = <T extends { name: string; image: string | null }>(a: T): T => ({ ...a, image: imageOf(a.name) });
    dataset.most_loyal = { ...h.most_loyal, artists: h.most_loyal.artists.map(withImage) };
    dataset.loop_of_year = h.loop_of_year && { ...h.loop_of_year, cover: trackOf(h.loop_of_year.artist, h.loop_of_year.title)?.cover ?? null };
    dataset.comebacks = h.comebacks.map(withImage);
    dataset.rise = { ...h.rise, artists: h.rise.artists.map(withImage) };
    dataset.drop = { ...h.drop, artists: h.drop.artists.map(withImage) };
    const coverOf = (artist: string, title: string) => trackOf(artist, title)?.cover ?? null;
    // rank and plays as cards 06/07 show them; an artist outside that ranking gets no rank (the two counts can differ)
    const ranked = h.first_track ? dataset.top_artists.findIndex((a) => a.name === h.first_track!.artist) : -1;
    dataset.first_track = h.first_track && {
      ...h.first_track,
      cover: coverOf(h.first_track.artist, h.first_track.title),
      artist_rank: ranked >= 0 ? ranked + 1 : null,
      artist_plays: ranked >= 0 ? dataset.top_artists[ranked].plays : h.first_track.artist_plays,
    };
    dataset.top_guest = {
      ...h.top_guest,
      guests: h.top_guest.guests.map((g) => ({ ...withImage(g), hosts: g.hosts.map(withImage), top_tracks: g.top_tracks.map((t) => ({ ...t, image: imageOf(t.artist) })) })),
    };
    const y = h.year_long_track;
    dataset.year_long_track = y && { ...y, cover: coverOf(y.artist, y.title), runners: y.runners.map((s) => ({ ...s, cover: coverOf(s.artist, s.title) })) };
    dataset.long_forms = h.long_forms;
    dataset.searched = { ...h.searched, artists: h.searched.artists.map(withImage) };
  }

  return {
    dataset,
    coverage: { firstDate: evYear[0].day, lastDate: evYear[evYear.length - 1].day, monthsInYear: yearMonths.size },
    ytmPlays: ytmValid.length,
    regularYtPlays: ytMusicValid.length,
  };
}

/**
 * Listening age, release-year shares and the oldest throwback from the
 * release years of the top 10 tracks (moved from the old browser-side enrichment).
 * Needs at least 3 dated tracks.
 */
function applyReleaseYears(ds: WrappedDataset): void {
  const dated = ds.top_tracks.slice(0, 10).filter((t): t is typeof t & { year: number } => !!t.year && t.year >= 1950 && t.year <= ds.meta.year);
  if (dated.length < 3) return;
  const totalW = dated.reduce((s, x) => s + x.plays, 0) || 1;
  const meanYear = dated.reduce((s, x) => s + x.year * x.plays, 0) / totalW;
  const baseYear = ds.meta.year;
  const age = Math.max(18, Math.min(68, Math.round(20 + Math.max(0, (baseYear - meanYear) * 1.5))));
  const freshPct = Math.round((100 * dated.filter((x) => x.year >= baseYear - 1).reduce((s, x) => s + x.plays, 0)) / totalW);
  ds.competitive.listening_age = age;
  ds.competitive.mean_release_year = Math.round(meanYear);
  ds.competitive.listening_age_basis_pl = `Śr. rok wydania Twoich hitów: ${Math.round(meanYear)} · ${freshPct}% premier ${baseYear - 1}-${String(baseYear).slice(-2)}`;
  ds.competitive.listening_age_basis_en = `Avg release year: ${Math.round(meanYear)} · ${freshPct}% ${baseYear - 1}-${String(baseYear).slice(-2)} drops`;
  ds.overview.fresh_2025_2026_pct = freshPct;
  ds.overview.dated_tracks_count = dated.length;
  let acc = 0;
  for (const x of [...dated].sort((a, b) => a.year - b.year)) {
    acc += x.plays;
    if (acc >= totalW / 2) {
      ds.overview.median_release_year = x.year;
      break;
    }
  }
  const throwback = ds.top_tracks.find((t) => t.year && t.year <= baseYear - 14);
  if (throwback && !ds.competitive.oldest_throwback) ds.competitive.oldest_throwback = throwback;
}
