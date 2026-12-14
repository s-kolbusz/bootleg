import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateCompact, fmtDateShort, fmtNum, plPlural } from "../lib/i18n";
import { getYearLongTrackRoast } from "../lib/roastCopy";
import { enPlural, yearLongMatchesCard08 } from "./cardData";
import { CardHeader, Kicker, KickerRow, StatTiles, fmtMonth, insetOnAccent, peakIndex, type Tile } from "./newCardParts";

const ROW_KICKERS_EN = ["Nearly as constant", "Kept coming back"];

/**
 * The track that lasted the year (spec etap 3, ch. 9): presence in the months,
 * not the play count (card 08) and not a season (card 05). When it is card
 * 08's #1 too, the card still shows and its text nods to that.
 */
export function SlideYearLongTrack({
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
  const y = data.year_long_track;
  if (!y) return null;
  const year = data.meta.year;
  const same = yearLongMatchesCard08(data);
  const roast = tone === "roast" ? getYearLongTrackRoast(lang, y.title, same) : null;
  const peak = peakIndex(y.by_month);
  const missed = y.months_in_year - y.months;
  // a runner-up with as many months: the sub-line must not claim the song is the only one
  const tied = y.runners.some((r) => r.months >= y.months);
  const plays = fmtNum(y.plays, lang);
  const inset = insetOnAccent(theme);

  const c =
    lang === "pl"
      ? {
          eyebrow: `CAŁY ROK · ${year}`,
          headline: same ? `Numer jeden też nie odpuszczał: ${y.title}` : `Nie odpuszczał przez cały rok: ${y.title}`,
          sub: same
            ? `To Twój najczęściej grany utwór. Łącznie ${plays} ${plPlural(y.plays, "odtworzenie", "odtworzenia", "odtworzeń")} w roku.`
            : tied
              ? `To nie Twój najczęściej grany utwór, ale wracał przez ${y.months} z ${y.months_in_year} ${plPlural(y.months_in_year, "miesiąca", "miesięcy", "miesięcy")}.`
              : `Nie numer jeden, ale żaden inny utwór nie wracał w tylu miesiącach.`,
          pill: `${y.months} Z ${y.months_in_year} MIESIĘCY`,
          heroKicker: missed === 0 ? "ANI JEDNEGO MIESIĄCA PRZERWY" : `${missed} ${plPlural(missed, "MIESIĄC", "MIESIĄCE", "MIESIĘCY")} BEZ NIEGO`,
          monthsUnit: plPlural(y.months, "miesiąc z odtworzeniem", "miesiące z odtworzeniem", "miesięcy z odtworzeniem"),
          streak: "Miesięcy z rzędu",
          first: `Pierwsze odtworzenie · ostatnie ${fmtDateShort(y.last_play, lang)}`,
          best: `Najwięcej w miesiącu · ${fmtNum(y.by_month[peak], lang)} ${plPlural(y.by_month[peak], "odtworzenie", "odtworzenia", "odtworzeń")}`,
          months: (n: number) => `${n} mies.`,
          playsUnit: (n: number) => plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń"),
          rowKickers: ["Też trzymał się listy", "Stały punkt programu", "Wracał co chwilę"],
        }
      : {
          eyebrow: `ALL YEAR LONG · ${year}`,
          headline: same ? `Your #1 also stayed all year: ${y.title}` : `It stayed all year: ${y.title}`,
          sub: same
            ? `You know it as your most played track: here is how its ${plays} plays spread over the year.`
            : tied
              ? `Not your most played track, but it came back in ${y.months} of your ${y.months_in_year} months.`
              : `Not your most played track, but no other came back in as many months.`,
          pill: `${y.months} OF ${y.months_in_year} MONTHS`,
          heroKicker: missed === 0 ? "NOT ONE MONTH MISSED" : `${missed} ${enPlural(missed, "MONTH", "MONTHS")} WITHOUT IT`,
          monthsUnit: enPlural(y.months, "month with a play", "months with a play"),
          streak: enPlural(y.longest_streak, "Month in a row", "Months in a row"),
          first: `First play · last on ${fmtDateShort(y.last_play, lang)}`,
          best: `Busiest month · ${fmtNum(y.by_month[peak], lang)} ${enPlural(y.by_month[peak], "play", "plays")}`,
          months: (n: number) => `${n} ${enPlural(n, "month", "months")}`,
          playsUnit: (n: number) => enPlural(n, "play", "plays"),
          rowKickers: ROW_KICKERS_EN,
        };

  const tiles: Tile[] = [
    { value: fmtNum(y.longest_streak, lang), label: c.streak, strong: true },
    { value: fmtDateCompact(y.first_play, lang), label: c.first },
    { value: fmtMonth(peak, lang), label: c.best },
  ];
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the second runner-up gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${c.pill} · ${plays} ${c.playsUnit(y.plays)}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the track and its year as a calendar: one cell a month, the busiest month in white */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col gap-5 min-w-0 overflow-hidden">
        <div className="shrink-0 flex items-center gap-5 min-w-0">
          <MediaAvatar src={y.cover} name={y.title} size={140} theme={theme} rounded="2xl" />
          <div className="min-w-0 flex-1">
            <Kicker className="opacity-80">{c.heroKicker}</Kicker>
            <div className="font-display font-black text-[42px] leading-[1.06] tracking-[-0.02em] line-clamp-2 break-words">{y.title}</div>
            <div className="font-sans text-[24px] font-semibold opacity-85 truncate">{y.artist}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-display font-black leading-[0.84] tracking-[-0.05em] tabular-nums whitespace-nowrap">
              <span className="text-[124px]">{y.months}</span>
              <span className="text-[48px] opacity-70">/{y.months_in_year}</span>
            </div>
            <div className="font-display font-black text-[20px] leading-[1.15] mt-2 max-w-[220px] ml-auto">{c.monthsUnit}</div>
          </div>
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-4 grid-rows-3 gap-3">
          {y.by_month.map((n, m) => {
            const best = m === peak && n > 0;
            const on = n > 0;
            return (
              <div
                key={m}
                style={
                  best
                    ? { backgroundColor: "#FFFFFF", color: "#111216" }
                    : on
                      ? inset
                      : { borderColor: "currentColor" }
                }
                className={`rounded-[22px] px-5 py-3 flex flex-col justify-between min-w-0 min-h-0 overflow-hidden ${on ? "" : "border-[3px] border-dashed opacity-45"}`}
              >
                <div className="font-display text-[22px] font-extrabold leading-none tracking-[0.06em] uppercase">{fmtMonth(m, lang)}</div>
                <div className="font-display font-black text-[46px] leading-[0.9] tracking-[-0.03em] tabular-nums">{on ? `${fmtNum(n, lang)}×` : "—"}</div>
              </div>
            );
          })}
        </div>
      </div>

      <StatTiles tiles={tiles} theme={theme} />

      {y.runners.length > 0 && (
        <div className="shrink-0 flex flex-col gap-3">
          {y.runners.map((s, i) => (
            <KickerRow
              key={`${s.artist}-${s.title}`}
              theme={theme}
              rank={i + 2}
              image={s.cover}
              name={s.title}
              kicker={kickers[i] ?? ""}
              badge={`${s.artist} · ${c.months(s.months)}`}
              stat={fmtNum(s.plays, lang)}
              unit={c.playsUnit(s.plays)}
              className={`h-[112px] ${i > 0 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
