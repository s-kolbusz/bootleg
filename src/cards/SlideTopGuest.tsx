import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum } from "../lib/i18n";
import { getTopGuestRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { CardHeader, Kicker, KickerRow, StatTiles, insetOnAccent, type Tile } from "./newCardParts";

const ROW_KICKERS_EN = ["Second on the guest list", "Drops by often"];

/**
 * Top guest (spec etap 3, ch. 5): the artist heard most on other artists'
 * recordings, never counted where they are the main artist. Cards 06 and 07
 * rank main artists only (spec ch. 9).
 */
export function SlideTopGuest({
  data,
  theme,
  lang,
  tone = "roast",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
}) {
  const g = data.top_guest;
  const top = g?.guests[0];
  if (!g || !top) return null;
  const year = data.meta.year;
  const others = g.guests.slice(1, 3);
  const roast = tone === "roast" ? getTopGuestRoast(lang, top.name) : null;
  const hostImage = new Map(top.hosts.map((h) => [h.name, h.image]));
  const plays = fmtNum(top.plays, lang);
  const lead = top.own_plays > 0;

  const c =
    lang === "pl"
      ? {
          eyebrow: `TOP GUEST · ${year}`, // PL-TODO
          headline: `Guest of the year: ${top.name}`, // PL-TODO
          sub: lead ? `Not counting their own tracks: these are only the ones where ${top.name} is the guest.` : `Never the main artist in your ${year}, and still all over it.`, // PL-TODO
          pill: `${plays} ${enPlural(top.plays, "play as a guest", "plays as a guest")}`, // PL-TODO
          heroUnit: enPlural(top.plays, "play as a guest", "plays as a guest"), // PL-TODO
          heroSub: `on ${fmtNum(top.tracks, lang)} ${enPlural(top.tracks, "track", "tracks")} by other artists`, // PL-TODO
          spots: "BEST GUEST SPOTS", // PL-TODO
          spotsBadge: `${fmtNum(top.tracks, lang)} ${enPlural(top.tracks, "track", "tracks")}`, // PL-TODO
          withHost: (name: string) => `with ${name}`, // PL-TODO
          ownTile: lead ? enPlural(top.own_plays, "Play as the main artist", "Plays as the main artist") : "Plays as the main artist", // PL-TODO
          hostsTile: enPlural(top.host_count, "Artist who had them over", "Artists who had them over"), // PL-TODO
          shareTile: "Of your plays had a guest", // PL-TODO
          tracks: (n: number) => `${fmtNum(n, lang)} ${enPlural(n, "track", "tracks")}`, // PL-TODO
          rowUnit: "as a guest", // PL-TODO
          rowKickers: ROW_KICKERS_EN, // PL-TODO
        }
      : {
          eyebrow: `TOP GUEST · ${year}`,
          headline: `Guest of the year: ${top.name}`,
          sub: lead ? `Not counting their own tracks: these are only the ones where ${top.name} is the guest.` : `Never the main artist in your ${year}, and still all over it.`,
          pill: `${plays} ${enPlural(top.plays, "play as a guest", "plays as a guest")}`,
          heroUnit: enPlural(top.plays, "play as a guest", "plays as a guest"),
          heroSub: `on ${fmtNum(top.tracks, lang)} ${enPlural(top.tracks, "track", "tracks")} by other artists`,
          spots: "BEST GUEST SPOTS",
          spotsBadge: `${fmtNum(top.tracks, lang)} ${enPlural(top.tracks, "track", "tracks")}`,
          withHost: (name: string) => `with ${name}`,
          ownTile: lead ? enPlural(top.own_plays, "Play as the main artist", "Plays as the main artist") : "Plays as the main artist",
          hostsTile: enPlural(top.host_count, "Artist who had them over", "Artists who had them over"),
          shareTile: "Of your plays had a guest",
          tracks: (n: number) => `${fmtNum(n, lang)} ${enPlural(n, "track", "tracks")}`,
          rowUnit: "as a guest",
          rowKickers: ROW_KICKERS_EN,
        };

  const tiles: Tile[] = [
    { value: fmtNum(top.host_count, lang), label: c.hostsTile, strong: true },
    { value: fmtNum(top.own_plays, lang), label: c.ownTile },
    { value: `${fmtNum(g.guest_share_pct, lang)}%`, label: c.shareTile },
  ];
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the second other guest gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${c.pill}`} headline={roast ? roast.headline : c.headline} sub={c.sub} />

      {/* the guest: a dark stage, "feat." in the highlight colour */}
      <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="flex-1 min-h-0 rounded-[32px] px-8 py-6 flex items-center gap-7 min-w-0 overflow-hidden">
        <MediaAvatar src={top.image} name={top.name} size={300} theme={theme} rounded="full" />
        <div className="min-w-0 flex-1">
          <div style={{ color: theme.secondary }} className="font-display font-black italic text-[84px] leading-[0.86] tracking-[-0.04em]">
            feat.
          </div>
          <div className="font-display font-black text-[58px] leading-[1.04] tracking-[-0.02em] line-clamp-2 break-words mt-2">{top.name}</div>
          <div className="flex items-end gap-4 mt-5 min-w-0">
            <div style={{ color: theme.secondary }} className="font-display font-black text-[150px] leading-[0.84] tracking-[-0.05em] tabular-nums shrink-0 [@container(max-height:1360px)]:text-[116px]">
              {plays}
            </div>
            <div className="min-w-0 pb-1">
              <div className="font-display font-black text-[30px] leading-[1.1] line-clamp-2">{c.heroUnit}</div>
              <div className="font-sans text-[23px] font-semibold text-white/75 line-clamp-2">{c.heroSub}</div>
            </div>
          </div>
        </div>
      </div>

      {/* where they turned up: the track, the host, the plays */}
      {top.top_tracks.length > 0 && (
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="shrink-0 rounded-[32px] px-7 py-5 flex flex-col min-w-0">
          <div className="flex items-center justify-between gap-4 min-w-0">
            <Kicker className="opacity-85">{c.spots}</Kicker>
            <span style={insetOnAccent(theme)} className="px-4 py-1 rounded-full font-display text-[18px] font-black tracking-[0.06em] uppercase tabular-nums shrink-0">
              {c.spotsBadge}
            </span>
          </div>
          {top.top_tracks.map((t, i) => (
            <div key={`${t.artist}-${t.title}`} className={`flex items-center gap-4 min-w-0 py-2.5 ${i > 0 ? "border-t" : "mt-1"}`} style={{ borderColor: "rgba(128,128,128,0.35)" }}>
              <MediaAvatar src={hostImage.get(t.artist) ?? null} name={t.artist} size={68} theme={theme} rounded="full" />
              <div className="min-w-0 flex-1">
                <div className="font-display font-black text-[32px] leading-[1.1] tracking-[-0.02em] truncate">{t.title}</div>
                <div className="font-sans text-[22px] font-semibold opacity-85 truncate">{c.withHost(t.artist)}</div>
              </div>
              <div className="font-display font-black text-[40px] leading-none tabular-nums shrink-0">{fmtNum(t.plays, lang)}×</div>
            </div>
          ))}
        </div>
      )}

      <StatTiles tiles={tiles} theme={theme} />

      {others.length > 0 && (
        <div className="shrink-0 flex flex-col gap-3">
          {others.map((a, i) => (
            <KickerRow
              key={a.name}
              theme={theme}
              rank={i + 2}
              image={a.image}
              name={a.name}
              kicker={kickers[i] ?? ""}
              badge={c.tracks(a.tracks)}
              stat={`${fmtNum(a.plays, lang)}×`}
              unit={c.rowUnit}
              className={`h-[112px] ${i > 0 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
