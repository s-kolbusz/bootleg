import type { Lang, PosterPalette, Tone, TrackRecord, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtNum, plPlural } from "../lib/i18n";
import { getTopTracksRoastHeadline } from "../lib/roastCopy";
import { enPlural } from "./cardData";

export function Slide08TopTracks({
  data,
  theme,
  lang,
  onSelectTrack,
  tone = "classic",
  copy,
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  onSelectTrack?: (track: TrackRecord) => void;
  tone?: Tone;
  copy?: SlotCopy;
}) {
  const top5 = data.top_tracks.slice(0, 5);
  const top1 = top5[0];
  const top1Days = top1 ? top1.distinct_days || top1.plays : 0;
  // "Like morning coffee" needs a track that really came back again and again.
  const regular = top1Days >= 30;

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div
          style={{ color: theme.accent }}
          className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
        >
          {lang === "pl" ? "TWOJE HITY NA LICZNIKU" : "IF TRACKS HAD AN ODOMETER"}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {copy?.headline ?? (tone === "roast"
            ? getTopTracksRoastHeadline(lang, top5.length)
            : top5.length < 5
            ? lang === "pl"
              ? `${top5.length} ${plPlural(top5.length, "utwór bez prawa do pauzy", "utwory bez prawa do pauzy", "utworów bez prawa do pauzy")}`
              : `${top5.length} ${enPlural(top5.length, "track", "tracks")} that showed zero mercy`
            : lang === "pl"
            ? "Piątka numerów, które robiły cały rok"
            : "Five tracks that showed zero mercy")}
        </h2>
      </div>

      {/* Zone B: 5 Equal Bento Track Rows */}
      <div
        className="flex-1 min-h-0 grid gap-3.5"
        style={{ gridTemplateRows: `repeat(${Math.max(3, top5.length)}, minmax(0, 1fr))` }}
      >
        {top5.map((t, idx) => {
          const isFirst = idx === 0;
          const days = t.distinct_days || t.plays;
          return (
            <button
              type="button"
              key={`${t.artist}-${t.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTrack?.(t);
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
                <MediaAvatar src={t.cover} name={t.title} size={132} theme={theme} rounded="2xl" />
                <div className="min-w-0">
                  <div className="font-display font-black text-[42px] leading-[1.08] tracking-[-0.02em] truncate">
                    {t.title}
                  </div>
                  <div className="font-sans text-[25px] font-semibold opacity-85 truncate mt-1">
                    {t.artist}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-display font-black text-[48px] leading-[1.05] tabular-nums">
                  {fmtNum(days, lang)}{lang === "pl" ? " " : " "}{lang === "pl" ? plPlural(days, "dzień", "dni", "dni") : enPlural(days, "day", "days")}
                </div>
                <div className="font-display text-[23px] font-extrabold opacity-80 tabular-nums mt-0.5">
                  ~{t.minutes}{lang === "pl" ? " min" : " min"}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Transparent Takeout Deduplication Note */}
      <div
        style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
        className="shrink-0 rounded-[26px] px-7 py-5"
      >
        <div className="font-sans text-[23px] font-semibold leading-snug">
          {lang === "pl"
            ? regular
              ? `„${top1.title}” wracało przez ${top1Days} ${plPlural(top1Days, "dzień", "dni", "dni")} — regularnie jak poranna kawa. (Google Takeout łączy powtórki z jednego dnia w jeden wpis.)`
              : `„${top1.title}” wracało przez ${top1Days} ${plPlural(top1Days, "dzień", "dni", "dni")} — nie codziennie, ale zawsze na afiszu. (Google Takeout łączy powtórki z jednego dnia w jeden wpis.)`
            : regular
            ? `"${top1.title}" returned on ${top1Days} different days like morning coffee. (Google Takeout merges same-day repeats into one row, so real replays were even higher.)`
            : `"${top1.title}" came back on ${top1Days} different ${enPlural(top1Days, "day", "days")}. (Google Takeout merges same-day repeats into one row, so real replays were even higher.)`}
        </div>
      </div>
    </div>
  );
}
