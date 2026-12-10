/**
 * Watch-history blocks → entries in UTC (spec S3, S4): ads and entries without
 * a video dropped and counted, several exports merged only on the exact key
 * (video ID, UTC second), deleted videos marked.
 */
import { detectSlashOrder, parseTakeoutDateParts, type WallParts } from "../takeout/dates";
import { TakeoutError } from "../takeout/errors";
import type { HistoryKind, RawBlock, RawSearch } from "../takeout/history";
import { resolveOffset, toUtcMs } from "./time";

export interface Entry {
  /** UTC ms, whole seconds. */
  t: number;
  videoId: string;
  source: "ytm" | "yt";
  title: string;
  channelName: string;
  channelId: string | null;
  deleted: boolean;
}

export interface SourceInfo {
  name: string;
  kind: HistoryKind;
  role: "watch";
  entries: number;
  from: string;
  to: string;
}

export interface EntriesResult {
  /** Sorted by t, every product, no ads. */
  entries: Entry[];
  skipped: { ads: number; noVideoId: number; badDate: number };
  merged: { files: number; exactDuplicates: number; nearPairs: number; titlesRestored: number };
  timezone: { label: string | null; offsetMin: number; deviceZone: string; assumed: boolean };
  sources: SourceInfo[];
  historyStart: number;
}

export interface WatchFile {
  label: string;
  kind: HistoryKind;
  blocks: RawBlock[];
}

/** More than this share of unreadable dates means we don't understand the format. */
const MAX_BAD_DATE_SHARE = 0.2;

const VIDEO_ID_RE = /(?:[?&]v=|\/shorts\/|youtu\.be\/)([A-Za-z0-9_-]{6,20})/;
const CHANNEL_ID_RE = /\/channel\/(UC[A-Za-z0-9_-]+)/;

export function videoIdOf(url: string): string | null {
  return url.match(VIDEO_ID_RE)?.[1] ?? null;
}

function isDeleted(title: string, channelName: string): boolean {
  return /^https?:/i.test(title) && !channelName;
}

const wallMs = (w: WallParts) => Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
const toSecond = (ms: number) => Math.floor(ms / 1000) * 1000;

interface Parsed {
  wall: WallParts;
  tzLabel: string | null;
  utcMs: number | null;
}

/**
 * Convert one file's timestamps to UTC: each timezone label is resolved once,
 * at the moment of the file's newest entry.
 */
function toUtcList(
  items: { timeRaw: string; timeIsUtc: boolean }[],
  deviceZone: string,
  labelStats: Map<string | null, { count: number; offsetMin: number; assumed: boolean }>
): (number | null)[] {
  const order = detectSlashOrder(items.slice(0, 500).map((b) => b.timeRaw));
  const parsed: (Parsed | null)[] = items.map((b) => parseTakeoutDateParts(b.timeRaw, order));
  let newest = -Infinity;
  for (const p of parsed) if (p) newest = Math.max(newest, p.utcMs ?? wallMs(p.wall));
  const offsets = new Map<string | null, { offsetMin: number; assumed: boolean }>();
  return parsed.map((p) => {
    if (!p) return null;
    if (p.utcMs !== null) {
      const s = labelStats.get(null) ?? { count: 0, offsetMin: 0, assumed: false };
      s.count += 1;
      labelStats.set(null, s);
      return toSecond(p.utcMs);
    }
    let off = offsets.get(p.tzLabel);
    if (!off) {
      off = resolveOffset(p.tzLabel, deviceZone, newest);
      offsets.set(p.tzLabel, off);
    }
    const s = labelStats.get(p.tzLabel) ?? { count: 0, ...off };
    // JSON (UTC) shares the null key with label-less HTML; keep the HTML's "assumed".
    s.assumed = s.assumed || off.assumed;
    s.count += 1;
    labelStats.set(p.tzLabel, s);
    return toSecond(toUtcMs(p.wall, off.offsetMin));
  });
}

export function buildEntries(watch: WatchFile[], deviceZone: string): EntriesResult {
  const skipped = { ads: 0, noVideoId: 0, badDate: 0 };
  const merged = { files: watch.length, exactDuplicates: 0, nearPairs: 0, titlesRestored: 0 };
  const labelStats = new Map<string | null, { count: number; offsetMin: number; assumed: boolean }>();
  const entries: Entry[] = [];
  const fileOf: number[] = [];
  const byKey = new Map<string, number>();
  const sources: SourceInfo[] = [];
  let candidates = 0;

  watch.forEach((f, fi) => {
    const kept: { b: RawBlock; videoId: string }[] = [];
    for (const b of f.blocks) {
      if (b.isAd) {
        skipped.ads += 1;
        continue;
      }
      const videoId = videoIdOf(b.url);
      if (!videoId) {
        skipped.noVideoId += 1;
        continue;
      }
      kept.push({ b, videoId });
    }
    candidates += kept.length;
    const times = toUtcList(kept.map((k) => k.b), deviceZone, labelStats);
    let from = Infinity;
    let to = -Infinity;
    let count = 0;
    kept.forEach(({ b, videoId }, i) => {
      const t = times[i];
      if (t === null) {
        skipped.badDate += 1;
        return;
      }
      count += 1;
      from = Math.min(from, t);
      to = Math.max(to, t);
      const channelName = b.artistRaw.trim();
      const e: Entry = {
        t,
        videoId,
        source: b.sourceApp === "YouTube Music" ? "ytm" : "yt",
        title: b.title,
        channelName,
        channelId: b.channelUrl.match(CHANNEL_ID_RE)?.[1] ?? null,
        deleted: isDeleted(b.title, channelName),
      };
      const key = `${videoId}|${t}`;
      const prev = byKey.get(key);
      if (prev !== undefined && fileOf[prev] !== fi) {
        merged.exactDuplicates += 1;
        const old = entries[prev];
        if (old.deleted && !e.deleted) {
          entries[prev] = { ...e, source: old.source };
          merged.titlesRestored += 1;
        }
        return;
      }
      if (prev === undefined) byKey.set(key, entries.length);
      entries.push(e);
      fileOf.push(fi);
    });
    sources.push({
      name: f.label,
      kind: f.kind,
      role: "watch",
      entries: count,
      from: count ? new Date(from).toISOString() : "",
      to: count ? new Date(to).toISOString() : "",
    });
  });

  if (candidates > 0 && skipped.badDate / candidates > MAX_BAD_DATE_SHARE) {
    const sample = watch.flatMap((f) => f.blocks).find((b) => videoIdOf(b.url))?.timeRaw ?? "";
    throw new TakeoutError("unsupported-format", `Could not read ${skipped.badDate}/${candidates} timestamps (e.g. "${sample}")`);
  }

  // sort by time, carrying the file index along
  const idx = entries.map((_, i) => i).sort((a, b) => entries[a].t - entries[b].t);
  const sorted = idx.map((i) => entries[i]);
  const sortedFile = idx.map((i) => fileOf[i]);

  // near pairs: the same video 1-120 s apart in different files
  const lastByVideo = new Map<string, number>();
  sorted.forEach((e, i) => {
    const j = lastByVideo.get(e.videoId);
    if (j !== undefined && sortedFile[j] !== sortedFile[i]) {
      const dt = (e.t - sorted[j].t) / 1000;
      if (dt >= 1 && dt <= 120) merged.nearPairs += 1;
    }
    lastByVideo.set(e.videoId, i);
  });

  let top: [string | null, { count: number; offsetMin: number; assumed: boolean }] = [null, { count: 0, offsetMin: 0, assumed: false }];
  let anyAssumed = false;
  for (const entry of labelStats) {
    if (entry[1].count > top[1].count) top = entry;
    if (entry[1].assumed) anyAssumed = true;
  }

  return {
    entries: sorted,
    skipped,
    merged,
    timezone: { label: top[0], offsetMin: top[1].offsetMin, deviceZone, assumed: anyAssumed },
    sources,
    historyStart: sorted.length ? sorted[0].t : 0,
  };
}

/**
 * Search times in UTC, converted the same way as the history. Unreadable dates
 * are dropped; the same query at the same UTC second (two exports) counts once.
 */
export function searchTimes(searches: RawSearch[], deviceZone: string): { query: string; t: number }[] {
  const times = toUtcList(searches, deviceZone, new Map());
  const out: { query: string; t: number }[] = [];
  const seen = new Set<string>();
  searches.forEach((s, i) => {
    const t = times[i];
    if (t === null) return;
    const key = `${t}|${s.query}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ query: s.query, t });
  });
  return out;
}
