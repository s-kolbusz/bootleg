import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { emptySnapshot, loadSnapshot } from "./snapshot";
import type { Manifest } from "./snapshotFormat";

const MANIFEST: Manifest = { id: "abc123abc123", taxonomyVersion: "tv1", builtAt: 0, counts: { artists: 1, tracks: 1, videos: 1 } };
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const html = () => new Response("<!doctype html>", { headers: { "content-type": "text/html; charset=utf-8" } });

function fakeFetch(answer: (url: string) => Response | Promise<Response>) {
  const urls: string[] = [];
  const inits: (RequestInit | undefined)[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    inits.push(init);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      await new Promise((r) => setTimeout(r, 1));
      return await answer(url);
    } finally {
      inFlight--;
    }
  }) as typeof fetch;
  return { f, urls, inits, maxInFlight: () => maxInFlight };
}

const parts = (url: string) => {
  if (url.endsWith("/memory/current.json")) return json(MANIFEST);
  if (url.includes("/memory/parts/a-")) return json(url.includes("a-3.json") ? { kizo: { name: "Kizo", status: "ok", checkedAt: 1 } } : {});
  if (url.includes("/memory/parts/t-")) return json(url.includes("t-0.json") ? { "kizo|hot": { album: "A", status: "ok", checkedAt: 1 } } : {});
  if (url.includes("/memory/parts/v-")) return json(url.includes("v-9.json") ? { abcdefghijk: [200, 5] } : {});
  return html();
};

describe("loadSnapshot", () => {
  it("fetches the manifest without cache, then all 48 parts with ?v=<id>, at most 6 at a time", async () => {
    const t = fakeFetch(parts);
    const s = await loadSnapshot(t.f, "https://x");
    expect(t.urls[0]).toBe("https://x/memory/current.json");
    expect(t.inits[0]?.cache).toBe("no-cache");
    const partUrls = t.urls.slice(1);
    expect(partUrls.length).toBe(48);
    expect(new Set(partUrls).size).toBe(48);
    expect(partUrls.every((u) => /\/memory\/parts\/[atv]-\d+\.json\?v=abc123abc123$/.test(u))).toBe(true);
    expect(t.maxInFlight()).toBeLessThanOrEqual(6);
    expect(s.manifest).toEqual(MANIFEST);
    expect(s.artist("kizo")).toMatchObject({ name: "Kizo" });
    expect(s.track("kizo|hot")).toMatchObject({ album: "A" });
    expect(s.video("abcdefghijk")).toEqual([200, 5]);
    expect(s.artist("nobody")).toBeUndefined();
  });

  it("treats a manifest served as HTML (no snapshot deployed) as an empty snapshot", async () => {
    const t = fakeFetch(() => html());
    const s = await loadSnapshot(t.f);
    expect(s.manifest).toBeNull();
    expect(s.artist("kizo")).toBeUndefined();
    expect(t.urls.length).toBe(1);
  });

  it("throws a retryable ApiError when a part comes back as HTML", async () => {
    const t = fakeFetch((url) => (url.includes("t-5.json") ? html() : parts(url)));
    const e = await loadSnapshot(t.f).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.retryable).toBe(true);
  });

  it("reports progress up to 48/48", async () => {
    const seen: [number, number][] = [];
    await loadSnapshot(fakeFetch(parts).f, "", (d, n) => seen.push([d, n]));
    expect(seen.at(-1)).toEqual([48, 48]);
    expect(seen.every(([, n]) => n === 48)).toBe(true);
    expect(seen.map(([d]) => d)).toEqual([...seen.map(([d]) => d)].sort((a, b) => a - b));
  });
});

describe("emptySnapshot", () => {
  it("knows nothing", () => {
    const s = emptySnapshot();
    expect(s.manifest).toBeNull();
    expect(s.video("abcdefghijk")).toBeUndefined();
  });
});
