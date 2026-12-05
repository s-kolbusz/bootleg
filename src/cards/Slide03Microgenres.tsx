import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { fmtDateShort, fmtNum, formatMicrogenreLabel, plPlural } from "../lib/i18n";
import { getMicrogenresRoastSub } from "../lib/roastCopy";

export function Slide03Microgenres({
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
  const { overview, microgenres, competitive, whiplash_receipts } = data;
  const top5 = microgenres.slice(0, 5);
  const whiplash = whiplash_receipts[0];

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A: Hero Number + Inline Noun */}
      <div className="shrink-0">
        <span
          style={{ backgroundColor: theme.secondary, color: "#111216" }}
          className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {lang === "pl"
            ? `JEDNORAZOWE ZNAJOMOŚCI · ${competitive.ghosting_pct}% NA RAZ`
            : `ARTIST GHOSTING · ${competitive.ghosting_pct}% ONE-PLAY ONLY`}
        </span>

        <div className="flex items-baseline gap-5 mt-3">
          <div className="font-display font-black text-[164px] leading-[0.86] tracking-[-0.05em] tabular-nums shrink-0">
            {fmtNum(overview.total_microgenres, lang)}
          </div>
          <h2 className="font-display font-black text-[40px] leading-[1.02] tracking-[-0.02em]">
            {lang === "pl"
              ? plPlural(overview.total_microgenres, "mikrogatunek", "mikrogatunki", "mikrogatunków")
              : "microgenres"}
          </h2>
        </div>

        <p
          style={{ color: theme.textMuted }}
          className="font-sans text-[25px] leading-[1.34] font-semibold mt-2"
        >
          {tone === "roast"
            ? getMicrogenresRoastSub(data, lang)
            : lang === "pl"
            ? "Algorytm dalej próbuje zgadnąć, jaki masz gust. I dalej nie ma pojęcia."
            : "The algorithm still has no clue what your actual genre is."}
        </p>
      </div>

      {/* Zone B: Top 5 Microgenres + Emotional Whiplash Receipt */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div className="flex-1 min-h-0 grid grid-rows-5 gap-3">
          {top5.map((mg, idx) => {
            const isFirst = idx === 0;
            const label = formatMicrogenreLabel(lang === "pl" ? mg.label_pl : mg.label_en);
            const artistCountText =
              mg.artist_count && lang === "pl"
                ? `${mg.artist_count} ${plPlural(mg.artist_count, "artysta", "artystów", "artystów")} · `
                : mg.artist_count
                ? `${mg.artist_count} artists · `
                : "";
            return (
              <div
                key={mg.id}
                style={{
                  backgroundColor: isFirst ? theme.accent : theme.surface,
                  color: isFirst ? theme.accentText : theme.text,
                }}
                className="rounded-[24px] px-7 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-display font-black text-[40px] w-14 shrink-0 tabular-nums opacity-75">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="font-display font-black text-[42px] leading-[1.1] tracking-[-0.02em] truncate">
                      {label}
                    </div>
                    <div className="font-sans text-[24px] font-semibold opacity-80 truncate mt-0.5">
                      {artistCountText}
                      {mg.top_artists.slice(0, 3).map((a) => a.name).join(", ")}
                    </div>
                  </div>
                </div>

                <div className="font-display font-black text-[46px] leading-[1.05] shrink-0 tabular-nums">
                  {fmtNum(mg.plays, lang)}x
                </div>
              </div>
            );
          })}
        </div>

        {whiplash && (
          <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[28px] p-7">
            <div
              style={{ color: theme.secondary }}
              className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
            >
              {lang === "pl"
                ? `TERAPIA POTRZEBNA OD ZARAZ · ${fmtDateShort(whiplash.date, lang)}, ${whiplash.time}`
                : `EMOTIONAL WHIPLASH · ${fmtDateShort(whiplash.date, lang)}, ${whiplash.time}`}
            </div>

            <div className="flex items-center gap-4 mt-3">
              <div className="flex-1 min-w-0">
                <div style={{ color: theme.accent }} className="font-display font-black text-[30px] leading-tight truncate">
                  {whiplash.from_artist}
                </div>
                <div className="font-sans text-[23px] font-semibold text-white/80 truncate">
                  {whiplash.from_title}
                </div>
              </div>

              <span
                style={{ backgroundColor: theme.secondary, color: "#111216" }}
                className="px-5 py-2 rounded-full font-display font-black text-[21px] shrink-0 whitespace-nowrap"
              >
                {lang === "pl" ? `${whiplash.gap_min} min później` : `${whiplash.gap_min}m later`}
              </span>

              <div className="flex-1 min-w-0 text-right">
                <div style={{ color: theme.secondary }} className="font-display font-black text-[30px] leading-tight truncate">
                  {whiplash.to_artist}
                </div>
                <div className="font-sans text-[23px] font-semibold text-white/80 truncate">
                  {whiplash.to_title}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
