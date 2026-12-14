import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { MediaAvatar } from "../components/MediaAvatar";
import { fmtDateCompact, fmtDateShort, fmtHours, fmtNum, plPlural } from "../lib/i18n";
import { getObsessionsRoast } from "../lib/roastCopy";
import { enPlural } from "./cardData";

export function Slide09Obsessions({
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
  const { obsessions, overview } = data;
  const { peak_day, artist_marathons, longest_sessions } = obsessions;
  const topSession = longest_sessions?.[0];
  const runnerSessions = (longest_sessions || []).slice(1, 3);
  const topMarathon = artist_marathons[0];
  const runners = artist_marathons.slice(1, 3);

  const sessionHours = topSession ? topSession.hours : peak_day.hours || Math.round(peak_day.minutes / 60);
  const sessionTracks = topSession ? topSession.tracks : peak_day.plays;
  const targetDateLabel = fmtDateShort(topSession ? topSession.date : peak_day.date, lang);
  const roastObs = tone === "roast" ? getObsessionsRoast(targetDateLabel, lang, sessionHours) : null;
  // "Zero silence" needs a real marathon; a short top session gets a plain label.
  const shortSession = sessionHours < 2;
  const loop = obsessions.longest_loop;
  const detected = obsessions.detected_loops?.[0];

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Zone A */}
      <div className="shrink-0">
        <div className="font-display font-extrabold text-[19px] leading-[1.2] tracking-[0.08em] uppercase opacity-80">
          {roastObs ? roastObs.eyebrow : lang === "pl" ? "PAUZA WYSZŁA Z GRY" : "WHEN PAUSE STOPS EXISTING"}
        </div>
        <h2 className="font-display font-black text-[68px] leading-[0.95] tracking-[-0.03em] mt-3">
          {copy?.headline ?? (roastObs
            ? roastObs.headline
            : topSession && shortSession
            ? lang === "pl"
              ? `${targetDateLabel}: sesja bez przerwy`
              : `${targetDateLabel}: your longest stretch`
            : topSession
            ? lang === "pl"
              ? `${fmtDateShort(topSession.date, lang)}: dzień bez ciszy. Serio.`
              : `${fmtDateShort(topSession.date, lang)}: zero silence`
            : lang === "pl"
            ? `${fmtDateShort(peak_day.date, lang)}: rekordowy dzień`
            : `${fmtDateShort(peak_day.date, lang)}: peak 24 hours`)}
        </h2>
      </div>

      {/* Zone B: 3 Cohesive Stacked Bento Tiles */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {/* Tile 1: Longest Continuous Session (<=15 min gaps) */}
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="flex-[1.15] min-h-0 rounded-[32px] p-8 flex flex-col justify-between"
        >
          <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase opacity-80">
            {topSession
              ? lang === "pl"
                ? `NAJDŁUŻSZA SESJA · ${fmtDateShort(topSession.date, lang)} (${topSession.start_time}–${topSession.end_time})`
                : `LONGEST CONTINUOUS SESSION · ${fmtDateShort(topSession.date, lang)} (${topSession.start_time} - ${topSession.end_time})`
              : lang === "pl"
              ? "NAJINTENSYWNIEJSZA DOBA ROKU"
              : "MOST INTENSE 24 HOURS"}
          </div>

          <div className="flex items-end justify-between gap-4 my-2">
            <div>
              <div className="font-display font-black text-[144px] leading-[0.84] tracking-[-0.05em] tabular-nums whitespace-nowrap">
                {fmtHours(sessionHours, lang, " h")}
              </div>
              <div className="font-display font-black text-[38px] leading-[1.1] mt-5">
                {copy?.marathonSub ?? (roastObs
                  ? roastObs.marathonSub
                  : shortSession
                  ? lang === "pl"
                    ? "bez ani jednej przerwy"
                    : "without a single break"
                  : lang === "pl"
                  ? "Słuchawki właśnie składają wniosek o urlop."
                  : "nonstop until the battery begged")}
              </div>
            </div>

            <div className="text-right shrink-0 pb-2">
              <div className="font-display font-black text-[72px] leading-[0.92] tracking-[-0.03em] tabular-nums">
                {fmtNum(sessionTracks, lang)}
              </div>
              <div className="font-sans text-[23px] font-semibold opacity-85 mt-1">
                {lang === "pl"
                  ? plPlural(sessionTracks, "utwór w sesji", "utwory w sesji", "utworów w sesji")
                  : enPlural(sessionTracks, "track in session", "tracks in session")}
              </div>
            </div>
          </div>

          <p className="font-sans text-[25px] font-semibold leading-[1.32] opacity-90 truncate min-w-0">
            {runnerSessions.length > 0
              ? lang === "pl"
                ? `Kolejne sesje: ${runnerSessions.map((s) => `${fmtDateCompact(s.date, lang)} (${fmtHours(s.hours, lang)} · ${s.tracks} utw.)`).join(" · ")}`
                : `Next marathons: ${runnerSessions.map((s) => `${fmtDateCompact(s.date, lang)} (${fmtHours(s.hours, lang)} · ${s.tracks} tr.)`).join(" · ")}`
              : lang === "pl"
              ? `Łącznie ${fmtNum(peak_day.plays, lang)} ${plPlural(peak_day.plays, "utwór", "utwory", "utworów")} w dniu ${fmtDateShort(peak_day.date, lang)}.`
              : `Total on ${fmtDateShort(peak_day.date, lang)}: ${fmtNum(peak_day.plays, lang)} tracks.`}
          </p>
        </div>

        {/* Tile 2: Artist Single-Day Binge */}
        {topMarathon && (
          <div
            style={{ backgroundColor: theme.surface }}
            className="flex-1 min-h-0 rounded-[32px] p-8 flex flex-col justify-between"
          >
            <div
              style={{ color: theme.secondary }}
              className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase"
            >
              {lang === "pl"
                ? `JEDEN WYKONAWCA · ${fmtDateShort(topMarathon.date, lang)}`
                : `ONE ARTIST, ONE DAY · ${fmtDateShort(topMarathon.date, lang)}`}
            </div>

            <div className="flex items-center justify-between gap-4 min-w-0">
              <div className="flex items-center gap-5 min-w-0">
                <MediaAvatar src={topMarathon.image} name={topMarathon.artist} size={144} theme={theme} rounded="full" />
                <div className="font-display font-black text-[48px] leading-tight truncate">
                  {topMarathon.artist}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-display font-black text-[72px] leading-[0.92] tracking-[-0.03em] tabular-nums">
                  {topMarathon.plays}x
                </div>
                <div className="font-sans text-[23px] font-semibold opacity-80">
                  {lang === "pl" ? "w 24 godz." : "in 24h"}
                </div>
              </div>
            </div>

            {runners.length > 0 && (
              <div className="grid grid-cols-2 gap-3.5 pt-2 min-w-0">
                {runners.map((r) => (
                  <div
                    key={r.artist}
                    style={{
                      backgroundColor: theme.isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)",
                    }}
                    className="rounded-[20px] px-5 py-3.5 font-sans text-[24px] font-extrabold truncate tabular-nums min-w-0"
                  >
                    {r.artist} · <span style={{ color: theme.secondary }}>{r.plays}x</span> ({fmtDateCompact(r.date, lang)})
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tile 3: Streak Footer */}
        <div
          style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
          className="shrink-0 rounded-[28px] px-8 py-6 flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <div
              style={{ color: theme.secondary }}
              className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[0.08em] uppercase"
            >
          {lang === "pl" ? "NAJDŁUŻSZA SERIA Z MUZYKĄ" : "STREAK WITHOUT A SINGLE QUIET DAY"}
            </div>
            <div className="font-sans text-[24px] font-semibold opacity-85 mt-1 tabular-nums">
              {overview.streak_range.length === 2
                ? `${fmtDateShort(overview.streak_range[0], lang)} – ${fmtDateShort(overview.streak_range[1], lang)}`
                : ""}
            </div>
            {detected ? (
              <div className="font-sans text-[21px] font-semibold text-white/75 mt-1 truncate">
                {lang === "pl"
                  ? `Pętla na liczniku: ${detected.artist} — „${detected.title}” (ok. ${detected.estimated_plays}×)`
                  : `Detected repeat loop (gap match): ${detected.artist} - ${detected.title} (~${detected.estimated_plays}x)`}
              </div>
            ) : loop && loop.consecutive_plays >= 3 ? (
              <div className="font-sans text-[21px] font-semibold text-white/75 mt-1 truncate">
                {lang === "pl"
                  ? `Numer na pętli: ${loop.artist} — „${loop.title}”, ${loop.consecutive_plays}× z rzędu (${fmtDateShort(loop.date, lang)})`
                  : `Longest loop: ${loop.artist} - ${loop.title}, ${loop.consecutive_plays}x in a row (${fmtDateShort(loop.date, lang)})`}
              </div>
            ) : null}
          </div>
          <div className="font-display font-black text-[64px] leading-[0.92] tracking-[-0.03em] tabular-nums shrink-0">
            {overview.longest_streak_days}{" "}
            {lang === "pl"
              ? plPlural(overview.longest_streak_days, "dzień", "dni", "dni")
              : enPlural(overview.longest_streak_days, "day", "days")}
          </div>
        </div>
      </div>
    </div>
  );
}
