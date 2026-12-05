import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getIntroRoast } from "../lib/roastCopy";
import { activeDayShareLabel, enPlural, hasPreviousYear } from "./cardData";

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
  const year = data.meta.year;
  const years = multi_year.filter((y) => y.hours >= 1 || y.valid_plays >= 50).slice(-5);
  const maxHours = Math.max(...years.map((y) => y.hours), 1);
  const growthSign = overview.yoy_hours_growth_pct >= 0 ? "+" : "";
  // No previous year: no "+0% year over year" badge, a "first year" variant instead.
  const hasYoy = hasPreviousYear(data);
  const yoyLabel =
    lang === "pl"
      ? `${growthSign}${fmtDec(overview.yoy_hours_growth_pct, lang)}% rok do roku`
      : `${growthSign}${overview.yoy_hours_growth_pct}% vs ${year - 1}`;
  const ytmPlays = overview.ytm_plays ?? overview.valid_plays;
  const ytPlays = overview.yt_music_plays ?? 0;
  const days = overview.active_days;
  const lightListener = overview.avg_hours_per_active_day < 1;
  const chartTitle = !hasYoy
    ? lang === "pl"
      ? /* TODO-PL */ "Your first year on record"
      : "Your first year on record"
    : overview.yoy_hours_growth_pct < 0
      ? lang === "pl"
        ? /* TODO-PL */ "You turned the volume down a notch"
        : "You turned the volume down a notch"
      : lang === "pl"
        ? "Od niewinnego słuchania do pełnego etatu"
        : "From casual listening to a full-time job";

  return (
    <div className="flex flex-col h-full gap-6">
      {/* Zone A: Header */}
      <div className="shrink-0">
        <div
          style={{ backgroundColor: theme.secondary, color: "#111216" }}
          className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {lang === "pl" ? `PODSUMOWANIE ${year}` : `${year} IN REVIEW`}
          {" · "}
          {hasYoy ? yoyLabel : lang === "pl" ? /* TODO-PL */ "FIRST YEAR ON RECORD" : "FIRST YEAR ON RECORD"}
        </div>

        <div className="font-display font-black text-[164px] leading-[0.86] tracking-[-0.05em] mt-4 tabular-nums">
          {year}
        </div>

        <h2 className="font-display font-black text-[56px] leading-[0.95] tracking-[-0.03em] mt-4">
          {tone === "roast"
            ? getIntroRoast(data, lang)
            : lightListener
            ? lang === "pl"
              ? /* TODO-PL */ "Quality over quantity. Your headphones got plenty of rest."
              : "Quality over quantity. Your headphones got plenty of rest."
            : lang === "pl"
            ? "Twoje słuchawki zasłużyły na urlop. Nie dostały."
            : "Your headphones begged for PTO. Request denied."}
        </h2>

        <p
          style={{ color: theme.textMuted }}
          className="font-sans text-[25px] leading-[1.34] font-semibold mt-3 max-w-[900px]"
        >
          {/* The regular-YouTube part only when there is any. */}
          {lang === "pl"
            ? `Przez ${days} ${plPlural(days, "dzień", "dni", "dni")} nakręciłeś ${fmtNum(ytmPlays, lang)} ${plPlural(ytmPlays, "odsłuch", "odsłuchy", "odsłuchów")} w YouTube Music` +
              (ytPlays > 0
                ? ` i dorzuciłeś ${fmtNum(ytPlays, lang)} ${plPlural(ytPlays, "klip", "klipy", "klipów")} oraz setów ze zwykłego YouTube.`
                : ".")
            : `Across ${days} ${enPlural(days, "day", "days")} you racked up ${fmtNum(ytmPlays, lang)} YouTube Music ${enPlural(ytmPlays, "play", "plays")}` +
              (ytPlays > 0 ? ` plus ${fmtNum(ytPlays, lang)} music ${enPlural(ytPlays, "video", "videos")} from regular YouTube.` : ".")}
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
                  : enPlural(overview.valid_plays, "valid play", "valid plays"),
              bg: theme.surface,
              darkTile: false,
            },
            {
              val: fmtNum(overview.unique_artists, lang),
              label:
                lang === "pl"
                  ? plPlural(overview.unique_artists, "artysta", "różnych artystów", "różnych artystów")
                  : enPlural(overview.unique_artists, "artist played", "artists played"),
              bg: theme.surface,
              darkTile: false,
            },
            {
              val: lang === "pl" ? `${days} ${plPlural(days, "dzień", "dni", "dni")}` : `${days} ${enPlural(days, "day", "days")}`,
              label: activeDayShareLabel(data, lang),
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
              {chartTitle}
            </span>
            {hasYoy && (
              <span
                style={{ backgroundColor: theme.accent, color: theme.accentText }}
                className="font-display text-[19px] font-black leading-[1.2] tracking-[0.06em] uppercase px-5 py-2 rounded-full tabular-nums shrink-0"
              >
                {yoyLabel}
              </span>
            )}
          </div>

          {/* Few years: fixed-width bars, centered, instead of one bar spanning the card. */}
          <div
            className="flex-1 min-h-0 grid gap-5 items-end justify-center pt-6"
            style={{
              gridTemplateColumns:
                years.length >= 3 ? `repeat(${years.length}, minmax(0, 1fr))` : `repeat(${Math.max(1, years.length)}, 240px)`,
            }}
          >
            {years.map((yr) => {
              const isCurrent = yr.year === year;
              const hPct = Math.max(18, Math.round((yr.hours / maxHours) * 100));
              return (
                <div key={yr.year} className="flex flex-col items-center justify-end h-full gap-3">
                  <span
                    style={{ color: isCurrent ? theme.secondary : theme.textMuted }}
                    className="font-display text-[28px] font-extrabold tabular-nums shrink-0"
                  >
                    {Math.round(yr.hours)} h
                  </span>
                  <div className="w-full flex-1 min-h-0 flex items-end">
                    <div
                      style={{
                        height: `${hPct}%`,
                        background: isCurrent
                          ? `linear-gradient(180deg, ${theme.accent}, ${theme.secondary})`
                          : theme.surfaceStrong,
                      }}
                      className="w-full rounded-[18px]"
                    />
                  </div>
                  <span
                    style={{ color: isCurrent ? theme.text : theme.textMuted }}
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
