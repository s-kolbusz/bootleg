import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { MonogramPortrait } from "../components/MonogramPortrait";
import { enPlural, isReturningArtist } from "./cardData";
import { fmtDec, fmtHours, fmtNum, plPlural } from "../lib/i18n";
import { getTopArtistRoastCaption } from "../lib/roastCopy";

export function Slide06TopArtistHero({
  data,
  theme,
  lang,
  isExport = false,
  quizPicked,
  onPickQuiz,
  tone = "classic",
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  isExport?: boolean;
  quizPicked?: string | null;
  onPickQuiz?: (name: string) => void;
  tone?: Tone;
}) {
  const artist = data.top_artists[0];
  const year = data.meta.year;
  // A dataset with no artists at all has no #1 to show (and must not crash the deck).
  if (!artist) return null;
  // "Love at first click" only for an artist who is new this year; a returning #1 gets its own line.
  const returning = isReturningArtist(artist, year);
  const topTrackByArtist =
    data.top_tracks.find((t) => t.artist === artist.name) || data.top_tracks[0];
  const sharePct = (artist.plays / Math.max(1, data.overview.valid_plays)) * 100;
  const topTrackDays = topTrackByArtist ? topTrackByArtist.distinct_days || topTrackByArtist.plays : 0;
  const genre = lang === "pl" ? artist.primary_genre_pl : artist.primary_genre_en;
  // All-time span from this artist's own history ("2023 - 2026"), or just the year.
  const yrs = artist.years_active?.length ? artist.years_active : [year];
  const span = yrs.length > 1 ? `${yrs[0]}${lang === "pl" ? "–" : " - "}${yrs[yrs.length - 1]}` : String(yrs[0]);
  // Long names step down a size instead of running into the caption.
  const nameSize = artist.name.length > 26 ? 60 : 76;

  const showQuiz = !isExport && !quizPicked && data.quiz_top_artist.length === 3;

  if (showQuiz) {
    return (
      <div className="flex flex-col h-full gap-6">
        <div className="shrink-0">
          <span
            style={{ backgroundColor: theme.secondary, color: "#111216" }}
            className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
          >
          {lang === "pl" ? "TEST PAMIĘCI · OSTATNIA SZANSA" : "HONESTY CHECK"}
          </span>

          <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-4">
            {lang === "pl"
              ? "Zgadnij, kto zamieszkał w Twoich słuchawkach."
              : "Guess who lived rent-free in your ears"}
          </h2>

          <p
            style={{ color: theme.textMuted }}
            className="font-sans text-[25px] leading-[1.34] font-semibold mt-3"
          >
            {lang === "pl"
              ? "Jedna z tych nazw dostała klucz zapasowy. Która?"
              : "One of these three saw you more often than your actual friends."}
          </p>
        </div>

        <div className="flex-1 min-h-0 grid grid-rows-3 gap-4">
          {data.quiz_top_artist.map((opt) => (
            <button
              key={opt.name}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPickQuiz?.(opt.name);
              }}
              style={{ backgroundColor: theme.surface }}
              className="rounded-[32px] px-7 flex items-center justify-between gap-5 text-left hover:scale-[1.01] transition-transform cursor-pointer border border-white/10 min-w-0 overflow-hidden"
            >
              <div className="flex items-center gap-6 min-w-0">
                <MediaAvatar src={opt.image} name={opt.name} size={188} theme={theme} rounded="full" />
                <div className="font-display font-black text-[48px] leading-tight truncate">{opt.name}</div>
              </div>
              <span
                style={{ backgroundColor: theme.accent, color: theme.accentText }}
                className="px-8 py-4 rounded-full font-display font-black text-[25px] tracking-[0.06em] uppercase shrink-0"
              >
                {lang === "pl" ? "TO TEN" : "LOCK IN"}
              </span>
            </button>
          ))}
        </div>

        <div
          style={{ color: theme.textMuted }}
          className="shrink-0 text-center font-sans text-[22px] font-bold"
        >
          {lang === "pl" ? "Wybierz wykonawcę. Kto zgarnął kolejkę?" : "Tap an artist to reveal the winner"}
        </div>
      </div>
    );
  }

  const guessedRight = quizPicked === artist.name;

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Top Verdict + Exact Year Share */}
      <div className="shrink-0 flex items-center justify-between gap-4">
        <span style={{ color: theme.secondary }} className="font-display text-[25px] font-extrabold">
          {quizPicked
            ? guessedRight
              ? lang === "pl"
                ? "Trafione. Ten lokator nie płaci czynszu."
                : "Nailed it! You knew who owned your speaker."
              : lang === "pl"
              ? `Pudło: ${quizPicked} nie dostało klucza do kolejki`
              : `Nope (${quizPicked}) - the king was obvious`
            : lang === "pl"
            ? returning
              ? `OLD FLAME, STILL BURNING · NUMBER 1 IN ${year}` /* TODO-PL: card 06 line above the portrait when the #1 artist was already played in earlier years (card 11 may list them as a multi-year veteran), so "miłość od pierwszego kliku" is false. Meaning: an old flame that still holds first place; slot: year. Uppercase, two parts with " · ", about 40 characters. */
              : `MIŁOŚĆ OD PIERWSZEGO KLIKU · NUMER 1 W ${year}`
            : `No surprises - your #1 of ${year}`}
        </span>
        <span
          style={{ backgroundColor: theme.secondary, color: "#111216" }}
          className="px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.06em] uppercase shrink-0 tabular-nums"
        >
          {lang === "pl" ? `${fmtDec(sharePct, lang)}% CAŁEGO ROKU` : `${sharePct.toFixed(1)}% OF YOUR YEAR`}
        </span>
      </div>

      {/* Full-bleed Editorial Portrait with Genre + Name + Real Summary */}
      <div
        style={{ backgroundColor: theme.surface }}
        className="flex-1 min-h-[440px] relative rounded-[36px] overflow-hidden"
      >
        {artist.image ? (
          <img
            src={artist.image}
            alt={artist.name}
            className="w-full h-full object-cover"
            loading="eager"
            decoding="sync"
          />
        ) : (
          <MonogramPortrait name={artist.name} theme={theme} fontSize={300} align="top" />
        )}
        <div
          style={{
            background: "linear-gradient(180deg, transparent 28%, rgba(8,6,10,0.94) 94%)",
          }}
          className="absolute inset-0"
        />
        <div className="absolute bottom-8 left-8 right-8">
          {genre && (
            <div
              style={{ backgroundColor: theme.accent, color: theme.accentText }}
              className="inline-block font-display text-[19px] font-black leading-[1.2] tracking-[0.06em] uppercase px-5 py-2 rounded-full mb-3"
            >
              {genre}
            </div>
          )}
          <h2
            style={{ color: "#FFFFFF", fontSize: nameSize }}
            className="font-display font-black leading-[0.94] tracking-[-0.03em] line-clamp-3 break-words"
          >
            {artist.name}
          </h2>
          <p className="font-sans text-[23px] font-semibold leading-snug text-white/85 mt-3 max-w-[820px] text-pretty">
            {tone === "roast"
              ? getTopArtistRoastCaption(artist, lang, data.overview.valid_plays)
              : lang === "pl"
              ? `${fmtNum(artist.plays, lang)} ${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days} ${plPlural(artist.active_days, "dzień", "dni", "dni")} roku (${fmtHours(artist.hours, lang)}). Abonament bez okresu próbnego.`
              : `${fmtNum(artist.plays, lang)} ${enPlural(artist.plays, "play", "plays")} across ${artist.active_days} active ${enPlural(artist.active_days, "day", "days")} (${fmtHours(artist.hours, lang, " hours")} logged - basically a committed relationship).`}
          </p>
        </div>
      </div>

      {/* Big 3 Bento Stats */}
      <div className="shrink-0 grid grid-cols-3 gap-3.5">
        <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="rounded-[26px] p-6">
          <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] tabular-nums">
            {fmtNum(artist.plays, lang)}
          </div>
          <div className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em] mt-2">
            {lang === "pl" ? plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów") : enPlural(artist.plays, "play", "plays")}
          </div>
        </div>
        <div style={{ backgroundColor: theme.surface }} className="rounded-[26px] p-6">
          <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] tabular-nums">
            {fmtNum(artist.minutes, lang)}
          </div>
          <div style={{ color: theme.textMuted }} className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em] mt-2">
            {lang === "pl" ? "minut" : "minutes"}
          </div>
        </div>
        <div style={{ backgroundColor: theme.surface }} className="rounded-[26px] p-6">
          <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] tabular-nums">
            {artist.active_days}
          </div>
          <div style={{ color: theme.textMuted }} className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em] mt-2">
            {lang === "pl" ? plPlural(artist.active_days, "dzień w roku", "dni w roku", "dni w roku") : enPlural(artist.active_days, "day active", "days active")}
          </div>
        </div>
      </div>

      {/* Top Track Strip */}
      {topTrackByArtist && (
      <div
        style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
        className="shrink-0 rounded-[26px] px-6 py-5 flex items-center justify-between gap-4 min-w-0 overflow-hidden"
      >
        <div className="flex items-center gap-4 min-w-0">
          <MediaAvatar
            src={topTrackByArtist.cover}
            name={topTrackByArtist.title}
            size={92}
            theme={theme}
            rounded="2xl"
          />
          <div className="min-w-0">
            <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em]">
              {lang === "pl"
                ? `NUMER NA STAŁE · ${topTrackDays} ${plPlural(topTrackDays, "DZIEŃ", "DNI", "DNI")}`
                : `MOST PLAYED · ${topTrackDays} ${enPlural(topTrackDays, "DAY", "DAYS")}`}
            </div>
            <div className="font-display font-black text-[38px] leading-[1.12] truncate">
              {topTrackByArtist.title}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-display text-[19px] font-bold text-white/70">
            {span}
          </div>
          <div className="font-display font-black text-[38px] leading-[1.12] tabular-nums">
            {fmtNum(artist.alltime_plays, lang)}x
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
