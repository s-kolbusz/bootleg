import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { fmtDec, fmtNum, plPlural } from "../lib/i18n";
import { getLongFormsRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { CardHeader, InsetPanel, Kicker, fmtMonth, highlightBar, insetOnAccent, monthInitials, peakIndex } from "./newCardParts";

const ROW_KICKERS_EN = ["Front row at home", "Start to finish", "The long way round", "One more encore"];

/** Minutes as "1:02" (hours and minutes). */
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

/**
 * Long forms (spec etap 3, ch. 9): the sets and concerts themselves, with
 * title, channel and length. Card 09 shows listening sessions and card 02 the
 * minutes; neither names a set.
 */
export function SlideLongForms({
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
  const l = data.long_forms;
  if (!l || l.count === 0 || l.items.length === 0) return null;
  const year = data.meta.year;
  const roast = tone === "roast" ? getLongFormsRoast(lang) : null;
  // the number and its unit apart, so a long unit ("godz.") never pushes the number out of the tile
  const underHour = l.minutes < 60;
  const timeValue = underHour ? fmtNum(Math.max(1, l.minutes), lang) : fmtDec(l.minutes / 60, lang);
  const timeUnit = underHour ? "min" : lang === "pl" ? "godz." : "h";
  const avg = Math.round(l.minutes / l.count);
  const peak = peakIndex(l.by_month);
  const max = Math.max(1, ...l.by_month);
  const letters = monthInitials(lang);
  const count = fmtNum(l.count, lang);

  const c =
    lang === "pl"
      ? {
          eyebrow: `SETY I KONCERTY · ${year}`,
          headline: "Jeden utwór to było za mało",
          sub: `W tym roku odbyło się ${count} ${plPlural(l.count, "długie słuchanie", "długie słuchania", "długich słuchań")} — każde trwało ponad 20 minut.`,
          pill: `${count} ${plPlural(l.count, "długi odsłuch", "długie odsłuchy", "długich odsłuchów")}`,
          timeKicker: "CZAS NA SETY I KONCERTY",
          timeSub: "w porównaniu z tym, co zwykle u Ciebie gra",
          distinct: "Różnych setów i koncertów",
          avg: "Średnio minut na odsłuch",
          length: "DŁUGOŚĆ",
          listened: (n: number) => `${fmtNum(n, lang)} min słuchania`,
          chart: "MIESIĄC PO MIESIĄCU",
          peak: `${fmtMonth(peak, lang)} · ${fmtNum(l.by_month[peak], lang)}×`,
          rowKickers: ["Kanapa, pierwszy rząd", "Od deski do deski", "Długa droga", "Jeszcze jeden bis"],
        }
      : {
          eyebrow: `SETS & CONCERTS · ${year}`,
          headline: "When one song wasn't enough",
          sub: `${count} ${enPlural(l.count, "time", "times")} this year you pressed play on something over 20 minutes long.`,
          pill: `${count} ${enPlural(l.count, "long play", "long plays")}`,
          timeKicker: "TIME IN SETS AND CONCERTS",
          timeSub: "on top of your regular tracks",
          distinct: enPlural(l.distinct, "Different set or concert", "Different sets and concerts"),
          avg: "Minutes per sitting, on average",
          length: "LENGTH",
          listened: (n: number) => `${fmtNum(n, lang)} min listened`,
          chart: "MONTH BY MONTH",
          peak: `${fmtMonth(peak, lang)} · ${fmtNum(l.by_month[peak], lang)}×`,
          rowKickers: ROW_KICKERS_EN,
        };
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the fourth set gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${c.pill}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the time, then how many and how long */}
      <div className="shrink-0 grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4">
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="rounded-[32px] px-7 py-6 flex flex-col justify-between gap-3 min-w-0">
          <Kicker className="opacity-80">{c.timeKicker}</Kicker>
          <div className="font-display font-black leading-[0.86] tracking-[-0.05em] tabular-nums whitespace-nowrap">
            <span className="text-[120px]">{timeValue}</span>
            <span className="text-[52px] tracking-[-0.02em] ml-2">{timeUnit}</span>
          </div>
          <div className="font-display font-black text-[26px] leading-[1.15] line-clamp-2">{c.timeSub}</div>
        </div>
        <div className="grid grid-rows-2 gap-4 min-w-0">
          <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="rounded-[28px] px-6 py-4 flex items-center gap-4 min-w-0">
            <div className="font-display font-black text-[60px] leading-[0.92] tracking-[-0.03em] tabular-nums shrink-0">{fmtNum(l.distinct, lang)}</div>
            <div style={{ color: theme.secondary }} className="font-display font-extrabold text-[18px] leading-[1.2] tracking-[0.06em] uppercase line-clamp-3">
              {c.distinct}
            </div>
          </div>
          <div style={{ backgroundColor: theme.surface, color: theme.text }} className="rounded-[28px] px-6 py-4 flex items-center gap-4 min-w-0">
            <div className="font-display font-black text-[60px] leading-[0.92] tracking-[-0.03em] tabular-nums shrink-0">{fmtNum(avg, lang)}</div>
            <div style={{ color: theme.textMuted }} className="font-display font-extrabold text-[18px] leading-[1.2] tracking-[0.06em] uppercase line-clamp-3">
              {c.avg}
            </div>
          </div>
        </div>
      </div>

      {/* the sets themselves: length, title, channel, times played */}
      <div className="shrink-0 flex flex-col gap-3">
        {l.items.slice(0, 4).map((s, i) => {
          const lead = i === 0;
          return (
            <div
              key={`${s.artist}-${s.title}`}
              style={{ backgroundColor: lead ? theme.accent : theme.surface, color: lead ? theme.accentText : theme.text }}
              className={`h-[124px] rounded-[28px] pl-4 pr-6 flex items-center gap-5 min-w-0 overflow-hidden ${i === 3 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            >
              <div style={lead ? insetOnAccent(theme) : { backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="w-[136px] h-[96px] shrink-0 rounded-[20px] flex flex-col items-center justify-center">
                <div className="font-display font-black text-[44px] leading-[1] tabular-nums">{hm(s.length_min)}</div>
                <div style={lead ? undefined : { color: theme.secondary }} className={`font-display text-[15px] font-extrabold tracking-[0.1em] uppercase mt-1 ${lead ? "opacity-75" : ""}`}>
                  {c.length}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-[18px] font-extrabold leading-[1.15] tracking-[0.06em] uppercase opacity-75 truncate">{kickers[i] ?? ""}</div>
                <div className="font-display font-black text-[34px] leading-[1.1] tracking-[-0.02em] truncate">
                  {s.artist} · {s.title}
                </div>
                <span
                  style={lead ? insetOnAccent(theme) : { backgroundColor: theme.accent, color: theme.accentText }}
                  className="inline-block max-w-full truncate align-top mt-1 px-3 py-0.5 rounded-full font-display text-[18px] font-black whitespace-nowrap"
                >
                  {s.channel || s.artist}
                </span>
              </div>
              <div className="text-right shrink-0">
                <div className="font-display font-black text-[44px] leading-[1.05] tabular-nums whitespace-nowrap">{fmtNum(s.plays, lang)}×</div>
                <div style={lead ? undefined : { color: theme.textMuted }} className={`font-sans text-[21px] font-semibold tabular-nums whitespace-nowrap ${lead ? "opacity-85" : ""}`}>
                  {c.listened(s.listened_min)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* long plays per month, the busiest month in the accent gradient */}
      <InsetPanel theme={theme} kicker={c.chart} badge={c.peak} className="flex-1 min-h-[170px]">
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 items-end mt-4">
          {l.by_month.map((n, i) => (
            <div key={i} className="h-full flex flex-col justify-end items-center gap-1.5 min-w-0">
              {n > 0 && (
                <div style={{ color: i === peak ? theme.secondary : "rgba(255,255,255,0.7)" }} className="font-display text-[20px] font-extrabold tabular-nums leading-none">
                  {n}
                </div>
              )}
              <div className="w-full flex-1 min-h-0 flex items-end">
                <div
                  style={{ height: `${Math.max(4, (100 * n) / max)}%`, background: i === peak ? highlightBar(theme) : n > 0 ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.16)" }}
                  className="w-full rounded-t-[10px] min-h-[6px]"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-12 gap-3 mt-2 shrink-0">
          {letters.map((m, i) => (
            <div key={i} style={{ color: i === peak ? theme.secondary : "rgba(255,255,255,0.6)" }} className="font-display text-[19px] font-extrabold text-center uppercase">
              {m}
            </div>
          ))}
        </div>
      </InsetPanel>
    </div>
  );
}
