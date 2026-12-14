import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateCompact, fmtDateShort, fmtNum, plPlural } from "../lib/i18n";
import { getFirstTrackRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { CardHeader, InsetPanel, Kicker, StatTiles, insetOnAccent, monthInitials, type Tile } from "./newCardParts";

/**
 * First track of the year (spec etap 3, ch. 5): the first play in the first
 * three days, the minute it started, what followed it that day and what the
 * rest of the year did with it. No current card shows this (spec ch. 9).
 */
export function SlideFirstTrack({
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
  const f = data.first_track;
  if (!f) return null;
  const year = data.meta.year;
  const replayed = f.later_plays > 0;
  const roast = tone === "roast" ? getFirstTrackRoast(lang, f.title, replayed) : null;
  const day = fmtDateShort(f.date, lang);
  const months = f.by_month.filter((n) => n > 0).length;
  const more = fmtNum(f.later_plays, lang);
  const letters = monthInitials(lang);
  const inset = insetOnAccent(theme);
  // nothing else was played that day: the panel then tells what came next instead of the day's first plays
  const lonely = f.first_day.length <= 1;
  const dayNo = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86400000);
  const gapDays = f.next_play ? dayNo(f.next_play.date) - dayNo(f.date) : null;
  // never replayed: the grid shows the artist's year instead of the track's, when the artist has one
  const artistMonths = !replayed && f.artist_by_month && f.artist_by_month.filter((n) => n > 0).length >= 2 ? f.artist_by_month : null;
  const grid = replayed ? f.by_month : artistMonths;

  const c =
    lang === "pl"
      ? {
          eyebrow: `PIERWSZY UTWÓR ROKU · ${year}`,
          headline: replayed ? `${year} zaczął się od utworu „${f.title}”` : `Na początku ${year}: ${f.title}`,
          sub: replayed ? `${f.artist}: pierwszy utwór roku, a potem jeszcze ${more} ${plPlural(f.later_plays, "raz", "razy", "razy")}.` : `${f.artist}: pierwszy utwór roku i ani jednego odtworzenia więcej.`,
          heroKicker: `ODTWORZENIE NR 1 · ${day}`,
          heroLabel: "o tej porze zaczął się Twój muzyczny rok",
          nextKicker: "PIERWSZE ODTWORZENIA ROKU",
          dayBadge: `${fmtNum(f.first_day_plays, lang)} ${plPlural(f.first_day_plays, "odtworzenie", "odtworzenia", "odtworzeń")} tego dnia`,
          first: "Pierwszy",
          monthsKicker: `JEGO ODTWORZENIA MIESIĄC PO MIESIĄCU · ŁĄCZNIE ${fmtNum(f.later_plays + 1, lang)}`,
          moreTile: plPlural(f.later_plays, "Kolejne odtworzenie w tym roku", "Kolejne odtworzenia w tym roku", "Kolejnych odtworzeń w tym roku"),
          rankTile: "Miejsce wśród artystów",
          lastTile: `Ostatnie odtworzenie · grał przez ${months} ${plPlural(months, "miesiąc", "miesiące", "miesięcy")}`,
          afterKicker: "CO BYŁO POTEM",
          artistPlaysTile: `${plPlural(f.artist_plays, "Odtworzenie", "Odtworzenia", "Odtworzeń")} z ${f.artist} w ${year}`,
          gapTile: `${plPlural(gapDays ?? 0, "Dzień", "Dni", "Dni")} do następnego odtworzenia`,
          artistMonthsKicker: `${f.artist} · MIESIĄC PO MIESIĄCU · ${fmtNum(f.artist_plays, lang)} ${plPlural(f.artist_plays, "ODTWORZENIE", "ODTWORZENIA", "ODTWORZEŃ")}`,
        }
      : {
          eyebrow: `FIRST TRACK OF ${year}`,
          headline: replayed ? `${year} started with ${f.title}` : `Played once to open ${year}: ${f.title}`,
          sub: replayed ? `${f.artist} got the first play of the year and ${more} more after it.` : `${f.artist} got the first play of the year and not one after it.`,
          heroKicker: `PLAY NO. 1 · ${day}`,
          heroLabel: "on the clock when your year in music began",
          nextKicker: "THE FIRST PLAYS OF THE YEAR",
          dayBadge: `${fmtNum(f.first_day_plays, lang)} ${enPlural(f.first_day_plays, "play", "plays")} that day`,
          first: "First",
          monthsKicker: `PLAYS OF IT, MONTH BY MONTH · ${fmtNum(f.later_plays + 1, lang)} IN ALL`,
          moreTile: enPlural(f.later_plays, "More play this year", "More plays this year"),
          rankTile: `${f.artist} among your artists of ${year}`,
          lastTile: `Last play · a play in ${months} ${enPlural(months, "month", "months")}`,
          afterKicker: "WHAT CAME NEXT",
          artistPlaysTile: `${enPlural(f.artist_plays, "Play", "Plays")} of ${f.artist} in ${year}`,
          gapTile: `${enPlural(gapDays ?? 0, "Day", "Days")} until the next play of anything`,
          artistMonthsKicker: `${f.artist}, MONTH BY MONTH · ${fmtNum(f.artist_plays, lang)} ${enPlural(f.artist_plays, "PLAY", "PLAYS")}`,
        };

  const rankTile: Tile[] = f.artist_rank ? [{ value: `#${fmtNum(f.artist_rank, lang)}`, label: c.rankTile }] : [];
  // never replayed: no "+0" tile; the artist's year and the wait for the next play instead
  const tiles: Tile[] = replayed
    ? [{ value: `+${more}`, label: c.moreTile, strong: true }, ...rankTile, { value: fmtDateCompact(f.last_play, lang), label: c.lastTile }]
    : [
        { value: fmtNum(f.artist_plays, lang), label: c.artistPlaysTile, strong: true },
        ...rankTile,
        ...(gapDays !== null && gapDays > 0 ? [{ value: fmtNum(gapDays, lang), label: c.gapTile }] : []),
      ];
  const sameAsNext = f.next_play && f.artist_next && f.next_play.artist === f.artist && f.next_play.date === f.artist_next.date && f.next_play.time === f.artist_next.time;
  const rows: { when: string; title: string; artist: string }[] = lonely
    ? [
        { when: f.time, title: f.title, artist: f.artist },
        ...(f.next_play ? [{ when: fmtDateCompact(f.next_play.date, lang), title: f.next_play.title, artist: `${f.next_play.artist} · ${f.next_play.time}` }] : []),
        ...(f.artist_next && !sameAsNext ? [{ when: fmtDateCompact(f.artist_next.date, lang), title: f.artist_next.title, artist: `${f.artist} · ${f.artist_next.time}` }] : []),
      ]
    : f.first_day.map((p) => ({ when: p.time, title: p.title, artist: p.artist }));

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the clock shrinks and the fourth play of the day gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${day} · ${f.time}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the minute the year started, the track, and the months it came back in */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="shrink-0 rounded-[32px] px-8 py-7 flex flex-col gap-5 min-w-0 overflow-hidden">
        <div className="flex items-end justify-between gap-6 min-w-0">
          <div className="font-display font-black text-[200px] leading-[0.8] tracking-[-0.05em] tabular-nums shrink-0 [@container(max-height:1360px)]:text-[150px]">{f.time}</div>
          <div className="min-w-0 text-right pb-1">
            <Kicker className="opacity-80">{c.heroKicker}</Kicker>
            <div className="font-display font-black text-[28px] leading-[1.15] mt-1 line-clamp-3">{c.heroLabel}</div>
          </div>
        </div>
        <div style={inset} className="rounded-[28px] p-5 flex items-center gap-5 min-w-0">
          <MediaAvatar src={f.cover} name={f.title} size={132} theme={theme} rounded="2xl" />
          <div className="min-w-0 flex-1">
            <div className="font-display font-black text-[44px] leading-[1.06] tracking-[-0.02em] line-clamp-2 break-words">{f.title}</div>
            <div className="font-sans text-[25px] font-semibold opacity-80 truncate mt-1">{f.artist}</div>
          </div>
        </div>
        {grid && (
          <div className="min-w-0">
            <Kicker className="opacity-80">{replayed ? c.monthsKicker : c.artistMonthsKicker}</Kicker>
            <div className="grid grid-cols-12 gap-2 mt-2">
              {grid.map((n, m) => (
                <div
                  key={m}
                  style={n > 0 ? (m === 0 ? { backgroundColor: "#FFFFFF", color: "#111216" } : inset) : { borderColor: "currentColor" }}
                  className={`h-[76px] rounded-[16px] flex flex-col items-center justify-center min-w-0 ${n > 0 ? "" : "border-[3px] border-dashed opacity-40"}`}
                >
                  <div className="font-display font-black text-[28px] leading-none tabular-nums">{n > 0 ? n : ""}</div>
                  <div className="font-display text-[16px] font-extrabold uppercase leading-none mt-1.5 opacity-80">{letters[m]}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <StatTiles tiles={tiles} theme={theme} />

      {/* the first plays of that day, in order (or, when it was the only one, what came next); the first one in the highlight colour */}
      {rows.length > 1 && (
        <InsetPanel theme={theme} kicker={lonely ? c.afterKicker : c.nextKicker} badge={lonely ? undefined : c.dayBadge} className="flex-1 min-h-0">
          <div className="mt-2 flex-1 min-h-0 flex flex-col">
            {rows.map((p, i) => (
              <div key={i} className={`flex-1 min-h-0 flex items-stretch gap-5 min-w-0 ${i === 3 ? "[@container(max-height:1360px)]:hidden" : ""}`}>
                <div style={{ color: i === 0 ? theme.secondary : "rgba(255,255,255,0.7)" }} className="w-[124px] shrink-0 self-center font-display font-black text-[34px] leading-[1.2] tabular-nums whitespace-nowrap">
                  {p.when}
                </div>
                <div className="relative w-[24px] shrink-0">
                  <div className={`absolute left-1/2 -translate-x-1/2 w-[4px] ${i === 0 ? "top-1/2" : "top-0"} ${i === rows.length - 1 ? "bottom-1/2" : "bottom-0"} ${i === 2 ? "[@container(max-height:1360px)]:bottom-1/2" : ""}`} style={{ backgroundColor: "rgba(255,255,255,0.18)" }} />
                  <div
                    style={{ backgroundColor: i === 0 ? theme.secondary : "#FFFFFF", width: i === 0 ? 24 : 14, height: i === 0 ? 24 : 14 }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  />
                </div>
                <div className="min-w-0 flex-1 self-center">
                  <div className="font-display font-extrabold text-[32px] leading-[1.15] tracking-[-0.01em] truncate">{p.title}</div>
                  <div className="font-sans text-[22px] font-semibold text-white/65 truncate">{p.artist}</div>
                </div>
                {i === 0 && (
                  <span style={{ backgroundColor: theme.secondary, color: "#111216" }} className="self-center shrink-0 px-3 py-0.5 rounded-full font-display text-[18px] font-black uppercase tracking-[0.06em]">
                    {c.first}
                  </span>
                )}
              </div>
            ))}
          </div>
        </InsetPanel>
      )}
    </div>
  );
}
