import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { MonogramPortrait } from "../components/MonogramPortrait";
import { enPlural, hasPreviousYear } from "./cardData";
import { fmtDec, fmtHours, fmtNum, plPlural } from "../lib/i18n";

export function Slide12MasterSummary({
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
  const topArtists = data.top_artists.slice(0, 5);
  const topTracks = data.top_tracks.slice(0, 5);
  const topScene = data.headline_scenes[0];
  const hero = topArtists[0];
  const { overview, competitive } = data;
  const rowTileBg = theme.isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.04)";
  const yoyRound = Math.round(overview.yoy_hours_growth_pct);
  const growthSign = yoyRound >= 0 ? "+" : "";
  const year = data.meta.year;
  const hasAge = competitive.listening_age > 0;
  const hasYoy = hasPreviousYear(data);
  const topTrack = data.top_tracks[0];
  const cities = data.sound_cities.slice(0, 3).map((c) => (lang === "pl" ? c.name_pl : c.name_en));
  // Stat matrix: unknown listening age / no previous year swap in other real numbers.
  const stats = [
    {
      kicker: lang === "pl" ? "ŚR. NA AKTYWNY DZIEŃ" : "AVG / DAY", /* TODO-PL: card 12 stat kicker, average listening per active day. It wraps to two lines and pushes the stat grid out of its tile: must fit one line, at most 13 characters. */
      val: fmtHours(overview.avg_hours_per_active_day, lang, " h"),
      highlight: false,
    },
    hasAge
      ? {
          kicker: lang === "pl" ? "WIEK MUZYCZNY" : "LISTENING AGE",
          val:
            lang === "pl"
              ? `${competitive.listening_age} ${plPlural(competitive.listening_age, "rok", "lata", "lat")}`
              : `${competitive.listening_age} yrs`,
          highlight: false,
        }
      : {
          kicker: lang === "pl" ? "AKTYWNE DNI" : "ACTIVE DAYS",
          val: fmtNum(overview.active_days, lang),
          highlight: false,
        },
    {
      kicker: lang === "pl" ? "UTWORY DOSTAJĄ SZANSĘ" : "NO-SKIP RATE", /* TODO-PL: card 12 stat kicker, share of tracks played past 30 s. It wraps to two lines and pushes the stat grid out of its tile: must fit one line, at most 13 characters. */
      val: `${fmtDec(overview.completion_rate_pct, lang)}%`,
      highlight: false,
    },
    hasYoy
      ? {
          kicker: lang === "pl" ? "ROK DO ROKU" : `VS ${year - 1}`,
          val: `${growthSign}${yoyRound}%`,
          highlight: true,
        }
      : {
          kicker: lang === "pl" ? "WYKONAWCY" : "ARTISTS",
          val: fmtNum(overview.unique_artists, lang),
          highlight: true,
        },
  ];

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Row 1: Hero Bento */}
      <div className="shrink-0 grid grid-cols-12 gap-4 h-[332px]">
        <div
          style={{ backgroundColor: theme.surface }}
          className="col-span-5 relative rounded-[30px] overflow-hidden"
        >
          {/* No artists at all (hero undefined): an empty tile instead of a crash. */}
          {hero?.image ? (
            <img
              src={hero.image}
              alt={hero.name}
              className="w-full h-full object-cover"
              loading="eager"
              decoding="sync"
            />
          ) : hero ? (
            <MonogramPortrait name={hero.name} theme={theme} fontSize={150} />
          ) : null}
          <div
            style={{
              background: "linear-gradient(180deg, transparent 45%, rgba(8,6,10,0.88) 98%)",
            }}
            className="absolute inset-0"
          />
          {hero && (
          <div
            style={{ backgroundColor: theme.secondary, color: "#111216" }}
            className="absolute bottom-4 left-4 right-4 text-center px-3 py-1.5 rounded-full font-display font-black text-[18px] tracking-tight truncate shadow-lg tabular-nums"
          >
            #1 · {hero.name} ({hero.active_days}{" "}
            {lang === "pl" ? plPlural(hero.active_days, "dzień", "dni", "dni") : "d"})
          </div>
          )}
        </div>

        <div
          style={{ backgroundColor: theme.surface }}
          className="col-span-7 rounded-[30px] p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <div
                style={{ color: theme.secondary }}
                className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
              >
                {tone === "roast"
                  ? lang === "pl"
                    ? `KARTA SŁUCHACZA · ${year}`
                    : `ROAST MODE · ${year}`
                  : lang === "pl"
                  ? `KARTA SŁUCHACZA · ${year}`
                  : `${year} LISTENER CARD`}
              </div>
              <span
                style={{ backgroundColor: theme.secondary, color: "#111216" }}
                className="px-3 py-1 rounded-full font-display font-black text-[15px] leading-none tracking-[0.08em] uppercase shrink-0"
              >
                {data.listening_personality.code}
              </span>
            </div>
            <h2 className="font-display font-black text-[44px] leading-[1.03] tracking-[-0.025em] mt-2">
              {lang === "pl"
                ? data.listening_personality.pl.title
                : data.listening_personality.en.title}
            </h2>
          </div>

          {/* 2x2 Real Stat Matrix */}
          <div className="grid grid-cols-2 gap-3">
            {stats.map((cell) => (
              <div
                key={cell.kicker}
                style={{
                  backgroundColor: cell.highlight ? theme.accent : theme.surfaceStrong,
                  color: cell.highlight ? theme.accentText : "#FFFFFF",
                }}
                className="rounded-[20px] px-5 py-3.5"
              >
                <div className="font-display text-[17px] font-extrabold uppercase tracking-[0.08em] opacity-80">
                  {cell.kicker}
                </div>
                <div className="font-display font-black text-[38px] leading-tight tabular-nums mt-0.5 truncate">
                  {cell.val}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Illustrated Top 5 Columns */}
      <div className="flex-1 min-h-0 grid grid-cols-2 gap-4">
        <div
          style={{ backgroundColor: theme.surface }}
          className="rounded-[30px] p-6 flex flex-col"
        >
          <div
            style={{ color: theme.secondary }}
            className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0"
          >
            {lang === "pl" ? "EKIPA ROKU" : "TOP ARTISTS"}
          </div>
          <ol role="list" className="flex-1 min-h-0 grid grid-rows-5 gap-2.5 mt-4">
            {topArtists.map((a, i) => (
              <li
                key={a.name}
                style={{ backgroundColor: rowTileBg }}
                className="rounded-[20px] px-3.5 flex items-center gap-3.5 min-w-0 min-h-0 overflow-hidden"
              >
                <span
                  style={{ color: i === 0 ? theme.accent : theme.textMuted }}
                  className="font-display text-[32px] font-black w-7 shrink-0 tabular-nums"
                >
                  {i + 1}
                </span>
                <MediaAvatar src={a.image} name={a.name} size={84} theme={theme} rounded="full" />
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-[30px] leading-tight truncate">
                    {a.name}
                  </div>
                  <div style={{ color: theme.textMuted }} className="font-sans text-[21px] font-semibold tabular-nums">
                    {fmtNum(a.plays, lang)}x · {a.active_days}{" "}
                    {lang === "pl" ? plPlural(a.active_days, "dzień", "dni", "dni") : "d"}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div
          style={{ backgroundColor: theme.surface }}
          className="rounded-[30px] p-6 flex flex-col"
        >
          <div
            style={{ color: theme.secondary }}
            className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase shrink-0"
          >
            {lang === "pl" ? "UTWORY ROKU" : "TOP SONGS"}
          </div>
          <ol role="list" className="flex-1 min-h-0 grid grid-rows-5 gap-2.5 mt-4">
            {topTracks.map((t, i) => (
              <li
                key={`${t.artist}-${t.title}`}
                style={{ backgroundColor: rowTileBg }}
                className="rounded-[20px] px-3.5 flex items-center gap-3.5 min-w-0 min-h-0 overflow-hidden"
              >
                <span
                  style={{ color: i === 0 ? theme.accent : theme.textMuted }}
                  className="font-display text-[32px] font-black w-7 shrink-0 tabular-nums"
                >
                  {i + 1}
                </span>
                <MediaAvatar src={t.cover} name={t.title} size={84} theme={theme} rounded="2xl" />
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-[30px] leading-tight truncate">
                    {t.title}
                  </div>
                  <div style={{ color: theme.textMuted }} className="font-sans text-[21px] font-semibold truncate">
                    {t.artist}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Row 3: Bold Bottom Summary Strip */}
      <div
        style={{ backgroundColor: theme.accent, color: theme.accentText }}
        className="shrink-0 rounded-[30px] px-8 py-6 grid grid-cols-12 gap-5 items-center"
      >
        <div className="col-span-5">
          <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-85">
            {lang === "pl" ? "CZAS ODDANY MUZYCE" : "MINUTES LISTENED"}
          </div>
          <div className="font-display font-black text-[68px] leading-none mt-1 whitespace-nowrap tabular-nums">
            {fmtNum(overview.listened_minutes, lang)}
          </div>
          <div className="font-sans text-[22px] font-bold opacity-85 mt-1.5 tabular-nums">
            {fmtNum(Math.round(overview.listened_hours), lang)}{lang === "pl" ? " godz." : ` ${enPlural(Math.round(overview.listened_hours), "hr", "hrs")}`}
            {overview.total_microgenres > 0 && (
              <>
                {" · "}
                {fmtNum(overview.total_microgenres, lang)}{" "}
                {lang === "pl"
                  ? plPlural(overview.total_microgenres, "mikrogatunek", "mikrogatunki", "mikrogatunków")
                  : enPlural(overview.total_microgenres, "microgenre", "microgenres")}
              </>
            )}
          </div>
        </div>

        {/* No recognized scene: the song of the year instead of a dash. */}
        <div className="col-span-7 border-l pl-6 min-w-0" style={{ borderColor: "rgba(128,128,128,0.38)" }}>
          <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-85">
            {topScene
              ? lang === "pl"
                ? "MAPA BRZMIEŃ"
                : "SOUND OF THE YEAR"
              : lang === "pl"
              ? "NUMER ROKU"
              : "SONG OF THE YEAR"}
          </div>
          <div className="font-display font-black text-[36px] leading-[1.1] mt-1 line-clamp-2">
            {topScene ? (lang === "pl" ? topScene.label_pl : topScene.label_en) : topTrack?.title || "-"}
          </div>
          {(topScene ? cities.length > 0 : Boolean(topTrack)) && (
            <div className="font-sans text-[22px] font-bold opacity-85 mt-1.5 truncate">
              {topScene ? cities.join(" · ") : topTrack?.artist}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
