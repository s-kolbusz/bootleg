import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, plPlural } from "../lib/i18n";
import { getDiscoveriesRoast } from "../lib/roastCopy";
import { enPlural, historyRange, historyYears } from "./cardData";

export function Slide11Discoveries({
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
  const breakthroughs = data.breakthrough_artists.slice(0, 3);
  const veterans = data.veteran_artists.slice(0, 3);
  const year = data.meta.year;
  const roastDisc = tone === "roast" ? getDiscoveriesRoast(lang, year, data.veteran_artists.length > 0) : null;
  const range = lang === "pl" ? historyRange(data).replace(" - ", "–") : historyRange(data);
  const firstYear = historyYears(data).length <= 1;
  const vetYears = Math.max(3, ...veterans.map((a) => a.years_count || 0));
  // No veterans (short history): the second block shows the most regular artists
  // instead (most days with a play), skipping anyone already listed above.
  const taken = new Set(breakthroughs.map((a) => a.name));
  const regulars = veterans.length
    ? []
    : data.obsessions.most_consistent.filter((a) => !taken.has(a.name)).slice(0, 3);
  // Each block is as tall as its list (plus its heading), so one regular does not sit in a
  // panel sized for three. With three and three this is the old 50/50 split.
  const secondCount = regulars.length + veterans.length;
  const blockWeight = (rows: number) => Math.max(1, rows) + 0.45;
  const rowsOf = (rows: number) => ({ gridTemplateRows: `repeat(${Math.max(1, rows)}, minmax(0, 1fr))` });

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div
          style={{ color: theme.accent }}
          className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
        >
          {firstYear
            ? lang === "pl"
              ? `ARCHIWUM ${year} · PIERWSZY ROK`
              : `ARCHIVE ${year} · FIRST YEAR ON RECORD`
            : lang === "pl"
            ? `ARCHIWUM ${range}`
            : `ARCHIVE ${range}`}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {copy?.headline ?? (roastDisc
            ? roastDisc.headline
            : lang === "pl"
            ? "Nowe odkrycia, stali ulubieńcy"
            : veterans.length
            ? `New flames vs ${vetYears}-year OGs`
            : "New flames vs the regulars")}
        </h2>
      </div>

      {/* Zone B: Two Bento Blocks, sized by how many artists each one lists */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {/* Breakthroughs */}
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText, flex: `${blockWeight(breakthroughs.length)} 1 0%` }}
          className="min-h-0 rounded-[32px] p-7 flex flex-col"
        >
          <div className="font-display text-[19px] font-black leading-[1.2] tracking-[0.08em] uppercase opacity-85 shrink-0">
            {roastDisc
              ? roastDisc.breakthroughsKicker
              : lang === "pl"
              ? `MIŁOŚĆ OD PIERWSZEGO KLIKU · ${year}`
              : `${year} BREAKTHROUGHS · ZERO TO OBSESSED`}
          </div>
          <div className="flex-1 min-h-0 grid gap-3 mt-4" style={rowsOf(breakthroughs.length)}>
            {breakthroughs.map((a) => (
              <div
                key={a.name}
                style={{ backgroundColor: "rgba(0,0,0,0.08)" }}
                className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0 min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar src={a.image} name={a.name} size={120} theme={theme} rounded="2xl" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[40px] leading-[1.08] tracking-[-0.02em] truncate">
                      {a.name}
                    </div>
                    {(lang === "pl" ? a.primary_genre_pl : a.primary_genre_en) && (
                      <div className="font-sans text-[24px] font-semibold opacity-80 truncate mt-0.5">
                        {lang === "pl" ? a.primary_genre_pl : a.primary_genre_en}
                      </div>
                    )}
                  </div>
                </div>
                <div className="font-display font-black text-[50px] leading-none shrink-0 tabular-nums">
                  {fmtNum(a.plays, lang)}x
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Veterans */}
        {secondCount > 0 && (
        <div
          style={{ backgroundColor: theme.surface, flex: `${blockWeight(secondCount)} 1 0%` }}
          className="min-h-0 rounded-[32px] p-7 flex flex-col"
        >
          <div
            style={{ color: theme.secondary }}
            className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0"
          >
            {regulars.length
              ? lang === "pl"
                ? "REGULARNIE JAK PORANNA KAWA"
                : "REGULARS · PLAYED ON THE MOST DAYS"
              : roastDisc
              ? roastDisc.veteransKicker
              : lang === "pl"
              ? `ZERO ROZWODU · ${vetYears}+ ${plPlural(vetYears, "ROK", "LATA", "LAT")} (${range})`
              : `VETERANS · ${vetYears}+ YEARS, ZERO BREAKUPS (${range})`}
          </div>
          <div className="flex-1 min-h-0 grid gap-3 mt-4" style={rowsOf(secondCount)}>
            {regulars.map((a) => (
              <div
                key={a.name}
                style={{
                  backgroundColor: theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)",
                }}
                className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0 min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar src={a.image} name={a.name} size={120} theme={theme} rounded="full" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[40px] leading-[1.08] tracking-[-0.02em] truncate">
                      {a.name}
                    </div>
                    <div style={{ color: theme.textMuted }} className="font-sans text-[24px] font-semibold mt-0.5 truncate">
                      {fmtNum(a.plays, lang)}x {lang === "pl" ? `w ${year}` : `in ${year}`}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display font-black text-[50px] leading-none tabular-nums">{a.active_days}</div>
                  <div style={{ color: theme.textMuted }} className="font-display text-[21px] font-bold mt-1">
                    {lang === "pl" ? plPlural(a.active_days, "dzień", "dni", "dni") : enPlural(a.active_days, "day", "days")}
                  </div>
                </div>
              </div>
            ))}
            {veterans.map((a) => (
              <div
                key={a.name}
                style={{
                  backgroundColor: theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)",
                }}
                className="rounded-[24px] px-5 flex items-center justify-between gap-4 min-h-0 min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MediaAvatar src={a.image} name={a.name} size={120} theme={theme} rounded="full" />
                  <div className="min-w-0">
                    <div className="font-display font-black text-[40px] leading-[1.08] tracking-[-0.02em] truncate">
                      {a.name}
                    </div>
                    <div style={{ color: theme.textMuted }} className="font-sans text-[24px] font-semibold mt-0.5 truncate">
                      {a.years_count}{lang === "pl" ? " " : " "}
                      {lang === "pl" ? plPlural(a.years_count || 1, "rok", "lata", "lat") : enPlural(a.years_count || 1, "year", "years")} ·{" "}
                      {fmtNum(a.plays, lang)}x {lang === "pl" ? `w ${year}` : `in ${year}`}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display font-black text-[50px] leading-none tabular-nums">
                    {fmtNum(a.alltime_plays, lang)}x
                  </div>
                  <div style={{ color: theme.textMuted }} className="font-display text-[21px] font-bold mt-1">
                    {lang === "pl" ? "łącznie" : "all-time"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
