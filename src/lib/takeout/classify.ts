/**
 * Turn raw history blocks into music play events: everything from YouTube
 * Music, plus (optionally) regular YouTube watches that are clearly music.
 */
import { detectSlashOrder, parseTakeoutDate } from "./dates";
import type { RawBlock } from "./history";
import { LABEL_CHANNEL_RE } from "./scenes";

export interface PlayEvent {
  timestamp: string; // wall clock "YYYY-MM-DDTHH:MM:SS"
  tsMs: number;
  year: number;
  month: string; // YYYY-MM
  day: string; // YYYY-MM-DD
  hour: number;
  weekday: number; // 0 = Mon .. 6 = Sun
  title: string;
  artist: string;
  videoId: string | null;
  source: "ytm" | "yt_music";
  /** Seconds until the next music event (null if > 6 h or last). */
  gapSec: number | null;
}

export interface ClassifyResult {
  events: PlayEvent[];
  /** Video entries whose timestamp we could not read. */
  unparsedDates: number;
  /** Video entries (ads excluded) considered at all. */
  videoEntries: number;
}

const NON_MUSIC_RE =
  /\b(podcast|wywiad|rozmowa|live stream|stream|react|reaction|review|recenzja|gameplay|walkthrough|trailer|zwiastun|highlights|skrót|tutorial|poradnik|kurs|unboxing|vlog|q&a|faq|news|wiadomości|komentarz|debata|stand-?up|konferencja|wykład|audiobook|asmr|shorts|short)\b/i;

const MUSIC_TITLE_RE =
  /\b(official\s+(music\s+)?video|official\s+audio|music\s+video|teledysk|lyric\s+video|lyrics|visualizer|sped\s+up|slowed|reverb|nightcore|remix|edit|bootleg|live\s+set|dj\s+set|boiler\s+room|mixtape|feat\.?|ft\.?|prod\.?)\b/i;

export function cleanArtist(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s+VEVO$/i, "")
    .replace(/\s+Official$/i, "")
    .trim();
}

export function extractVideoId(url: string): string | null {
  const m = url.match(/[?&]v=([A-Za-z0-9_-]{6,20})/);
  return m ? m[1] : null;
}

/** Is this regular-YouTube watch music? Exported for tests. */
export function isMusicOnRegularYt(
  b: Pick<RawBlock, "title" | "artistRaw" | "url">,
  ctx: { ytmVideoIds: Set<string>; ytmArtists: Set<string> }
): boolean {
  if (b.url.includes("/shorts/")) return false;
  const artist = cleanArtist(b.artistRaw);
  if (NON_MUSIC_RE.test(b.title) || NON_MUSIC_RE.test(artist)) return false;
  const vid = extractVideoId(b.url);
  const isTopic = /-\s*Topic$/i.test(b.artistRaw);
  const isKnownYtmVid = Boolean(vid && ctx.ytmVideoIds.has(vid));
  const isMusicTitle = MUSIC_TITLE_RE.test(b.title);
  const isKnownArtist = Boolean(artist && ctx.ytmArtists.has(artist.toLowerCase()));
  const isLabel = LABEL_CHANNEL_RE.test(b.artistRaw);
  return isTopic || isKnownYtmVid || (isKnownArtist && (artist.length >= 3 || isMusicTitle)) || (isLabel && isMusicTitle);
}

export function classifyEvents(blocks: RawBlock[], includeRegularYt = true): ClassifyResult {
  const ytmVideoIds = new Set<string>();
  const ytmArtists = new Set<string>();
  for (const b of blocks) {
    if (b.sourceApp !== "YouTube Music" || b.isAd) continue;
    const vid = extractVideoId(b.url);
    if (vid) ytmVideoIds.add(vid);
    const artist = cleanArtist(b.artistRaw);
    if (artist) ytmArtists.add(artist.toLowerCase());
  }

  const slashOrder = detectSlashOrder(blocks.slice(0, 5000).map((b) => b.timeRaw));
  const ctx = { ytmVideoIds, ytmArtists };
  const events: PlayEvent[] = [];
  let unparsedDates = 0;
  let videoEntries = 0;

  for (const b of blocks) {
    if (b.isAd) continue;
    const vid = extractVideoId(b.url);
    if (!vid) continue; // searches, removed videos, channel visits
    videoEntries += 1;
    const dt = parseTakeoutDate(b.timeRaw, slashOrder);
    if (!dt) {
      unparsedDates += 1;
      continue;
    }
    let source: PlayEvent["source"] | null = null;
    if (b.sourceApp === "YouTube Music") source = "ytm";
    else if (includeRegularYt && isMusicOnRegularYt(b, ctx)) source = "yt_music";
    if (!source || !b.title || /^https?:\/\//.test(b.title)) continue;

    events.push({
      timestamp: dt.iso,
      tsMs: dt.tsMs,
      year: dt.year,
      month: dt.iso.slice(0, 7),
      day: dt.iso.slice(0, 10),
      hour: dt.hour,
      weekday: dt.weekday,
      title: b.title,
      artist: cleanArtist(b.artistRaw),
      videoId: vid,
      source,
      gapSec: null,
    });
  }

  events.sort((a, b) => a.tsMs - b.tsMs);
  for (let i = 0; i < events.length - 1; i++) {
    const diff = (events[i + 1].tsMs - events[i].tsMs) / 1000;
    if (diff >= 0 && diff <= 21600) events[i].gapSec = diff;
  }
  return { events, unparsedDates, videoEntries };
}
