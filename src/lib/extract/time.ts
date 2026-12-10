/**
 * Timezones (spec S4). HTML timestamps are wall clock plus a label with a
 * fixed offset ("CET" = UTC+1 all year); JSON is UTC. Local hours, days and
 * dates are computed from UTC in the device zone, with DST.
 */
import type { WallParts } from "../takeout/dates";
import { TZ_OFFSETS } from "./lexicon";

export interface LocalParts {
  year: number;
  month: number; // 1..12
  day: number;
  hour: number;
  /** 0 = Monday .. 6 = Sunday */
  weekday: number;
  /** "YYYY-MM-DD" */
  dateKey: string;
}

const BUCKET = 900_000; // 15 min: every real zone changes offset on a quarter hour UTC
const formatters = new Map<string, Intl.DateTimeFormat>();
const offsetCache = new Map<string, number>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    formatters.set(zone, f);
  }
  return f;
}

/** Offset of `zone` from UTC in minutes at `utcMs`. Cached per 15 minutes (St John's and Lord Howe switch on the half hour UTC). */
export function deviceOffsetMin(zone: string, utcMs: number): number {
  const key = `${zone}|${Math.floor(utcMs / BUCKET)}`;
  const hit = offsetCache.get(key);
  if (hit !== undefined) return hit;
  const at = Math.floor(utcMs / BUCKET) * BUCKET;
  const p: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(new Date(at))) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const off = Math.round((asUtc - at) / 60000);
  if (offsetCache.size > 200_000) offsetCache.clear();
  offsetCache.set(key, off);
  return off;
}

const LITERAL_RE = /^(?:UTC|GMT)\s*([+\-−])\s*(\d{1,2})(?::?(\d{2}))?$/i;

function literalOffset(label: string): number | null {
  const m = label.match(LITERAL_RE);
  if (!m) return null;
  const sign = m[1] === "+" ? 1 : -1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/**
 * Label → fixed offset. Ambiguous labels take the meaning that matches the
 * device zone's winter or summer offset; unknown labels (or no match) fall
 * back to the device offset at `atUtcMs`, marked as assumed.
 */
export function resolveOffset(label: string | null, deviceZone: string, atUtcMs: number): { offsetMin: number; assumed: boolean } {
  const fallback = { offsetMin: deviceOffsetMin(deviceZone, atUtcMs), assumed: true };
  if (!label) return fallback;
  const lit = literalOffset(label.trim());
  if (lit !== null) return { offsetMin: lit, assumed: false };
  const cands = TZ_OFFSETS[label.trim().toUpperCase()];
  if (!cands) return fallback;
  if (cands.length === 1) return { offsetMin: cands[0], assumed: false };
  const y = new Date(atUtcMs).getUTCFullYear();
  const device = [deviceOffsetMin(deviceZone, Date.UTC(y, 0, 15, 12)), deviceOffsetMin(deviceZone, Date.UTC(y, 6, 15, 12))];
  const hit = cands.find((c) => device.includes(c));
  return hit === undefined ? fallback : { offsetMin: hit, assumed: false };
}

export function toUtcMs(wall: WallParts, offsetMin: number): number {
  return Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second) - offsetMin * 60000;
}

const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));

export function localParts(utcMs: number, deviceZone: string): LocalParts {
  const d = new Date(utcMs + deviceOffsetMin(deviceZone, utcMs) * 60000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return {
    year,
    month,
    day,
    hour: d.getUTCHours(),
    weekday: (d.getUTCDay() + 6) % 7,
    dateKey: `${year}-${p2(month)}-${p2(day)}`,
  };
}
