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
      pl: { title: "Jedna szansa na wykonawcę", tagline: "Pierwszy odsłuch dla tysięcy wykonawców. Powtórka? Tylko dla wybranych." },
      en: { title: "Serial Artist Ghoster", tagline: "You hand out first listens like flyers. Second plays? Strictly invite-only." },
    },
    {
      id: "after_hours_hunter",
      score: p.lateNightSharePct >= 18 && explorationScore >= 55 ? (p.lateNightSharePct - 16) * 2.1 + (explorationScore - 50) * 0.3 : -10,
      pl: { title: "Nowe brzmienia po zmroku", tagline: "Najwięcej nowych brzmień pojawia się wtedy, gdy większość playlist cichnie." },
      en: { title: "After-Hours Sound Hunter", tagline: "Your best queues start right when sensible people go to sleep." },
    },
    {
      id: "night_owl_overthinker",
      score: p.lateNightSharePct >= 22 ? (p.lateNightSharePct - 20) * 2.2 : -10,
      pl: { title: "Kolejka po północy", tagline: "Po 23:00 muzyka nadal gra. Sen może poczekać, kolejka nie." },
      en: { title: "3 AM Overthinker", tagline: "Sleep is optional after 11 PM, the queue is not." },
    },
    {
      id: "aux_dictator",
      score: completionRate >= 90 && p.avgHoursPerDay >= 2.2 ? (completionRate - 88) * 1.5 + (p.avgHoursPerDay - 2.0) * 2.5 : -10,
      pl: { title: "AUX na wyłączność", tagline: "Gdy muzyka gra do końca, przycisk „dalej” rzadko ma coś do roboty." },
      en: { title: "The AUX Dictator", tagline: "Nobody in the car asks who gets the cord. And nobody dares hit skip." },
    },
    {
      id: "loop_hermit",
      score: p.top10SharePct >= 42 && explorationScore < 45 ? (p.top10SharePct - 38) * 1.2 + (50 - explorationScore) * 0.4 : -10,
      pl: { title: "Pętla bez wyjścia", tagline: "Po co szukać dalej, skoro ulubiona dziesiątka robi swoje?" },
      en: { title: "Certified Loop Hermit", tagline: "Why audition a thousand artists when ten handle the whole year?" },
    },
    {
      id: "trigger_happy_skipper",
      score: p.skipRatePct >= 18 ? (p.skipRatePct - 16) * 2.0 : -10,
      pl: { title: "Palec nad „dalej”", tagline: "Jeśli utwór nie trafia w gust w 10 sekund, kolejny już czeka." },
      en: { title: "Trigger-Happy Skipper", tagline: "If the beat does not drop in 10 seconds, the track never existed." },
    },
    {
      id: "nonstop_marathoner",
      score: p.avgHoursPerDay >= 2.8 && p.streakDays >= 30 ? (p.avgHoursPerDay - 2.6) * 5.0 + Math.min(p.streakDays, 60) * 0.12 : -10,
      pl: { title: "Muzyczny maraton", tagline: "Przy takim tempie nawet bateria może poprosić o przerwę." },
      en: { title: "Nonstop Marathoner", tagline: "Your headphone battery deserves hazard pay this year." },
    },
    {
      id: "sunrise_commuter",
      score: p.morningSharePct >= 22 ? (p.morningSharePct - 20) * 1.8 : -10,
      pl: { title: "Poranny soundtrack", tagline: "Muzyka startuje wcześnie — kawa może dołączyć później." },
      en: { title: "Sunrise Commuter", tagline: "The headphones are already clocking overtime before your first coffee." },
    },
  ];

  const aux = candidates[3];
  candidates.sort((a, b) => b.score - a.score);
  const winner = candidates[0].score > 0 ? candidates[0] : aux;

  return {
    code,
    archetype_id: winner.id,
    pl: winner.pl,
    en: winner.en,
    axes: [
      { id: "exploration", left_pl: "Znane brzmienia", right_pl: "Nowe odkrycia", left_en: "Familiarity", right_en: "Exploration", score: explorationScore },
      { id: "loyalty", left_pl: "Szybkie zmiany", right_pl: "Długie powroty", left_en: "Restless", right_en: "Deep Loyalty", score: loyaltyScore },
      { id: "chronotype", left_pl: "Za dnia", right_pl: "Po zmroku", left_en: "Daylight", right_en: "After Hours", score: nocturnalScore },
    ],
  };
}
