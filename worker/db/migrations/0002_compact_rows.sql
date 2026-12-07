-- Fewer rows written per item (plan 2026-12-07, task 7a): D1 bills every changed
-- row and every index entry. An artist becomes one row (tags, similar artists and
-- the genre view as JSON columns); queue and videos lose their separate key index
-- (WITHOUT ROWID); videos are queued 50 to a row.

ALTER TABLE artists ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';       -- [[source, tag, weight], …] by source, tag
ALTER TABLE artists ADD COLUMN similar TEXT NOT NULL DEFAULT '[]';    -- [[key, name], …] by rank
ALTER TABLE artists ADD COLUMN view TEXT;                             -- JSON ArtistView, cache
ALTER TABLE artists ADD COLUMN view_version TEXT;                     -- taxonomy version of view

UPDATE artists SET
  tags = COALESCE((SELECT json_group_array(json_array(source, tag, weight)) FROM (SELECT source, tag, weight FROM artist_tags WHERE artist_key = artists.key ORDER BY source, tag)), '[]'),
  similar = COALESCE((SELECT json_group_array(json_array(similar_key, similar_name)) FROM (SELECT similar_key, similar_name FROM artist_similar WHERE artist_key = artists.key ORDER BY rank)), '[]'),
  view = (SELECT view FROM artist_view WHERE artist_key = artists.key ORDER BY taxonomy_version DESC LIMIT 1),
  view_version = (SELECT taxonomy_version FROM artist_view WHERE artist_key = artists.key ORDER BY taxonomy_version DESC LIMIT 1);

DROP TABLE artist_tags;
DROP TABLE artist_similar;
DROP TABLE artist_view;

CREATE TABLE videos_new (
  id TEXT PRIMARY KEY,
  duration_sec INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL      -- ms; deleted after 30 days (E12)
) WITHOUT ROWID;
INSERT INTO videos_new (id, duration_sec, fetched_at) SELECT id, duration_sec, fetched_at FROM videos;
DROP TABLE videos;
ALTER TABLE videos_new RENAME TO videos;

-- kind: artist | track | videos (input = up to 50 ids) | mb
CREATE TABLE queue_new (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  input TEXT NOT NULL,             -- JSON
  tries INTEGER NOT NULL DEFAULT 0,
  next_try INTEGER NOT NULL,       -- ms
  PRIMARY KEY (kind, key)
) WITHOUT ROWID;
INSERT INTO queue_new (kind, key, input, tries, next_try) SELECT kind, key, input, tries, next_try FROM queue WHERE kind != 'video';
-- queued single videos become rows of up to 50 ids, keyed by their smallest id
INSERT INTO queue_new (kind, key, input, tries, next_try)
  SELECT 'videos', 'm:' || MIN(key), json_group_array(key), 0, MIN(next_try)
  FROM (SELECT key, next_try, (ROW_NUMBER() OVER (ORDER BY key) - 1) / 50 AS g FROM queue WHERE kind = 'video' ORDER BY key)
  GROUP BY g;
DROP TABLE queue;
ALTER TABLE queue_new RENAME TO queue;
-- the queue size counter counts rows, and 50 videos are one row now
UPDATE usage SET value = (SELECT COUNT(*) FROM queue) WHERE day = '-' AND metric = 'queue_size';
