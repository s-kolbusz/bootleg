/**
 * Screenshot every card of the dev gallery (/#gallery) at 540×960 (cards are
 * rendered at 1080×1920 and scaled by 0.5).
 *
 *   VITE_GALLERY=1 pnpm exec vite build --outDir /tmp/gallery-dist
 *   pnpm exec vite preview --outDir /tmp/gallery-dist --port 5299 &
 *   PLAYWRIGHT_DIR=<dir with node_modules/playwright> [CHROME=<exe>] \
 *     node scripts/gallery/capture.cjs <outDir> [baseUrl=http://localhost:5299/] [datasetFilter]
 *
 * (Against the dev server, /#gallery works without VITE_GALLERY.)
 * Matrix: every dataset in PL roast; PL classic and EN roast for a-light and b-us-pop.
 * Files: <outDir>/<dataset>-<lang>-<tone>-<NN>.png
 */
const path = require("node:path");
const fs = require("node:fs");

const pwPath = process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, "node_modules", "playwright") : "playwright";
const { chromium } = require(pwPath);

const outDir = process.argv[2];
const base = process.argv[3] || "http://localhost:5299/";
const filter = process.argv[4] || "";
if (!outDir) {
  console.error("usage: node scripts/gallery/capture.cjs <outDir> [baseUrl] [datasetFilter]");
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(`${base}#gallery`);
  const index = await page.evaluate(() => fetch("/gallery/index.json").then((r) => r.json()));
  const jobs = [];
  for (const e of index) {
    if (filter && !e.id.includes(filter)) continue;
    jobs.push([e.id, "pl", "roast"]);
    if (e.id === "a-light" || e.id === "b-us-pop") {
      jobs.push([e.id, "pl", "classic"]);
      jobs.push([e.id, "en", "roast"]);
    }
  }

  let n = 0;
  for (const [ds, lang, tone] of jobs) {
    await page.goto(`${base}#gallery?ds=${ds}&lang=${lang}&tone=${tone}&cw=wrapped-mix&fmt=stories&quiz=0`);
    await page.reload();
    await page.waitForSelector('#gallery-ready[data-ready="1"]', { timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((img) =>
          img.complete
            ? null
            : new Promise((r) => {
                img.addEventListener("load", r, { once: true });
                img.addEventListener("error", r, { once: true });
              })
        )
      );
    });
    await page.waitForTimeout(250);
    const cards = await page.$$("[data-card]");
    for (const card of cards) {
      const num = String(await card.getAttribute("data-card")).padStart(2, "0");
      await card.screenshot({ path: path.join(outDir, `${ds}-${lang}-${tone}-${num}.png`) });
      n++;
    }
  }
  await browser.close();
  console.log(`captured ${n} cards into ${outDir}`);
  if (errors.length) console.log("page errors:\n  " + [...new Set(errors)].join("\n  "));
})();
