import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDec, fmtNum, plPlural, weekdayPhrase } from "../lib/i18n";
import { getCitiesRoast } from "../lib/roastCopy";
import { enPlural, hasQuietNights } from "./cardData";

/** Below this share of recognized plays, the "% mapped" figure only advertises a gap. */
const MIN_MAPPED_PCT_SHOWN = 40;

export function Slide04SoundCities({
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
  const { sound_cities, chronobiology } = data;
  const topCities = sound_cities.slice(0, 3);
  const year = data.meta.year;
  // One rule for the kicker and the sentence under it (was: share < 5% vs fewer than 10 plays).
  const quietNights = hasQuietNights(data);
  const roastCities = tone === "roast" ? getCitiesRoast(topCities, lang, year, quietNights) : null;
  const hours = Array.from({ length: 24 }, (_, h) => {
    const key = String(h).padStart(2, "0");
    return { hour: h, key, plays: chronobiology.by_hour[key] || 0 };
  });
  const maxH = Math.max(...hours.map((x) => x.plays), 1);
  const nightTotal = chronobiology.late_night.plays;
  const nightLeaders = (chronobiology.night_leaders || [])
    .slice(0, 3)
    .map(([name, count]) => `${name} (${count}x)`)
    .join(", ");
  // The ranking says which scene is biggest, not when it played: no day/night claim.
  const headlinePl =
    topCities.length >= 2
      ? `${topCities[0].name_pl} w roli głównej, ${topCities[1].name_pl} gościnnie`
      : topCities.length === 1
        ? `All arrows on the map point to: ${topCities[0].name_pl}` /* TODO-PL: card 04 classic headline when only one city is recognised. The city name cannot be inflected ("celują w Warszawa" was wrong): use a construction that keeps the city in the nominative, e.g. after a colon or as the subject. */
        : "Mapa brzmień ma wolne miejsca. Pinezki w drodze.";
  const headlineEn =
    topCities.length >= 2
      ? `Mostly ${topCities[0].name_en}, with detours to ${topCities[1].name_en}`
      : topCities.length === 1
        ? `All roads lead to ${topCities[0].name_en}`
        : "Your sound map is still being drawn";
  const mappedPct = chronobiology.city_mapped_pct;
  const showMappedPct = mappedPct >= MIN_MAPPED_PCT_SHOWN;
  const peakHourPlays = chronobiology.peak_hour_plays;
  const fewNights = quietNights || !nightLeaders;
  // Weekday inside a sentence: full name in the right case ("w niedzielę"), not the chart label ("Nd").
  const busiestDay = weekdayPhrase(chronobiology.busiest_weekday.day_en, lang);

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div
          style={{ color: theme.accent }}
          className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {lang === "pl" ? "MUZYCZNY PASZPORT" : "SOUND PASSPORT"}
          {showMappedPct && (lang === "pl" ? ` · ${fmtDec(mappedPct, lang)}% ROZPOZNANYCH SCEN` : ` · ${mappedPct}% MAPPED PLAYS`)}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {roastCities ? roastCities.headline : lang === "pl" ? headlinePl : headlineEn}
        </h2>
      </div>

      {/* Zone B: Sound Cities + Honest 23:00-05:00 Night Shift Card */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {/* 0 cities: say why the map is empty instead of leaving a hole. */}
        {topCities.length === 0 && (
          <div style={{ backgroundColor: theme.surface }} className="shrink-0 rounded-[28px] px-7 py-6">
            <p className="font-sans text-[27px] font-semibold leading-[1.34]">
              {lang === "pl"
                ? "Mapa zna tylko część wykonawców. Twoje brzmienia czekają na pinezki, nie na etykietkę."
                : "We place artists on the map with a built-in list of well-known scenes. None of your top artists are on it yet, so this year your music stays off the map."}
            </p>
          </div>
        )}
        <div className="grid gap-3.5 shrink-0">
          {topCities.map((city, idx) => {
            const isMain = idx === 0;
            return (
              <div
                key={city.id}
                style={{
                  backgroundColor: isMain ? theme.accent : theme.surface,
                  color: isMain ? theme.accentText : theme.text,
                }}
                className="rounded-[28px] px-7 py-5 flex items-center justify-between gap-4 min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex -space-x-4 shrink-0">
                    {city.top_artists.slice(0, 2).map((a) => (
                      <MediaAvatar
                        key={a.name}
                        src={a.image}
                        name={a.name}
                        size={96}
                        theme={theme}
                        rounded="full"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-black text-[42px] leading-[1.1] tracking-[-0.02em] truncate">
                      {lang === "pl" ? city.name_pl : city.name_en}
                    </div>
                    <div className="font-sans text-[24px] font-semibold opacity-85 truncate mt-0.5">
                      {city.top_artists.map((a) => a.name).join(", ")}
                    </div>
                  </div>
                </div>

                <div className="font-display font-black text-[64px] leading-[0.95] tracking-[-0.03em] shrink-0 tabular-nums">
                  {fmtDec(city.share_pct, lang)}%
                </div>
              </div>
            );
          })}
        </div>

        {/* 23:00 - 05:00 Night Shift Card */}
        <div
          style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
          className="flex-1 min-h-0 rounded-[32px] p-7 flex flex-col justify-between"
        >
          <div className="shrink-0">
            <div className="flex items-center justify-between gap-4">
              <span
                style={{ color: theme.secondary }}
                className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
              >
                {roastCities
                  ? roastCities.nightKicker
                  : quietNights
                  ? lang === "pl"
                    ? "NOCNA ZMIANA (23:00–05:00) · GŁÓWNIE POZA SŁUŻBĄ"
                    : "NIGHT SHIFT (11 PM - 5 AM) · MOSTLY OFF DUTY"
                  : lang === "pl"
                  ? "NOCNA ZMIANA (23:00–05:00) · SEN JEST DLA SŁABYCH"
                  : "NIGHT SHIFT (11 PM - 5 AM) · SLEEP IS OVERRATED"}
              </span>
              <span
                style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF" }}
                className="px-4 py-1.5 rounded-full font-display font-extrabold text-[19px] leading-[1.2] tabular-nums shrink-0"
              >
                {fmtNum(nightTotal, lang)}{" "}
                {lang === "pl" ? plPlural(nightTotal, "odsłuch", "odsłuchy", "odsłuchów") : enPlural(nightTotal, "play", "plays")}
              </span>
            </div>

            <p className="font-sans text-[27px] font-semibold mt-3 leading-[1.34]">
              {lang === "pl"
                ? (fewNights
                    ? `Po 23:00 prawie cisza. `
                    : `Po 23:00 towarzystwa dotrzymywali: ${nightLeaders}. `) +
                  `Szczyt przypada na ${chronobiology.peak_hour}:00 (${fmtNum(peakHourPlays, lang)} ${plPlural(peakHourPlays, "utwór", "utwory", "utworów")})${busiestDay ? `, a najwięcej muzyki gra ${busiestDay}` : ""}.`
                : (fewNights ? "Hardly anything after 11 PM. " : `After 11 PM ${nightLeaders} kept you company. `) +
                  `Peak hour: ${chronobiology.peak_hour}:00 (${fmtNum(peakHourPlays, lang)} ${enPlural(peakHourPlays, "track", "tracks")})${busiestDay ? `; loudest day: ${busiestDay}` : ""}.`}
            </p>
          </div>

          <div className="flex-1 min-h-[140px] flex flex-col justify-end pt-5">
            <div className="flex-1 min-h-0 grid grid-cols-24 gap-1.5 items-end">
              {hours.map((item) => {
                const pct = Math.max(10, Math.round((item.plays / maxH) * 100));
                const isPeak = item.hour === chronobiology.peak_hour;
                const isNight = item.hour >= 23 || item.hour < 5;
                return (
                  <div key={item.key} className="flex flex-col items-center justify-end h-full">
                    <div
                      style={{
                        height: `${pct}%`,
                        backgroundColor: isPeak ? theme.secondary : isNight ? theme.accent : theme.surface,
                      }}
                      className="w-full rounded-t-[5px]"
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between mt-3 font-display text-[19px] font-extrabold tabular-nums shrink-0 text-white/65">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
