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
  /** Called after each chart and tag with the artists it added, so a later failure loses nothing already fetched. */
  onBatch?: (items: ArtistItem[]) => Promise<void>;
}

export async function popularArtists(d: PopularDeps): Promise<ArtistItem[]> {
  const log = d.log ?? (() => {});
  const out = new Map<string, ArtistItem>();
  const cap = <T>(xs: T[]) => (d.limit === undefined ? xs : xs.slice(0, d.limit));
  /** Adds one list's names and hands the new ones over; a failed list (429, 5xx) is logged and skipped. */
  const list = async (label: string, fetchNames: () => Promise<string[]>) => {
    let names: string[];
    try {
      names = await fetchNames();
    } catch (e) {
      log(`${label}: pominięte (${e instanceof Error ? e.message : e})`);
      return;
    }
    const fresh: ArtistItem[] = [];
    for (const name of names) {
      const key = artistKey(name);
      if (!key || out.has(key)) continue;
      const a = { key, name, channelIds: [], sampleTitles: [] };
      out.set(key, a);
      fresh.push(a);
    }
    log(`${label}: ${names.length}, razem ${out.size}`);
    if (fresh.length > 0) await d.onBatch?.(fresh);
  };

  let genres: { id: number; name: string }[] = [];
  try {
    await d.wait("deezer");
    genres = (await getJson<{ data?: { id: number; name: string }[] }>(d.f, "https://api.deezer.com/genre"))?.data ?? [];
  } catch (e) {
    log(`deezer gatunki: pominięte (${e instanceof Error ? e.message : e})`);
  }
  for (const g of cap(genres)) {
    await list(`deezer ${g.name}`, async () => {
      await d.wait("deezer");
      const chart = await getJson<{ data?: { name: string }[] }>(d.f, `https://api.deezer.com/chart/${g.id}/artists?limit=${DEEZER_PER_CHART}`);
      return (chart?.data ?? []).map((a) => a.name);
    });
  }

  if (d.lastfmKey) {
    const tags = cap([...new Set(d.tags ?? [...Object.keys(API_TAG_TO_MICROGENRE), ...BROAD_TAGS])]);
    for (const tag of tags) {
      await list(`last.fm ${tag}`, async () => {
        await d.wait("lastfm");
        const res = await getJson<{ topartists?: { artist?: { name: string }[] } }>(
          d.f,
          `https://ws.audioscrobbler.com/2.0/?${qs({ method: "tag.gettopartists", tag, limit: LASTFM_PER_TAG, api_key: d.lastfmKey, format: "json" })}`
        );
        return (res?.topartists?.artist ?? []).map((a) => a.name);
      });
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
    const r = { listed: 0, known: 0, queued: 0 };
    try {
      await popularArtists({
        f: (url, init) => fetch(url, init),
        wait: async (s) => {
          if (s === "lastfm") lastfmCalls++;
          await wait(s);
        },
        lastfmKey,
        limit,
        log: (s) => console.log(s),
        // queued list by list: an interrupted run keeps what it already fetched
        onBatch: async (items) => {
          const q = await queuePopular(db, items);
          r.listed += q.listed;
          r.known += q.known;
          r.queued += q.queued;
        },
      });
    } finally {
      // the tag lists count toward Last.fm's monthly cap like the queue's calls (E11)
      if (lastfmCalls > 0) await bumpUsage(db, utcDay(Date.now()).slice(0, 7), "lastfm_calls", lastfmCalls);
    }
    console.log(`popularni: ${JSON.stringify(r)}, ${Math.round((Date.now() - t0) / 1000)} s, last.fm ${lastfmKey ? "tak" : "nie"}`);
  });
}

if (process.argv[1] && /seed-popular\.ts$/.test(process.argv[1])) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
