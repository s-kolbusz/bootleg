import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateShort, fmtNum, plPlural } from "../lib/i18n";
import { getComebacksRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { YearTimeline } from "./YearTimeline";
import { CardHeader, InsetPanel, Kicker, KickerRow } from "./newCardParts";

const ROW_KICKERS_EN = ["Back from the archive", "On again, off again"];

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
  copy,
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
  copy?: SlotCopy;
}) {
  const list = data.comebacks ?? [];
  const top = list[0];
  if (!top) return null;
  const others = list.slice(1, 3);
  const year = data.meta.year;
  const roast = tone === "roast" ? getComebacksRoast(lang, top.name) : null;
  const back = fmtDateShort(top.longest_gap_return, lang);
  // the last play before the longest break: the return day minus the break minus one
  const lastDay = new Date(Date.parse(`${top.longest_gap_return}T12:00:00Z`) - (top.longest_gap_days + 1) * 86400000).toISOString().slice(0, 10);
  const lastPlay = fmtDateShort(lastDay, lang) + (lastDay.slice(0, 4) !== String(year) ? ` ${lastDay.slice(0, 4)}` : "");
  const hasReturnDay = top.return_day_plays !== undefined && Boolean(top.return_track);

  const c =
    lang === "pl"
      ? {
          eyebrow: `POWROTY · ${year}`,
          headline: `${top.name} wciąż do Ciebie wraca`,
          kicker: "POWRÓT PO CO NAJMNIEJ TYGODNIOWEJ PRZERWIE",
          returns: plPlural(top.returns, "powrót w tym roku", "powroty w tym roku", "powrotów w tym roku"),
          plays: `${fmtNum(top.plays, lang)} ${plPlural(top.plays, "odtworzenie", "odtworzenia", "odtworzeń")} w ${year}`,
          gapKicker: "NAJDŁUŻSZA PRZERWA",
          gapLine: `powrót: ${back}`,
          days: plPlural(top.longest_gap_days, "dzień", "dni", "dni"),
          lastPlay: `Ostatni odsłuch: ${lastPlay}`,
          sub: "Powrót liczy się po co najmniej tygodniu bez ani jednego odtworzenia.",
          dayPlays: `${plPlural(top.return_day_plays ?? 0, "Odtworzenie", "Odtworzenia", "Odtworzeń")} · ${back}`,
          broughtBack: "Utwór, od którego zaczął się powrót",
          gapUnit: "dni przerwy",
          rowKickers: ["Powrót z archiwum", "Raz wraca, raz znika"],
        }
      : {
          eyebrow: `COMEBACKS · ${year}`,
          headline: `You kept coming back to ${top.name}`,
          kicker: "BACK AFTER A WEEK OR MORE AWAY",
          returns: enPlural(top.returns, "comeback this year", "comebacks this year"),
          plays: `${fmtNum(top.plays, lang)} ${enPlural(top.plays, "play", "plays")} in ${year}`,
          gapKicker: "LONGEST BREAK",
          gapLine: `back on ${back}`,
          days: enPlural(top.longest_gap_days, "day", "days"),
          lastPlay: `Last play: ${lastPlay}`,
          sub: "A comeback counts after a week or more without a single play.",
          dayPlays: `${enPlural(top.return_day_plays ?? 0, "Play", "Plays")} on ${back}`,
          broughtBack: "The one that brought them back",
          gapUnit: "days, longest break",
          rowKickers: ROW_KICKERS_EN,
        };
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the second other artist gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${top.returns} ${c.returns}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the longest break leads (spec ch. 9: breaks, not regularity) */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-1 min-h-0 justify-between rounded-[32px] px-8 py-7 flex flex-col gap-5 min-w-0">
        <div className="flex items-center gap-5 min-w-0">
          <MediaAvatar src={top.image} name={top.name} size={132} theme={theme} rounded="full" />
          <div className="min-w-0">
            <Kicker className="opacity-80">{c.gapKicker}</Kicker>
            <div className="font-display font-black text-[48px] leading-[1.05] tracking-[-0.02em] truncate">{top.name}</div>
            <div className="font-sans text-[24px] font-semibold opacity-85 truncate">{c.plays}</div>
          </div>
        </div>
        <div className="flex items-end gap-5 min-w-0">
          <div className="font-display font-black text-[176px] leading-[0.84] tracking-[-0.05em] tabular-nums shrink-0">{fmtNum(top.longest_gap_days, lang)}</div>
          <div className="min-w-0 pb-2">
            <div className="font-display font-black text-[38px] leading-[1.1]">{c.days}</div>
            <div className="font-sans text-[25px] font-semibold opacity-85 truncate">{c.gapLine}</div>
          </div>
        </div>

        {/* the break itself: last play before it, then the return */}
        <div className="flex items-center gap-4 min-w-0 font-display text-[22px] font-extrabold tabular-nums">
          <span className="shrink-0 rounded-full px-4 py-1.5" style={{ backgroundColor: "rgba(0,0,0,0.12)" }}>
            {c.lastPlay}
          </span>
          <div className="flex-1 min-w-[40px] border-t-[4px] border-dashed opacity-50" style={{ borderColor: "currentColor" }} />
          <span className="shrink-0 rounded-full px-4 py-1.5" style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}>
            {back}
          </span>
        </div>

        {/* every comeback of the year; the longest one in the accent */}
        <InsetPanel theme={theme} kicker={c.kicker} badge={`${top.returns}×`} className="shrink-0">
          <div className="mt-4">
            <YearTimeline year={year} dates={top.return_dates} lang={lang} highlight={top.longest_gap_return} trackColor="rgba(255,255,255,0.14)" highlightColor={theme.secondary} />
          </div>
        </InsetPanel>
      </div>

      {/* the return day: how many plays, and the track that brought them back */}
      {hasReturnDay && (
        <div className="shrink-0 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4">
          <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="rounded-[28px] px-6 py-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="font-display font-black text-[56px] leading-[0.92] tracking-[-0.03em] tabular-nums">{fmtNum(top.return_day_plays!, lang)}</div>
            <div style={{ color: theme.secondary }} className="font-display font-extrabold text-[18px] leading-[1.2] tracking-[0.06em] uppercase line-clamp-2">
              {c.dayPlays}
            </div>
          </div>
          <div
            style={{ backgroundColor: `${theme.secondary}22`, borderColor: `${theme.secondary}88`, color: theme.text }}
            className="rounded-[28px] border px-6 py-5 flex flex-col justify-center gap-3 min-w-0"
          >
            <span
              style={{ backgroundColor: `${theme.secondary}33`, color: theme.isLight ? theme.text : theme.secondary }}
              className="self-start max-w-full truncate px-4 py-1.5 rounded-full font-display text-[18px] font-black leading-[1.15] tracking-[0.08em] uppercase"
            >
              {c.broughtBack}
            </span>
            <p className="font-display font-extrabold text-[34px] leading-[1.12] tracking-[-0.02em] line-clamp-2 break-words">{top.return_track}</p>
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div className="shrink-0 flex flex-col gap-3">
          {others.map((a, i) => (
            <KickerRow
              key={a.name}
              theme={theme}
              image={a.image}
              name={a.name}
              kicker={kickers[i] ?? ""}
              badge={`${a.returns}×`}
              stat={fmtNum(a.longest_gap_days, lang)}
              unit={c.gapUnit}
              className={`h-[112px] ${i > 0 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
