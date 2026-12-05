import { warmTakeout } from "./takeoutClient";

let done = false;

/**
 * Everything the app needs after the upload step, loaded ahead of time:
 * the parser (an idle worker), the player and its lazy views, and the image
 * export. After this, a file can be counted and the cards shown with the
 * network switched off.
 */
export function warmForOffline(): void {
  warmTakeout();
  if (done) return;
  done = true;
  const ignore = () => {
    done = false;
  };
  Promise.all([
    import("../player/Player"),
    import("../components/StatsView"),
    import("../components/CompareView"),
    import("./exportStory"),
    import("jszip"),
  ]).catch(ignore);
  // Fonts load on first use; the cards use weights and Polish glyphs the setup screens don't.
  if (typeof document !== "undefined" && document.fonts) {
    const faces = [
      ...[600, 700, 800, 900].map((w) => `${w} 16px Outfit`),
      ...[500, 600, 700, 800].map((w) => `${w} 16px "Plus Jakarta Sans"`),
    ];
    for (const f of faces) document.fonts.load(f, "Aa1 ąęłśżź").catch(() => undefined);
  }
}
