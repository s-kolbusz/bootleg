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
