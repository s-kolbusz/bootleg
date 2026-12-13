/**
 * A full WrappedDataset built from synthetic play events (made-up artists and
 * titles, no real history), for tests that need a dataset rather than a Takeout file.
 */
import type { PlayEvent } from "../takeout/classify";
import { buildDataset } from "../takeout/build";
import type { WrappedDataset } from "../../types/wrapped";

const ARTISTS = ["Nova Fjord", "The Paper Lanterns", "Kizo", "Moss Choir", "Velvet Kettle", "Glass Harbor", "Juniper Static"];

/** `perDay` plays on every `everyNthDay`-th day of `year`, rotating artists and 9 titles each. */
export function syntheticEvents(year = 2026, perDay = 6, everyNthDay = 3): PlayEvent[] {
  const out: PlayEvent[] = [];
  let seq = 0;
  for (let day = 0; day < 365; day += everyNthDay) {
    const base = new Date(year, 0, 1 + day, 18).getTime();
    for (let i = 0; i < perDay; i++) {
      const ts = base + i * 210_000;
      const d = new Date(ts);
      const pad = (n: number) => String(n).padStart(2, "0");
      const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      const k = seq++;
      out.push({
        timestamp: iso,
        tsMs: ts,
        year: d.getFullYear(),
        month: iso.slice(0, 7),
        day: iso.slice(0, 10),
        hour: d.getHours(),
        weekday: (d.getDay() + 6) % 7,
        title: `Song ${k % 9}`,
        artist: ARTISTS[(k * 5 + Math.floor(k / 7)) % ARTISTS.length],
        videoId: `syn${k}`,
        source: "ytm",
        gapSec: i < perDay - 1 ? 210 : null,
      });
    }
  }
  return out;
}

export function syntheticDataset(year = 2026): WrappedDataset {
  return buildDataset(syntheticEvents(year), { includeRegularYt: true, year }).dataset;
}
