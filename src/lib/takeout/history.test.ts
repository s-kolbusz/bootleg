import { describe, expect, it } from "vitest";
import { makeSearchHtml } from "../__fixtures__/synthetic";
import { createSearchParser, jsonItemToBlock, looksLikeWatchHistory, parseHtmlBlock, sniffHistory } from "./history";

const HTML_CELL =
  '<div class="mdl-grid"><div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">YouTube Music<br></p></div>' +
  '<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Obejrzano&nbsp;<a href="https://music.youtube.com/watch?v=abcdefghijk">tylko kochaj mnie</a><br>' +
  '<a href="https://www.youtube.com/channel/UCgL-COdtrC4nhUkBie4vBDA">Zalia - Topic</a><br>5 gru 2026, 23:18:10 CET<br></div>' +
  '<div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption"><b>Produkty:</b><br>&emsp;YouTube<br><b>Dlaczego to widzisz</b><br>&emsp;x</div></div>';

describe("watch entries carry channel and timezone", () => {
  it("HTML entry: channel URL, timezone label, wall-clock time", () => {
    const b = parseHtmlBlock(HTML_CELL)!;
    expect(b.channelUrl).toBe("https://www.youtube.com/channel/UCgL-COdtrC4nhUkBie4vBDA");
    expect(b.tzLabel).toBe("CET");
    expect(b.timeIsUtc).toBe(false);
    expect(b.artistRaw).toBe("Zalia - Topic");
  });

  it("JSON entry: channel URL from subtitles, UTC time", () => {
    const b = jsonItemToBlock({
      header: "YouTube Music",
      title: "Obejrzano: tylko kochaj mnie",
      titleUrl: "https://music.youtube.com/watch?v=abcdefghijk",
      subtitles: [{ name: "Zalia - Topic", url: "https://www.youtube.com/channel/UCgL-COdtrC4nhUkBie4vBDA" }],
      time: "2026-12-05T22:18:10.555Z",
    })!;
    expect(b.timeIsUtc).toBe(true);
    expect(b.tzLabel).toBeNull();
    expect(b.channelUrl).toBe("https://www.youtube.com/channel/UCgL-COdtrC4nhUkBie4vBDA");
  });
});

describe("search history parser", () => {
  it("HTML: query from the search link, decoded", () => {
    const p = createSearchParser("html");
    p.push(makeSearchHtml(["fred again", "kaz bałagane"], "5 gru 2026, 23:18:10 CET"));
    const out = p.end();
    expect(out.map((s) => s.query)).toEqual(["fred again", "kaz bałagane"]);
    expect(out[0].tzLabel).toBe("CET");
    expect(out[0].timeIsUtc).toBe(false);
    expect(out[0].timeRaw).toBe("5 gru 2026, 23:18:10 CET");
  });

  it("HTML: plus signs in the URL are spaces", () => {
    const html = makeSearchHtml(["x"], "5 gru 2026, 23:18:10 CET").replace("search_query=x", "search_query=fred+again");
    const p = createSearchParser("html");
    p.push(html);
    expect(p.end()[0].query).toBe("fred again");
  });

  it("JSON: query from titleUrl; non-search items ignored", () => {
    const p = createSearchParser("json");
    p.push(
      JSON.stringify([
        { header: "YouTube", title: "Szukano: fred again", titleUrl: "https://www.youtube.com/results?search_query=fred+again", time: "2026-12-05T00:34:19.197Z" },
        { header: "Zapytaj YouTube Music", title: "Zapytano", time: "2026-12-05T00:34:19.197Z" },
      ])
    );
    const out = p.end();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ query: "fred again", timeIsUtc: true, tzLabel: null });
  });
});

describe("sniffing the real JSON export", () => {
  // Google writes "=" in URLs as = inside the JSON text
  it("finds search links written as \\u003d", () => {
    const raw = '[{\n  "header": "YouTube",\n  "title": "Szukano: fred again",\n  "titleUrl": "https://www.youtube.com/results?search_query\\u003dfred+again",\n  "time": "2026-12-05T00:34:19.197Z"\n}]';
    const s = sniffHistory(raw);
    expect(s).toMatchObject({ kind: "json", searchLinks: 1, watchLinks: 0 });
    expect(looksLikeWatchHistory(s, "historia_wyszukiwania.json")).toBe(false);
  });

  it("finds watch links written as \\u003d", () => {
    const raw = '[{\n  "header": "YouTube Music",\n  "title": "Obejrzano: Song",\n  "titleUrl": "https://music.youtube.com/watch?v\\u003daaaaaaaaaaa",\n  "time": "2026-12-05T00:34:19.197Z"\n}]';
    expect(sniffHistory(raw)).toMatchObject({ watchLinks: 1 });
  });
});

describe("SEB-509 pkt 3: NFD names", () => {
  it("an empty watch history named in NFD (macOS) still counts as found", () => {
    const empty = { kind: "html" as const, watchLinks: 0, searchLinks: 0 };
    expect(looksLikeWatchHistory(empty, "historia oglądania.html".normalize("NFD"))).toBe(true);
  });
});
