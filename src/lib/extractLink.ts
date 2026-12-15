/**
 * A saved result links to the upload it was built from (meta.extract_id). Only one upload's
 * extraction is stored, and a failed save leaves the previous one's: rebuilding a saved result
 * from another upload would replace the user's cards with that upload's. Results saved before
 * the link existed carry none and are trusted.
 */
export function fromOtherUpload(d: { meta: { extract_id?: string } }, stored: { extractId?: string }): boolean {
  const linked = d.meta.extract_id;
  return !!linked && stored.extractId !== linked;
}
