import type { Lang, PosterPalette, Tone, WrappedDataset, YearShift } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDec, fmtNum } from "../lib/i18n";
import { getDropRoast, getRiseRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";

type Mode = "rise" | "drop";

/**
 * Rise and drop of the year (spec etap 3, ch. 9): one artist already known the
 * year before, this year against last year. Card 11's discoveries are new in
 * the history; cards 01/12 compare total hours, not one artist.
 */
function SlideYearShift({
  mode,
  data,
  theme,
  lang,
  tone = "roast",
}: {
  mode: Mode;
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
}) {
  const list = (mode === "rise" ? data.rise : data.drop)?.artists ?? [];
  const top = list[0];
  if (!top) return null;
  const others = list.slice(1, 3);
  const year = data.meta.year;
  const prevYear = year - 1;
  const rise = mode === "rise";
  const roast = tone === "roast" ? (rise ? getRiseRoast(lang, top.name) : getDropRoast(lang, top.name)) : null;
  const muted = theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)";
  const factor = top.prev_plays > 0 ? top.plays / top.prev_plays : 0;
  const fallPct = top.prev_plays > 0 ? Math.round((100 * (top.prev_plays - top.plays)) / top.prev_plays) : 0;
  const badge = rise ? `×${fmtDec(factor, lang)}` : `−${fallPct}%`;
  const max = Math.max(1, top.plays, top.prev_plays);
  const delta = Math.abs(top.plays - top.prev_plays);
  const playsWord = (n: number) => enPlural(n, "play", "plays");

  const c =
    lang === "pl"
      ? {
          eyebrow: rise ? `RISE OF THE YEAR · ${prevYear} → ${year}` : `BREAKUP OF THE YEAR · ${prevYear} → ${year}`, // PL-TODO
          headline: rise ? `${top.name} went from side act to headliner` : `You drifted away from ${top.name}`, // PL-TODO
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR` : `−${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR`, // PL-TODO
          othersKicker: rise ? "ALSO ON THE WAY UP" : "ALSO FADING OUT", // PL-TODO
          footer: rise
            ? `Not a new crush: you already knew ${top.name} in ${prevYear}.` // PL-TODO
            : top.plays === 0
              ? `Not a single play of ${top.name} in ${year}.` // PL-TODO
              : `${fmtNum(top.plays, lang)} ${playsWord(top.plays)} in ${year}, down from ${fmtNum(top.prev_plays, lang)}.`, // PL-TODO
        }
      : {
          eyebrow: rise ? `RISE OF THE YEAR · ${prevYear} → ${year}` : `BREAKUP OF THE YEAR · ${prevYear} → ${year}`,
          headline: rise ? `${top.name} went from side act to headliner` : `You drifted away from ${top.name}`,
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR` : `−${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR`,
          othersKicker: rise ? "ALSO ON THE WAY UP" : "ALSO FADING OUT",
          footer: rise
            ? `Not a new crush: you already knew ${top.name} in ${prevYear}.`
            : top.plays === 0
              ? `Not a single play of ${top.name} in ${year}.`
              : `${fmtNum(top.plays, lang)} ${playsWord(top.plays)} in ${year}, down from ${fmtNum(top.prev_plays, lang)}.`,
        };

  const bars: { y: number; n: number; strong: boolean }[] = [
    { y: prevYear, n: top.prev_plays, strong: !rise },
    { y: year, n: top.plays, strong: rise },
  ];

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
          <div className="flex items-center justify-between gap-4 min-w-0">
            <div className="flex items-center gap-5 min-w-0">
              <MediaAvatar src={top.image} name={top.name} size={144} theme={theme} rounded="full" />
              <div className="min-w-0">
                <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80 truncate">{c.kicker}</div>
                <div className="font-display font-black text-[52px] leading-[1.05] tracking-[-0.02em] truncate">{top.name}</div>
              </div>
            </div>
            <div
              style={{ backgroundColor: theme.accentText, color: theme.accent }}
              className="px-5 py-2 rounded-full font-display text-[44px] font-black shrink-0 tabular-nums"
            >
              {badge}
            </div>
          </div>

          {/* last year vs this year */}
          <div className="flex flex-col gap-4">
            {bars.map((b) => (
              <div key={b.y} className="flex items-center gap-5">
                <div className="w-[96px] shrink-0 font-display text-[28px] font-extrabold tabular-nums opacity-85">{b.y}</div>
                <div className="flex-1 min-w-0 h-[72px] rounded-[18px] overflow-hidden" style={{ backgroundColor: "rgba(0,0,0,0.10)" }}>
                  <div
                    style={{ width: `${Math.max(2, (100 * b.n) / max)}%`, backgroundColor: theme.accentText, opacity: b.strong ? 0.9 : 0.4 }}
                    className="h-full rounded-[18px]"
                  />
                </div>
                <div className="w-[190px] shrink-0 text-right font-display font-black text-[64px] leading-none tracking-[-0.03em] tabular-nums">
                  {fmtNum(b.n, lang)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {others.length > 0 && (
          <div style={{ backgroundColor: theme.surface }} className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0">
              {c.othersKicker}
            </div>
            <div className="flex-1 min-h-0 grid gap-3 mt-4" style={{ gridTemplateRows: `repeat(${others.length}, minmax(0, 1fr))` }}>
              {others.map((a: YearShift) => (
                <div key={a.name} style={{ backgroundColor: muted }} className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0 min-w-0 overflow-hidden">
                  <div className="flex items-center gap-4 min-w-0">
                    <MediaAvatar src={a.image} name={a.name} size={96} theme={theme} rounded="full" />
                    <div className="font-display font-black text-[38px] leading-[1.08] tracking-[-0.02em] truncate">{a.name}</div>
                  </div>
                  <div className="font-display font-black text-[40px] leading-none shrink-0 tabular-nums">
                    {fmtNum(a.prev_plays, lang)} → {fmtNum(a.plays, lang)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[24px] px-7 py-4">
          <span className="font-sans text-[23px] font-semibold leading-[1.25] opacity-95 line-clamp-2 text-pretty">{c.footer}</span>
        </div>
      </div>
    </div>
  );
}

type Props = { data: WrappedDataset; theme: PosterPalette; lang: Lang; tone?: Tone };

export function SlideRise(p: Props) {
  return <SlideYearShift mode="rise" {...p} />;
}

export function SlideDrop(p: Props) {
  return <SlideYearShift mode="drop" {...p} />;
}
