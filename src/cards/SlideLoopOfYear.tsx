import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateShort, fmtNum } from "../lib/i18n";
import { getLoopOfYearRoast } from "../lib/roastCopy";
import { enPlural, loopMatchesCard09 } from "./cardData";
import { YearTimeline } from "./YearTimeline";

/**
 * Loop of the year (spec etap 3, ch. 9): the track with the most repeats over
 * the whole year, not card 09's one-day record. When it is card 09's track
 * too, the card leads with the days on loop and drops the best day (that is
 * card 09's record).
 */
export function SlideLoopOfYear({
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
  const loop = data.loop_of_year;
  if (!loop) return null;
  const year = data.meta.year;
  const daysMode = loopMatchesCard09(data);
  const roast = tone === "roast" ? getLoopOfYearRoast(lang, daysMode) : null;
  const muted = theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)";

  const c =
    lang === "pl"
      ? {
          eyebrow: `LOOP OF THE YEAR · ${year}`, // PL-TODO
          headline: daysMode ? "Not just one day on repeat" : "The one you couldn't skip", // PL-TODO
          heroDays: enPlural(loop.loop_days, "day on loop", "days on loop"), // PL-TODO
          heroExtra: "extra plays, back to back, all year", // PL-TODO
          extraTile: "EXTRA PLAYS ALL YEAR", // PL-TODO
          whenKicker: "DAYS WITH A LOOP", // PL-TODO
          daysTile: "DAYS ON LOOP", // PL-TODO
          bestTile: `BEST DAY · ${fmtDateShort(loop.best_day, lang)}`, // PL-TODO
          bestValue: `+${fmtNum(loop.best_day_extra, lang)}`,
          footer: daysMode
            ? "Your one-day loop record, and it kept coming back." // PL-TODO
            : `Played 3+ times in a row, again and again.`, // PL-TODO
        }
      : {
          eyebrow: `LOOP OF THE YEAR · ${year}`,
          headline: daysMode ? "Not just one day on repeat" : "The one you couldn't skip",
          heroDays: enPlural(loop.loop_days, "day on loop", "days on loop"),
          heroExtra: "extra plays, back to back, all year",
          extraTile: "EXTRA PLAYS ALL YEAR",
          whenKicker: "DAYS WITH A LOOP",
          daysTile: "DAYS ON LOOP",
          bestTile: `BEST DAY · ${fmtDateShort(loop.best_day, lang)}`,
          bestValue: `+${fmtNum(loop.best_day_extra, lang)}`,
          footer: daysMode ? "Your one-day loop record, and it kept coming back." : "Played 3+ times in a row, again and again.",
        };

  const hero = daysMode ? fmtNum(loop.loop_days, lang) : `+${fmtNum(loop.extra_plays, lang)}`;
  const heroSub = daysMode ? c.heroDays : c.heroExtra;
  // the two small stats: in days mode only the yearly total (the best day is card 09's)
  const stats = daysMode
    ? [{ k: c.extraTile, v: `+${fmtNum(loop.extra_plays, lang)}` }]
    : [
        { k: c.daysTile, v: fmtNum(loop.loop_days, lang) },
        { k: c.bestTile, v: c.bestValue },
      ];

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div style={{ color: theme.accent }} className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase">
          {roast ? roast.eyebrow : c.eyebrow}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3 line-clamp-2 text-balance">
          {roast ? roast.headline : c.headline}
        </h2>
      </div>

      {/* Zone B */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-1 min-h-0 rounded-[32px] p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-6 min-w-0">
            <MediaAvatar src={loop.cover} name={loop.title} size={260} theme={theme} rounded="3xl" />
            <div className="min-w-0">
              <div className="font-display font-black text-[56px] leading-[1.02] tracking-[-0.02em] line-clamp-2 break-words">{loop.title}</div>
              <div className="font-sans text-[28px] font-semibold opacity-85 truncate mt-2">{loop.artist}</div>
            </div>
          </div>
          <div>
            <div className="font-display font-black text-[220px] leading-[0.84] tracking-[-0.05em] tabular-nums">{hero}</div>
            <div className="font-display font-black text-[38px] leading-[1.1] mt-4">{heroSub}</div>
          </div>
          <div>
            <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80 mb-3">{c.whenKicker}</div>
            <YearTimeline year={year} dates={loop.loop_dates} lang={lang} highlight={daysMode ? undefined : loop.best_day} trackColor="rgba(0,0,0,0.12)" />
          </div>
        </div>

        <div style={{ backgroundColor: theme.surface }} className="shrink-0 rounded-[32px] p-7 grid gap-4">
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
            {stats.map((s) => (
              <div key={s.k} style={{ backgroundColor: muted }} className="rounded-[24px] px-6 py-5 min-w-0">
                <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase truncate">
                  {s.k}
                </div>
                <div className="font-display font-black text-[80px] leading-none tracking-[-0.03em] tabular-nums mt-3">{s.v}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[24px] px-7 py-4">
          <span className="font-sans text-[23px] font-semibold leading-[1.25] opacity-95 line-clamp-2 text-pretty">{c.footer}</span>
        </div>
      </div>
    </div>
  );
}
