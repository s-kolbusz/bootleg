import type { Lang, PosterPalette, Tone, WrappedDataset, YearShift } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getDropRoast, getRiseRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { CardHeader, InsetPanel, Kicker, KickerRow, StatTiles, fmtMonth, highlightBar, type Tile } from "./newCardParts";

type Mode = "rise" | "drop";

const RISE_KICKERS_EN = ["Climbing fast", "Gaining ground"];
const DROP_KICKERS_EN = ["Fading out", "Slowly left the room"];

const change = (a: YearShift, rise: boolean, lang: Lang) =>
  rise
    ? `${fmtDec(a.prev_plays > 0 ? a.plays / a.prev_plays : 0, lang)}×`
    : `−${a.prev_plays > 0 ? Math.round((100 * (a.prev_plays - a.plays)) / a.prev_plays) : 0}%`;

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
  copy,
}: {
  mode: Mode;
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
  copy?: SlotCopy;
}) {
  const list = (mode === "rise" ? data.rise : data.drop)?.artists ?? [];
  const top = list[0];
  if (!top) return null;
  const others = list.slice(1, 3);
  const year = data.meta.year;
  const prevYear = year - 1;
  const rise = mode === "rise";
  const roast = tone === "roast" ? (rise ? getRiseRoast(lang, top.name) : getDropRoast(lang, top.name)) : null;
  const delta = Math.abs(top.plays - top.prev_plays);
  const monthMax = Math.max(1, ...top.by_month.now, ...top.by_month.prev);
  // the peak month: this year's for a rise, last year's for a drop (what was lost)
  const peakSeries = rise ? top.by_month.now : top.by_month.prev;
  const peak = peakSeries.reduce((b, n, m) => (n > peakSeries[b] ? m : b), 0);
  const peakYear = rise ? year : prevYear;
  const monthLetters = Array.from({ length: 12 }, (_, m) =>
    new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(year, m, 15)))
  );
  const playsWord = (n: number) =>
    lang === "pl" ? plPlural(n, "odtworzenie", "odtworzenia", "odtworzeń") : enPlural(n, "play", "plays");

  const c =
    lang === "pl"
      ? {
          title: rise ? "AWANS ROKU" : "ROZSTANIE ROKU",
          headline: rise ? `${top.name}: z supportu na główną scenę` : `${top.name}: coraz rzadziej na Twoich słuchawkach`,
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} W PORÓWNANIU Z ${prevYear}` : `−${fmtNum(delta, lang)} ${playsWord(delta)} W PORÓWNANIU Z ${prevYear}`,
          heroSub: rise ? `więcej odtworzeń niż w ${prevYear}` : `mniej odtworzeń niż w ${prevYear}`,
          sub: rise
            ? `To nie nowe zauroczenie — ${top.name} ma u Ciebie staż jeszcze z ${prevYear}.`
            : top.plays === 0
              ? `W ${year} — absolutna cisza. Zero odtworzeń.`
              : `${fmtNum(top.plays, lang)} ${playsWord(top.plays)} w ${year} — rok wcześniej było ich ${fmtNum(top.prev_plays, lang)}.`,
          peakTile: `Najlepszy miesiąc ${peakYear} · ${fmtNum(peakSeries[peak], lang)} ${plPlural(peakSeries[peak], "odtworzenie", "odtworzenia", "odtworzeń")}`,
          chart: "Miesiąc po miesiącu",
          rowKickers: rise ? ["Szybko pnie się w górę", "Nabiera rozpędu"] : ["Powoli przygasa", "Wypada z obiegu"],
        }
      : {
          title: rise ? "RISE OF THE YEAR" : "BREAKUP OF THE YEAR",
          headline: rise ? `${top.name} went from side act to headliner` : `You drifted away from ${top.name}`,
          kicker: rise ? `+${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR` : `−${fmtNum(delta, lang)} ${playsWord(delta)} VS LAST YEAR`,
          heroSub: rise ? `as many plays as in ${prevYear}` : `fewer plays than in ${prevYear}`,
          sub: rise
            ? `Not a new crush: you already knew ${top.name} in ${prevYear}.`
            : top.plays === 0
              ? `Not a single play of ${top.name} in ${year}.`
              : `${fmtNum(top.plays, lang)} ${playsWord(top.plays)} in ${year}, down from ${fmtNum(top.prev_plays, lang)}.`,
          peakTile: `Best month of ${peakYear} · ${fmtNum(peakSeries[peak], lang)} ${enPlural(peakSeries[peak], "play", "plays")}`,
          chart: "Month by month",
          rowKickers: rise ? RISE_KICKERS_EN : DROP_KICKERS_EN,
        };

  const rankOf = (r: number | null | undefined) => (r ? `#${r}` : "—");
  const hasRanks = top.prev_rank !== undefined;
  const title = roast ? roast.eyebrow : c.title;
  const pill = hasRanks ? `${title} · ${rankOf(top.prev_rank)} → ${rankOf(top.rank)}` : `${title} · ${prevYear} → ${year}`;
  const tiles: Tile[] = [
    { value: fmtNum(top.prev_plays, lang), label: hasRanks && top.prev_rank ? `${prevYear} · #${top.prev_rank}` : String(prevYear), strong: !rise },
    { value: fmtNum(top.plays, lang), label: hasRanks && top.rank ? `${year} · #${top.rank}` : String(year), strong: rise },
    ...(peakSeries[peak] > 0 ? [{ value: fmtMonth(peak, lang), label: c.peakTile }] : []),
  ];
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (laid out 1,318 px tall here, 9:16 is 1,410) the second other artist gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={pill} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="shrink-0 rounded-[32px] px-8 py-6 flex flex-col gap-4 min-w-0">
        <div className="flex items-center gap-5 min-w-0">
          <MediaAvatar src={top.image} name={top.name} size={112} theme={theme} rounded="full" />
          <div className="min-w-0">
            <Kicker className="opacity-80">{c.kicker}</Kicker>
            <div className="font-display font-black text-[44px] leading-[1.06] tracking-[-0.02em] truncate">{top.name}</div>
          </div>
        </div>
        <div className="flex items-end justify-between gap-5 min-w-0">
          <div className="font-display font-black text-[128px] leading-[0.84] tracking-[-0.05em] tabular-nums shrink-0">{change(top, rise, lang)}</div>
          <div className="font-display font-black text-[30px] leading-[1.15] text-right pb-1 min-w-0 line-clamp-2">{c.heroSub}</div>
        </div>
      </div>

      <StatTiles tiles={tiles} theme={theme} />

      {/* month by month: last year faint, this year bright, the peak month in the accent gradient */}
      <InsetPanel theme={theme} kicker={c.chart} badge={`${prevYear} → ${year}`} className="flex-1 min-h-[180px]">
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-2 items-end mt-4">
          {top.by_month.now.map((n, i) => {
            const p = top.by_month.prev[i];
            const bar = (v: number, isPeak: boolean, faint: boolean) => (
              <div
                style={{ height: `${Math.max(2, (100 * v) / monthMax)}%`, background: isPeak ? highlightBar(theme) : faint ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)" }}
                className="w-1/2 rounded-t-[8px]"
              />
            );
            return (
              <div key={i} className="h-full flex items-end justify-center gap-[3px]">
                {bar(p, !rise && i === peak, true)}
                {bar(n, rise && i === peak, false)}
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-12 gap-2 mt-2 shrink-0">
          {monthLetters.map((m, i) => (
            <div key={i} style={{ color: i === peak ? theme.secondary : "rgba(255,255,255,0.6)" }} className="font-display text-[19px] font-extrabold text-center uppercase">
              {m}
            </div>
          ))}
        </div>
      </InsetPanel>

      {others.length > 0 && (
        <div className="shrink-0 flex flex-col gap-3">
          {others.map((a, i) => (
            <KickerRow
              key={a.name}
              theme={theme}
              image={a.image}
              name={a.name}
              kicker={kickers[i] ?? ""}
              badge={change(a, rise, lang)}
              stat={`${fmtNum(a.prev_plays, lang)} → ${fmtNum(a.plays, lang)}`}
              unit={playsWord(a.plays)}
              className={`h-[112px] ${i > 0 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type Props = { data: WrappedDataset; theme: PosterPalette; lang: Lang; tone?: Tone; copy?: SlotCopy };

export function SlideRise(p: Props) {
  return <SlideYearShift mode="rise" {...p} />;
}

export function SlideDrop(p: Props) {
  return <SlideYearShift mode="drop" {...p} />;
}
