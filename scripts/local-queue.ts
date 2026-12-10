/**
 * The first seeding, run on this machine instead of Cloudflare (D1's free plan allows
 * 100 000 rows written a day). Same code as the Worker: the API handlers queue the
 * items and processOne asks the sources, here on a SQLite file with the production
 * schema. The finished memory is moved to Cloudflare afterwards.
 *
 *   pnpm local-queue <wynik.json> --seed [--db …] [--max N]
 *   pnpm local-queue [--db …] [--max N]      (continue draining)
 *
 * The database: --db, then BOOTLEG_MEMORY, then ~/.local/share/bootleg/memory.sqlite
 * (scripts/memoryPath.ts), held under memory.lock like memory:build and memory:compact.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Db } from "../worker/db/db";
import { artists } from "../worker/api/artists";
import type { Handler } from "../worker/api/common";
import { tracks } from "../worker/api/tracks";
import { videos } from "../worker/api/videos";
import { Pacer, processOne, type QueueEnv } from "../worker/queue/process";
import { TAXONOMY_VERSION } from "../worker/taxonomy/data";
import { sqliteDb } from "../worker/test/sqlite";
import { httpApi, type EnrichApi } from "../src/lib/enrich/api";
import type { ExtractResult } from "../src/lib/extract/types";
import { seed } from "./enrich";
import { memoryPath, withLock } from "./memoryPath";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const ROUTES: Record<string, Handler> = { artists, tracks, videos };

/** EnrichApi answered by the Worker's handlers on a local Db, as the admin. */
export function localApi(db: Db): EnrichApi {
  return httpApi("", async (input, init) => {
    const name = String(input).replace(/^.*\/api\/enrich\//, "");
    const h = ROUTES[name];
    if (!h) throw new Error(`local-queue: no local route for ${name}`);
    const r = await h(db, JSON.parse(String(init?.body ?? "{}")), { now: Date.now(), admin: true, version: TAXONOMY_VERSION });
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  });
}

export interface DrainStats { processed: number; errors: number; written: number; read: number; secs: number }

/** Works the queue like the Durable Object's alarm loop until nothing is left (or `max` items). */
export async function drain(
  db: Db,
  f: Fetch,
  env: QueueEnv,
  o: { log?: (s: string) => void; sleep?: (ms: number) => Promise<void>; max?: number; every?: number } = {}
): Promise<DrainStats> {
  const log = o.log ?? ((s: string) => console.log(s));
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const pacer = new Pacer(Date.now, sleep);
  const start = Date.now();
  const w0 = db.rowsWritten();
  const r0 = db.rowsRead();
  let processed = 0;
  let errors = 0;
  const stats = (): DrainStats => ({ processed, errors, written: db.rowsWritten() - w0, read: db.rowsRead() - r0, secs: Math.round((Date.now() - start) / 1000) });
  const progress = async () => {
    const left = await db.all<{ kind: string; n: number }>("SELECT kind, COUNT(*) AS n FROM queue GROUP BY kind");
    const s = stats();
    const per = (x: number) => (processed ? (x / processed).toFixed(1) : "-");
    log(`${new Date().toISOString().slice(11, 19)} przerobione ${processed}, błędy ${errors}, zapisy/poz. ${per(s.written)}, odczyty/poz. ${per(s.read)}, zostało: ${left.map((l) => `${l.kind} ${l.n}`).join(", ") || "nic"}`);
  };
  while (o.max === undefined || processed < o.max) {
    let res: "done" | "idle" | "limit";
    try {
      res = await processOne(db, f, env, pacer, Date.now());
    } catch (e) {
      errors++;
      log(`błąd: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}`);
      if (errors > 100 && errors > processed) throw new Error("local-queue: za dużo błędów, przerywam");
      await sleep(1000);
      continue;
    }
    if (res === "done") {
      processed++;
      if (processed % (o.every ?? 200) === 0) await progress();
      continue;
    }
    // idle or a YouTube quota: wait for the earliest retry, stop when the queue is empty
    const [next] = await db.all<{ t: number | null }>("SELECT MIN(next_try) AS t FROM queue");
    if (next?.t == null) break;
    await sleep(Math.min(Math.max(next.t - Date.now(), 1000), 10 * 60_000));
  }
  await progress();
  log(`koniec: ${JSON.stringify(stats())}`);
  return stats();
}

function readEnv(): QueueEnv {
  const f = join(homedir(), ".config/bootleg/env");
  const env: Record<string, string> = {};
  if (existsSync(f)) for (const m of readFileSync(f, "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  return { LASTFM_API_KEY: env.LASTFM_API_KEY, YOUTUBE_API_KEY: env.YOUTUBE_API_KEY };
}

async function main(argv: string[]) {
  const flag = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const dbPath = memoryPath(argv);
  const max = flag("--max") ? Number(flag("--max")) : undefined;
  await withLock(dbPath, async () => {
    const db = sqliteDb(dbPath, { plans: false });
    if (argv.includes("--seed")) {
      const file = argv.find((a) => a.endsWith(".json"));
      if (!file) throw new Error("--seed potrzebuje pliku wynik.json");
      await seed(JSON.parse(readFileSync(file, "utf8")) as ExtractResult, localApi(db), (s) => console.log(s));
    }
    await drain(db, (url, init) => fetch(url, init), readEnv(), { max });
  });
}

if (process.argv[1] && /local-queue\.ts$/.test(process.argv[1])) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
