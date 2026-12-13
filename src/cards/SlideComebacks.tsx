import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateShort, fmtNum, plPlural } from "../lib/i18n";
import { getComebacksRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { YearTimeline } from "./YearTimeline";

/**
 * Comebacks (spec etap 3, ch. 9): artists the listener returned to after a
 * break of a week or more this year: the break and the day of the return,
 * not seniority or regularity (card 11).
 */
export function SlideComebacks({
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
  const list = data.comebacks ?? [];
  const top = list[0];
  if (!top) return null;
  const others = list.slice(1, 3);
  const year = data.meta.year;
  const roast = tone === "roast" ? getComebacksRoast(lang, top.name) : null;
  const muted = theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)";
  const back = fmtDateShort(top.longest_gap_return, lang);

  const c =
    lang === "pl"
      ? {
          eyebrow: `POWROTY · ${year}`,
          headline: `${top.name} wciąż do Ciebie wraca`,
          kicker: "POWRÓT PO CO NAJMNIEJ TYGODNIOWEJ PRZERWIE",
          returns: plPlural(top.returns, "powrót w tym roku", "powroty w tym roku", "powrotów w tym roku"),
          plays: `${fmtNum(top.plays, lang)} ${plPlural(top.plays, "odtworzenie", "odtworzenia", "odtworzeń")} w ${year}`,
          othersKicker: "TEŻ WRÓCILI",
          other: (n: number, gap: number) => `${n} ${plPlural(n, "powrót", "powroty", "powrotów")} · najdłuższa przerwa: ${gap} ${plPlural(gap, "dzień", "dni", "dni")}`,
          gapKicker: "NAJDŁUŻSZA PRZERWA",
          gapLine: `powrót: ${back}`,
          days: plPlural(top.longest_gap_days, "dzień", "dni", "dni"),
        }
      : {
          eyebrow: `COMEBACKS · ${year}`,
          headline: `You kept coming back to ${top.name}`,
          kicker: "BACK AFTER A WEEK OR MORE AWAY",
          returns: enPlural(top.returns, "comeback this year", "comebacks this year"),
          plays: `${fmtNum(top.plays, lang)} ${enPlural(top.plays, "play", "plays")} in ${year}`,
          othersKicker: "ALSO CAME BACK",
          other: (n: number, gap: number) => `${n}× back · longest break ${gap} d`,
          gapKicker: "LONGEST BREAK",
          gapLine: `back on ${back}`,
          days: enPlural(top.longest_gap_days, "day", "days"),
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
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-[1.6] min-h-0 rounded-[32px] p-8 flex flex-col justify-between gap-5">
          <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80">{c.gapKicker}</div>
          <div className="flex items-center gap-5 min-w-0">
            <MediaAvatar src={top.image} name={top.name} size={144} theme={theme} rounded="full" />
            <div className="min-w-0">
              <div className="font-display font-black text-[52px] leading-[1.05] tracking-[-0.02em] truncate">{top.name}</div>
              <div className="font-sans text-[25px] font-semibold opacity-85 truncate mt-1">{c.plays}</div>
            </div>
          </div>
          {/* the longest break leads (spec ch. 9: breaks, not regularity) */}
          <div className="flex items-end gap-5 min-w-0">
            <div className="font-display font-black text-[160px] leading-[0.84] tracking-[-0.05em] tabular-nums shrink-0">{fmtNum(top.longest_gap_days, lang)}</div>
            <div className="min-w-0 pb-2">
              <div className="font-display font-black text-[38px] leading-[1.1]">{c.days}</div>
              <div className="font-sans text-[25px] font-semibold opacity-85 truncate">{c.gapLine}</div>
            </div>
          </div>
          <YearTimeline year={year} dates={top.return_dates} lang={lang} highlight={top.longest_gap_return} trackColor="rgba(0,0,0,0.12)" />
        </div>

        {others.length > 0 && (
          <div style={{ backgroundColor: theme.surface }} className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0">
              {c.othersKicker}
            </div>
            <div className="flex-1 min-h-0 grid gap-3 mt-4" style={{ gridTemplateRows: `repeat(${others.length}, minmax(0, 1fr))` }}>
              {others.map((a) => (
                <div key={a.name} style={{ backgroundColor: muted }} className="rounded-[24px] px-5 flex items-center gap-4 min-h-0 min-w-0 overflow-hidden">
                  <MediaAvatar src={a.image} name={a.name} size={96} theme={theme} rounded="full" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[38px] leading-[1.08] tracking-[-0.02em] truncate">{a.name}</div>
                    <div style={{ color: theme.textMuted }} className="font-sans text-[23px] font-semibold truncate tabular-nums">
                      {c.other(a.returns, a.longest_gap_days)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[28px] px-8 py-6 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase truncate">
              {c.kicker}
            </div>
            <div className="font-sans text-[24px] font-semibold opacity-85 mt-1 truncate">{c.returns}</div>
          </div>
          <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] tabular-nums shrink-0">{top.returns}×</div>
        </div>
      </div>
    </div>
  );
}
