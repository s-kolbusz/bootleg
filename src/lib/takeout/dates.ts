/**
 * Date parsing for Google Takeout watch history.
 *
 * JSON exports carry ISO-8601 UTC timestamps. HTML exports carry a localized,
 * human date in the account's language ("4 gru 2026, 15:22:10 CET",
 * "Dec 4, 2026, 3:22:10 PM CET", "04.12.2026, 15:22:10 MEZ", "4 déc. 2026, …").
 * We keep the wall-clock time as written (the timezone abbreviation is ignored),
 * which is what the listener experienced.
 */

export interface ParsedDate {
  /** Epoch ms of the wall-clock time interpreted in the runtime's local zone. */
  tsMs: number;
  year: number;
  month: number; // 1..12
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Monday .. 6 = Sunday */
  weekday: number;
  /** "YYYY-MM-DDTHH:MM:SS" wall-clock */
  iso: string;
}

/** Month tokens, accents stripped, lower-case. Looked up by 4-char then 3-char prefix. */
const MONTH4: Record<string, number> = {
  juin: 6, // fr
  juil: 7, // fr
};

const MONTH3: Record<string, number> = {
  // en / de / nl / pt / es / it / fr / pl
  jan: 1, ene: 1, gen: 1, sty: 1,
  feb: 2, fev: 2, lut: 2,
  mar: 3, mrt: 3,
  apr: 4, avr: 4, abr: 4, kwi: 4,
  may: 5, mai: 5, mag: 5, mei: 5, maj: 5,
  jun: 6, giu: 6, cze: 6,
  jul: 7, lug: 7, lip: 7,
  aug: 8, ago: 8, aou: 8, sie: 8,
  sep: 9, set: 9, wrz: 9,
  oct: 10, okt: 10, ott: 10, out: 10, paz: 10,
  nov: 11, lis: 11,
  dec: 12, dez: 12, dic: 12, gru: 12,
};

function stripAccents(s: string): string {
  // Polish ł is not decomposed by NFD
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
}

export function monthFromToken(token: string): number | null {
  const t = stripAccents(token.toLowerCase()).replace(/\./g, "");
  if (t.length < 3) return null;
  const m4 = MONTH4[t.slice(0, 4)];
  if (m4) return m4;
  return MONTH3[t.slice(0, 3)] ?? null;
}

function pad(n: number, w = 2): string {
  return String(n).padStart(w, "0");
}

function build(y: number, mo: number, d: number, H: number, M: number, S: number): ParsedDate | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || H > 23 || M > 59 || S > 60) return null;
  const dt = new Date(y, mo - 1, d, H, M, S);
  if (Number.isNaN(dt.getTime()) || dt.getMonth() !== mo - 1) return null;
  return {
    tsMs: dt.getTime(),
    year: y,
    month: mo,
    day: d,
    hour: H,
    minute: M,
    second: S,
    weekday: (dt.getDay() + 6) % 7,
    iso: `${pad(y, 4)}-${pad(mo)}-${pad(d)}T${pad(H)}:${pad(M)}:${pad(S)}`,
  };
}

function to24h(H: number, ampm: string | undefined): number {
  if (!ampm) return H;
  const pm = /^p/i.test(ampm);
  if (pm && H < 12) return H + 12;
  if (!pm && H === 12) return 0;
  return H;
}

const TIME = String.raw`(\d{1,2})[:.h](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?`;

// "4 gru 2026, 15:22:10" / "4. Dez. 2026, 15:22:10" / "4 de dic. de 2026 15:22" / "4 déc. 2026 à 15:22:10"
const RE_DMY_NAME = new RegExp(
  String.raw`(\d{1,2})\.?\s+(?:de\s+)?([^\s\d.,]{3,})\.?,?\s+(?:de\s+)?(\d{4})(?:,|\s+(?:à|um|a las|alle|às|om|o))?\s+` + TIME,
  "i"
);
// "Dec 4, 2026, 3:22:10 PM"
const RE_MDY_NAME = new RegExp(String.raw`([^\s\d.,]{3,})\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?` + TIME, "i");
// "2026-12-04 15:22:10" (no zone, wall clock)
const RE_YMD = new RegExp(String.raw`^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2}),?\s+` + TIME);
// "04.12.2026, 15:22:10" / "04-12-2026 15:22"
const RE_DMY_DOT = new RegExp(String.raw`^(\d{1,2})[.-](\d{1,2})[.-](\d{4}),?\s+` + TIME);
// "12/4/2026, 3:22:10 PM" or "4/12/2026 15:22:10" (ambiguous, needs an order hint)
const RE_SLASH = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{2,4}),?\s+` + TIME);

export type SlashOrder = "dmy" | "mdy";

export interface WallParts {
  year: number;
  month: number; // 1..12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

interface Matched {
  wall: WallParts;
  /** Text after the time, e.g. "CET", "PST", "UTC+1"; null when none. */
  rest: string | null;
}

function valid(w: WallParts): boolean {
  const { year: y, month: mo, day: d, hour: H, minute: M, second: S } = w;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || H > 23 || M > 59 || S > 60) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1;
}

function matched(s: string, m: RegExpMatchArray, y: number, mo: number, d: number, H: number, M: number, S: number): Matched | null {
  const wall = { year: y, month: mo, day: d, hour: H, minute: M, second: S };
  if (!valid(wall)) return null;
  const rest = s.slice((m.index ?? 0) + m[0].length).trim();
  return { wall, rest: rest || null };
}

/** Wall-clock fields of a localized (non-ISO) timestamp, plus whatever follows the time. */
function matchWall(s: string, slashOrder: SlashOrder): Matched | null {
  let m = s.match(RE_YMD);
  if (m) return matched(s, m, +m[1], +m[2], +m[3], to24h(+m[4], m[7]), +m[5], +(m[6] ?? 0));

  m = s.match(RE_DMY_DOT);
  if (m) return matched(s, m, +m[3], +m[2], +m[1], to24h(+m[4], m[7]), +m[5], +(m[6] ?? 0));

  m = s.match(RE_SLASH);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = +m[3] < 100 ? +m[3] + 2000 : +m[3];
    let order = slashOrder;
    if (a > 12) order = "dmy";
    else if (b > 12) order = "mdy";
    const [d, mo] = order === "dmy" ? [a, b] : [b, a];
    return matched(s, m, y, mo, d, to24h(+m[4], m[7]), +m[5], +(m[6] ?? 0));
  }

  m = s.match(RE_DMY_NAME);
  if (m) {
    const mo = monthFromToken(m[2]);
    if (mo) return matched(s, m, +m[3], mo, +m[1], to24h(+m[4], m[7]), +m[5], +(m[6] ?? 0));
  }

  m = s.match(RE_MDY_NAME);
  if (m) {
    const mo = monthFromToken(m[1]);
    if (mo) return matched(s, m, +m[3], mo, +m[2], to24h(+m[4], m[7]), +m[5], +(m[6] ?? 0));
  }
  return null;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function clean(raw: string): string {
  return raw.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Parse one Takeout timestamp. Returns null when the format is not recognized.
 * `slashOrder` disambiguates "4/12/2026"; see detectSlashOrder.
 */
export function parseTakeoutDate(raw: string, slashOrder: SlashOrder = "dmy"): ParsedDate | null {
  const s = clean(raw);
  if (!s) return null;

  // ISO from JSON exports: real instant (usually Z), convert to local wall clock.
  if (ISO_RE.test(s)) {
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return null;
    return build(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), dt.getHours(), dt.getMinutes(), dt.getSeconds());
  }
  const w = matchWall(s, slashOrder)?.wall;
  return w ? build(w.year, w.month, w.day, w.hour, w.minute, w.second) : null;
}

/**
 * Wall clock as written plus the timezone label, without interpreting either.
 * For ISO (JSON) timestamps `utcMs` is the real instant and `wall` is UTC.
 */
export function parseTakeoutDateParts(
  raw: string,
  slashOrder: SlashOrder = "dmy"
): { wall: WallParts; tzLabel: string | null; utcMs: number | null } | null {
  const s = clean(raw);
  if (!s) return null;
  if (ISO_RE.test(s)) {
    const ms = Date.parse(s);
    if (Number.isNaN(ms)) return null;
    const d = new Date(ms);
    return {
      wall: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() },
      tzLabel: null,
      utcMs: ms,
    };
  }
  const m = matchWall(s, slashOrder);
  return m ? { wall: m.wall, tzLabel: m.rest, utcMs: null } : null;
}

/**
 * Look at a sample of raw timestamps and decide how to read "a/b/yyyy".
 * If any sample has the first number > 12 it must be day-first, and vice versa.
 * AM/PM markers strongly suggest US month-first.
 */
export function detectSlashOrder(samples: string[]): SlashOrder {
  let dmy = 0;
  let mdy = 0;
  for (const s of samples) {
    const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) dmy += 1;
    else if (+m[2] > 12) mdy += 1;
    else if (/\b[AP]\.?\s?M\.?\b/i.test(s)) mdy += 0.1;
  }
  return mdy > dmy ? "mdy" : "dmy";
}
