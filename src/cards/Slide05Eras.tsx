import type { Lang, PosterPalette, Tone, TrackRecord, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, formatMicrogenreLabel, plPlural } from "../lib/i18n";
import { getErasRoastHeadline } from "../lib/roastCopy";

export function Slide05Eras({
  data,
  theme,
  lang,
  onSelectTrack,
  tone = "roast",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  onSelectTrack?: (track: TrackRecord) => void;
  tone?: Tone;
}) {
  const { competitive, overview } = data;
  const tb = competitive.oldest_throwback;
  const freshPct = Math.round(overview.fresh_2025_2026_pct);

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-4">
          <span
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
            className="px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
          >
            {lang === "pl"
              ? `WIEK MUZYCZNY · ${competitive.listening_age} ${plPlural(competitive.listening_age, "ROK", "LATA", "LAT")}`
              : `LISTENING AGE · ${competitive.listening_age}`}
          </span>
          {tb && (
            <span className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.06em] uppercase opacity-85 truncate">
              {lang === "pl" ? `NOSTALGIA ROKU · ${tb.artist} (${tb.year})` : `TIME CAPSULE · ${tb.artist} (${tb.year})`}
            </span>
          )}
        </div>

        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {tone === "roast"
            ? getErasRoastHeadline(lang)
            : lang === "pl"
            ? "Trzy fazy jednego roku"
            : "Three eras, zero chill"}
        </h2>
        <p className="font-sans text-[23px] font-semibold opacity-80 mt-2 truncate">
          {lang === "pl"
            ? competitive.listening_age_basis_pl || `${freshPct}% premier 2025-26`
            : competitive.listening_age_basis_en || `${freshPct}% 2025-26 releases`}
        </p>
      </div>

      {/* Zone B: 3 Equal Seasonal Bento Rows */}
      <div className="flex-1 min-h-0 grid grid-rows-3 gap-4">
        {data.eras.map((era, idx) => {
          const isDarkBlock = idx === 1;
          const rawSub = lang === "pl" ? era.sub_pl : era.sub_en;
          const formattedSub = rawSub
            ? rawSub
                .split(" · ")
                .map((part) => formatMicrogenreLabel(part))
                .join(" · ")
            : "";
          const breakout = era.breakout_artist || era.top_artist;

          return (
            <div
              key={era.id}
              style={{
                backgroundColor: isDarkBlock ? theme.surfaceStrong : theme.surface,
                color: isDarkBlock ? "#FFFFFF" : theme.text,
              }}
              className="rounded-[32px] p-8 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-4">
                <span
                  style={{
                    backgroundColor: isDarkBlock ? theme.secondary : theme.accent,
                    color: isDarkBlock ? "#111216" : theme.accentText,
                  }}
                  className="px-5 py-2 rounded-full font-display font-black text-[22px] leading-[1.2] tracking-[0.06em] uppercase shrink-0"
                >
                  {lang === "pl" ? era.months_pl : era.months_en}
                </span>
                <span className="font-display font-extrabold text-[23px] opacity-90 tabular-nums truncate">
                  {fmtNum(era.minutes, lang)} min
                  {era.top_artist
                    ? ` · ${lang === "pl" ? "Lider:" : "Top:"} ${era.top_artist.name} (${era.top_artist_season_plays || era.top_artist.plays}x)`
                    : ""}
                </span>
              </div>

              <div>
                <div className="font-display font-black text-[46px] leading-[1.06] tracking-[-0.025em]">
                  {lang === "pl" ? era.title_pl : era.title_en}
                </div>
                {formattedSub && (
                  <div className="font-sans text-[25px] font-semibold opacity-85 mt-2 truncate">
                    {formattedSub}
                  </div>
                )}
              </div>

              <div
                style={{
                  borderColor: isDarkBlock ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)",
                }}
                className="flex items-center justify-between gap-4 pt-5 border-t"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar
                    src={breakout?.image}
                    name={breakout?.name || "YT"}
                    size={104}
                    theme={theme}
                    rounded="full"
                  />
                  <div className="min-w-0">
                    <div className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.06em] uppercase opacity-75">
                      {era.breakout_year_share_pct
                        ? lang === "pl"
                          ? `FAZA SEZONU · ${era.breakout_year_share_pct}% ROKU`
                          : `SEASON PHASE · ${era.breakout_year_share_pct}% OF YR`
                        : lang === "pl"
                        ? "LIDER SEZONU"
                        : "ERA LEADER"}
                    </div>
                    <div className="font-display font-black text-[32px] leading-tight truncate mt-0.5">
                      {breakout?.name}
                    </div>
                  </div>
                </div>

                {era.top_track && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (era.top_track) onSelectTrack?.(era.top_track);
                    }}
                    className="flex items-center gap-4 min-w-0 max-w-[440px] text-left cursor-pointer"
                  >
                    <div className="text-right min-w-0">
                      <div className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.06em] uppercase opacity-75">
                        {lang === "pl" ? "HYMN FAZY" : "ERA ANTHEM"}
                      </div>
                      <div className="font-display font-black text-[32px] leading-tight truncate mt-0.5">
                        {era.top_track.title}
                      </div>
                    </div>
                    <MediaAvatar
                      src={era.top_track.cover}
                      name={era.top_track.title}
                      size={104}
                      theme={theme}
                      rounded="2xl"
                    />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
