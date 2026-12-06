import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fmt, makeHtml, makePlays, makeZip } from "../src/lib/__fixtures__/synthetic";
import { runCli } from "./extract";

const dir = mkdtempSync(join(tmpdir(), "bootleg-extract-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("pnpm extract", () => {
  it("writes the result, a report with every S14 measure and top50-review.csv", async () => {
    const plays = makePlays({ start: new Date(2026, 5, 1, 18), count: 300, format: fmt.pl });
    const zip = join(dir, "takeout.zip");
    writeFileSync(zip, makeZip({ "Takeout/YouTube i YouTube Music/historia/historia oglądania.html": makeHtml(plays, "Obejrzano") }));
    const out = join(dir, "wynik.json");
    const report = join(dir, "raport.md");
    const r = await runCli([zip, "--year", "2026", "--out", out, "--report", report]);

    expect(existsSync(out) && existsSync(report) && existsSync(join(dir, "top50-review.csv"))).toBe(true);
    expect(JSON.parse(readFileSync(out, "utf8")).summaryYear).toBe(2026);
    expect(r.result.report.counts.plays).toBeGreaterThan(0);

    const md = readFileSync(report, "utf8");
    for (const measure of ["Minuty roku", "Odtworzenia", "Przewinięcia", "godziny 0–4", "Wpisy historii", "Release - Topic", "Teledysk połączony", "importów hurtowych", "Potwierdzone wyszukania", "enrichQueue", "Film w tle", "Sesje", "Pętle", "Próba kontrolna", "Długie formy", "Rozmiar wyniku", "Czas"]) {
      expect(md, measure).toContain(measure);
    }

    const csv = readFileSync(join(dir, "top50-review.csv"), "utf8").trim().split("\n");
    expect(csv[0]).toBe("lista,pozycja,wykonawca,tytuł,odtworzenia,ID filmu,surowy kanał,surowy tytuł");
    expect(csv.filter((l) => l.startsWith("wykonawcy,")).length).toBe(5);
    expect(csv.some((l) => l.startsWith("utwory,1,"))).toBe(true);
  });

  it("--golden adds PASS or FAIL for the reference measures", async () => {
    const golden = join(dir, "wzorzec.json");
    writeFileSync(golden, JSON.stringify({ top_artists: [{ name: "Kizo" }], top_tracks: [{ title: "Kizo Song 1", artist: "Kizo" }], overview: { listened_minutes: 1, valid_plays: 1, skips_under_30s: 1 } }));
    const plays = makePlays({ start: new Date(2026, 5, 1, 18), count: 120, format: fmt.pl });
    const zip = join(dir, "g.zip");
    writeFileSync(zip, makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(plays) }));
    await runCli([zip, "--out", join(dir, "g.json"), "--report", join(dir, "g.md"), "--golden", golden]);
    const md = readFileSync(join(dir, "g.md"), "utf8");
    expect(md).toMatch(/\| Top 5 wykonawców \|.*\| (PASS|FAIL) \|/);
    expect(md).toMatch(/\| Odtworzenia \| 1 ±3% \|.*\| FAIL \|/);
  });
});
