import type { Lang, PosterPalette, Tone, WrappedDataset } from "../types/wrapped";
import type { SlotCopy } from "../lib/cards/copyPool";
import { fmtDec, fmtHours, fmtNum, plPlural } from "../lib/i18n";
import { getMinutesRoastBadge } from "../lib/roastCopy";
import { enPlural } from "./cardData";

const MONTH_NAMES_PL: Record<string, string> = {
  "01": "styczeń",
  "02": "luty",
  "03": "marzec",
  "04": "kwiecień",
  "05": "maj",
  "06": "czerwiec",
  "07": "lipiec",
  "08": "sierpień",
  "09": "wrzesień",
  "10": "październik",
  "11": "listopad",
  "12": "grudzień",
};

const MONTH_NAMES_EN: Record<string, string> = {
  "01": "January",
  "02": "February",
  "03": "March",
  "04": "April",
  "05": "May",
  "06": "June",
  "07": "July",
  "08": "August",
  "09": "September",
  "10": "October",
  "11": "November",
  "12": "December",
};

export function Slide02Minutes({
  data,
  theme,
  lang,
  tone = "classic",
  copy,
}: {
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  tone?: Tone;
  copy?: SlotCopy;
}) {
  const { overview, monthly, time_equivalents } = data;
  const maxMonthPlays = Math.max(...monthly.map((m) => m.plays), 1);
  // No monthly data (or no plays in it): there is no peak month to name, so the panel is left out.
  const hasMonthly = monthly.some((m) => m.plays > 0);
  const peakMonth = monthly.reduce((best, m) => (m.plays > best.plays ? m : best), monthly[0]);
  const peakMonthNum = peakMonth?.month.slice(5, 7) || "";
  const peakMonthName =
    lang === "pl" ? MONTH_NAMES_PL[peakMonthNum] || peakMonth?.month : MONTH_NAMES_EN[peakMonthNum] || peakMonth?.month;
  const roundedDays = Math.round(overview.nonstop_days);
  const ytmMin = overview.ytm_minutes ?? overview.listened_minutes;
  const ytMin = overview.yt_music_minutes ?? 0;
  const hoursTotal = Math.round(overview.listened_hours);
  const avg = overview.avg_hours_per_active_day;
  // Equivalents: hide a tile that would say "0"; under one work-month, count workdays.
  const flights = time_equivalents.flights_waw_lon;
  const lotr = time_equivalents.lotr_marathons;
  const workMonths = time_equivalents.work_months;
  const workDays = Math.max(1, Math.round(overview.listened_hours / 8));
  const showLotr = lotr >= 1;

  return (
    <div className="flex flex-col h-full gap-6">
      {/* Zone A: Hero Metric Header */}
      <div className="shrink-0">
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase tabular-nums"
        >
          {tone === "roast"
            ? getMinutesRoastBadge(data, lang)
            : avg < 1
            ? lang === "pl"
              ? `ŚR. ${fmtHours(avg, lang).toUpperCase()} DZIENNIE · BATERIA MA WOLNE`
              : `AVG ${fmtHours(avg, lang, "H").toUpperCase()} / DAY · BATTERY STILL AT 100%`
            : lang === "pl"
            ? `ŚR. ${fmtHours(avg, lang).toUpperCase()} DZIENNIE · SŁUCHAWKI NA DRUGIEJ ZMIANIE`
            : `AVG ${fmtHours(avg, lang, "H").toUpperCase()} / DAY · RIP BATTERY`}
        </div>

        <div className="font-display font-black text-[164px] leading-[0.86] tracking-[-0.05em] mt-4 tabular-nums">
          {fmtNum(overview.listened_minutes, lang)}
        </div>

        <div className="font-display font-black text-[34px] leading-[1.15] tracking-[0.04em] uppercase mt-2">
          {lang === "pl" ? "MINUT W SŁUCHAWKACH" : "MINUTES IN YOUR EARS"}
        </div>

        <p className="font-sans text-[25px] leading-[1.34] font-semibold opacity-85 mt-3">
          {/* Regular-YouTube minutes only when there are any; under one day, say hours. */}
          {copy?.sub ?? (lang === "pl"
            ? `${fmtNum(ytmMin, lang)} min w YouTube Music` +
              (ytMin > 0 ? ` + ${fmtNum(ytMin, lang)} min setów i klipów na YouTube.` : ".") +
              (overview.nonstop_days >= 1
                ? ` Łącznie ${roundedDays} ${plPlural(roundedDays, "doba", "doby", "dób")} bez wyjmowania słuchawek.`
                : ` Łącznie ${hoursTotal} ${plPlural(hoursTotal, "godzina", "godziny", "godzin")} muzyki.`)
            : `${fmtNum(ytmMin, lang)} min on YouTube Music` +
              (ytMin > 0 ? ` + ${fmtNum(ytMin, lang)} min of YouTube sets & clips.` : ".") +
              (overview.nonstop_days >= 1
                ? ` That is ${fmtDec(overview.nonstop_days, lang)} nonstop ${enPlural(overview.nonstop_days, "day", "days")}.`
                : ` That is ${hoursTotal} ${enPlural(hoursTotal, "hour", "hours")} of sound in total.`))}
        </p>
      </div>

      {/* Zone B: Asymmetric Bento Equivalents + 12-Month Pulse */}
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div className="grid grid-cols-12 gap-4 shrink-0">
          {flights >= 1 && (
            <div
              style={{ backgroundColor: theme.accent, color: theme.accentText }}
              className="col-span-12 rounded-[28px] px-8 py-7 flex items-center justify-between gap-6"
            >
              <div className="font-display font-black text-[72px] leading-[0.92] tracking-[-0.03em] tabular-nums shrink-0">
                {fmtNum(flights, lang)}
              </div>
              <div className="font-display font-extrabold text-[28px] leading-[1.2] text-right opacity-95">
                {lang === "pl"
                  ? `${plPlural(flights, "lot", "loty", "lotów")} po 2,5 godz. Na pokładzie: Twoja playlista.`
                  : `${enPlural(flights, "flight", "flights")} Warsaw - London`}
              </div>
            </div>
          )}

          {showLotr && (
            <div
              style={{ backgroundColor: theme.accent, color: theme.accentText }}
              className="col-span-6 rounded-[28px] p-7 flex flex-col justify-between gap-3"
            >
              <div className="font-display font-black text-[72px] leading-[0.92] tracking-[-0.03em] tabular-nums">
                {fmtNum(lotr, lang)}
              </div>
              <div className="font-sans text-[25px] font-bold leading-snug opacity-90">
                {lang === "pl"
                  ? `${plPlural(lotr, "maraton", "maratony", "maratonów")} „Władcy Pierścieni”. Kawa dopiero po napisach.`
                  : `LOTR extended ${enPlural(lotr, "marathon", "marathons")}`}
              </div>
            </div>
          )}

          <div
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
            className={`${showLotr ? "col-span-6" : "col-span-12"} rounded-[28px] p-7 flex flex-col justify-between gap-3`}
          >
            <div className="font-display font-black text-[72px] leading-[0.92] tracking-[-0.03em] tabular-nums">
              {workMonths >= 1 ? fmtDec(workMonths, lang) : fmtNum(workDays, lang)}
            </div>
            <div className="font-sans text-[25px] font-bold leading-snug opacity-90">
              {workMonths >= 1
                ? lang === "pl"
                  ? "mies. pracy na pełen etat. Nadgodziny w słuchawkach."
                  : `${enPlural(workMonths, "month", "months")} of full-time work`
                : lang === "pl"
                  ? `${plPlural(workDays, "dzień roboczy", "dni robocze", "dni roboczych")} pracy na pełen etat. Bez urlopu.`
                  : `full-time ${enPlural(workDays, "workday", "workdays")}`}
            </div>
          </div>
        </div>

        {/* 12-Month Pulse */}
        {hasMonthly && (
        <div
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="flex-1 min-h-0 rounded-[32px] p-8 flex flex-col"
        >
          <div className="flex items-center justify-between gap-4 shrink-0">
            <span className="font-display font-extrabold text-[34px] leading-[1.15] tracking-[-0.015em]">
              {lang === "pl" ? `Miesiąc, w którym licznik oszalał: ${peakMonthName}` : `Peak month: ${peakMonthName}`}
            </span>
            <span
              style={{ backgroundColor: theme.accentText, color: theme.accent }}
              className="px-4 py-1.5 rounded-full font-display text-[19px] font-black leading-[1.2] tracking-[0.06em] uppercase tabular-nums shrink-0"
            >
              {peakMonth?.month || `${data.meta.year}`}
            </span>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-12 gap-2.5 items-end pt-6">
            {monthly.map((m) => {
              // An empty month (before the first play or after the export) gets a faint stub, not a fake bar.
              const empty = m.plays === 0;
              const hPct = empty ? 3 : Math.max(14, Math.round((m.plays / maxMonthPlays) * 100));
              const isPeak = m.plays === maxMonthPlays;
              return (
                <div key={m.month} className="flex flex-col items-center justify-end h-full gap-2.5">
                  <div className="w-full flex-1 min-h-0 flex items-end">
                    <div
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: isPeak ? theme.secondary : theme.accentText,
                        opacity: isPeak ? 1 : empty ? 0.25 : 0.86,
                      }}
                      className="w-full rounded-t-[10px] rounded-b-[4px]"
                    />
                  </div>
                  <span className="font-display text-[19px] font-extrabold tabular-nums shrink-0">
                    {m.month.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
