import type { ReactNode } from "react";
import type { Lang, PosterPalette } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";

/**
 * Building blocks of the new cards, taken from the old ones: the filled status
 * pill and sub-line (card 01), stat tiles (cards 01 and 10), kicker rows with a
 * badge pill (card 07) and the dark inset panel (cards 02 and 09).
 */

/** Pill with a fact, headline, one-sentence sub-line. */
export function CardHeader({ theme, pill, headline, sub }: { theme: PosterPalette; pill: string; headline: string; sub?: string }) {
  return (
    <div className="shrink-0 min-w-0">
      <div
        style={{ backgroundColor: theme.secondary, color: "#111216" }}
        className="inline-block max-w-full truncate align-top px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
      >
        {pill}
      </div>
      <h2 className="font-display font-black text-[60px] leading-[0.96] tracking-[-0.03em] mt-4 line-clamp-3 text-balance break-words">{headline}</h2>
      {sub && (
        <p style={{ color: theme.textMuted }} className="font-sans text-[25px] leading-[1.3] font-semibold mt-3 line-clamp-2 text-pretty">
          {sub}
        </p>
      )}
    </div>
  );
}

export function Kicker({ children, color, className = "" }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <div style={color ? { color } : undefined} className={`font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase truncate ${className}`}>
      {children}
    </div>
  );
}

export type Tile = { value: string; label: string; strong?: boolean };

/** A row of stat tiles: big value, small uppercase label. A strong tile is dark (the theme's surfaceStrong). */
export function StatTiles({ tiles, theme }: { tiles: Tile[]; theme: PosterPalette }) {
  if (tiles.length === 0) return null;
  return (
    <div className="shrink-0 grid gap-4" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
      {tiles.map((t) => (
        <div
          key={t.label}
          style={{ backgroundColor: t.strong ? theme.surfaceStrong : theme.surface, color: t.strong ? "#FFFFFF" : theme.text }}
          className="rounded-[28px] px-6 py-5 flex flex-col justify-between gap-3 min-w-0"
        >
          <div className="font-display font-black text-[52px] leading-[0.92] tracking-[-0.03em] whitespace-nowrap tabular-nums truncate">{t.value}</div>
          <div
            style={{ color: t.strong ? theme.secondary : theme.textMuted }}
            className="font-display font-extrabold text-[18px] leading-[1.2] tracking-[0.06em] uppercase line-clamp-2"
          >
            {t.label}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Dark inset panel (white text) with a kicker and an optional badge on the right. */
export function InsetPanel({
  theme,
  kicker,
  badge,
  className = "",
  children,
}: {
  theme: PosterPalette;
  kicker: string;
  badge?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className={`rounded-[32px] px-7 py-6 flex flex-col min-w-0 ${className}`}>
      <div className="flex items-center justify-between gap-4 shrink-0 min-w-0">
        <Kicker color={theme.secondary}>{kicker}</Kicker>
        {badge && (
          <span
            style={{ backgroundColor: theme.secondary, color: "#111216" }}
            className="px-4 py-1 rounded-full font-display text-[18px] font-black tracking-[0.06em] uppercase tabular-nums shrink-0"
          >
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

/** A list row in card 07's style: rank, avatar, witty kicker, name with a badge pill, a stat with a unit line on the right. */
export function KickerRow({
  theme,
  rank,
  image,
  name,
  kicker,
  badge,
  stat,
  unit,
  className = "",
}: {
  theme: PosterPalette;
  rank?: number;
  image: string | null | undefined;
  name: string;
  kicker: string;
  badge?: string;
  stat: string;
  unit: string;
  className?: string;
}) {
  return (
    <div style={{ backgroundColor: theme.surface, color: theme.text }} className={`rounded-[28px] px-6 py-3 flex items-center justify-between gap-4 min-w-0 min-h-0 overflow-hidden ${className}`}>
      <div className="flex items-center gap-4 min-w-0">
        {rank !== undefined && <span className="font-display font-black text-[44px] w-10 text-center shrink-0 tabular-nums">{rank}</span>}
        <MediaAvatar src={image ?? null} name={name} size={96} theme={theme} rounded="full" />
        <div className="min-w-0">
          <div className="font-display text-[18px] font-extrabold leading-[1.15] tracking-[0.06em] uppercase opacity-75 truncate">{kicker}</div>
          <div className="font-display font-black text-[38px] leading-[1.08] tracking-[-0.02em] truncate">{name}</div>
          {badge && (
            <span
              style={{ backgroundColor: theme.accent, color: theme.accentText }}
              className="inline-block max-w-full truncate align-top mt-1 px-3 py-0.5 rounded-full font-display text-[18px] font-black tabular-nums whitespace-nowrap"
            >
              {badge}
            </span>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="font-display font-black text-[44px] leading-[1.05] tabular-nums whitespace-nowrap">{stat}</div>
        <div style={{ color: theme.textMuted }} className="font-sans text-[21px] font-semibold tabular-nums whitespace-nowrap">
          {unit}
        </div>
      </div>
    </div>
  );
}

/** "YYYY-MM" as a short month and year in the card's language ("Mar 2023"). */
export function fmtMonthYear(ym: string, lang: Lang): string {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15));
  return new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** Month 0..11 as a short name ("Sep"). */
export function fmtMonth(m: number, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2001, m, 15)));
}

const luminance = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

/** The gradient of the one highlighted bar on a dark inset panel (cards 01, 02); a dark accent would vanish there, so it is left out. */
export const highlightBar = (theme: PosterPalette) =>
  luminance(theme.accent) < 0.25 ? `linear-gradient(180deg, ${theme.secondary}, ${theme.secondary}B3)` : `linear-gradient(180deg, ${theme.accent}, ${theme.secondary})`;

/** The twelve months as single letters ("J", "F", …) in the card's language. */
export function monthInitials(lang: Lang): string[] {
  return Array.from({ length: 12 }, (_, m) =>
    new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2001, m, 15)))
  );
}

/** Index of the largest value (the first one on a tie). */
export const peakIndex = (values: number[]) => values.reduce((b, n, i) => (n > values[b] ? i : b), 0);

/**
 * A dark panel that sits on the accent colour. In a palette whose accent is
 * itself dark, the strong surface would vanish there, so the panel turns into
 * a light veil and keeps the accent's own text colour.
 */
export const insetOnAccent = (theme: PosterPalette): { backgroundColor: string; color: string } =>
  luminance(theme.accent) < 0.25 ? { backgroundColor: "rgba(255,255,255,0.12)", color: theme.accentText } : { backgroundColor: theme.surfaceStrong, color: "#FFFFFF" };
