import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, plPlural } from "../lib/i18n";
import { getDiscoveriesRoast } from "../lib/roastCopy";

export function Slide11Discoveries({
  data,
  theme,
  lang,
  tone = "roast",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
}) {
  const breakthroughs = data.breakthrough_artists.slice(0, 3);
  const veterans = data.veteran_artists.slice(0, 3);
  const roastDisc = tone === "roast" ? getDiscoveriesRoast(lang) : null;

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div
          style={{ color: theme.accent }}
          className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
        >
          {lang === "pl" ? "ARCHIWUM 2022 - 2026" : "ARCHIVE 2022 - 2026"}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {roastDisc ? roastDisc.headline : lang === "pl" ? "Nowe obsesje kontra stała ekipa" : "New flames vs 5-year OGs"}
        </h2>
      </div>

      {/* Zone B: Two Balanced 50/50 Bento Blocks */}
      <div className="flex-1 min-h-0 grid grid-rows-2 gap-4">
        {/* Breakthroughs */}
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="rounded-[32px] p-7 flex flex-col"
        >
          <div className="font-display text-[19px] font-black leading-[1.2] tracking-[0.08em] uppercase opacity-85 shrink-0">
            {roastDisc
              ? roastDisc.breakthroughsKicker
              : lang === "pl"
              ? "ZADEBIUTOWALI W 2026 · OD ZERA DO OBSESJI"
              : "2026 BREAKTHROUGHS · ZERO TO OBSESSED"}
          </div>
          <div className="flex-1 min-h-0 grid grid-rows-3 gap-3 mt-4">
            {breakthroughs.map((a) => (
              <div
                key={a.name}
                style={{ backgroundColor: "rgba(0,0,0,0.08)" }}
                className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar src={a.image} name={a.name} size={120} theme={theme} rounded="2xl" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[40px] leading-[1.08] tracking-[-0.02em] truncate">
                      {a.name}
                    </div>
                    <div className="font-sans text-[24px] font-semibold opacity-80 truncate mt-0.5">
                      {lang === "pl" ? a.primary_genre_pl : a.primary_genre_en}
                    </div>
                  </div>
                </div>
                <div className="font-display font-black text-[50px] leading-none shrink-0 tabular-nums">
                  {fmtNum(a.plays, lang)}x
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Veterans */}
        <div
          style={{ backgroundColor: theme.surface }}
          className="rounded-[32px] p-7 flex flex-col"
        >
          <div
            style={{ color: theme.secondary }}
            className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0"
          >
            {roastDisc
              ? roastDisc.veteransKicker
              : lang === "pl"
              ? "WETERANI · 5 LAT BEZ ROZWODU (2022 - 2026)"
              : "VETERANS · 5 YEARS ZERO BREAKUP (2022 - 2026)"}
          </div>
          <div className="flex-1 min-h-0 grid grid-rows-3 gap-3 mt-4">
            {veterans.map((a) => (
              <div
                key={a.name}
                style={{
                  backgroundColor: theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)",
                }}
                className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar src={a.image} name={a.name} size={120} theme={theme} rounded="full" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[40px] leading-[1.08] tracking-[-0.02em] truncate">
                      {a.name}
                    </div>
                    <div style={{ color: theme.textMuted }} className="font-sans text-[24px] font-semibold mt-0.5 truncate">
                      {a.years_count}{" "}
                      {lang === "pl" ? plPlural(a.years_count || 5, "rok", "lata", "lat") : "years"} ·{" "}
                      {fmtNum(a.plays, lang)}x {lang === "pl" ? "w 2026" : "in 2026"}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display font-black text-[50px] leading-none tabular-nums">
                    {fmtNum(a.alltime_plays, lang)}x
                  </div>
                  <div style={{ color: theme.textMuted }} className="font-display text-[21px] font-bold mt-1">
                    {lang === "pl" ? "łącznie" : "all-time"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
