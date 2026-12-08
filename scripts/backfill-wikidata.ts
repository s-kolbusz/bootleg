/**
 * Adds Wikidata genres to artists already in the local memory, found through their
 * Deezer id (P2722) instead of MusicBrainz, which throttles this machine's IP: one
 * SPARQL query per 200 artists, a refused one (429/5xx) waits and is asked again. Only
 * artists Deezer matched for sure (status 'ok') and without Wikidata genres yet;
 * the stored view is recomputed in the same row.
 *
 *   pnpm memory:wikidata [--db …]
 */
import type { Db } from "../worker/db/db";
import { cleanTag } from "../worker/enrich/match";
import { SourceError, type Fetch } from "../worker/sources/http";
import { wdGenresByDeezer } from "../worker/sources/wikidata";
import { TAXONOMY_VERSION } from "../worker/taxonomy/data";
import { computeViews, sortTags, type Tag } from "../worker/taxonomy/view";
import { sqliteDb } from "../worker/test/sqlite";
import { memoryPath, withLock } from "./memoryPath";

export interface BackfillStats { asked: number; found: number; failed: number }

export async function backfillWikidata(
  db: Db,
  f: Fetch,
  o: { now?: number; log?: (s: string) => void; sleep?: (ms: number) => Promise<void>; batch?: number } = {}
): Promise<BackfillStats> {
  const log = o.log ?? ((s: string) => console.log(s));
  const rows = await db.all<{ key: string; name: string; deezer_id: number; tags: string | null; similar: string | null }>(
    "SELECT key, name, deezer_id, tags, similar FROM artists WHERE status = 'ok' AND deezer_id IS NOT NULL AND (tags IS NULL OR tags NOT LIKE '%[\"wikidata\",%')"
  );
  const stats: BackfillStats = { asked: 0, found: 0, failed: 0 };
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const size = o.batch ?? 200;
  for (let i = 0; i < rows.length; i += size) {
    const part = rows.slice(i, i + size);
    let found: Map<number, string[]> | null = null;
    for (let attempt = 0; attempt < 5 && !found; attempt++) {
      try {
        found = await wdGenresByDeezer(f, part.map((r) => r.deezer_id));
      } catch (e) {
        if (!(e instanceof SourceError)) throw e;
        await sleep(60_000 * (attempt + 1));
      }
    }
    stats.asked += part.length;
    if (!found) {
      stats.failed += part.length;
      continue;
    }
    for (const r of part) {
      const fresh: Tag[] = [];
      for (const g of found.get(r.deezer_id) ?? []) {
        const c = cleanTag(g.replace(/ music$/, ""), r.name);
        if (c && !fresh.some(([, x]) => x === c)) fresh.push(["wikidata", c, 1]);
      }
      if (!fresh.length) continue;
      stats.found++;
      const all = JSON.stringify(sortTags([...(JSON.parse(r.tags ?? "[]") as Tag[]), ...fresh]));
      const view = (await computeViews(db, [{ key: r.key, name: r.name, tags: all, similar: r.similar ?? "[]" }])).get(r.key)!;
      await db.run(
        "UPDATE artists SET tags = ?, view = ?, view_version = ?, checked_at = ? WHERE key = ?",
        all, JSON.stringify(view), TAXONOMY_VERSION, o.now ?? Date.now(), r.key
      );
    }
    log(`${new Date().toISOString().slice(11, 19)} ${JSON.stringify(stats)} z ${rows.length}`);
    await sleep(1000);
  }
  log(`koniec: ${JSON.stringify(stats)}`);
  return stats;
}

if (process.argv[1] && /backfill-wikidata\.ts$/.test(process.argv[1])) {
  const argv = process.argv.slice(2);
  const dbPath = memoryPath(argv);
  withLock(dbPath, () =>
    backfillWikidata(sqliteDb(dbPath, { plans: false }), (url, init) => fetch(url, init))
  ).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
