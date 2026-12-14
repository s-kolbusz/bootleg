/**
 * Turns raw artist facts (tags from the sources, similar artists' tags) into
 * the genre view the browser shows (spec W8). Order: hand-written tables win
 * whole, then the artist's own tags, then similar artists (approximate), else
 * nothing. The city follows the scene, never the country of birth: a
 * hand-listed city, else the scene of a hand-listed artist, else a tag that
 * names the place. A generic tag ("hip hop", "techno") gives no city.
 */
import { normKey } from "../enrich/match";
import {
  API_TAG_TO_MICROGENRE,
  ARTIST_CITY,
  ARTIST_GRANULAR_GENRES,
  ARTIST_MICROGENRES,
  GENERIC_MACRO_TAGS,
  JUNK_EXTRA,
  MACRO_CITY,
  MICROGENRE_DEFS,
  TAG_CITY,
  TAG_TRANSLATE_PL,
} from "./data";

export interface ArtistFacts {
  key: string;
  name: string;
  tags: { source: string; tag: string; count: number }[];
  similar: { tags: { tag: string; count: number }[] }[];
}

export interface Microgenre { id: string; pl: string; en: string; weight: number }

export interface ArtistView {
  microgenres: Microgenre[];
  scene: string | null;
  city: string | null;
  approximate: boolean;
}

const MAX_MICROGENRES = 5;

const byKey = <T>(table: Record<string, T>) => new Map(Object.entries(table).map(([k, v]) => [normKey(k), v]));
const MANUAL_MACRO = byKey(ARTIST_MICROGENRES);
const MANUAL_GRANULAR = byKey(ARTIST_GRANULAR_GENRES);
const MANUAL_CITY = byKey(ARTIST_CITY);
const SKIP = new Set([...JUNK_EXTRA, ...GENERIC_MACRO_TAGS]);

const clean = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
const slug = (t: string) => t.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

function granular(tag: string, weight: number): Microgenre {
  return { id: slug(tag), pl: TAG_TRANSLATE_PL[tag] ?? tag, en: tag, weight };
}

/** Heaviest first (ties keep first-seen order), at most 5, weights summing to 1. */
function top(items: Microgenre[]): Microgenre[] {
  const kept = [...items].sort((a, b) => b.weight - a.weight).slice(0, MAX_MICROGENRES);
  const sum = kept.reduce((s, m) => s + m.weight, 0);
  return sum > 0 ? kept.map((m) => ({ ...m, weight: m.weight / sum })) : [];
}

function heaviest(w: Map<string, number>): string | null {
  let best: string | null = null;
  for (const [k, v] of w) if (best === null || v > w.get(best)!) best = k;
  return best;
}

/** Weighted tags → granular microgenres, the scene (heaviest macro microgenre) and the city (heaviest place tag). */
function fromTags(weighted: [string, number][]) {
  const tagW = new Map<string, number>();
  const macroW = new Map<string, number>();
  const cityW = new Map<string, number>();
  for (const [raw, w] of weighted) {
    const t = clean(raw);
    const macro = API_TAG_TO_MICROGENRE[t];
    if (macro) macroW.set(macro, (macroW.get(macro) ?? 0) + w);
    const place = TAG_CITY[t];
    if (place) cityW.set(place, (cityW.get(place) ?? 0) + w);
    if (t.length < 2 || t.length > 36 || t.startsWith("#") || SKIP.has(t)) continue;
    tagW.set(t, (tagW.get(t) ?? 0) + w);
  }
  return { microgenres: top([...tagW].map(([t, w]) => granular(t, w))), scene: heaviest(macroW), city: heaviest(cityW) };
}

const sourceWeight = (source: string, count: number) => (source === "lastfm" ? count / 100 : 1);

export function resolveArtist(facts: ArtistFacts): ArtistView {
  const k = normKey(facts.name);
  const manualCity = MANUAL_CITY.get(k) ?? null;
  const macros = MANUAL_MACRO.get(k);
  const grans = MANUAL_GRANULAR.get(k);

  if (macros || grans) {
    const list = grans
      ? grans.map((t, i, a) => granular(t, a.length - i))
      : (macros ?? []).map((id, i, a) => ({ id, pl: MICROGENRE_DEFS[id].pl, en: MICROGENRE_DEFS[id].en, weight: a.length - i }));
    const scene = macros?.[0] ?? null;
    return { microgenres: top(list), scene, city: manualCity ?? (scene ? MACRO_CITY[scene] ?? null : null), approximate: false };
  }

  const own = fromTags(facts.tags.map((t) => [t.tag, sourceWeight(t.source, t.count)]));
  let view = own;
  let approximate = false;
  if (own.microgenres.length === 0 && own.scene === null) {
    // Each similar artist votes once per tag it carries.
    const votes = facts.similar.flatMap((s) => [...new Set(s.tags.map((t) => clean(t.tag)))].map((t): [string, number] => [t, 1]));
    view = fromTags(votes);
    approximate = view.microgenres.length > 0 || view.scene !== null;
  }
  const city = manualCity ?? view.city;
  return { microgenres: view.microgenres, scene: view.scene, city, approximate };
}
