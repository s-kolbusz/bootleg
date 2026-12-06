/**
 * Recording, song and version (spec S8). A recording is artist + cleaned title
 * + version marker; a song is the recording without the version. Two videos
 * with the same recording key split only when both durations are known,
 * differ by more than 8 s, and neither is a music video.
 */
import { fold } from "./artist";
import { DROP_PREFIXES, DROP_SUFFIXES, GUEST_MARKERS, TITLE_NOISE, VERSION_WORDS } from "./lexicon";

const norm = (s: string) => fold(s).replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const VERSION_RE = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${VERSION_WORDS.map((w) => esc(norm(w))).join("|")})(?=$|[^\\p{L}\\p{N}])`, "u");
const GUEST_START_RE = new RegExp(`^(?:${GUEST_MARKERS.map(esc).join("|")})(?:\\s|$)`, "i");
const NOISE_RE = new RegExp(TITLE_NOISE.map(esc).join("|"), "gi");
const dropSet = new Set(DROP_SUFFIXES.map(norm));
const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const BRACKET_RE = /\s*[([]([^()[\]]*)[)\]]/g;

function isDropped(c: string): boolean {
  return dropSet.has(c) || DROP_PREFIXES.some((p) => c.startsWith(norm(p))) || /^prod\.?\s/.test(c);
}

export function cleanTitle(title: string): { clean: string; version: string | null } {
  const versions: string[] = [];
  let s = title.replace(EMOJI_RE, " ");
  s = s.replace(BRACKET_RE, (_m, content: string) => {
    const c = norm(content.replace(/["“”]/g, ""));
    if (!c || GUEST_START_RE.test(c) || isDropped(c)) return "";
    if (VERSION_RE.test(c)) versions.push(c);
    return "";
  });
  s = s
    .replace(NOISE_RE, " ")
    .replace(/\s+prod\.?\s.*$/i, "")
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s.*$/i, "");
  const dash = s.match(/\s+[-–—]\s+([^-–—]+)$/);
  if (dash) {
    const c = norm(dash[1]);
    if (isDropped(c)) s = s.slice(0, dash.index);
    else if (VERSION_RE.test(c)) {
      versions.push(c);
      s = s.slice(0, dash.index);
    }
  }
  const rmx = s.match(/\s+(remix|rmx)\s*$/i);
  if (rmx) {
    versions.push(rmx[1].toLowerCase());
    s = s.slice(0, rmx.index);
  }
  const clean = s.replace(/\s+/g, " ").replace(/[\s\-–—|:]+$/, "").trim();
  return { clean: clean || title.trim(), version: versions.length ? versions.join(" ") : null };
}

const part = (s: string) => norm(s).replace(/\|/g, " ");

export function recordingKey(artistKey: string, cleanTitle: string, version: string | null): string {
  return `${part(artistKey)}|${part(cleanTitle)}|${version ? part(version) : ""}`;
}

export function songKey(recordingKey: string): string {
  return recordingKey.replace(/#\d+$/, "").split("|").slice(0, 2).join("|");
}

export interface RecordingDraft {
  key: string;
  /** Key before splitting (no "#n"). */
  baseKey: string;
  songKey: string;
  title: string;
  artistKey: string;
  version: string | null;
  videoIds: string[];
  /** Per video in videoIds: an artist-channel music video. */
  isVideoClip: boolean[];
  guests: string[];
}

export interface RecordingItem {
  videoId: string;
  artistKey: string;
  title: string;
  channelIsArtist: boolean;
  guests: string[];
}

const CLIP_RE = /official\s+(?:music\s+)?video/i;
const SPLIT_GAP_SEC = 8;

/** Videos that share one recording key, before splitting. */
export interface RecordingGroup {
  base: string;
  artistKey: string;
  title: string;
  version: string | null;
  /** In order of first appearance. */
  videos: string[];
  plays: Map<string, number>;
  clips: Set<string>;
  guests: string[];
}

/** Groups by recording key; `itemBase[i]` is the key of items[i]. */
export function buildGroups(items: RecordingItem[]): { groups: RecordingGroup[]; itemBase: string[] } {
  const groups = new Map<string, RecordingGroup>();
  const cleaned = new Map<string, { clean: string; version: string | null }>();
  const itemBase: string[] = [];
  for (const it of items) {
    let c = cleaned.get(it.title);
    if (!c) {
      c = cleanTitle(it.title);
      cleaned.set(it.title, c);
    }
    const { clean, version } = c;
    const base = recordingKey(it.artistKey, clean, version);
    itemBase.push(base);
    let g = groups.get(base);
    if (!g) {
      g = { base, artistKey: it.artistKey, title: clean, version, videos: [], plays: new Map(), clips: new Set(), guests: [] };
      groups.set(base, g);
    }
    if (!g.plays.has(it.videoId)) g.videos.push(it.videoId);
    g.plays.set(it.videoId, (g.plays.get(it.videoId) ?? 0) + 1);
    if (it.channelIsArtist && CLIP_RE.test(it.title)) g.clips.add(it.videoId);
    for (const x of it.guests) if (!g.guests.includes(x)) g.guests.push(x);
  }
  return { groups: [...groups.values()], itemBase };
}

/** Split groups whose known lengths differ by more than 8 s (music videos excluded); the most-played cluster keeps the plain key. */
export function splitGroups(groups: RecordingGroup[], durations: Map<string, number>): RecordingDraft[] {
  const out: RecordingDraft[] = [];
  for (const g of groups) {
    const draft = (key: string, videoIds: string[]): RecordingDraft => ({
      key,
      baseKey: g.base,
      songKey: songKey(g.base),
      title: g.title,
      artistKey: g.artistKey,
      version: g.version,
      videoIds,
      isVideoClip: videoIds.map((v) => g.clips.has(v)),
      guests: [...g.guests],
    });
    const known = g.videos.filter((v) => durations.has(v) && !g.clips.has(v)).sort((a, b) => durations.get(a)! - durations.get(b)!);
    const clusters: string[][] = [];
    for (const v of known) {
      const last = clusters[clusters.length - 1];
      if (last && durations.get(v)! - durations.get(last[last.length - 1])! <= SPLIT_GAP_SEC) last.push(v);
      else clusters.push([v]);
    }
    if (clusters.length <= 1) {
      out.push(draft(g.base, g.videos));
      continue;
    }
    const playsOf = (c: string[]) => c.reduce((s, v) => s + (g.plays.get(v) ?? 0), 0);
    const firstIdx = (c: string[]) => Math.min(...c.map((v) => g.videos.indexOf(v)));
    clusters.sort((a, b) => playsOf(b) - playsOf(a) || firstIdx(a) - firstIdx(b));
    const inCluster = new Set(clusters.slice(1).flat());
    out.push(draft(g.base, g.videos.filter((v) => !inCluster.has(v))));
    clusters.slice(1).forEach((c, i) => out.push(draft(`${g.base}#${i + 2}`, g.videos.filter((v) => c.includes(v)))));
  }
  return out;
}

/** One item per music entry with an artist; `durations` holds only known (YouTube/Deezer) lengths. */
export function groupRecordings(items: RecordingItem[], durations: Map<string, number>): RecordingDraft[] {
  return splitGroups(buildGroups(items).groups, durations);
}
