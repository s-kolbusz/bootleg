import { describe, expect, it } from "vitest";
import { inChunks } from "../db/db";
import { sqliteDb } from "./sqlite";

describe("sqliteDb", () => {
  it("creates every table of the schema", async () => {
    const db = sqliteDb();
    const rows = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(rows.map((r) => r.name)).toEqual(
      ["artist_similar", "artist_tags", "artist_view", "artists", "channels", "queue", "tracks", "usage", "videos"].sort()
    );
  });
  it("counts rows read", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO videos (id, duration_sec, fetched_at) VALUES (?, ?, ?)", "aaaaaaaaaaa", 200, 1);
    await db.all("SELECT * FROM videos");
    expect(db.rowsRead()).toBe(1);
  });
  it("runs a batch", async () => {
    const db = sqliteDb();
    await db.batch([
      ["INSERT INTO channels (channel_id, artist_key) VALUES (?, ?)", ["UC1", "a"]],
      ["INSERT INTO channels (channel_id, artist_key) VALUES (?, ?)", ["UC2", "b"]],
    ]);
    expect((await db.all("SELECT * FROM channels")).length).toBe(2);
  });
});

describe("inChunks", () => {
  it("splits 250 items into 100 + 100 + 50", () => {
    expect(inChunks(Array.from({ length: 250 }, (_, i) => i)).map((c) => c.length)).toEqual([100, 100, 50]);
  });
});
