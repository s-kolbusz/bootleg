import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getPersonalityRoast } from "../lib/roastCopy";

export function Slide10Personality({
  data,
  theme,
  lang,
  tone = "classic",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
}) {
  const { competitive, flags, overview, skip_insights, listening_personality } = data;
  const victims = (skip_insights.brutal_victims || []).slice(0, 2);
  const roast = tone === "roast" ? getPersonalityRoast(data, lang) : null;
  // "0% one-play artists" is not a stat worth a tile: show how much of the year went to #1 instead.
  const topArtist = data.top_artists[0];
  const topSharePct = topArtist ? Math.round((100 * topArtist.plays) / Math.max(1, overview.valid_plays)) : 0;
  const swapGhostTile = competitive.ghosting_pct === 0 && Boolean(topArtist) && topSharePct > 0;

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Zone A: Archetype Headline */}
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div
            style={{ color: theme.secondary }}
            className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
          >
            {lang === "pl" ? "TWÓJ ARCHETYP MUZYCZNY" : "YOUR MUSIC ARCHETYPE"}
          </div>
          <span
            style={{ backgroundColor: theme.secondary, color: "#111216" }}
            className="px-4 py-1.5 rounded-full font-display font-black text-[18px] leading-[1.2] tracking-[0.1em] uppercase shrink-0"
          >
            {listening_personality.code}
          </span>
        </div>
        <h2 className="font-display font-black text-[60px] leading-[0.96] tracking-[-0.03em] mt-3">
          {lang === "pl" ? listening_personality.pl.title : listening_personality.en.title}
        </h2>
        <p style={{ color: theme.textMuted }} className="font-sans text-[24px] font-semibold leading-snug mt-2">
          {roast ? roast.tagline : lang === "pl" ? listening_personality.pl.tagline : listening_personality.en.tagline}
        </p>
      </div>

      {/* Score Pair Bento Row (100% real ratios) */}
      <div className="shrink-0 grid grid-cols-2 gap-4">
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="rounded-[28px] p-6 flex flex-col justify-between gap-2"
        >
          <div className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase opacity-85">
            {lang === "pl" ? "CIERPLIWOŚĆ DO BITU" : "PATIENCE FOR THE BEAT"}
          </div>
          <div className="font-display font-black text-[68px] leading-[0.92] tracking-[-0.03em] tabular-nums">
            {fmtDec(overview.completion_rate_pct, lang)}%
          </div>
          <div className="font-sans text-[23px] font-semibold opacity-90">
            {lang === "pl" ? "Utwory dostały szansę po 30 s" : "Played past 30s, zero panic"}
          </div>
        </div>

        <div
          style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
          className="rounded-[28px] p-6 flex flex-col justify-between gap-2"
        >
          <div
            style={{ color: theme.secondary }}
            className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
          >
            {swapGhostTile
              ? lang === "pl"
                ? "GOING STEADY" /* TODO-PL: card 10 tile kicker shown instead of "NA JEDNĄ RANDKĘ" when 0% of artists were played once. The tile then shows the #1 artist's share of all plays. Uppercase, 1-3 words, dating metaphor: going steady / a steady relationship. */
                : "GOING STEADY"
              : lang === "pl"
              ? "NA JEDNĄ RANDKĘ"
              : "ARTIST GHOSTING"}
          </div>
          <div className="font-display font-black text-[68px] leading-[0.92] tracking-[-0.03em] tabular-nums">
            {swapGhostTile ? topSharePct : competitive.ghosting_pct}%
          </div>
          <div className="font-sans text-[23px] font-semibold text-white/80 line-clamp-2">
            {swapGhostTile
              ? lang === "pl"
                ? `of all plays: ${topArtist.name}` /* TODO-PL: card 10 tile caption under the #1 artist's share of plays (e.g. "76%"). Slot: artist name, which cannot be inflected (keep it after a colon or in the nominative; it may be 40 characters long). Meaning: of all plays went to <artist>. */
                : `of all plays: ${topArtist.name}`
              : lang === "pl"
              ? `${fmtNum(overview.one_play_artists, lang)} ${plPlural(overview.one_play_artists, "wykonawca na jedną randkę", "wykonawców na jedną randkę", "wykonawców na jedną randkę")}`
              : `${fmtNum(overview.one_play_artists, lang)} on one date only`}
          </div>
        </div>
      </div>

      {/* Red Flag + Green Flag Equal Stack */}
      <div className="flex-1 min-h-0 grid grid-rows-2 gap-4">
        <div className="rounded-[30px] p-7 bg-[#381020] border border-[#FF4775]/55 text-white flex flex-col justify-center gap-3.5">
          <span className="inline-block self-start px-4 py-1.5 rounded-full bg-[#FF4775]/20 font-display text-[21px] font-black leading-[1.15] tracking-[0.08em] uppercase text-[#FF7A9C]">
            {lang === "pl" ? "CZERWONA FLAGA" : "RED FLAG"}
          </span>
          <p className="font-display font-extrabold text-[36px] leading-[1.2] tracking-[-0.02em]">
            {roast ? roast.redFlag : lang === "pl" ? flags.red_flag_pl : flags.red_flag_en}
          </p>
        </div>

        <div className="rounded-[30px] p-7 bg-[#0D2E26] border border-[#2EF2C9]/55 text-white flex flex-col justify-center gap-3.5">
          <span className="inline-block self-start px-4 py-1.5 rounded-full bg-[#2EF2C9]/20 font-display text-[21px] font-black leading-[1.15] tracking-[0.08em] uppercase text-[#2EF2C9]">
            {lang === "pl" ? "ZIELONA FLAGA" : "GREEN FLAG"}
          </span>
          <p className="font-display font-extrabold text-[36px] leading-[1.2] tracking-[-0.02em]">
            {roast ? roast.greenFlag : lang === "pl" ? flags.green_flag_pl : flags.green_flag_en}
          </p>
        </div>
      </div>

      {/* Brutal <5s Skips Footer */}
      <div
        style={{ backgroundColor: theme.surface }}
        className="shrink-0 rounded-[28px] px-7 py-5 flex items-center justify-between gap-4"
      >
        <div className="min-w-0">
          <div
            style={{ color: theme.secondary }}
            className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase"
          >
          {lang === "pl" ? "„DALEJ” PRZED 5. SEKUNDĄ" : "INSTANT NOPE (UNDER 5 SECONDS)"}
          </div>
          {victims.length > 0 && (
            <div style={{ color: theme.textMuted }} className="font-sans text-[24px] font-semibold mt-1.5 truncate">
              {victims.map((v) => `${v.artist} - ${v.title} (${v.skips}x)`).join(" · ")}
            </div>
          )}
        </div>
        <span className="font-display font-black text-[60px] leading-[0.95] tracking-[-0.03em] tabular-nums shrink-0">
          {fmtNum(overview.brutal_skips_5s, lang)}x
        </span>
      </div>
    </div>
  );
}
