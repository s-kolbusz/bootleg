/**
 * ExtractResult → PlayEvent[] for the current buildDataset, until the
 * statistics stage replaces it. Keeps buildDataset's input meaning: music
 * entries with an artist, wall clock in the device zone, gap in seconds to the
 * next kept music entry (null when over 6 h or last), so its own skip and
 * loop logic works as before.
 */
import type { PlayEvent } from "../takeout/classify";
import { deviceOffsetMin } from "./time";
import type { ExtractResult } from "./types";

const MAX_GAP_SEC = 6 * 3600;

export function toPlayEvents(r: ExtractResult, year: number | null, opts: { includeRegularYt: boolean }): PlayEvent[] {
  const ev = r.events;
  const zone = r.timezone.deviceZone;
  const excluded = new Set(r.exclusions.channels);
  const kept: number[] = [];
  for (let k = 0; k < ev.t.length; k++) {
    if (ev.deleted[k] || ev.artist[k] < 0 || ev.recording[k] < 0) continue;
    if (!opts.includeRegularYt && ev.rule[k] !== 1) continue;
    const ch = ev.channel[k];
    if (ch >= 0 && excluded.has(r.channels[ch].id)) continue;
    kept.push(k);
  }

  const out: PlayEvent[] = [];
  kept.forEach((k, i) => {
    const t = ev.t[k];
    const wall = new Date(t + deviceOffsetMin(zone, t) * 60000);
    const iso = wall.toISOString().slice(0, 19);
    const y = wall.getUTCFullYear();
    if (year !== null && y !== year) return;
    const next = kept[i + 1];
    const gap = next === undefined ? null : (ev.t[next] - t) / 1000;
    const rec = r.recordings[ev.recording[k]];
    out.push({
      timestamp: iso,
      tsMs: t,
      year: y,
      month: iso.slice(0, 7),
      day: iso.slice(0, 10),
      hour: wall.getUTCHours(),
      weekday: (wall.getUTCDay() + 6) % 7,
      title: rec.version ? `${rec.title} (${rec.version})` : rec.title,
      artist: r.artists[ev.artist[k]].name,
      videoId: ev.videoId[k],
      source: ev.rule[k] === 1 ? "ytm" : "yt_music",
      gapSec: gap === null || gap > MAX_GAP_SEC ? null : gap,
    });
  });
  return out;
}
