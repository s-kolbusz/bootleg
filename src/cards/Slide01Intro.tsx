import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getIntroRoast } from "../lib/roastCopy";

export function Slide01Intro({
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
  const { overview, multi_year } = data;
  const years = multi_year.filter((y) => y.hours >= 1 || y.valid_plays >= 50).slice(-5);
  const maxHours = Math.max(...years.map((y) => y.hours), 1);
  const growthSign = overview.yoy_hours_growth_pct >= 0 ? "+" : "";

  return (
    <div className="flex flex-col h-full gap-6">
      {/* Zone A: Header */}
      <div className="shrink-0">
        <div
          style={{ backgroundColor: theme.secondary, color: "#111216" }}
          className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {lang === "pl"
            ? `PODSUMOWANIE 2026 · ${growthSign}${fmtDec(overview.yoy_hours_growth_pct, lang)}% ROK DO ROKU`
            : `2026 IN REVIEW · ${growthSign}${overview.yoy_hours_growth_pct}% VS 2025`}
        </div>

        <div className="font-display font-black text-[164px] leading-[0.86] tracking-[-0.05em] mt-4 tabular-nums">
          2026
        </div>

        <h2 className="font-display font-black text-[56px] leading-[0.95] tracking-[-0.03em] mt-4">
          {tone === "roast"
            ? getIntroRoast(data, lang)
            : lang === "pl"
            ? "Twoje słuchawki zasłużyły na urlop. Nie dostały."
            : "Your headphones begged for PTO. Request denied."}
        </h2>

        <p
          style={{ color: theme.textMuted }}
          className="font-sans text-[25px] leading-[1.34] font-semibold mt-3 max-w-[900px]"
        >
          {lang === "pl"
            ? `Przez ${overview.active_days} dni nakręciłeś ${fmtNum(overview.ytm_plays ?? overview.valid_plays, lang)} odsłuchów w YouTube Music i dorzuciłeś ${fmtNum(overview.yt_music_plays ?? 0, lang)} klipów oraz setów ze zwykłego YouTube.`
            : `Across ${overview.active_days} days you racked up ${fmtNum(overview.ytm_plays ?? overview.valid_plays, lang)} YouTube Music plays plus ${fmtNum(overview.yt_music_plays ?? 0, lang)} music videos from regular YouTube.`}
        </p>
      </div>

      {/* Zone B: Bento Stat Strip + Escalation Chart */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-4 shrink-0">
          {[
            {
              val: fmtNum(overview.valid_plays, lang),
              label:
                lang === "pl"
                  ? plPlural(overview.valid_plays, "pełny odsłuch", "pełne odsłuchy", "pełnych odsłuchów")
                  : "valid plays",
              bg: theme.surface,
              darkTile: false,
            },
            {
              val: fmtNum(overview.unique_artists, lang),
              label: lang === "pl" ? "różnych artystów" : "artists played",
              bg: theme.surface,
              darkTile: false,
            },
            {
              val: lang === "pl" ? `${overview.active_days} dni` : `${overview.active_days} days`,
              label:
                lang === "pl"
                  ? `${overview.active_days_pct_ytd}% dni w roku`
                  : `${overview.active_days_pct_ytd}% of year to Dec 4`,
              bg: theme.surfaceStrong,
              darkTile: true,
            },
          ].map((st) => (
            <div
              key={st.label}
              style={{
                backgroundColor: st.bg,
                color: st.darkTile ? "#FFFFFF" : theme.text,
              }}
              className="rounded-[28px] p-7 flex flex-col justify-between gap-4"
            >
              <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] whitespace-nowrap tabular-nums">
                {st.val}
              </div>
              <div
                style={{ color: st.darkTile ? "rgba(255,255,255,0.72)" : theme.textMuted }}
                className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.06em] uppercase"
              >
                {st.label}
              </div>
            </div>
          ))}
        </div>

        <div style={{ backgroundColor: theme.surface }} className="flex-1 min-h-0 rounded-[32px] p-8 flex flex-col">
          <div className="flex items-center justify-between gap-4 shrink-0">
            <span className="font-display font-extrabold text-[34px] leading-[1.15] tracking-[-0.015em]">
              {lang === "pl" ? "Od niewinnego słuchania do pełnego etatu" : "From casual listening to a full-time job"}
            </span>
            <span
              style={{ backgroundColor: theme.accent, color: theme.accentText }}
              className="font-display text-[19px] font-black leading-[1.2] tracking-[0.06em] uppercase px-5 py-2 rounded-full tabular-nums shrink-0"
            >
              {growthSign}
              {fmtDec(overview.yoy_hours_growth_pct, lang)}% {lang === "pl" ? "rok do roku" : "vs 2025"}
            </span>
          </div>

          <div
            className="flex-1 min-h-0 grid gap-5 items-end pt-6"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, years.length)}, minmax(0, 1fr))` }}
          >
            {years.map((yr) => {
              const is2026 = yr.year === 2026;
              const hPct = Math.max(18, Math.round((yr.hours / maxHours) * 100));
              return (
                <div key={yr.year} className="flex flex-col items-center justify-end h-full gap-3">
                  <span
                    style={{ color: is2026 ? theme.secondary : theme.textMuted }}
                    className="font-display text-[28px] font-extrabold tabular-nums shrink-0"
                  >
                    {Math.round(yr.hours)} h
                  </span>
                  <div className="w-full flex-1 min-h-0 flex items-end">
                    <div
                      style={{
                        height: `${hPct}%`,
                        background: is2026
                          ? `linear-gradient(180deg, ${theme.accent}, ${theme.secondary})`
                          : theme.surfaceStrong,
                      }}
                      className="w-full rounded-[18px]"
                    />
                  </div>
                  <span
                    style={{ color: is2026 ? theme.text : theme.textMuted }}
                    className="font-display text-[28px] font-extrabold tabular-nums shrink-0"
                  >
                    {yr.year}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
