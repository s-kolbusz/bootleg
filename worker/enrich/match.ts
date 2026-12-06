/**
 * Name matching and tag cleaning, ported from pipeline/enrich_metadata.py
 * (norm_key, artist_matches, clean_search_title, clean_mb_tag). One change:
 * a substring or token match needs the shorter name to carry most of the
 * longer one, so "Ski" no longer passes for "Ski Aggu" (plan task 2).
 */

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L");

export function normKey(s: string): string {
  return fold((s ?? "").toLowerCase()).replace(/[^a-z0-9]+/g, "");
}

const tokens = (s: string) => new Set(fold(s.toLowerCase()).match(/[a-z0-9]{2,}/g) ?? []);

export function artistMatches(expected: string, candidate: string): boolean {
  if (!expected || !candidate) return false;
  const a = normKey(expected);
  const b = normKey(candidate);
  if (!a || !b) return false;
  if (a === b) return true;
  // the candidate may be a longer credit ("A & B"), never a shorter name
  if (a.length >= 4 && b.includes(a)) return true;
  const ta = tokens(expected);
  const tb = tokens(candidate);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / ta.size >= 0.6 && shared / Math.min(ta.size, tb.size) >= 0.6;
}

export function cleanTitle(t: string): string {
  let s = (t ?? "").replace(/\s*[([].*?[)\]]/g, "").trim();
  s = s.replace(/\s+(?:feat\.|ft\.)\s+.*$/i, "").trim();
  return s || t;
}

const JUNK = new Set([
  // JUNK_MB_TAGS from pipeline/enrich_metadata.py
  "polish", "polska", "pl", "uk", "usa", "british", "american", "german", "french", "scottish", "scotland",
  "schottland", "english", "englisch", "spanish", "latvian", "rodrigo fomins", "new york", "london",
  "united kingdom", "european", "seen live", "favorites", "favourite", "all", "music", "bookmark",
  "to clean up", "lidarr", "2008 universal fire victim", "pescetarian", "vegan", "eurovision 2024 artists",
  "fuzzy artist - radio show", "side project", "producer", "rapper", "dj", "voice actor", "composer",
  "film composer", "french composer", "relic inn", "millennial",
  // Last.fm noise seen in the source measurement (docs/audit/pomiar-zrodel.md)
  "male vocalists", "female vocalists", "favorite", "deutsch", "germany", "poland", "spotify",
  "under 2000 listeners", "beautiful", "love", "awesome", "cool",
]);

const CANONICAL: Record<string, string> = {
  "hip-hop": "hip hop",
  hiphop: "hip hop",
  "polish hip-hop": "polish hip hop",
  "polish rap": "polish hip hop",
  "trip-hop": "trip hop",
  "singer/songwriter": "singer-songwriter",
  "rock and roll": "rock & roll",
};

export function cleanTag(tag: string, artist: string): string | null {
  let t = (tag ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  t = CANONICAL[t] ?? t;
  if (t.length < 2 || t.length > 38) return null;
  if (t.startsWith("#") || JUNK.has(t) || /^(19|20)?\d0s$|^(19|20)\d{2}s?$/.test(t)) return null;
  if (artist && normKey(t) === normKey(artist)) return null;
  return t;
}
