import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, plPlural } from "../lib/i18n";
import { getMostLoyalRoast } from "../lib/roastCopy";
import { enPlural, loyalMatchesCard11 } from "./cardData";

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
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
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
  const roast = tone === "roast" ? getMostLoyalRoast(lang, top.name, same) : null;
  const muted = theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)";

  const c =
    lang === "pl"
      ? {
          eyebrow: `NAJWIERNIEJSZY WYBÓR · ${range}`,
          headline: same ? `${top.name}: miesiąc w miesiąc` : `${top.name} nigdzie się nie wybiera`,
          kicker: "MIESIĄCE Z CO NAJMNIEJ 3 ODSŁUCHANIAMI",
          of: `z ${fmtNum(loyal.months_with_data, lang)} ${plPlural(loyal.months_with_data, "miesiąca", "miesięcy", "miesięcy")} w historii`,
          allTime: `${fmtNum(top.plays, lang)} ${plPlural(top.plays, "odtworzenie", "odtworzenia", "odtworzeń")} łącznie`,
          runnersKicker: "TEŻ STALE NA PLAYLIŚCIE",
          months: (n: number) => `${n} ${plPlural(n, "miesiąc", "miesiące", "miesięcy")}`,
          plays: (n: number) => `${fmtNum(n, lang)} ${plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń")}`,
          footer: `${top.name} pojawia się w ${share}% miesięcy.`,
        }
      : {
          eyebrow: `MOST LOYAL · ${range}`,
          headline: same ? `${top.name}: still here, month after month` : `${top.name} never really left`,
          kicker: "MONTHS WITH 3+ PLAYS",
          of: `of ${fmtNum(loyal.months_with_data, lang)} months on record`,
          allTime: `${fmtNum(top.plays, lang)} plays in total`,
          runnersKicker: "ALSO ALWAYS AROUND",
          months: (n: number) => `${n} ${enPlural(n, "month", "months")}`,
          plays: (n: number) => `${fmtNum(n, lang)} ${enPlural(n, "play", "plays")}`,
          footer: `${top.name} was there in ${share}% of your months.`,
        };

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div style={{ color: theme.accent }} className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase">
          {roast ? roast.eyebrow : c.eyebrow}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3 line-clamp-3 text-balance">
          {roast ? roast.headline : c.headline}
        </h2>
      </div>

      {/* Zone B */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {/* The #1: months, then plays per year */}
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-[1.5] min-h-0 rounded-[32px] p-8 flex flex-col gap-5">
          <div className="flex items-center gap-5 min-w-0 shrink-0">
            <MediaAvatar src={top.image} name={top.name} size={132} theme={theme} rounded="full" />
            <div className="min-w-0">
              <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80">{c.kicker}</div>
              <div className="font-display font-black text-[48px] leading-[1.08] tracking-[-0.02em] truncate">{top.name}</div>
            </div>
          </div>

          <div className="flex items-end justify-between gap-4 shrink-0">
            <div className="font-display font-black text-[144px] leading-[0.84] tracking-[-0.05em] tabular-nums">{top.months}</div>
            <div className="text-right pb-2 min-w-0">
              <div className="font-sans text-[25px] font-semibold opacity-90">{c.of}</div>
              <div className="font-display font-black text-[34px] leading-tight mt-1 tabular-nums">{c.allTime}</div>
            </div>
          </div>

          {/* plays per year, oldest first */}
          <div className="flex-1 min-h-[96px] flex items-end gap-3">
            {years.map((y) => (
              <div key={y.year} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1.5">
                <div className="font-sans text-[20px] font-bold tabular-nums opacity-90">{fmtNum(y.plays, lang)}</div>
                <div
                  style={{ height: `${Math.max(4, (72 * y.plays) / maxYear)}%`, backgroundColor: theme.accentText, opacity: y.year === data.meta.year ? 0.9 : 0.35 }}
                  className="w-full rounded-[12px]"
                />
                <div className="font-display text-[19px] font-extrabold tabular-nums opacity-80">{y.year}</div>
              </div>
            ))}
          </div>
        </div>

        {/* The next ones */}
        {runners.length > 0 && (
          <div style={{ backgroundColor: theme.surface }} className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0">
              {c.runnersKicker}
            </div>
            <div className="flex-1 min-h-0 grid gap-3 mt-4" style={{ gridTemplateRows: `repeat(${runners.length}, minmax(0, 1fr))` }}>
              {runners.map((a, i) => (
                <div key={a.name} style={{ backgroundColor: muted }} className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0 min-w-0 overflow-hidden">
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-display font-black text-[40px] w-10 text-center shrink-0 tabular-nums">{i + 2}</span>
                    <MediaAvatar src={a.image} name={a.name} size={88} theme={theme} rounded="full" />
                    <div className="min-w-0">
                      <div className="font-display font-black text-[38px] leading-[1.08] tracking-[-0.02em] truncate">{a.name}</div>
                      <div style={{ color: theme.textMuted }} className="font-sans text-[23px] font-semibold truncate">
                        {c.plays(a.plays)}
                      </div>
                    </div>
                  </div>
                  <div className="font-display font-black text-[44px] leading-none shrink-0 tabular-nums">{c.months(a.months)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[24px] px-7 py-4">
          <span className="font-sans text-[23px] font-semibold leading-[1.25] opacity-95 line-clamp-2 text-pretty">{c.footer}</span>
        </div>
      </div>
    </div>
  );
}
