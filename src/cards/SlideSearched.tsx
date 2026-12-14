import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateCompact, fmtNum, plPlural } from "../lib/i18n";
import { getSearchedRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";
import { CardHeader, InsetPanel, Kicker, KickerRow, StatTiles, fmtMonth, highlightBar, monthInitials, peakIndex, type Tile } from "./newCardParts";

const ROW_KICKERS_EN = ["Looked up on purpose", "Typed in, played at once", "Found by name"];

/**
 * Searched by hand (spec etap 3, ch. 9): artists the listener typed into the
 * search box and then played, whether or not they are new. Card 11's
 * discoveries are artists new in the history.
 */
export function SlideSearched({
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
  const s = data.searched;
  const top = s?.artists[0];
  if (!s || !top) return null;
  const year = data.meta.year;
  const others = s.artists.slice(1, 4);
  const roast = tone === "roast" ? getSearchedRoast(lang, top.name) : null;
  const peak = peakIndex(s.by_month);
  const max = Math.max(1, ...s.by_month);
  const letters = monthInitials(lang);
  const count = fmtNum(s.count, lang);
  const busy = s.busiest_day && s.busiest_day.count > 1 ? s.busiest_day : null;

  const c =
    lang === "pl"
      ? {
          eyebrow: `SZUKANE RĘCZNIE · ${year}`,
          headline: `Najczęściej w wyszukiwarce: ${top.name}`,
          sub: "Tu nic nie wpadło samo: każde wyszukanie skończyło się odtworzeniem w ciągu 10 minut.",
          pill: `${count} ${plPlural(s.count, "wyszukanie", "wyszukania", "wyszukań")}`,
          times: `${fmtNum(top.searches, lang)}×`,
          then: "SZUKANE, POTEM ODTWARZANE",
          plays: `${top.name}: ${fmtNum(top.plays, lang)} ${plPlural(top.plays, "odtworzenie", "odtworzenia", "odtworzeń")} w ${year}`,
          countTile: `${plPlural(s.count, "Wyszukanie", "Wyszukania", "Wyszukań")} z odtworzeniem`,
          artistsTile: "Wykonawców szukanych po nazwie",
          busyTile: busy ? `Rekordowy dzień · ${fmtNum(busy.count, lang)} ${plPlural(busy.count, "wyszukanie", "wyszukania", "wyszukań")}` : "Ostatnie wyszukanie",
          chart: "WYSZUKIWANIA MIESIĄC PO MIESIĄCU",
          peak: `${fmtMonth(peak, lang)} · ${fmtNum(s.by_month[peak], lang)}`,
          rowUnit: (n: number) => plPlural(n, "wyszukanie", "wyszukania", "wyszukań"),
          rowKickers: ["Wpisane z pamięci", "Kolejny pewniak z lupki", "Prosto z wyszukiwarki"],
        }
      : {
          eyebrow: `SEARCHED BY HAND · ${year}`,
          headline: `You went looking for ${top.name}`,
          sub: "Nothing here was served to you: each search ended in a play within ten minutes.",
          pill: `${count} ${enPlural(s.count, "search", "searches")}`,
          times: `${fmtNum(top.searches, lang)}×`,
          then: "SEARCHED, THEN PLAYED",
          plays: `${fmtNum(top.plays, lang)} ${enPlural(top.plays, "play", "plays")} of ${top.name} in ${year}`,
          countTile: enPlural(s.count, "Search that ended in a play", "Searches that ended in a play"),
          artistsTile: enPlural(s.distinct_artists, "Artist looked up by name", "Artists looked up by name"),
          busyTile: busy ? `Busiest day · ${fmtNum(busy.count, lang)} searches` : "Last search",
          chart: "SEARCHES MONTH BY MONTH",
          peak: `${fmtMonth(peak, lang)} · ${fmtNum(s.by_month[peak], lang)}`,
          rowUnit: (n: number) => enPlural(n, "search", "searches"),
          rowKickers: ROW_KICKERS_EN,
        };

  const tiles: Tile[] = [
    { value: count, label: c.countTile, strong: true },
    { value: fmtNum(s.distinct_artists, lang), label: c.artistsTile },
    { value: fmtDateCompact(busy ? busy.date : top.last_search, lang), label: c.busyTile },
  ];
  const kickers = roast ? roast.kickers : c.rowKickers;

  return (
    // a size container: in 4:5 (1,318 px tall here; 9:16 is 1,410) the third other artist gives way
    <div className="flex flex-col h-full gap-4" style={{ containerType: "size" }}>
      <CardHeader theme={theme} pill={`${roast ? roast.eyebrow : c.eyebrow} · ${c.pill}`} headline={copy?.headline ?? (roast ? roast.headline : c.headline)} sub={copy?.sub ?? c.sub} />

      {/* the search box with the name typed in, then what was played */}
      <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col justify-between gap-5 min-w-0 overflow-hidden">
        <div style={{ backgroundColor: "#FFFFFF", color: "#111216" }} className="shrink-0 h-[124px] rounded-full pl-9 pr-5 flex items-center gap-5 min-w-0">
          <svg width="52" height="52" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
            <circle cx="19" cy="19" r="13" stroke="#111216" strokeWidth="5" />
            <path d="M29 29L40 40" stroke="#111216" strokeWidth="5" strokeLinecap="round" />
          </svg>
          <div className="min-w-0 flex-1 flex items-center gap-1.5">
            <span className="font-display font-black text-[54px] leading-[1.1] tracking-[-0.02em] truncate lowercase">{top.name}</span>
            <span className="shrink-0 w-[6px] h-[64px] rounded-full" style={{ backgroundColor: "#111216" }} />
          </div>
          <span style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="shrink-0 h-[84px] px-8 rounded-full flex items-center font-display font-black text-[46px] tabular-nums">
            {c.times}
          </span>
        </div>
        <div className="flex items-center gap-6 min-w-0">
          <MediaAvatar src={top.image} name={top.name} size={188} theme={theme} rounded="full" />
          <div className="min-w-0 flex-1">
            <Kicker className="opacity-80">{c.then}</Kicker>
            <div className="font-display font-black text-[56px] leading-[1.04] tracking-[-0.02em] line-clamp-2 break-words mt-1">{top.track}</div>
            <div className="font-sans text-[25px] font-semibold opacity-85 truncate mt-2">{c.plays}</div>
          </div>
        </div>
      </div>

      <StatTiles tiles={tiles} theme={theme} />

      {/* searches per month as a strip of cells: the brighter, the more; the busiest month in the accent gradient */}
      <InsetPanel theme={theme} kicker={c.chart} badge={c.peak} className="shrink-0">
        <div className="grid grid-cols-12 gap-2.5 mt-4">
          {s.by_month.map((n, i) => (
            <div key={i} className="min-w-0">
              <div
                style={{
                  background: i === peak && n > 0 ? highlightBar(theme) : `rgba(255,255,255,${n > 0 ? 0.16 + (0.5 * n) / max : 0.07})`,
                  color: i === peak && n > 0 ? "#111216" : "#FFFFFF",
                }}
                className="h-[72px] rounded-[16px] flex items-center justify-center font-display font-black text-[28px] tabular-nums"
              >
                {n > 0 ? n : ""}
              </div>
              <div style={{ color: i === peak ? theme.secondary : "rgba(255,255,255,0.6)" }} className="font-display text-[19px] font-extrabold text-center uppercase mt-1.5">
                {letters[i]}
              </div>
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
              badge={`▸ ${a.track}`}
              stat={`${fmtNum(a.searches, lang)}×`}
              unit={c.rowUnit(a.searches)}
              className={`h-[112px] ${i > 1 ? "[@container(max-height:1360px)]:hidden" : ""}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
