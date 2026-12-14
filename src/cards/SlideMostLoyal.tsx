import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, plPlural } from "../lib/i18n";
import { getMostLoyalRoast } from "../lib/roastCopy";
import { enPlural, loyalMatchesCard11 } from "./cardData";
import { CardHeader, InsetPanel, Kicker, KickerRow, StatTiles, fmtMonthYear, highlightBar, type Tile } from "./newCardParts";

const ROW_KICKERS_EN = ["Never missed a season", "Quietly always there", "The reliable one"];

/**
 * Most loyal artist (spec etap 3, ch. 6): the whole history, months with at
 * least 3 plays. Not card 11's "zero breakups" (volume in the year) and not the
 * years of presence on cards 06/07: the main number is months.
 */
export function SlideMostLoyal({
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
  const loyal = data.most_loyal;
  const top = loyal?.artists[0];
  if (!loyal || !top) return null;
  const runners = loyal.artists.slice(1, 4);
  const same = loyalMatchesCard11(data);
  const years = top.by_year;
  const range = years.length > 1 ? `${years[0].year}–${years[years.length - 1].year}` : String(years[0]?.year ?? data.meta.year);
  const share = Math.round((100 * top.months) / Math.max(1, loyal.months_with_data));
  const maxYear = Math.max(1, ...years.map((y) => y.plays));
  const best = years.reduce((b, y) => (y.plays > b.plays ? y : b), years[0]);
  const roast = tone === "roast" ? getMostLoyalRoast(lang, top.name, same) : null;

  const c =
    lang === "pl"
      ? {
          eyebrow: `NAJWIERNIEJSZY WYBÓR · ${range}`,
          headline: same ? `${top.name}: miesiąc w miesiąc` : `${top.name} nigdzie się nie wybiera`,
          kicker: "MIESIĄCE Z CO NAJMNIEJ 3 ODSŁUCHANIAMI",
          of: `z ${fmtNum(loyal.months_with_data, lang)} ${plPlural(loyal.months_with_data, "miesiąca", "miesięcy", "miesięcy")} w historii`,
          allTime: `${fmtNum(top.plays, lang)} ${plPlural(top.plays, "odtworzenie", "odtworzenia", "odtworzeń")} łącznie`,
          months: (n: number) => `${n} ${plPlural(n, "miesiąc", "miesiące", "miesięcy")}`,
          playsUnit: (n: number) => plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń"),
          sub: `${top.name} pojawia się w ${share}% miesięcy.`,
          streak: "Najdłuższa seria miesięcy",
          first: "Pierwsze odtworzenie",
          bestYear: (n: number) => `Najlepszy rok · ${fmtNum(n, lang)} ${plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń")}`,
          perYear: "Odtworzenia rocznie",
          rowKickers: ["Zawsze w rotacji", "Po cichu, ale stale", "Pewniak"],
        }
      : {
          eyebrow: `MOST LOYAL · ${range}`,
          headline: same ? `${top.name}: still here, month after month` : `${top.name} never really left`,
          kicker: "MONTHS WITH 3+ PLAYS",
          of: `of ${fmtNum(loyal.months_with_data, lang)} months on record`,
          allTime: `${fmtNum(top.plays, lang)} plays in total`,
          months: (n: number) => `${n} ${enPlural(n, "month", "months")}`,
          playsUnit: (n: number) => enPlural(n, "play", "plays"),
          sub: `${top.name} was there in ${share}% of your months.`,
          streak: "Months in a row, longest streak",
          first: "First play",
          bestYear: (n: number) => `Best year · ${fmtNum(n, lang)} ${enPlural(n, "play", "plays")}`,
          perYear: "Plays per year",
          rowKickers: ROW_KICKERS_EN,
        };

  const tiles: Tile[] = [
    ...(top.longest_streak ? [{ value: fmtNum(top.longest_streak, lang), label: c.streak, strong: true }] : []),
    ...(top.first_month ? [{ value: fmtMonthYear(top.first_month, lang), label: c.first }] : []),
    ...(years.length > 1 ? [{ value: String(best.year), label: c.bestYear(best.plays) }] : []),
  ];
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the third runner-up gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${c.allTime}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* The #1: months with 3+ plays */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="shrink-0 rounded-[32px] px-8 py-6 flex items-center gap-6 min-w-0">
        <MediaAvatar src={top.image} name={top.name} size={128} theme={theme} rounded="full" />
        <div className="min-w-0 flex-1">
          <Kicker className="opacity-80">{c.kicker}</Kicker>
          <div className="font-display font-black text-[46px] leading-[1.08] tracking-[-0.02em] truncate">{top.name}</div>
          <div className="font-sans text-[24px] font-semibold opacity-85 truncate">{c.of}</div>
        </div>
        <div className="font-display font-black text-[132px] leading-[0.84] tracking-[-0.05em] tabular-nums shrink-0">{top.months}</div>
      </div>

      <StatTiles tiles={tiles} theme={theme} />

      {/* plays per year, this year in the accent gradient */}
      <InsetPanel theme={theme} kicker={c.perYear} className="flex-1 min-h-[150px]">
        <div className="flex-1 min-h-0 flex items-end gap-4 mt-4">
          {years.map((y) => {
            const now = y.year === data.meta.year;
            return (
              <div key={y.year} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-2">
                <div style={{ color: now ? theme.secondary : "rgba(255,255,255,0.7)" }} className="font-display text-[24px] font-extrabold tabular-nums">
                  {fmtNum(y.plays, lang)}
                </div>
                <div className="w-full flex-1 min-h-0 flex items-end">
                  <div
                    style={{ height: `${Math.max(6, (100 * y.plays) / maxYear)}%`, background: now ? highlightBar(theme) : "rgba(255,255,255,0.16)" }}
                    className="w-full rounded-[14px] min-h-[6px]"
                  />
                </div>
                <div style={{ color: now ? "#FFFFFF" : "rgba(255,255,255,0.6)" }} className="font-display text-[22px] font-extrabold tabular-nums">
                  {y.year}
                </div>
              </div>
            );
          })}
        </div>
      </InsetPanel>

      {runners.length > 0 && (
        <div className="shrink-0 flex flex-col gap-3">
          {runners.map((a, i) => (
            <KickerRow
              key={a.name}
              theme={theme}
              rank={i + 2}
              image={a.image}
              name={a.name}
              kicker={kickers[i] ?? ""}
              badge={c.months(a.months)}
              stat={fmtNum(a.plays, lang)}
              unit={c.playsUnit(a.plays)}
              className={`h-[112px] ${i === 2 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
