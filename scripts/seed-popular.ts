/**
 * Seeds the local queue with the popular head of many genres (plan 2026-12-07,
 * task 7b), so the first person from a niche does not pay for the whole niche.
 * Lists come from Deezer's charts per genre and, while the Pro account lasts,
 * Last.fm's top artists per tag; the queue then enriches them like any artist.
 *
 *   pnpm seed:popular [--db …] [--limit N]    (N: first N genres and N tags only)
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { artistKey } from "../src/lib/extract/artist";
import type { ArtistItem } from "../worker/api/types";
import type { Db } from "../worker/db/db";
import { bumpUsage, utcDay } from "../worker/queue/process";
import { getJson, qs, type Fetch } from "../worker/sources/http";
import { API_TAG_TO_MICROGENRE } from "../worker/taxonomy/data";
import { sqliteDb } from "../worker/test/sqlite";
import { localApi } from "./local-queue";
import { memoryPath, withLock } from "./memoryPath";

/** Broad tags besides every tag the taxonomy maps (plan task 7b). */
export const BROAD_TAGS = [
  "metal", "death metal", "black metal", "heavy metal", "thrash metal", "punk", "hardcore", "emo", "post-rock", "shoegaze",
  "jazz", "blues", "soul", "funk", "classical", "country", "folk", "reggae", "ska", "k-pop", "j-pop", "latin", "afrobeats",
  "disco", "house", "techno", "trance", "ambient", "indie rock", "indie pop", "singer-songwriter", "polish rock",
  "polish hip hop", "polska muzyka",
];
export const LASTFM_PER_TAG = 200;
const DEEZER_PER_CHART = 100;
/** Gaps between calls: Last.fm as in the queue (0.5 s); Deezer kept under ~7 calls a second. */
const GAP = { deezer: 150, lastfm: 500 } as const;
type Source = keyof typeof GAP;

export interface PopularDeps {
  f: Fetch;
  wait: (source: Source) => Promise<void>;
  lastfmKey?: string;
  /** Defaults to the taxonomy's tags and BROAD_TAGS. */
  tags?: string[];
  limit?: number;
  log?: (s: string) => void;
}

export async function popularArtists(d: PopularDeps): Promise<ArtistItem[]> {
  const log = d.log ?? (() => {});
  const out = new Map<string, ArtistItem>();
  const add = (name: string) => {
    const key = artistKey(name);
    if (key && !out.has(key)) out.set(key, { key, name, channelIds: [], sampleTitles: [] });
  };
  const cap = <T>(xs: T[]) => (d.limit === undefined ? xs : xs.slice(0, d.limit));

  await d.wait("deezer");
  const genres = (await getJson<{ data?: { id: number; name: string }[] }>(d.f, "https://api.deezer.com/genre"))?.data ?? [];
  for (const g of cap(genres)) {
    await d.wait("deezer");
    const chart = await getJson<{ data?: { name: string }[] }>(d.f, `https://api.deezer.com/chart/${g.id}/artists?limit=${DEEZER_PER_CHART}`);
    for (const a of chart?.data ?? []) add(a.name);
    log(`deezer ${g.name}: ${chart?.data?.length ?? 0}, razem ${out.size}`);
  }

  if (d.lastfmKey) {
    const tags = cap([...new Set(d.tags ?? [...Object.keys(API_TAG_TO_MICROGENRE), ...BROAD_TAGS])]);
    for (const tag of tags) {
      await d.wait("lastfm");
      const res = await getJson<{ topartists?: { artist?: { name: string }[] } }>(
        d.f,
        `https://ws.audioscrobbler.com/2.0/?${qs({ method: "tag.gettopartists", tag, limit: LASTFM_PER_TAG, api_key: d.lastfmKey, format: "json" })}`
      );
      for (const a of res?.topartists?.artist ?? []) add(a.name);
      log(`last.fm ${tag}: ${res?.topartists?.artist?.length ?? 0}, razem ${out.size}`);
    }
  }
  return [...out.values()];
}

/** Sends the list through the Worker's own artists handler (admin batches); returns what was new. */
export async function queuePopular(db: Db, items: ArtistItem[]): Promise<{ listed: number; known: number; queued: number }> {
  const api = localApi(db);
  let known = 0;
  let queued = 0;
  for (let i = 0; i < items.length; i += 1000) {
    const before = (await db.all<{ n: number }>("SELECT COUNT(*) AS n FROM queue WHERE kind = 'artist'"))[0].n;
    const r = await api.artists(items.slice(i, i + 1000));
    known += r.done.length;
    queued += (await db.all<{ n: number }>("SELECT COUNT(*) AS n FROM queue WHERE kind = 'artist'"))[0].n - before;
  }
  return { listed: items.length, known, queued };
}

function gapWaiter(sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {
  const last: Partial<Record<Source, number>> = {};
  return async (s: Source) => {
    const left = (last[s] ?? -Infinity) + GAP[s] - Date.now();
    if (left > 0) await sleep(left);
    last[s] = Date.now();
  };
}

async function main(argv: string[]) {
  const dbPath = memoryPath(argv);
  if (!existsSync(dbPath)) throw new Error(`brak pamięci ${dbPath}`);
  const i = argv.indexOf("--limit");
  const limit = i >= 0 ? Number(argv[i + 1]) : undefined;
  const envFile = join(homedir(), ".config/bootleg/env");
  const lastfmKey = existsSync(envFile) ? readFileSync(envFile, "utf8").match(/^LASTFM_API_KEY=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "") || undefined : undefined;
  await withLock(dbPath, async () => {
    const db = sqliteDb(dbPath, { plans: false });
    const t0 = Date.now();
    let lastfmCalls = 0;
    const wait = gapWaiter();
    const items = await popularArtists({
      f: (url, init) => fetch(url, init),
      wait: async (s) => {
        if (s === "lastfm") lastfmCalls++;
        await wait(s);
      },
      lastfmKey,
      limit,
      log: (s) => console.log(s),
    });
    // the tag lists count toward Last.fm's monthly cap like the queue's calls (E11)
    if (lastfmCalls > 0) await bumpUsage(db, utcDay(Date.now()).slice(0, 7), "lastfm_calls", lastfmCalls);
    const r = await queuePopular(db, items);
    console.log(`popularni: ${JSON.stringify(r)}, ${Math.round((Date.now() - t0) / 1000)} s, last.fm ${lastfmKey ? "tak" : "nie"}`);
  });
}

if (process.argv[1] && /seed-popular\.ts$/.test(process.argv[1])) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
