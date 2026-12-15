/**
 * Saved results from before the new cards (spec etap 3, ch. 8, U13): rebuilt
 * from the stored extraction the same way a year change does (enrichment
 * from storage), so the new cards get their data. Without a stored
 * extraction the saved result stays as it is and the new cards have no data.
 */
import { lacksNewCardData } from "./cards/pool";
import { fromOtherUpload } from "./extractLink";
import type { Rebuilt, SavedResult } from "./persist";
import type { WrappedDataset } from "../types/wrapped";
import type { EnrichSession } from "./takeoutClient";

export type UpgradeSession = Pick<EnrichSession, "choices" | "setYear" | "dispose">;

/**
 * The rebuilt result; "unavailable" when it can never work for this saved result (no stored
 * extraction, its year gone, or the stored extraction is another upload's), so the caller stops
 * trying; null when there is nothing to do or the attempt failed and may work next time.
 */
export async function upgradeSavedResult(saved: SavedResult, open: () => UpgradeSession | null): Promise<Rebuilt | "unavailable" | null> {
  if (!lacksNewCardData(saved.dataset)) return null;
  const session = open();
  if (!session) return null;
  try {
    const choices = await session.choices();
    const year = saved.dataset.meta.year;
    if (!choices || !choices.years.some((y) => y.year === year)) return "unavailable";
    // saved with a link to its extraction: rebuild only from that one (a failed saveExtract leaves the previous
    // upload's). Checked before setYear, which would store the other upload's extraction with this year.
    if (fromOtherUpload(saved.dataset, choices)) return "unavailable";
    const includeRegularYt = saved.includeRegularYt ?? true;
    const ch = await session.setYear(year, { includeRegularYt });
    return { dataset: ch.dataset, regularYtPlays: ch.regularYtPlays, includeRegularYt };
  } catch {
    return null;
  } finally {
    session.dispose();
  }
}

type MarkStorage = Pick<Storage, "getItem" | "setItem">;
const MARK_KEY = "bootleg_upgrade_unavailable";

/**
 * Remembers a saved result whose rebuild is "unavailable", so the next load does not open a worker
 * and read the whole extraction again for nothing. Keyed by generated_at: any rebuild or new upload
 * gives a new one and tries again.
 */
export function createUpgradeMarks(storage: MarkStorage | null) {
  const get = () => {
    try {
      return storage?.getItem(MARK_KEY) ?? null;
    } catch {
      return null;
    }
  };
  return {
    skip: (d: WrappedDataset) => get() === d.meta.generated_at,
    markUnavailable: (d: WrappedDataset) => {
      try {
        storage?.setItem(MARK_KEY, d.meta.generated_at);
      } catch {
        /* private mode or quota: it is tried again next time */
      }
    },
  };
}

