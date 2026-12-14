import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateShort, fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getLoopOfYearRoast } from "../lib/roastCopy";
import { enPlural, loopMatchesCard09 } from "./cardData";
import { YearTimeline } from "./YearTimeline";
import { CardHeader, InsetPanel, StatTiles, type Tile } from "./newCardParts";

/**
 * Loop of the year (spec etap 3, ch. 9): the track with the most repeats over
 * the whole year, not card 09's one-day record. When it is card 09's track
 * too, the card leads with the days on loop and drops the best day and the
 * longest run (those are card 09's record).
 */
export function SlideLoopOfYear({
  data,
  theme,
  lang,
  tone = "roast",
  copy,
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
  copy?: SlotCopy;
}) {
  const loop = data.loop_of_year;
  if (!loop) return null;
  const year = data.meta.year;
  const daysMode = loopMatchesCard09(data);
  const roast = tone === "roast" ? getLoopOfYearRoast(lang, daysMode) : null;

  const monthsWithLoop = new Set(loop.loop_dates.filter((d) => Number(d.slice(0, 4)) === year).map((d) => d.slice(5, 7))).size;
  const perDay = loop.extra_plays / Math.max(1, loop.loop_days);

  const c =
    lang === "pl"
      ? {
          eyebrow: `PĘTLA ROKU · ${year}`,
          headline: daysMode ? "Jeden dzień to za mało" : "Tego nie dało się wyłączyć",
          heroDays: plPlural(loop.loop_days, "dzień w pętli", "dni w pętli", "dni w pętli"),
          heroExtra: "dodatkowych odtworzeń, jedno za drugim, przez cały rok",
          extraTile: "POWTÓRKI W PĘTLI",
          whenKicker: "DNI Z PĘTLĄ",
          daysTile: "DNI W PĘTLI",
          bestTile: `REKORDOWY DZIEŃ · ${fmtDateShort(loop.best_day, lang)}`,
          sub: daysMode ? "Jednego dnia padł rekord — i jeszcze było mało." : "Co najmniej 3 odtworzenia z rzędu. I tak w kółko.",
          runTile: `Najdłuższa seria · ${loop.longest_run_day ? fmtDateShort(loop.longest_run_day, lang) : ""}`,
          monthsTile: `${plPlural(monthsWithLoop, "Miesiąc z pętlą", "Miesiące z pętlą", "Miesięcy z pętlą")}`,
          perDayTile: "Dodatkowe odtworzenia w dniu pętli",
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
          sub: daysMode ? "Your one-day loop record, and it kept coming back." : "Played 3+ times in a row, again and again.",
          runTile: `Longest run · ${loop.longest_run_day ? fmtDateShort(loop.longest_run_day, lang) : ""}`,
          monthsTile: enPlural(monthsWithLoop, "Month with a loop", "Months with a loop"),
          perDayTile: "Extra plays per loop day",
        };

  const hero = daysMode ? fmtNum(loop.loop_days, lang) : `+${fmtNum(loop.extra_plays, lang)}`;
  const heroSub = daysMode ? c.heroDays : c.heroExtra;
  const pill = daysMode ? `${c.extraTile}: +${fmtNum(loop.extra_plays, lang)}` : `${c.daysTile}: ${fmtNum(loop.loop_days, lang)}`;
  // in days mode the best day and the longest run are card 09's record
  const tiles: Tile[] = daysMode
    ? [
        { value: `+${fmtDec(perDay, lang)}`, label: c.perDayTile, strong: true },
        { value: fmtNum(monthsWithLoop, lang), label: c.monthsTile },
      ]
    : [
        ...(loop.longest_run ? [{ value: `${fmtNum(loop.longest_run, lang)}×`, label: c.runTile, strong: true }] : []),
        { value: `+${fmtNum(loop.best_day_extra, lang)}`, label: c.bestTile },
        { value: fmtNum(monthsWithLoop, lang), label: c.monthsTile },
      ];

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the big number shrinks
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${pill}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the track and the year's number */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-1 min-h-0 rounded-[32px] p-8 flex flex-col justify-between gap-5 min-w-0 overflow-hidden">
        <div className="flex items-center gap-7 min-w-0">
          <MediaAvatar src={loop.cover} name={loop.title} size={300} theme={theme} rounded="3xl" />
          <div className="min-w-0 flex-1">
            <div className="font-display font-black text-[50px] leading-[1.04] tracking-[-0.02em] line-clamp-3 break-words">{loop.title}</div>
            <div className="font-sans text-[26px] font-semibold opacity-85 truncate mt-2">{loop.artist}</div>
          </div>
        </div>
        <div className="min-w-0">
          <div className="font-display font-black text-[224px] leading-[0.84] tracking-[-0.05em] tabular-nums [@container(max-height:1360px)]:text-[160px]">{hero}</div>
          <div className="font-display font-black text-[34px] leading-[1.12] mt-4 line-clamp-2">{heroSub}</div>
        </div>

        {/* every loop day on the year strip; the best day in the accent */}
        <InsetPanel theme={theme} kicker={c.whenKicker} badge={daysMode ? undefined : fmtDateShort(loop.best_day, lang)} className="shrink-0">
          <div className="mt-4">
            <YearTimeline year={year} dates={loop.loop_dates} lang={lang} highlight={daysMode ? undefined : loop.best_day} trackColor="rgba(255,255,255,0.14)" highlightColor={theme.secondary} />
          </div>
        </InsetPanel>
      </div>

      <StatTiles tiles={tiles} theme={theme} />

    </div>
  );
}
