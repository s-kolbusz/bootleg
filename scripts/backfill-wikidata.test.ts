import { describe, expect, it } from "vitest";
import { fakeFetch, type Route } from "../worker/sources/__fixtures__/fake";
import { TAXONOMY_VERSION } from "../worker/taxonomy/data";
import { sqliteDb } from "../worker/test/sqlite";
import { backfillWikidata } from "./backfill-wikidata";

const routes: Route[] = [
  [/P2722%3D5(&|$)/, { query: { search: [{ title: "Q5" }] } }],
  [/P2722%3D/, { query: { search: [] } }],
  [/ids=Q5&props=claims/, { entities: { Q5: { claims: { P136: [{ mainsnak: { datavalue: { value: { id: "Q1" } } } }] } } } }],
  [/ids=Q1&props=labels/, { entities: { Q1: { labels: { en: { value: "trap music" } } } } }],
];

async function db3() {
  const db = sqliteDb();
  const ins = "INSERT INTO artists (key, name, deezer_id, status, checked_at, tags, similar, view, view_version) VALUES (?, ?, ?, ?, 0, ?, '[]', '{\"stale\":1}', 'old')";
  await db.run(ins, "kizo", "Kizo", 5, "ok", '[["lastfm","polish trap",0.8]]');
  await db.run(ins, "twin", "Twin", 6, "ambiguous", "[]");
  await db.run(ins, "done", "Done", 7, "ok", '[["wikidata","rock",1]]');
  await db.run(ins, "none", "None", 8, "ok", "[]");
  return db;
}

describe("backfillWikidata", () => {
  it("adds Wikidata genres found through the Deezer id and recomputes the view", async () => {
    const db = await db3();
    const stats = await backfillWikidata(db, fakeFetch(routes), { now: 1000, log: () => {} });
    const [k] = await db.all<{ tags: string; view: string; view_version: string; checked_at: number }>("SELECT tags, view, view_version, checked_at FROM artists WHERE key = 'kizo'");
    expect(JSON.parse(k.tags)).toContainEqual(["wikidata", "trap", 1]);
    expect(JSON.parse(k.tags)).toContainEqual(["lastfm", "polish trap", 0.8]);
    expect(k.view).not.toContain("stale");
    expect(k.view_version).toBe(TAXONOMY_VERSION);
    expect(k.checked_at).toBe(1000);
    expect(stats).toMatchObject({ asked: 2, found: 1 });
  });
  it("skips ambiguous Deezer matches and artists that already have Wikidata genres", async () => {
    const db = await db3();
    const f = fakeFetch(routes);
    await backfillWikidata(db, f, { now: 1000, log: () => {} });
    expect(f.calls.some((u) => u.includes("P2722%3D6"))).toBe(false);
    expect(f.calls.some((u) => u.includes("P2722%3D7"))).toBe(false);
    expect((await db.all<{ view: string }>("SELECT view FROM artists WHERE key IN ('twin','done','none')")).every((r) => r.view.includes("stale"))).toBe(true);
  });
});
