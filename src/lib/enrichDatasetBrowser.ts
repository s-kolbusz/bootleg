import type { ArtistRecord, MicrogenreRecord, WrappedDataset } from "../types/wrapped";

interface ItunesResult {
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
}

const GENRE_PL_MAP: Record<string, string> = {
  "hip-hop/rap": "Hip-hop i rap",
  "hip hop/rap": "Hip-hop i rap",
  "dance": "Elektronika i dance",
  "electronic": "Elektronika",
  "pop": "Pop",
  "alternative": "Alternatywa",
  "rock": "Rock",
  "r&b/soul": "R&B i soul",
  "house": "House",
  "techno": "Techno",
  "trance": "Trance",
  "latino": "Muzyka latynoska",
  "latin": "Muzyka latynoska",
};

function genrePl(en: string): string {
  return GENRE_PL_MAP[en.toLowerCase()] || en;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 2600): Promise<T | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function toSafeDataUrl(url: string, timeoutMs = 2600): Promise<string | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal, mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryItunes(term: string, entity: "song" | "musicArtist" = "song"): Promise<ItunesResult | null> {
  const q = encodeURIComponent(term);
  const url = `https://itunes.apple.com/search?term=${q}&entity=${entity}&limit=1&country=PL`;
  const data = await fetchJsonWithTimeout<{ results?: ItunesResult[] }>(url);
  return data?.results?.[0] || null;
}

async function runPool<T>(
  items: T[],
  worker: (item: T, idx: number) => Promise<void>,
  concurrency = 4,
  signal?: AbortSignal
) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

export async function enrichDatasetInBrowser(
  dataset: WrappedDataset,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal
): Promise<WrappedDataset> {
  const clone: WrappedDataset = JSON.parse(JSON.stringify(dataset));
  const topTracks = clone.top_tracks.slice(0, 10);
  const topArtists = clone.top_artists.slice(0, 15);
  const totalTasks = topTracks.length + topArtists.length;
  if (totalTasks === 0) return clone;

  let doneCount = 0;
  const bump = () => {
    doneCount += 1;
    onProgress?.(doneCount, totalTasks);
  };

  const artistImageMap = new Map<string, string>();
  const trackCoverMap = new Map<string, string>();
  const trackYearList: { year: number; plays: number; trackIdx: number }[] = [];
  // iTunes genre per artist, used only where our offline scene list knows nothing
  const artistGenreMap = new Map<string, string>();

  await runPool(topTracks, async (tr, idx) => {
    if (!tr.cover || !tr.year) {
      const hit = await queryItunes(`${tr.artist} ${tr.title}`, "song");
      if (hit) {
        if (hit.releaseDate && /^\d{4}/.test(hit.releaseDate)) {
          const y = Number(hit.releaseDate.slice(0, 4));
          if (y >= 1950 && y <= clone.meta.year) {
            tr.year = y;
            trackYearList.push({ year: y, plays: tr.plays, trackIdx: idx });
          }
        }
        if (hit.primaryGenreName) {
          tr.primary_genre_en = hit.primaryGenreName;
          tr.primary_genre_pl = genrePl(hit.primaryGenreName);
          if (!artistGenreMap.has(tr.artist)) artistGenreMap.set(tr.artist, hit.primaryGenreName);
        }
        if (hit.artworkUrl100 && !tr.cover) {
          const hiRes = hit.artworkUrl100.replace(/100x100bb/, "400x400bb");
          const dataUrl = await toSafeDataUrl(hiRes);
          if (dataUrl) {
            tr.cover = dataUrl;
            trackCoverMap.set(`${tr.artist}|||${tr.title}`, dataUrl);
            if (!artistImageMap.has(tr.artist)) {
              artistImageMap.set(tr.artist, dataUrl);
            }
          }
        }
      }
    }
    bump();
  }, 4, signal);

  await runPool(topArtists, async (art) => {
    if (art.image) artistImageMap.set(art.name, art.image);
    const existing = art.image || artistImageMap.get(art.name) || null;
    if (existing) art.image = existing;
    const needsGenre = !art.primary_genre_en && !artistGenreMap.has(art.name);
    if (existing && !needsGenre) {
      bump();
      return;
    }
    const qTitle = art.top_track_title ? `${art.name} ${art.top_track_title}` : art.name;
    const hit = await queryItunes(qTitle, "song");
    if (hit?.primaryGenreName && !artistGenreMap.has(art.name)) artistGenreMap.set(art.name, hit.primaryGenreName);
    if (!existing && hit?.artworkUrl100) {
      const hiRes = hit.artworkUrl100.replace(/100x100bb/, "400x400bb");
      const dataUrl = await toSafeDataUrl(hiRes);
      if (dataUrl) {
        art.image = dataUrl;
        artistImageMap.set(art.name, dataUrl);
      }
    }
    bump();
  }, 4, signal);

  // Genre fallback: artists our scene dictionary does not know get the iTunes genre.
  const fillGenre = (a: ArtistRecord | null | undefined) => {
    if (!a || a.primary_genre_en) return;
    const g = artistGenreMap.get(a.name);
    if (!g) return;
    a.primary_genre_en = g;
    a.primary_genre_pl = genrePl(g);
    if (a.microgenres.length === 0) a.microgenres = [g];
  };
  for (const a of clone.top_artists) fillGenre(a);
  for (const a of clone.breakthrough_artists) fillGenre(a);
  for (const a of clone.veteran_artists) fillGenre(a);
  for (const a of clone.obsessions.most_consistent) fillGenre(a);
  for (const era of clone.eras) {
    fillGenre(era.top_artist);
    fillGenre(era.breakout_artist);
  }
  for (const slot of [clone.chronobiology.morning, clone.chronobiology.afternoon, clone.chronobiology.late_night]) {
    fillGenre(slot.top_artist);
  }
  for (const t of clone.top_tracks) {
    if (!t.primary_genre_en && artistGenreMap.has(t.artist)) {
      t.primary_genre_en = artistGenreMap.get(t.artist)!;
      t.primary_genre_pl = genrePl(t.primary_genre_en);
    }
  }
  addGenreBuckets(clone, artistGenreMap);

  // Propagate fetched artwork across derived cards so all posters look rich
  for (const a of clone.top_artists) {
    if (!a.image && artistImageMap.has(a.name)) a.image = artistImageMap.get(a.name) || null;
  }
  for (const q of clone.quiz_top_artist) {
    if (!q.image && artistImageMap.has(q.name)) q.image = artistImageMap.get(q.name) || null;
  }
  for (const m of clone.obsessions.artist_marathons) {
    if (!m.image && artistImageMap.has(m.artist)) m.image = artistImageMap.get(m.artist) || null;
  }
  for (const b of clone.breakthrough_artists) {
    if (!b.image && artistImageMap.has(b.name)) b.image = artistImageMap.get(b.name) || null;
  }
  for (const v of clone.veteran_artists) {
    if (!v.image && artistImageMap.has(v.name)) v.image = artistImageMap.get(v.name) || null;
  }
  for (const c of clone.sound_cities) {
    for (const a of c.top_artists) {
      if (!a.image && artistImageMap.has(a.name)) a.image = artistImageMap.get(a.name) || null;
    }
  }
  for (const era of clone.eras) {
    if (era.top_artist && !era.top_artist.image) {
      era.top_artist.image = artistImageMap.get(era.top_artist.name) || null;
    }
    if (era.breakout_artist && !era.breakout_artist.image) {
      era.breakout_artist.image = artistImageMap.get(era.breakout_artist.name) || null;
    }
    if (era.top_track && !era.top_track.cover) {
      era.top_track.cover =
        trackCoverMap.get(`${era.top_track.artist}|||${era.top_track.title}`) ||
        artistImageMap.get(era.top_track.artist) ||
        null;
    }
  }

  // Update Listening Age from real release years when >= 3 dated top tracks exist
  if (trackYearList.length >= 3) {
    const weightedSum = trackYearList.reduce((s, x) => s + x.year * x.plays, 0);
    const totalW = trackYearList.reduce((s, x) => s + x.plays, 0) || 1;
    const meanYear = weightedSum / totalW;
    const baseYear = clone.meta.year;
    const age = Math.max(18, Math.min(68, Math.round(20 + Math.max(0, (baseYear - meanYear) * 1.5))));
    const freshDrops = trackYearList.filter((x) => x.year >= baseYear - 1).reduce((s, x) => s + x.plays, 0);
    const freshPct = Math.round((100 * freshDrops) / totalW);

    clone.competitive.listening_age = age;
    clone.competitive.mean_release_year = Math.round(meanYear);
    clone.competitive.listening_age_basis_pl = `Śr. rok wydania Twoich hitów: ${Math.round(meanYear)} · ${freshPct}% premier ${baseYear - 1}-${String(baseYear).slice(-2)}`;
    clone.competitive.listening_age_basis_en = `Avg release year: ${Math.round(meanYear)} · ${freshPct}% ${baseYear - 1}-${String(baseYear).slice(-2)} drops`;
    clone.overview.fresh_2025_2026_pct = freshPct;
    clone.overview.dated_tracks_count = trackYearList.length;
    const byYear = [...trackYearList].sort((a, b) => a.year - b.year);
    let acc = 0;
    for (const x of byYear) {
      acc += x.plays;
      if (acc >= totalW / 2) {
        clone.overview.median_release_year = x.year;
        break;
      }
    }

    const throwbacks = clone.top_tracks.filter((t) => t.year && t.year <= baseYear - 14);
    if (throwbacks.length > 0 && !clone.competitive.oldest_throwback) {
      clone.competitive.oldest_throwback = throwbacks[0];
    }
  }

  return clone;
}

/**
 * Add one microgenre bucket per iTunes genre, built from top artists the scene
 * dictionary could not place. Plays are the artists' plays this year.
 */
function addGenreBuckets(ds: WrappedDataset, artistGenre: Map<string, string>) {
  const buckets = new Map<string, { plays: number; artists: ArtistRecord[] }>();
  for (const a of ds.top_artists) {
    const g = artistGenre.get(a.name);
    if (!g || a.microgenres[0] !== g) continue; // only artists that got their genre from iTunes
    const b = buckets.get(g) || { plays: 0, artists: [] };
    b.plays += a.plays;
    b.artists.push(a);
    buckets.set(g, b);
  }
  if (buckets.size === 0) return;
  const valid = Math.max(1, ds.overview.valid_plays);
  const added: MicrogenreRecord[] = [...buckets.entries()].map(([g, b]) => ({
    id: `genre-${g.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    label_pl: genrePl(g),
    label_en: g,
    desc_pl: b.artists.slice(0, 3).map((a) => a.name).join(", "),
    desc_en: b.artists.slice(0, 3).map((a) => a.name).join(", "),
    family: "itunes-genre",
    plays: b.plays,
    artist_count: b.artists.length,
    share_pct: Math.round((1000 * b.plays) / valid) / 10,
    tracks: 0,
    top_artists: b.artists.slice(0, 4).map((a) => ({ name: a.name, image: a.image })),
  }));
  ds.microgenres = [...ds.microgenres, ...added].sort((a, b) => b.plays - a.plays);
  ds.headline_scenes = ds.microgenres.slice(0, 5).map((m) => ({
    id: m.id,
    label_pl: m.label_pl,
    label_en: m.label_en,
    plays: m.plays,
    share_pct: m.share_pct,
  }));
  ds.overview.total_microgenres = ds.microgenres.length;
  ds.overview.multi_artist_scenes_count = ds.microgenres.filter((m) => (m.artist_count || 0) > 1).length;
  const tagged = ds.microgenres.reduce((s, m) => s + m.plays, 0);
  ds.overview.tagged_plays_pct = Math.min(100, Math.round((1000 * tagged) / valid) / 10);
}
