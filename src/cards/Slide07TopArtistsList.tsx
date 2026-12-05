import type { ArtistRecord, Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDec, fmtHours, fmtNum, plPlural } from "../lib/i18n";
import { getTopArtistsRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";

const ROLE_TITLES_PL = [
  "Głośnik w dzierżawie na stałe",
  "Jazda na gapę bez końca",
  "Nocna zmiana w słuchawkach",
  "Zawsze poza kolejką",
  "Na doczepkę, ale zostaje",
];

const ROLE_TITLES_EN = [
  "Owns Your AUX Cord",
  "Permanent Shotgun",
  "Late-Night Co-Pilot",
  "Always in the Queue",
  "Honorary Roommate",
];

export function Slide07TopArtistsList({
  data,
  theme,
  lang,
  onSelectArtist,
  tone = "roast",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  onSelectArtist?: (artist: ArtistRecord) => void;
  tone?: Tone;
}) {
  const top5 = data.top_artists.slice(0, 5);
  const year = data.meta.year;
  const roastCopy = tone === "roast" ? getTopArtistsRoast(lang, top5.length) : null;
  const uniqueArtists = data.overview.unique_artists;
  const top10Share = data.overview.top10_artists_share_pct;

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div
          style={{ color: theme.accent }}
          className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
        >
          {roastCopy
            ? roastCopy.eyebrow
            : top5.length < 5
            ? lang === "pl"
              ? "EKIPA, KTÓRA ZDOMINOWAŁA ROK"
              : "THE ONES RUNNING YOUR QUEUE"
            : lang === "pl"
            ? "PIĄTKA Z KLUCZAMI DO KOLEJKI"
            : "THE FIVE RUNNING YOUR QUEUE"}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {roastCopy ? roastCopy.headline : lang === "pl" ? `Ekipa, która zdominowała ${year}` : `Your ${year} Heavyweights`}
        </h2>
      </div>

      {/* Zone B: 5 Equal Bento Artist Rows */}
      {/* Fewer than five artists: rows grow a little instead of leaving empty slots. */}
      <div
        className="flex-1 min-h-0 grid gap-3.5"
        style={{ gridTemplateRows: `repeat(${Math.max(3, top5.length)}, minmax(0, 1fr))` }}
      >
        {top5.map((a, idx) => {
          const isFirst = idx === 0;
          const roleLabel = roastCopy
            ? roastCopy.roles[idx]
            : lang === "pl"
            ? ROLE_TITLES_PL[idx]
            : ROLE_TITLES_EN[idx];
          return (
            <button
              type="button"
              key={a.name}
              onClick={(e) => {
                e.stopPropagation();
                onSelectArtist?.(a);
              }}
              style={{
                backgroundColor: isFirst ? theme.accent : theme.surface,
                color: isFirst ? theme.accentText : theme.text,
              }}
              className="rounded-[28px] px-6 flex items-center justify-between gap-4 text-left cursor-pointer min-w-0 overflow-hidden"
            >
              <div className="flex items-center gap-4 min-w-0">
                <span className="font-display font-black text-[52px] w-14 text-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <MediaAvatar src={a.image} name={a.name} size={132} theme={theme} rounded="full" />
                <div className="min-w-0">
                  <div className="font-display text-[20px] font-extrabold leading-[1.15] tracking-[0.06em] uppercase opacity-75 truncate">
                    {roleLabel}
                  </div>
                  <div className="font-display font-black text-[42px] leading-[1.08] tracking-[-0.02em] truncate">
                    {a.name}
                  </div>
                  <div className="flex items-center gap-2.5 mt-1 min-w-0">
                    {(lang === "pl" ? a.primary_genre_pl : a.primary_genre_en) && (
                      <span className="font-sans text-[25px] font-semibold opacity-85 truncate">
                        {lang === "pl" ? a.primary_genre_pl : a.primary_genre_en}
                      </span>
                    )}
                    <span
                      style={{
                        backgroundColor: isFirst ? theme.accentText : theme.accent,
                        color: isFirst ? theme.accent : theme.accentText,
                      }}
                      className="px-3 py-0.5 rounded-full font-display text-[18px] font-black shrink-0 tabular-nums"
                    >
                      {a.active_days}{lang === "pl" ? " " : " "}
                      {lang === "pl" ? plPlural(a.active_days, "dzień", "dni", "dni") : "d"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-display font-black text-[48px] leading-[1.05] tabular-nums">
                  {fmtNum(a.plays, lang)}x
                </div>
                <div className="font-sans text-[23px] font-semibold opacity-80 tabular-nums mt-0.5">
                  {fmtHours(a.hours, lang, " h")}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer Bar */}
      <div
        style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
        className="shrink-0 rounded-[24px] px-7 py-4 flex items-center justify-between gap-4"
      >
        {/* Wraps to two lines at most; a cut-off sentence ("Reszta walczy o wejśc…") is worse than a taller bar. */}
        <span className="font-sans text-[23px] font-semibold leading-[1.25] opacity-95 line-clamp-2 text-pretty min-w-0">
          {uniqueArtists <= 10
            ? lang === "pl"
              ? `Cały rok na scenie: ${fmtNum(uniqueArtists, lang)} ${plPlural(uniqueArtists, "wykonawca", "wykonawców", "wykonawców")}`
              : `Just ${uniqueArtists} ${enPlural(uniqueArtists, "artist", "artists")} made up your whole year`
            : lang === "pl"
            ? `Pierwsza dziesiątka zgarnęła ${fmtDec(top10Share, lang)}% odsłuchów. Reszta walczy o wejście.` /* TODO-PL: card 07 footer. It no longer truncates (wraps to two lines), but should fit one: at most 45 characters including the number. Meaning: the top ten took N% of the plays, the rest fight to get in. */
            : `Top 10 artists ate ${top10Share}% of your year`}
        </span>
        <span
          className="font-display font-black text-[26px] tabular-nums shrink-0"
          style={{ color: theme.secondary }}
        >
          {fmtDec(data.overview.top10_artists_share_pct, lang)}%
        </span>
      </div>
    </div>
  );
}
