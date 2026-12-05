import type { ListeningPersonality } from "../../types/wrapped";

export interface ArchetypeParams {
  uniqueArtists: number;
  validPlays: number;
  ghostingPct: number;
  top10SharePct: number;
  lateNightSharePct: number;
  morningSharePct: number;
  skipRatePct: number;
  avgHoursPerDay: number;
  streakDays: number;
  nocturnalPct: number;
}

/** Archetype names and taglines by id. Kept separate so stored or bundled datasets can be
 * refreshed with the current copy (see refreshDatasetCopy in copy.ts). */
export const ARCHETYPE_COPY: Record<string, Pick<ListeningPersonality, "pl" | "en">> = {
  serial_ghoster: {
    pl: { title: "Randka bez dogrywki", tagline: "Pierwszy odsłuch dla wielu wykonawców. Druga randka? Lista gości jest krótka." },
    en: { title: "Serial Artist Ghoster", tagline: "You hand out first listens like flyers. Second plays? Strictly invite-only." },
  },
  after_hours_hunter: {
    pl: { title: "Nocna sowa", tagline: "Twoje najlepsze playlisty zaczynają się wtedy, gdy rozsądni ludzie idą spać." },
    en: { title: "After-Hours Sound Hunter", tagline: "Your best queues start right when sensible people go to sleep." },
  },
  night_owl_overthinker: {
    pl: { title: "Nocna szychta", tagline: "Po 23:00 kolejka nadal pracuje. Sen może złożyć wniosek o wolne." },
    en: { title: "3 AM Overthinker", tagline: "Sleep is optional after 11 PM, the queue is not." },
  },
  aux_dictator: {
    pl: { title: "AUX na wyłączność", tagline: "W aucie nikt nie pyta, kto puszcza muzykę. I nikt nie ma odwagi przewinąć." },
    en: { title: "The AUX Dictator", tagline: "Nobody in the car asks who gets the cord. And nobody dares hit skip." },
  },
  free_agent: {
    pl: { title: "Wolny elektron", tagline: "Stała rotacja? Nie ma mowy. Każdy dzień robi własny casting do kolejki." },
    en: { title: "The Free Agent", tagline: "No loyalty program, no fixed rotation. You play whatever the day calls for." },
  },
  loop_hermit: {
    pl: { title: "Maszyna do pętli", tagline: "Po co szukać tysiąca wykonawców, skoro dziesięciu robi całą robotę?" },
    en: { title: "Certified Loop Hermit", tagline: "Why audition a thousand artists when ten handle the whole year?" },
  },
  trigger_happy_skipper: {
    pl: { title: "Palec w pogotowiu", tagline: "Jeśli bit nie wchodzi w 10 sekund, ten numer oficjalnie nie istnieje." },
    en: { title: "Trigger-Happy Skipper", tagline: "If the beat does not drop in 10 seconds, the track never existed." },
  },
  nonstop_marathoner: {
    pl: { title: "Bateria na etacie", tagline: "Twoja bateria zasługuje na dodatek za pracę w szkodliwych warunkach." },
    en: { title: "Nonstop Marathoner", tagline: "Your headphone battery deserves hazard pay this year." },
  },
  sunrise_commuter: {
    pl: { title: "Budzik z beatem", tagline: "Muzyka melduje się przed kawą. Kawa może nadrobić zaległości." },
    en: { title: "Sunrise Commuter", tagline: "The headphones are already clocking overtime before your first coffee." },
  },
};

const LOOP_MIN_TOP10_PCT = 60;
const LOOP_MIN_PLAYS = 500;

export function computeArchetype(p: ArchetypeParams): ListeningPersonality {
  const explorationScore = Math.max(15, Math.min(95, Math.round((p.uniqueArtists / Math.max(1, p.validPlays)) * 290)));
  const loyaltyScore = Math.max(20, Math.min(96, Math.round((100 - p.skipRatePct) * 0.72 + Math.min(p.streakDays, 40) * 0.65)));
  const nocturnalScore = Math.max(15, Math.min(95, Math.round(p.nocturnalPct * 1.65)));
  const completionRate = 100 - p.skipRatePct;

  const code =
    (explorationScore >= 50 ? "E" : "F") + "N" + (loyaltyScore >= 55 ? "L" : "V") + (nocturnalScore >= 50 ? "D" : "M");

  const candidates = [
    {
      id: "serial_ghoster",
      score:
        p.ghostingPct >= 55 && p.top10SharePct <= 24
          ? (p.ghostingPct - 54) * 1.4 + (25 - p.top10SharePct) * 0.7 + (p.uniqueArtists >= 1000 ? 5 : 0)
          : -10,
      ...ARCHETYPE_COPY.serial_ghoster,
    },
    {
      id: "after_hours_hunter",
      score: p.lateNightSharePct >= 18 && explorationScore >= 55 ? (p.lateNightSharePct - 16) * 2.1 + (explorationScore - 50) * 0.3 : -10,
      ...ARCHETYPE_COPY.after_hours_hunter,
    },
    {
      id: "night_owl_overthinker",
      score: p.lateNightSharePct >= 22 ? (p.lateNightSharePct - 20) * 2.2 : -10,
      ...ARCHETYPE_COPY.night_owl_overthinker,
    },
    {
      id: "aux_dictator",
      // Two ways in: long days played through, or an almost untouched skip button at any volume.
      score: Math.max(
        completionRate >= 90 && p.avgHoursPerDay >= 2.2 ? (completionRate - 88) * 1.5 + (p.avgHoursPerDay - 2.0) * 2.5 : -10,
        completionRate >= 95 ? (completionRate - 90) * 3 + Math.max(0, p.avgHoursPerDay - 2.0) * 2.5 : -10
      ),
      ...ARCHETYPE_COPY.aux_dictator,
    },
    {
      id: "loop_hermit",
      // Real concentration (ten artists carry most of the year) and enough plays to call it a loop.
      // The old rule (top 10 >= 42% and low exploration) was true for almost every listener.
      score:
        p.top10SharePct >= LOOP_MIN_TOP10_PCT && p.validPlays >= LOOP_MIN_PLAYS
          ? (p.top10SharePct - 55) * 0.9 + (p.uniqueArtists <= 30 ? 15 : 0)
          : -10,
      ...ARCHETYPE_COPY.loop_hermit,
    },
    {
      id: "trigger_happy_skipper",
      score: p.skipRatePct >= 18 ? (p.skipRatePct - 16) * 2.0 : -10,
      ...ARCHETYPE_COPY.trigger_happy_skipper,
    },
    {
      id: "nonstop_marathoner",
      score: p.avgHoursPerDay >= 2.8 && p.streakDays >= 30 ? (p.avgHoursPerDay - 2.6) * 5.0 + Math.min(p.streakDays, 60) * 0.12 : -10,
      ...ARCHETYPE_COPY.nonstop_marathoner,
    },
    {
      id: "sunrise_commuter",
      // An ordinary day already puts about a fifth of the plays before noon; mornings must stand out.
      score: p.morningSharePct >= 26 ? (p.morningSharePct - 24) * 1.8 : -10,
      ...ARCHETYPE_COPY.sunrise_commuter,
    },
  ];

  candidates.sort((a, b) => b.score - a.score);
  // Nobody matched a strong pattern: a neutral fallback instead of pretending they own the AUX cord.
  const winner = candidates[0].score > 0 ? candidates[0] : { id: "free_agent", ...ARCHETYPE_COPY.free_agent };

  return {
    code,
    archetype_id: winner.id,
    pl: winner.pl,
    en: winner.en,
    axes: [
      { id: "exploration", left_pl: "Sprawdzone hity", right_pl: "Nowe tropy", left_en: "Familiarity", right_en: "Exploration", score: explorationScore },
      { id: "loyalty", left_pl: "Jedna randka", right_pl: "Druga randka", left_en: "Restless", right_en: "Deep Loyalty", score: loyaltyScore },
      { id: "chronotype", left_pl: "Dzienna zmiana", right_pl: "Nocna zmiana", left_en: "Daylight", right_en: "After Hours", score: nocturnalScore },
    ],
  };
}
