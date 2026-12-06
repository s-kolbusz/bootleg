/**
 * A small real ExtractResult for the enrichment client tests: `artists`
 * artists with 3 songs each, played on 20 days of March 2026 (Europe/Warsaw).
 */
import { extract } from "../../extract/extract";
import type { ExtractResult } from "../../extract/types";
import type { RawBlock } from "../../takeout/history";

const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const p2 = (n: number) => String(n).padStart(2, "0");
const cet = (utc: number) => {
  const d = new Date(utc + 3600_000);
  return `${d.getUTCDate()} ${PL[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET`;
};
const T0 = Date.UTC(2026, 2, 2, 17, 0, 0);
const DAY = 86_400_000;

export const videoOf = (a: number, s: number) => `v${String(a).padStart(3, "0")}s${s}${"x".repeat(5)}`;
export const nameOf = (a: number) => `Artysta ${String.fromCharCode(65 + (a % 26))}${Math.floor(a / 26)}`;

export async function makeResult(artists = 12): Promise<ExtractResult> {
  const blocks: RawBlock[] = [];
  for (let d = 0; d < 20; d++) {
    for (let a = 0; a < artists; a++) {
      for (let s = 0; s < 3; s++) {
        const at = T0 + d * DAY + (a * 3 + s) * 200_000;
        blocks.push({
          sourceApp: "YouTube Music",
          title: `Piosenka ${s} ${nameOf(a)}`,
          artistRaw: `${nameOf(a)} - Topic`,
          url: `https://music.youtube.com/watch?v=${videoOf(a, s)}`,
          timeRaw: cet(at),
          isAd: false,
          channelUrl: `https://www.youtube.com/channel/UC${String(a).padStart(20, "0")}`,
          tzLabel: "CET",
          timeIsUtc: false,
        });
      }
    }
  }
  return extract(
    { watch: [{ label: "takeout.zip › historia oglądania.html", kind: "html", blocks }], searches: [], library: null, playlists: [], playlistIndex: null },
    { deviceZone: "Europe/Warsaw" }
  );
}
