/**
 * Data in the 0001 schema (before 0002_compact_rows) and the requests asked of it,
 * for the test that answers stay the same across the migration. The expected
 * answers in pre0002.answers.json were recorded with the code before 0002.
 */
export const NOW = Date.parse("2026-12-06T20:00:00Z");
const DAY = 86_400_000;

export const PRE_0002_SQL = `
INSERT INTO artists (key, name, deezer_id, mb_id, image, fans, country, status, checked_at) VALUES
  ('kizo', 'Kizo', 5, 'mb-5', 'img-kizo', 1000, 'PL', 'ok', ${NOW - DAY}),
  ('bedoes', 'Bedoes', 6, NULL, 'img-bedoes', 900, NULL, 'ok', ${NOW - 2 * DAY}),
  ('szpaku', 'Szpaku', 7, NULL, NULL, 50, NULL, 'ok', ${NOW - 3 * DAY}),
  ('malik montana', 'Malik Montana', 8, NULL, 'img-malik', 70, NULL, 'ok', ${NOW - DAY}),
  ('nikt', 'Nikt', NULL, NULL, NULL, NULL, NULL, 'not-found', ${NOW - DAY}),
  ('dawno', 'Dawno', NULL, NULL, NULL, NULL, NULL, 'not-found', ${NOW - 40 * DAY});
INSERT INTO artist_tags (artist_key, source, tag, weight) VALUES
  ('kizo', 'lastfm', 'polish hip hop', 0.8), ('kizo', 'lastfm', 'trap', 0.35), ('kizo', 'musicbrainz', 'hip hop', 1), ('kizo', 'wikidata', 'trap', 1),
  ('bedoes', 'lastfm', 'polish rap', 0.9), ('bedoes', 'lastfm', 'emo rap', 0.2),
  ('szpaku', 'lastfm', 'polish hip hop', 1), ('szpaku', 'musicbrainz', 'hardcore hip hop', 1);
INSERT INTO artist_similar (artist_key, rank, similar_key, similar_name) VALUES
  ('kizo', 0, 'bedoes', 'Bedoes'), ('kizo', 1, 'szpaku', 'Szpaku'), ('kizo', 2, 'unknown one', 'Unknown One'),
  ('malik montana', 0, 'kizo', 'Kizo'), ('malik montana', 1, 'bedoes', 'Bedoes');
INSERT INTO artist_view (artist_key, taxonomy_version, view) VALUES
  ('szpaku', 'v1', '{"microgenres":[{"id":"cached","pl":"c","en":"c","weight":1}],"scene":null,"city":null,"approximate":false}');
INSERT INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES
  ('kizo', 'hot', 'Hot', 'Album', 'cover', 180, 2020, '["Bedoes"]', 'ok', ${NOW - DAY}),
  ('kizo', 'cold', 'Cold', NULL, NULL, NULL, NULL, '[]', 'not-found', ${NOW - DAY});
INSERT INTO videos (id, duration_sec, fetched_at) VALUES
  ('vfresh00001', 200, ${NOW - DAY}), ('vzero000001', 0, ${NOW - DAY}), ('vold0000001', 300, ${NOW - 31 * DAY});
INSERT INTO channels (channel_id, artist_key) VALUES ('UCkizo', 'kizo');
INSERT INTO queue (kind, key, input, tries, next_try) VALUES
  ('artist', 'queued one', '{"name":"Queued One","channelIds":[],"sampleTitles":[]}', 0, ${NOW}),
  ('track', 'kizo|queued', '{"artistKey":"kizo","artistName":"Kizo","title":"Queued"}', 0, ${NOW}),
  ('video', 'vqueued0001', '{}', 0, ${NOW}),
  ('video', 'vqueued0002', '{}', 0, ${NOW});
INSERT INTO usage (day, metric, value) VALUES ('-', 'queue_size', 4);
`;

export const REQUESTS = {
  artists: { items: ["kizo", "bedoes", "szpaku", "malik montana", "nikt"].map((key) => ({ key, name: key, channelIds: [], sampleTitles: [] })) },
  tracks: { items: [{ artistKey: "kizo", artistName: "Kizo", title: "Hot" }, { artistKey: "kizo", artistName: "Kizo", title: "Cold" }] },
  videos: { ids: ["vfresh00001", "vzero000001"] },
};
export const OPTS = { now: NOW, admin: false, version: "v1" };
