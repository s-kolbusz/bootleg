import type { Lang } from "../types/wrapped";

/**
 * One year as a strip, January to December, with a mark on each given day
 * (loop days, comebacks). Marks inherit the tile's text colour.
 */
export function YearTimeline({
  year,
  dates,
  lang,
  highlight,
  trackColor,
  highlightColor,
}: {
  year: number;
  /** "YYYY-MM-DD" days of `year`. */
  dates: string[];
  lang: Lang;
  /** One day drawn larger (the longest break, the best day). */
  highlight?: string;
  trackColor: string;
  /** Colour of the highlighted day (default: the text colour). */
  highlightColor?: string;
}) {
  const start = Date.UTC(year, 0, 1);
  const span = Date.UTC(year + 1, 0, 1) - start;
  const at = (d: string) => (100 * (Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) - start)) / span;
  const months = Array.from({ length: 12 }, (_, m) =>
    new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(year, m, 15)))
  );
  const inYear = dates.filter((d) => Number(d.slice(0, 4)) === year);

  return (
    <div className="w-full">
      <div className="relative h-[64px]">
        <div style={{ backgroundColor: trackColor }} className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[14px] rounded-full" />
        {inYear.map((d) => {
          const big = d === highlight;
          return (
            <div
              key={d}
              style={{
                left: `${at(d)}%`,
                width: big ? 56 : 26,
                height: big ? 56 : 26,
                backgroundColor: big && highlightColor ? highlightColor : "currentColor",
                zIndex: big ? 1 : 0,
                boxShadow: big ? "0 0 0 6px rgba(0,0,0,0.25)" : undefined,
              }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            />
          );
        })}
      </div>
      <div className="grid grid-cols-12 mt-2">
        {months.map((m, i) => (
          <div key={i} className="font-display text-[19px] font-extrabold text-center opacity-70 uppercase">
            {m}
          </div>
        ))}
      </div>
    </div>
  );
}
