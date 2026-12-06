/** Intent score 0-1 (spec S10): 0.5 x (1 - 1/days played) + 0.25 if searched + 0.25 if saved or in the library. */
export function intentScore(daysPlayed: number, searched: boolean, savedOrLibrary: boolean): number {
  const returns = daysPlayed > 0 ? 0.5 * (1 - 1 / daysPlayed) : 0;
  return returns + (searched ? 0.25 : 0) + (savedOrLibrary ? 0.25 : 0);
}
