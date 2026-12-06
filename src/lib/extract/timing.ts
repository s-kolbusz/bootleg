/**
 * Listening time, entry kinds and sessions (spec S9). Pure: `retime` is the
 * same call with more known lengths.
 */
export type Kind = "play" | "skip" | "loop" | "long";
export type DurationSource = "youtube" | "deezer" | "recording-median" | "listener-median";

/** Every entry (music or not), sorted by t. */
export interface TimingInput {
  t: number[];
  isMusic: boolean[];
  /** Recording index, -1 = none. */
  recording: number[];
  videoId: string[];
}

export interface TimingRow {
  /** Seconds to the next entry of any kind (to the next music entry across a background video); -1 = last in history. */
  gapSec: number;
  session: number;
  durationSec: number;
  durationSource: DurationSource;
  kind: Kind;
  listenedSec: number;
  loopCount: number;
  loopExtraSec: number;
  estimated: boolean;
  /** Non-music entries in between were a background video (S9). */
  background: boolean;
}

export type KnownDurations = Map<string, { sec: number; source: "youtube" | "deezer" }>;

const BACKGROUND_MAX_SEC = 6 * 60;
const SESSION_GAP_SEC = 30 * 60;
const SKIP_UNDER_SEC = 30;
const LONG_OVER_SEC = 20 * 60;
const LONG_LAST_CAP_SEC = 60 * 60;
const LOOP_MAX_GAP_SEC = 30 * 60;
const LOOP_TOLERANCE_SEC = 10;
const MEDIAN_MIN_SEC = 60;
const MEDIAN_MAX_SEC = 600;
const MEDIAN_MIN_COUNT = 3;
/** Used only when a listener has no gap between 60 and 600 s at all. */
const FALLBACK_LENGTH_SEC = 180;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const inMedianRange = (g: number) => g >= MEDIAN_MIN_SEC && g <= MEDIAN_MAX_SEC;

function loopK(gap: number, dur: number): number {
  if (gap < 0 || gap > LOOP_MAX_GAP_SEC || dur <= 0) return 0;
  const k = Math.round(gap / dur);
  return k >= 3 && k <= 8 && Math.abs(gap - k * dur) <= LOOP_TOLERANCE_SEC ? k : 0;
}

export function computeTiming(input: TimingInput, known: KnownDurations): TimingRow[] {
  const { t, isMusic, recording, videoId } = input;
  const music: number[] = [];
  for (let i = 0; i < t.length; i++) if (isMusic[i]) music.push(i);

  // gaps, background videos and session ends
  const gap: number[] = [];
  const background: boolean[] = [];
  const lastInSession: boolean[] = [];
  music.forEach((i, p) => {
    const j = music[p + 1];
    const k = i + 1 < t.length ? i + 1 : -1;
    const toMusic = j === undefined ? -1 : (t[j] - t[i]) / 1000;
    let g = k < 0 ? -1 : (t[k] - t[i]) / 1000;
    let bg = false;
    if (k >= 0 && !isMusic[k] && toMusic >= 0 && toMusic < BACKGROUND_MAX_SEC) {
      g = toMusic;
      bg = true;
    }
    gap.push(g);
    background.push(bg);
    lastInSession.push(toMusic < 0 || toMusic > SESSION_GAP_SEC);
  });

  // estimated lengths: per recording, then per listener
  const byRec = new Map<number, number[]>();
  const all: number[] = [];
  music.forEach((i, p) => {
    if (!inMedianRange(gap[p])) return;
    all.push(gap[p]);
    if (recording[i] >= 0) {
      const list = byRec.get(recording[i]) ?? [];
      list.push(gap[p]);
      byRec.set(recording[i], list);
    }
  });
  const listenerMedian = all.length ? median(all) : FALLBACK_LENGTH_SEC;
  const recMedian = new Map<number, number>();
  for (const [r, list] of byRec) if (list.length >= MEDIAN_MIN_COUNT) recMedian.set(r, median(list));

  let session = 0;
  return music.map((i, p): TimingRow => {
    const g = gap[p];
    const last = lastInSession[p];
    const k = known.get(videoId[i]);
    const rm = recording[i] >= 0 ? recMedian.get(recording[i]) : undefined;
    const durationSec = k ? k.sec : rm ?? listenerMedian;
    const durationSource: DurationSource = k ? k.source : rm !== undefined ? "recording-median" : "listener-median";
    const row: TimingRow = {
      gapSec: g,
      session,
      durationSec,
      durationSource,
      kind: "play",
      listenedSec: 0,
      loopCount: 0,
      loopExtraSec: 0,
      estimated: false,
      background: background[p],
    };
    if (last) session += 1;

    if (k && durationSec > LONG_OVER_SEC) {
      row.kind = "long";
      if (last || g < 0) {
        row.listenedSec = Math.min(durationSec, LONG_LAST_CAP_SEC);
        row.estimated = true;
      } else row.listenedSec = Math.min(g, durationSec);
      return row;
    }
    if (g >= 0 && Math.min(g, durationSec) < SKIP_UNDER_SEC) {
      row.kind = "skip";
      row.listenedSec = Math.min(g, durationSec);
      return row;
    }
    const loop = durationSource !== "listener-median" ? loopK(g, durationSec) : 0;
    if (loop) {
      row.kind = "loop";
      row.loopCount = loop;
      row.loopExtraSec = (loop - 1) * durationSec;
      row.listenedSec = durationSec;
      return row;
    }
    if (last || g < 0) {
      row.listenedSec = durationSec;
      row.estimated = true;
    } else row.listenedSec = Math.min(g, durationSec);
    return row;
  });
}

export interface MinutesReport {
  main: number;
  capped5: number;
  capped10: number;
  longForm: number;
  loopKnown: number;
}

const isKnown = (r: TimingRow) => r.durationSource === "youtube" || r.durationSource === "deezer";

/** Year minutes (S9): main without long forms and loop extras; long forms and known-length loop extras apart. */
export function minutesReport(rows: TimingRow[], inYear: boolean[]): MinutesReport {
  let main = 0;
  let c5 = 0;
  let c10 = 0;
  let longForm = 0;
  let loopKnown = 0;
  rows.forEach((r, i) => {
    if (!inYear[i]) return;
    if (r.kind === "long") {
      longForm += r.listenedSec;
      return;
    }
    main += r.listenedSec;
    const g = r.gapSec < 0 ? r.durationSec : r.gapSec;
    c5 += Math.min(g, 300);
    c10 += Math.min(g, 600);
    if (r.kind === "loop" && isKnown(r)) loopKnown += r.loopExtraSec;
  });
  return { main: main / 60, capped5: c5 / 60, capped10: c10 / 60, longForm: longForm / 60, loopKnown: loopKnown / 60 };
}

/** Control sample for loops: gaps equal to (k + 0.5) x length, k 3-8, within 10 s. */
export function countLoopControl(rows: TimingRow[]): number {
  let n = 0;
  for (const r of rows) {
    if (r.durationSource === "listener-median" || r.kind === "long" || r.gapSec < 0 || r.gapSec > LOOP_MAX_GAP_SEC) continue;
    const k = Math.round(r.gapSec / r.durationSec - 0.5);
    if (k >= 3 && k <= 8 && Math.abs(r.gapSec - (k + 0.5) * r.durationSec) <= LOOP_TOLERANCE_SEC) n += 1;
  }
  return n;
}
