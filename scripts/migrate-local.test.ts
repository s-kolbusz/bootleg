import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { artists } from "../worker/api/artists";
import { knownAll } from "../worker/api/known";
import { tracks } from "../worker/api/tracks";
import { videos } from "../worker/api/videos";
import { NOW, OPTS, PRE_0002_SQL, REQUESTS } from "../worker/db/__fixtures__/pre0002";
import { sqliteDb } from "../worker/test/sqlite";
import { buildSnapshot } from "./memory-build";
import { migrateLocal } from "./migrate-local";

const ANSWERS = JSON.parse(readFileSync(new URL("../worker/db/__fixtures__/pre0002.answers.json", import.meta.url), "utf8"));
/**
 * The snapshot id memory:build gives for PRE_0002_SQL. Recorded as "b1e0962be0f2" with the code before
 * schema 0002; the id hashes TAXONOMY_VERSION, so it was re-recorded when the taxonomy changed (cities narrowed, 14.12.2026).
 */
const PRE_0002_SNAPSHOT_ID = "4994ab06e948";

/** A memory.sqlite in the 0001 schema, as local-queue left it before 0002. */
function oldMemory(): string {
  const path = join(mkdtempSync(join(tmpdir(), "migrate-")), "memory.sqlite");
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("../worker/db/migrations/0001_init.sql", import.meta.url), "utf8"));
  db.exec(PRE_0002_SQL);
  db.close();
  return path;
}

describe("migrate-local (schema 0002 on memory.sqlite)", () => {
  it("keeps every artist, tag and similar artist, and memory:build gives the same snapshot id", async () => {
    const path = oldMemory();
    expect(migrateLocal(path)).toEqual({ from: 1, to: 2 });
    const db = sqliteDb(path, { plans: false });
    const [c] = await db.all<{ a: number; t: number; s: number }>(
      "SELECT COUNT(*) AS a, SUM(json_array_length(tags)) AS t, SUM(json_array_length(similar)) AS s FROM artists"
    );
    expect(c).toEqual({ a: 6, t: 8, s: 5 });
    const m = await buildSnapshot(db, mkdtempSync(join(tmpdir(), "snap-")), NOW);
    expect(m.id).toBe(PRE_0002_SNAPSHOT_ID);
    expect(migrateLocal(path)).toEqual({ from: 2, to: 2 });
  });

  it("gives the same API answers after the migration as before it", async () => {
    const path = oldMemory();
    migrateLocal(path);
    const db = sqliteDb(path, { plans: false });
    expect((await artists(db, REQUESTS.artists, OPTS)).body).toEqual(ANSWERS.artists);
    expect((await tracks(db, REQUESTS.tracks, OPTS)).body).toEqual(ANSWERS.tracks);
    expect((await videos(db, REQUESTS.videos, OPTS)).body).toEqual(ANSWERS.videos);
    expect((await knownAll(db, OPTS))[""]).toEqual(ANSWERS.known);
  });

  it("refuses to open a memory in the old schema without the migration", () => {
    expect(() => sqliteDb(oldMemory())).toThrow(/memory:migrate/);
  });
});
