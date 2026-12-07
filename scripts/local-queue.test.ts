import { describe, expect, it } from "vitest";
import { sqliteDb } from "../worker/test/sqlite";
import { deezerArtistSearch, deezerTrackDetail, deezerTrackSearch, fakeFetch } from "../worker/sources/__fixtures__/fake";
import { drain, localApi } from "./local-queue";

describe("local queue (first seeding without Cloudflare)", () => {
  it("queues through the Worker's own handlers and drains the queue against the sources", async () => {
    const db = sqliteDb(":memory:", { plans: false });
    const api = localApi(db);
    const r = await api.artists([{ key: "kizo", name: "Kizo", channelIds: [], sampleTitles: ["Hot"] }]);
    expect(r.pending).toEqual(["kizo"]);
    const f = fakeFetch([
      ["search/artist", deezerArtistSearch([{ id: 5, name: "Kizo" }])],
      ["search/track", deezerTrackSearch([{ id: 50, title: "Hot", artistId: 5, artist: "Kizo" }])],
      ["/track/50", deezerTrackDetail(50, 5, "Kizo")],
      ["/related", { data: [] }],
      ["ws/2/recording", { recordings: [] }],
      ["list=search", { query: { search: [] } }],
    ]);
    const lines: string[] = [];
    const s = await drain(db, f, {}, { log: (l) => lines.push(l), sleep: async () => {} });
    expect(s.processed).toBeGreaterThanOrEqual(1);
    expect(await db.all("SELECT key FROM queue")).toEqual([]);
    expect((await api.artists([{ key: "kizo", name: "Kizo", channelIds: [], sampleTitles: ["Hot"] }])).done[0]).toMatchObject({ key: "kizo", fans: expect.any(Number) });
    expect(lines.at(-1)).toMatch(/koniec/);
  });
});
