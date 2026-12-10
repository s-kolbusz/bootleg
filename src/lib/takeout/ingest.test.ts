import { describe, expect, it } from "vitest";
import { asFile, fmt, makeDays, makeHtml, makeJson, makeSearchHtml, makeZip } from "../__fixtures__/synthetic";
import { parseTakeout, TakeoutError } from "../takeoutClient";
import { TakeoutEngine } from "./engine";
import { ingestTakeout } from "./ingest";

const YEAR_START = new Date(2026, 0, 10);
// 40 days x 5 plays = 200 plays across Jan-Feb 2026
const history = (format = fmt.en) => makeDays(YEAR_START, 40, 5, format);
const fakeVideo = new Uint8Array(4096).map((_, i) => (i * 7919) % 251);

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "resolved";
  } catch (e) {
    return e instanceof TakeoutError ? e.code : `other: ${String(e)}`;
  }
}

describe("finding the history", () => {
  it("reads only the watch history from a zip, ignoring search history and media", async () => {
    const zip = makeZip({
      "Takeout/YouTube and YouTube Music/history/search-history.html": makeSearchHtml(["lofi", "news"], fmt.en(YEAR_START)),
      "Takeout/YouTube and YouTube Music/history/watch-history.html": makeHtml(history()),
      "Takeout/YouTube and YouTube Music/videos/clip.mp4": fakeVideo,
    });
    const s = await parseTakeout([asFile(zip, "takeout-20260101T000000Z-001.zip")]);
    expect(s.dataset.overview.valid_plays).toBe(200);
    expect(s.info.sourceFiles).toEqual(["takeout-20260101T000000Z-001.zip › Takeout/YouTube and YouTube Music/history/watch-history.html"]);
    expect(s.info.historyEntriesFound).toBe(1);
    expect(s.info.coverage.monthsInYear).toBe(2);
    s.dispose();
  });

  it("finds the history in whichever part of a multi-part export has it", async () => {
    const part1 = makeZip({ "Takeout/YouTube and YouTube Music/videos/a.mp4": fakeVideo });
    const part2 = makeZip({ "Takeout/YouTube i YouTube Music/historia/historia oglądania.html": makeHtml(history(fmt.pl), "Obejrzano") });
    const s = await parseTakeout([asFile(part1, "takeout-001.zip"), asFile(part2, "takeout-002.zip")]);
    expect(s.info.sourceFiles[0]).toMatch(/^takeout-002\.zip › /);
    expect(s.info.year).toBe(2026);
    expect(s.dataset.overview.valid_plays).toBe(200);
  });

  it("merges histories found in several parts without double counting", async () => {
    const all = history();
    const a = makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(all.slice(0, 150)) });
    const b = makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(all.slice(100)) });
    const s = await parseTakeout([asFile(a, "a.zip"), asFile(b, "b.zip")]);
    expect(s.info.historyEntriesFound).toBe(2);
    expect(s.dataset.overview.valid_plays).toBe(200);
  });

  it("recognizes files by content: localized names, no extension, loose JSON and HTML", async () => {
    const zip = makeZip({ "Takeout/YouTube und YouTube Music/Verlauf/Wiedergabeverlauf.json": makeJson(history(fmt.iso), (t) => `${t} angesehen`) });
    const s1 = await parseTakeout([asFile(zip, "download")]);
    expect(s1.dataset.top_tracks[0].title).toMatch(/^[A-Za-z ]+ Song \d$/);
    const s2 = await parseTakeout([asFile(makeHtml(history(fmt.de)), "file")]);
    expect(s2.dataset.overview.valid_plays).toBe(200);
    const s3 = await parseTakeout([asFile(makeJson(history(fmt.iso)), "watch-history.json")]);
    expect(s3.dataset.overview.valid_plays).toBe(200);
  });

  it("keeps the parsed history for recompute without re-reading", async () => {
    const plays = history();
    // 20 regular-YouTube music videos from a "- Topic" channel
    const extra = makeDays(new Date(2026, 0, 12), 20, 1).map((p, i) => ({ ...p, app: "yt" as const, videoId: `ytvid${i}`, time: fmt.en(new Date(2026, 0, 12 + i, 23, 0)) }));
    const s = await parseTakeout([asFile(makeHtml([...plays, ...extra]), "watch-history.html")]);
    expect(s.info.regularYtPlays).toBe(20);
    const ytmOnly = await s.recompute({ includeRegularYt: false });
    expect(ytmOnly.overview.valid_plays).toBe(200);
    expect(ytmOnly.overview.yt_music_plays).toBe(0);
    expect(ytmOnly.meta.year).toBe(2026);
    s.dispose();
    expect(await codeOf(s.recompute({ includeRegularYt: true }))).toBe("aborted");
  });
});

describe("errors", () => {
  it("too-few-plays for an empty or tiny history", async () => {
    expect(await codeOf(parseTakeout([asFile(makeHtml([]), "watch-history.html")]))).toBe("too-few-plays");
    expect(await codeOf(parseTakeout([asFile("[]", "watch-history.json")]))).toBe("too-few-plays");
    expect(await codeOf(parseTakeout([asFile(makeHtml(history().slice(0, 20)), "watch-history.html")]))).toBe("too-few-plays");
  });

  it("no-history when a Takeout has no watch history", async () => {
    const zip = makeZip({ "Takeout/YouTube/history/search-history.html": makeSearchHtml(["a", "b"], fmt.en(YEAR_START)) });
    expect(await codeOf(parseTakeout([asFile(zip, "takeout.zip")]))).toBe("no-history");
  });

  it("not-takeout for unrelated files", async () => {
    expect(await codeOf(parseTakeout([asFile("hello world", "notes.txt")]))).toBe("not-takeout");
    expect(await codeOf(parseTakeout([asFile(makeZip({ "photo.jpg": fakeVideo }), "photos.zip")]))).toBe("not-takeout");
    expect(await codeOf(parseTakeout([]))).toBe("not-takeout");
  });

  it("read-failed for a truncated zip", async () => {
    const zip = makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(history()) });
    expect(await codeOf(parseTakeout([asFile(zip.slice(0, zip.length - 30), "takeout.zip")]))).toBe("read-failed");
  });

  it("unsupported-format when timestamps cannot be read", async () => {
    const plays = history().map((p) => ({ ...p, time: "il y a longtemps" }));
    expect(await codeOf(parseTakeout([asFile(makeHtml(plays), "watch-history.html")]))).toBe("unsupported-format");
  });

  it("aborted when the signal fires", async () => {
    const ac = new AbortController();
    ac.abort();
    expect(await codeOf(parseTakeout([asFile(makeHtml(history()), "w.html")], { signal: ac.signal }))).toBe("aborted");
    const ac2 = new AbortController();
    const p = new TakeoutEngine().parse([asFile(makeHtml(history()), "w.html")], {
      signal: ac2.signal,
      onProgress: () => ac2.abort(),
    });
    expect(await codeOf(p)).toBe("aborted");
  });

  it("reports progress through the stages", async () => {
    const stages: string[] = [];
    let last = 0;
    let monotonic = true;
    await parseTakeout([asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(history()) }), "t.zip")], {
      onProgress: (p) => {
        if (stages[stages.length - 1] !== p.stage) stages.push(p.stage);
        if (p.pct < last) monotonic = false;
        last = p.pct;
      },
    });
    expect(stages).toEqual(["unzip", "read", "compute", "done"]);
    expect(monotonic).toBe(true);
    expect(last).toBe(1);
  });
});

describe("ingestTakeout: history, searches and CSV files", () => {
  const HIST = "Takeout/YouTube i YouTube Music/historia/";
  const PL = "Takeout/YouTube i YouTube Music/playlisty/";
  const csvPlaylist = (rows: [string, string][]) =>
    "Identyfikator filmu,Sygnatura czasowa utworzenia filmu z playlisty\n" + rows.map((r) => r.join(",")).join("\n") + "\n\n\n";
  const LIB =
    'Identyfikator filmu,Song Title,Album Title,Artist Name 1,Artist Name 2\n' +
    'abcdefghijk,"Talk, of the Town","Album ""X""\nDeluxe",Fred again..,Jozzy\n';
  const PL_INDEX =
    "Identyfikator playlisty,Tytuł playlisty (oryginalny),Widoczność playlisty\nPLaaa,chill,Prywatna\nPLbbb,Watch later,Prywatna\n";

  const fullZip = () =>
    makeZip({
      [HIST + "historia oglądania.html"]: makeHtml(history(fmt.pl), "Obejrzano"),
      [HIST + "historia_wyszukiwania.html"]: makeSearchHtml(["fred again"], "5 gru 2026, 23:18:10 CET"),
      ["Takeout/YouTube i YouTube Music/muzyka (biblioteka i przesłane)/music library songs.csv"]: LIB,
      [PL + "chill-filmy.csv"]: csvPlaylist([["aaaaaaaaaaa", "2026-01-02T10:00:00+00:00"]]),
      [PL + "Watch later-filmy.csv"]: csvPlaylist([["bbbbbbbbbbb", "2026-01-02T10:00:00+00:00"]]),
      [PL + "playlist(y).csv"]: PL_INDEX,
      ["Takeout/YouTube i YouTube Music/kanał/kanał.csv"]: "Identyfikator kanału,Pierwotna nazwa kanału\nUCxx,Me\n",
    });

  it("reads every source from one zip, skipping Watch later", async () => {
    const r = await ingestTakeout([asFile(fullZip(), "takeout.zip")]);
    expect(r.watch).toHaveLength(1);
    expect(r.watch[0].blocks).toHaveLength(200);
    expect(r.watch[0].blocks[0].tzLabel).toBe("CET");
    expect(r.searches.map((s) => s.query)).toEqual(["fred again"]);
    expect(r.playlists.map((p) => p.name)).toEqual(["chill-filmy.csv"]);
    expect(r.playlistIndex?.name).toBe("playlist(y).csv");
    expect(r.library?.rows[1]).toEqual(["abcdefghijk", "Talk, of the Town", 'Album "X"\nDeluxe', "Fred again..", "Jozzy"]);
  });

  it("recognizes playlists by shape, not by name", async () => {
    const zip = makeZip({
      [HIST + "h.html"]: makeHtml(history()),
      [PL + "foo.csv"]: csvPlaylist([["aaaaaaaaaaa", "2026-01-02T10:00:00+00:00"]]),
      [PL + "bar.csv"]: "a,b,c\n1,2,3\n",
      [PL + "baz.csv"]: "Video Id,Date\nnot-an-id,2026-01-02T10:00:00+00:00\n",
    });
    const r = await ingestTakeout([asFile(zip, "t.zip")]);
    expect(r.playlists.map((p) => p.name)).toEqual(["foo.csv"]);
  });

  it("skips Watch later in other languages (German export)", async () => {
    const zip = makeZip({
      [HIST + "Wiedergabeverlauf.html"]: makeHtml(history(fmt.de)),
      [PL + "Später ansehen-videos.csv"]: "Video-ID,Zeitstempel\naaaaaaaaaaa,2026-01-02T10:00:00+00:00\n",
      [PL + "Lieblinge-videos.csv"]: "Video-ID,Zeitstempel\nbbbbbbbbbbb,2026-01-02T10:00:00+00:00\n",
    });
    const r = await ingestTakeout([asFile(zip, "t.zip")]);
    expect(r.playlists.map((p) => p.name)).toEqual(["Lieblinge-videos.csv"]);
    expect(r.watch[0].blocks[0].tzLabel).toBe("MEZ");
  });

  it("skips Watch later when the file name is NFD (loose files from macOS)", async () => {
    const files = [
      asFile(makeHtml(history(fmt.pl), "Obejrzano"), "historia oglądania.html"),
      asFile(csvPlaylist([["aaaaaaaaaaa", "2026-01-02T10:00:00+00:00"]]), "Später ansehen-videos.csv".normalize("NFD")),
      asFile(csvPlaylist([["bbbbbbbbbbb", "2026-01-02T10:00:00+00:00"]]), "À regarder plus tard-vidéos.csv".normalize("NFD")),
      asFile(csvPlaylist([["ccccccccccc", "2026-01-02T10:00:00+00:00"]]), "chill-filmy.csv"),
    ];
    const r = await ingestTakeout(files);
    expect(r.playlists.map((p) => p.name)).toEqual(["chill-filmy.csv"]);
  });

  it("loose files work like a zip", async () => {
    const files = [
      asFile(makeHtml(history(fmt.pl), "Obejrzano"), "historia oglądania.html"),
      asFile(makeSearchHtml(["fred again"], "5 gru 2026, 23:18:10 CET"), "historia_wyszukiwania.html"),
      asFile(LIB, "music library songs.csv"),
      asFile(csvPlaylist([["aaaaaaaaaaa", "2026-01-02T10:00:00+00:00"]]), "chill-filmy.csv"),
      asFile(csvPlaylist([["bbbbbbbbbbb", "2026-01-02T10:00:00+00:00"]]), "Watch later-filmy.csv"),
      asFile(PL_INDEX, "playlist(y).csv"),
    ];
    const loose = await ingestTakeout(files);
    const zipped = await ingestTakeout([asFile(fullZip(), "takeout.zip")]);
    expect(loose.watch[0].blocks).toEqual(zipped.watch[0].blocks);
    expect(loose.searches).toEqual(zipped.searches);
    expect(loose.library?.rows).toEqual(zipped.library?.rows);
    expect(loose.playlists.map((p) => p.rows)).toEqual(zipped.playlists.map((p) => p.rows));
  });

  it("searches without a watch history is still no-history", async () => {
    const zip = makeZip({ [HIST + "historia_wyszukiwania.html"]: makeSearchHtml(["a"], "5 gru 2026, 23:18:10 CET") });
    expect(await codeOf(ingestTakeout([asFile(zip, "t.zip")]))).toBe("no-history");
  });

  it("the same zip twice gives each playlist once", async () => {
    const r = await ingestTakeout([asFile(fullZip(), "a.zip"), asFile(fullZip(), "b.zip")]);
    expect(r.playlists.map((p) => p.name)).toEqual(["chill-filmy.csv"]);
  });

  it("keeps several histories apart, one per file", async () => {
    const a = makeZip({ [HIST + "h.html"]: makeHtml(history()) });
    const b = makeZip({ [HIST + "h.json"]: makeJson(history(fmt.iso)) });
    const r = await ingestTakeout([asFile(a, "a.zip"), asFile(b, "b.zip")]);
    expect(r.watch.map((w) => w.blocks.length)).toEqual([200, 200]);
    expect(r.watch[1].blocks[0].timeIsUtc).toBe(true);
    expect(r.watch[1].blocks[0].title).toMatch(/Song/);
    expect(r.watch[1].blocks[0].title).not.toMatch(/^Watched/);
  });
});
