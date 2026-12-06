/**
 * Summary year (spec S5): the latest year with entries, unless it has data
 * from fewer than 2 months or fewer than 50 plays, and the year before has
 * at least 50 plays. The 50-play fallback keeps what the old detectYear did,
 * so a thin January does not hide a full previous year.
 */
export function pickSummaryYear(monthsWithData: Record<number, number>, playsByYear: Record<number, number>, latestYear: number): number {
  const thin = (monthsWithData[latestYear] ?? 0) < 2 || (playsByYear[latestYear] ?? 0) < 50;
  if (thin && (playsByYear[latestYear - 1] ?? 0) >= 50) return latestYear - 1;
  return latestYear;
}
