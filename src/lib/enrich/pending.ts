/**
 * "An upload is still being enriched and no cards were kept yet": set when an
 * upload starts enriching, cleared once its cards are kept. The app opens on
 * the waiting screen instead of the landing page while it is set.
 */
const KEY = "bootleg-enrich-pending";

const ls = (): Storage | null => {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
};

export const markEnrichPending = () => ls()?.setItem(KEY, "1");
export const clearEnrichPending = () => ls()?.removeItem(KEY);
export const isEnrichPending = () => ls()?.getItem(KEY) === "1";
