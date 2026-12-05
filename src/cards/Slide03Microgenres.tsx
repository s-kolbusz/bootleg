import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { fmtDateShort, fmtNum, formatMicrogenreLabel, plPlural } from "../lib/i18n";
import { getMicrogenresRoastSub } from "../lib/roastCopy";
import { enPlural } from "./cardData";

interface Row {
  id: string;
  label: string;
  artistCount: number;
  names: string[];
  plays: number;
  /** Set on artist rows (no scenes recognized): days with a play, shown under the name. */
  days?: number;
}

export function Slide03Microgenres({
  data,
  theme,
  lang,
  tone = "classic",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
}) {
  const { overview, microgenres, competitive, whiplash_receipts } = data;
  const whiplash = whiplash_receipts[0];
  const rows: Row[] = microgenres.slice(0, 5).map((mg) => ({
    id: mg.id,
    label: formatMicrogenreLabel(lang === "pl" ? mg.label_pl : mg.label_en),
    artistCount: mg.artist_count || 0,
    names: mg.top_artists.slice(0, 3).map((a) => a.name),
    plays: mg.plays,
  }));
  // Fewer than five scenes: one honest row for everything the scene list does not know.
  if (rows.length < 5) {
    const mappedPlays = microgenres.reduce((sum, mg) => sum + mg.plays, 0);
    const mappedArtists = microgenres.reduce((sum, mg) => sum + (mg.artist_count || 0), 0);
    const offPlays = Math.max(0, overview.valid_plays - mappedPlays);
    const offArtists = Math.max(0, overview.unique_artists - mappedArtists);
    if (offPlays > 0 && offArtists > 0) {
      rows.push({
        id: "off-the-map",
        label: lang === "pl" ? "Poza mapą" : "Off the map",
        artistCount: offArtists,
        names: data.top_artists.filter((a) => !a.primary_genre_en).slice(0, 3).map((a) => a.name),
        plays: offPlays,
      });
    }
  }
  // No scene recognized at all: lead with the artist count instead of a big "0",
  // and list the artists themselves instead of one "off the map" row over an empty panel.
  const noScenes = overview.total_microgenres === 0;
  if (noScenes && data.top_artists.length > 0) {
    rows.length = 0;
    for (const a of data.top_artists.slice(0, 5)) {
      rows.push({ id: `artist-${a.name}`, label: a.name, artistCount: 0, names: [], plays: a.plays, days: a.active_days });
    }
  }
  // 0% is not a stat to put on a badge: say that every artist got a second listen.
  const noGhosting = competitive.ghosting_pct === 0;
  const heroNumber = noScenes ? overview.unique_artists : overview.total_microgenres;

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A: Hero Number + Inline Noun */}
      <div className="shrink-0">
        <span
          style={{ backgroundColor: theme.secondary, color: "#111216" }}
          className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {noGhosting
            ? lang === "pl"
              ? "SECOND DATES · EVERY ARTIST GOT ONE" /* TODO-PL: card 03 badge when no artist was played only once (0%). Two parts with " · ": a fact, then a jab. Meaning: second dates, every artist got one. No "0%". */
              : "SECOND DATES · EVERY ARTIST GOT ONE"
            : lang === "pl"
            ? `JEDNORAZOWE ZNAJOMOŚCI · ${competitive.ghosting_pct}% NA RAZ`
            : `ARTIST GHOSTING · ${competitive.ghosting_pct}% ONE-PLAY ONLY`}
        </span>

        <div className="flex items-baseline gap-5 mt-3">
          <div className="font-display font-black text-[164px] leading-[0.86] tracking-[-0.05em] tabular-nums shrink-0">
            {fmtNum(heroNumber, lang)}
          </div>
          <h2 className="font-display font-black text-[40px] leading-[1.02] tracking-[-0.02em]">
            {noScenes
              ? lang === "pl"
                ? `${plPlural(heroNumber, "wykonawca", "wykonawców", "wykonawców")}, zero pasujących szufladek`
                : `${enPlural(heroNumber, "artist", "artists")} and not one fits a label`
              : lang === "pl"
              ? plPlural(overview.total_microgenres, "mikrogatunek", "mikrogatunki", "mikrogatunków")
              : enPlural(overview.total_microgenres, "microgenre", "microgenres")}
          </h2>
        </div>

        <p
          style={{ color: theme.textMuted }}
          className="font-sans text-[25px] leading-[1.34] font-semibold mt-2"
        >
          {tone === "roast"
            ? getMicrogenresRoastSub(data, lang)
            : lang === "pl"
            ? "Mikrogatunki rozpoznane. Algorytm nadal składa Twoją playlistę w całość."
            : "The algorithm still has no clue what your actual genre is."}
        </p>
      </div>

      {/* Zone B: Top 5 Microgenres + Emotional Whiplash Receipt */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div
          className="flex-1 min-h-0 grid gap-3"
          style={{ gridTemplateRows: `repeat(${Math.max(3, rows.length)}, minmax(0, 1fr))` }}
        >
          {rows.map((mg, idx) => {
            const isFirst = idx === 0;
            const label = mg.label;
            const artistCountText =
              mg.artistCount && lang === "pl"
                ? `${mg.artistCount} ${plPlural(mg.artistCount, "artysta", "artystów", "artystów")}${mg.names.length ? " · " : ""}`
                : mg.artistCount
                ? `${mg.artistCount} ${enPlural(mg.artistCount, "artist", "artists")}${mg.names.length ? " · " : ""}`
                : "";
            return (
              <div
                key={mg.id}
                style={{
                  backgroundColor: isFirst ? theme.accent : theme.surface,
                  color: isFirst ? theme.accentText : theme.text,
                }}
                className="rounded-[24px] px-7 flex items-center justify-between gap-4 min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-display font-black text-[40px] w-14 shrink-0 tabular-nums opacity-75">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="font-display font-black text-[42px] leading-[1.1] tracking-[-0.02em] truncate">
                      {label}
                    </div>
                    <div className="font-sans text-[24px] font-semibold opacity-80 truncate mt-0.5">
                      {mg.days !== undefined
                        ? `${mg.days} ${lang === "pl" ? plPlural(mg.days, "dzień", "dni", "dni") : enPlural(mg.days, "day", "days")}`
                        : `${artistCountText}${mg.names.join(", ")}`}
                    </div>
                  </div>
                </div>

                <div className="font-display font-black text-[46px] leading-[1.05] shrink-0 tabular-nums">
                  {fmtNum(mg.plays, lang)}x
                </div>
              </div>
            );
          })}
          {/* One or two rows only: explain where scenes come from instead of leaving the card half empty. */}
          {rows.length < 3 && (
            <div
              style={{ backgroundColor: theme.surface, color: theme.textMuted, gridRow: `span ${3 - rows.length}` }}
              className="rounded-[24px] px-7 flex items-center font-sans text-[25px] leading-[1.34] font-semibold"
            >
              {lang === "pl"
                ? "Mapa zna tylko część wykonawców. Jeśli kogoś tu brakuje, lista rozpoznanych scen ma jeszcze pracę domową."
                : "Scenes come from a built-in list of well-known artists. Whoever is not on it lands off the map, which says more about the list than about your taste."}
            </div>
          )}
        </div>

        {whiplash && (
          <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 rounded-[28px] p-7">
            <div
              style={{ color: theme.secondary }}
              className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
            >
              {lang === "pl"
                ? `TERAPIA POTRZEBNA OD ZARAZ · ${fmtDateShort(whiplash.date, lang)}, ${whiplash.time}`
                : `EMOTIONAL WHIPLASH · ${fmtDateShort(whiplash.date, lang)}, ${whiplash.time}`}
            </div>

            <div className="flex items-center gap-4 mt-3">
              <div className="flex-1 min-w-0">
                <div style={{ color: theme.accent }} className="font-display font-black text-[30px] leading-tight truncate">
                  {whiplash.from_artist}
                </div>
                <div className="font-sans text-[23px] font-semibold text-white/80 truncate">
                  {whiplash.from_title}
                </div>
              </div>

              <span
                style={{ backgroundColor: theme.secondary, color: "#111216" }}
                className="px-5 py-2 rounded-full font-display font-black text-[21px] shrink-0 whitespace-nowrap"
              >
                {lang === "pl" ? `${whiplash.gap_min} min później` : `${whiplash.gap_min}m later`}
              </span>

              <div className="flex-1 min-w-0 text-right">
                <div style={{ color: theme.secondary }} className="font-display font-black text-[30px] leading-tight truncate">
                  {whiplash.to_artist}
                </div>
                <div className="font-sans text-[23px] font-semibold text-white/80 truncate">
                  {whiplash.to_title}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
