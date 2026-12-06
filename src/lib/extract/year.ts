/**
 * Summary year (spec S5): the latest year with entries, unless it has data
 * from fewer than 2 months and the year before has at least 50 plays.
 */
export function pickSummaryYear(monthsWithData: Record<number, number>, playsByYear: Record<number, number>, latestYear: number): number {
  if ((monthsWithData[latestYear] ?? 0) < 2 && (playsByYear[latestYear - 1] ?? 0) >= 50) return latestYear - 1;
  return latestYear;
}
