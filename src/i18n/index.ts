import type { Lang } from "../types/wrapped";
import { en } from "./en";
import { pl, type Dict } from "./pl";

export type { Dict };

const DICTS: Record<Lang, Dict> = { pl, en };

/** Shell strings for the given language. Cards keep their own copy. */
export function dict(lang: Lang): Dict {
  return DICTS[lang];
}
