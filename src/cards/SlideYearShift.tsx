import type { Lang, PosterPalette, Tone, WrappedDataset, YearShift } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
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
  const badge = rise ? `${fmtDec(factor, lang)}×` : `−${fallPct}%`;
  const max = Math.max(1, top.plays, top.prev_plays);
  const delta = Math.abs(top.plays - top.prev_plays);
  const monthMax = Math.max(1, ...top.by_month.now, ...top.by_month.prev);
  const monthLetters = Array.from({ length: 12 }, (_, m) =>
    new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(year, m, 15)))
  );
  const playsWord = (n: number) =>
    lang === "pl" ? plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń") : enPlural(n, "play", "plays");

  const c =
    lang === "pl"
      ? {
          eyebrow: rise ? `AWANS ROKU · ${prevYear} → ${year}` : `ROZSTANIE ROKU · ${prevYear} → ${year}`,
          headline: rise ? `${top.name}: z supportu na główną scenę` : `${top.name}: coraz rzadziej na Twoich słuchawkach`,
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} W PORÓWNANIU Z ${prevYear}` : `−${fmtNum(delta, lang)} ${playsWord(delta)} W PORÓWNANIU Z ${prevYear}`,
          othersKicker: rise ? "TEŻ PNIĄ SIĘ W GÓRĘ" : "TEŻ ODCHODZĄ W NIEPAMIĘĆ",
          heroSub: rise ? `więcej odtworzeń niż w ${prevYear}` : `mniej odtworzeń niż w ${prevYear}`,
          footer: rise
            ? `To nie nowe zauroczenie — ${top.name} ma u Ciebie staż jeszcze z ${prevYear}.`
            : top.plays === 0
              ? `W ${year} — absolutna cisza. Zero odtworzeń.`
              : `${fmtNum(top.plays, lang)} ${playsWord(top.plays)} w ${year} — rok wcześniej było ich ${fmtNum(top.prev_plays, lang)}.`,
        }
      : {
          eyebrow: rise ? `RISE OF THE YEAR · ${prevYear} → ${year}` : `BREAKUP OF THE YEAR · ${prevYear} → ${year}`,
          headline: rise ? `${top.name} went from side act to headliner` : `You drifted away from ${top.name}`,
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR` : `−${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR`,
          othersKicker: rise ? "ALSO ON THE WAY UP" : "ALSO FADING OUT",
          heroSub: rise ? `as many plays as in ${prevYear}` : `fewer plays than in ${prevYear}`,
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
    // a size container: in 4:5 (laid out 1,318 px tall here, 9:16 is 1,410) the month chart and the third artist give way
    <div className="flex flex-col h-full gap-5" style={{ containerType: "size" }}>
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
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="grow-[1.6] shrink-0 basis-auto rounded-[32px] p-8 flex flex-col justify-between gap-5 [@container(max-height:1360px)]:gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <MediaAvatar src={top.image} name={top.name} size={144} theme={theme} rounded="full" />
            <div className="min-w-0">
              <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80 truncate">{c.kicker}</div>
              <div className="font-display font-black text-[52px] leading-[1.05] tracking-[-0.02em] truncate">{top.name}</div>
            </div>
          </div>

          <div>
            <div className="font-display font-black text-[160px] leading-[0.84] tracking-[-0.05em] tabular-nums [@container(max-height:1360px)]:text-[120px]">{badge}</div>
            <div className="font-display font-black text-[38px] leading-[1.1] mt-4">{c.heroSub}</div>
          </div>

          {/* month by month: last year faint, this year strong */}
          <div className="flex-1 min-h-[120px] flex flex-col [@container(max-height:1360px)]:hidden">
            <div className="flex-1 min-h-0 grid grid-cols-12 gap-2 items-end">
              {top.by_month.now.map((n, i) => {
                const p = top.by_month.prev[i];
                return (
                  <div key={i} className="h-full flex items-end justify-center gap-[3px]">
                    <div style={{ height: `${Math.max(2, (100 * p) / monthMax)}%`, backgroundColor: theme.accentText, opacity: 0.35 }} className="w-1/2 rounded-t-[8px]" />
                    <div style={{ height: `${Math.max(2, (100 * n) / monthMax)}%`, backgroundColor: theme.accentText, opacity: 0.9 }} className="w-1/2 rounded-t-[8px]" />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-2 mt-2">
              {monthLetters.map((m, i) => (
                <div key={i} className="font-display text-[19px] font-extrabold text-center opacity-70 uppercase">
                  {m}
                </div>
              ))}
            </div>
          </div>

          {/* last year vs this year */}
          <div className="flex flex-col gap-3">
            {bars.map((b) => (
              <div key={b.y} className="flex items-center gap-5">
                <div className="w-[96px] shrink-0 font-display text-[28px] font-extrabold tabular-nums opacity-85">{b.y}</div>
                <div className="flex-1 min-w-0 h-[56px] rounded-[16px] overflow-hidden" style={{ backgroundColor: "rgba(0,0,0,0.10)" }}>
                  <div
                    style={{ width: `${Math.max(2, (100 * b.n) / max)}%`, backgroundColor: theme.accentText, opacity: b.strong ? 0.9 : 0.4 }}
                    className="h-full rounded-[16px]"
                  />
                </div>
                <div className="w-[190px] shrink-0 text-right font-display font-black text-[56px] leading-none tracking-[-0.03em] tabular-nums">
                  {fmtNum(b.n, lang)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {others.length > 0 && (
          <div style={{ backgroundColor: theme.surface }} className="flex-1 min-h-0 overflow-hidden rounded-[32px] p-7 flex flex-col">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0">
              {c.othersKicker}
            </div>
            <div className="flex-1 min-h-0 flex flex-col gap-3 mt-4">
              {others.map((a: YearShift, i) => (
                <div
                  key={a.name}
                  style={{ backgroundColor: muted }}
                  className={`flex-1 min-h-[96px] rounded-[24px] px-5 py-3 flex items-center justify-between gap-4 min-w-0 overflow-hidden ${i > 0 ? "[@container(max-height:1360px)]:hidden" : ""}`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <MediaAvatar src={a.image} name={a.name} size={80} theme={theme} rounded="full" />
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
