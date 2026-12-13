/**
 * Saved results from before the new cards (spec etap 3, ch. 8, U13): rebuilt
 * from the stored extraction the same way a year change does (enrichment
 * from storage), so the new cards get their data. Without a stored
 * extraction the saved result stays as it is and the new cards have no data.
 */
import { lacksNewCardData } from "./cards/pool";
import type { Rebuilt, SavedResult } from "./persist";
import type { EnrichSession } from "./takeoutClient";

export type UpgradeSession = Pick<EnrichSession, "choices" | "setYear" | "dispose">;

/** null = nothing to do: the dataset is current, no worker, no stored extraction, or the rebuild failed. */
export async function upgradeSavedResult(saved: SavedResult, open: () => UpgradeSession | null): Promise<Rebuilt | null> {
  if (!lacksNewCardData(saved.dataset)) return null;
  const session = open();
  if (!session) return null;
  try {
    const choices = await session.choices().catch(() => null);
    const year = saved.dataset.meta.year;
    if (!choices || !choices.years.some((y) => y.year === year)) return null;
    const includeRegularYt = saved.includeRegularYt ?? true;
    const ch = await session.setYear(year, { includeRegularYt });
    return { dataset: ch.dataset, regularYtPlays: ch.regularYtPlays, includeRegularYt };
  } catch {
    return null;
  } finally {
    session.dispose();
  }
}
