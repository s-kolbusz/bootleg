-- Shared enrichment memory (spec-wzbogacanie W7). Raw facts only: the taxonomy
-- is applied at answer time (E3). No column ever holds who asked: no IP, no
-- session, no request time next to a row.

CREATE TABLE IF NOT EXISTS artists (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  deezer_id INTEGER,
  mb_id TEXT,
  image TEXT,
  fans INTEGER,
  country TEXT,
  status TEXT NOT NULL,            -- ok | ambiguous | not-found
  checked_at INTEGER NOT NULL      -- ms
);

CREATE TABLE IF NOT EXISTS artist_tags (
  artist_key TEXT NOT NULL,
  source TEXT NOT NULL,            -- musicbrainz | wikidata | lastfm
  tag TEXT NOT NULL,
  weight REAL NOT NULL,
  PRIMARY KEY (artist_key, source, tag)
);

CREATE TABLE IF NOT EXISTS artist_similar (
  artist_key TEXT NOT NULL,
  rank INTEGER NOT NULL,
  similar_key TEXT NOT NULL,
  similar_name TEXT NOT NULL,
  PRIMARY KEY (artist_key, rank)
);

CREATE TABLE IF NOT EXISTS tracks (
  artist_key TEXT NOT NULL,
  title_key TEXT NOT NULL,
  title TEXT NOT NULL,
  album TEXT,
  cover TEXT,
  duration_sec INTEGER,
  release_year INTEGER,            -- Deezer release_date, for the listening age
  guests TEXT NOT NULL DEFAULT '[]', -- JSON array of names
  status TEXT NOT NULL,
  checked_at INTEGER NOT NULL,
  PRIMARY KEY (artist_key, title_key)
);

-- cache, not the source of truth: one row per taxonomy version (E3)
CREATE TABLE IF NOT EXISTS artist_view (
  artist_key TEXT NOT NULL,
  taxonomy_version TEXT NOT NULL,
  view TEXT NOT NULL,              -- JSON ArtistView
  PRIMARY KEY (artist_key, taxonomy_version)
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  duration_sec INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL      -- ms; deleted after 30 days (E12)
);

CREATE TABLE IF NOT EXISTS channels (
  channel_id TEXT PRIMARY KEY,
  artist_key TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS queue (
  kind TEXT NOT NULL,              -- artist | track | video | mb (MusicBrainz asked again later)
  key TEXT NOT NULL,
  input TEXT NOT NULL,             -- JSON
  tries INTEGER NOT NULL DEFAULT 0,
  next_try INTEGER NOT NULL,       -- ms
  PRIMARY KEY (kind, key)
);
CREATE INDEX IF NOT EXISTS queue_next ON queue (next_try);

CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,               -- YYYY-MM-DD (UTC, or Pacific for youtube_units), YYYY-MM for lastfm_month
  metric TEXT NOT NULL,
  value INTEGER NOT NULL,
  PRIMARY KEY (day, metric)
);
