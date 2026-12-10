/**
 * extract(): Takeout input → ExtractResult (spec S1-S12), and retime(): the
 * same result recomputed when video lengths arrive. Runs on the device; the
 * only network use is the injected oEmbed fetcher.
 */
import { TakeoutError } from "../takeout/errors";
import type { IngestTakeoutResult } from "../takeout/ingest";
import { artistKey, artistWords, attribute, topicArtistKeys, topicArtistKeysOf, type Attribution } from "./artist";
import { buildEntries, searchTimes, type Entry } from "./entries";
import { intentScore } from "./intent";
import { classifyMusic, type Rule } from "./music";
import { buildQueues } from "./queue";
import { buildGroups, splitGroups, type RecordingGroup } from "./recording";
import { buildSaved, fillFromOEmbed, libraryIndex, type OEmbedFetch, type SavedItem } from "./saved";
import { matchSearches } from "./searches";
import { localParts } from "./time";
import { computeTiming, countLoopControl, minutesReport, type KnownDurations, type TimingRow } from "./timing";
import type { Artist, EventColumns, ExtractReport, ExtractResult, Recording } from "./types";
import { pickSummaryYear } from "./year";

export interface ExtractOptions {
  deviceZone: string;
  /** Channel IDs of known artists from the shared index (D31); empty offline. */
  knownArtistChannels?: Set<string>;
  /** oEmbed for saved but never played videos; omitted = no network. */
  oembed?: OEmbedFetch;
  knownDurations?: KnownDurations;
  summaryYear?: number;
  /** One-off seeding run over the whole history (D30). */
  seedAll?: boolean;
  onProgress?: (stage: string, fraction: number) => void;
  signal?: AbortSignal;
}

/** Fewer plays in the summary year and the app shows its message instead of cards. */
export const TOO_LITTLE_PLAYS = 50;
const TOPIC_RE = /\s-\sTopic$/;

// ---------------------------------------------------------------------------
// the part recomputed by retime()

/** What stays fixed once extracted; retime() derives everything else from it. */
interface Core {
  deviceZone: string;
  ev: Pick<EventColumns, "t" | "videoId" | "source" | "rule" | "channel" | "artist" | "deleted">;
  /** Recording key (before splitting) per event, null = no recording. */
  eventBase: (string | null)[];
  groups: RecordingGroup[];
  otherT: number[];
  channels: { id: string; name: string }[];
  artists: Artist[];
  saved: SavedItem[];
  searches: { artist: number; t: number }[];
  /** Album per video ID from the library. */
  library: Map<string, string>;
}

interface Timed {
  recordings: Recording[];
  recordingOf: number[];
  rows: TimingRow[];
}

function knownSec(known: KnownDurations): Map<string, number> {
  const m = new Map<string, number>();
  for (const [k, v] of known) m.set(k, v.sec);
  return m;
}

/** Recordings (split by known lengths) and timing. */
function timePart(core: Core, known: KnownDurations): Timed {
  const drafts = splitGroups(core.groups, knownSec(known));
  const index = new Map<string, number>();
  drafts.forEach((d, i) => d.videoIds.forEach((v) => index.set(`${d.baseKey}|${v}`, i)));
  const artistIndex = new Map(core.artists.map((a, i) => [a.key, i]));
  const recordingOf = core.eventBase.map((b, i) => (b === null ? -1 : index.get(`${b}|${core.ev.videoId[i]}`) ?? -1));

  // all entries in time order (music first on equal times), so extract and retime see the same sequence
  const n = core.ev.t.length;
  const t: number[] = [];
  const isMusic: boolean[] = [];
  const recording: number[] = [];
  const videoId: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < core.otherT.length) {
    if (j >= core.otherT.length || (i < n && core.ev.t[i] <= core.otherT[j])) {
      t.push(core.ev.t[i]);
      isMusic.push(true);
      recording.push(recordingOf[i]);
      videoId.push(core.ev.videoId[i]);
      i++;
    } else {
      t.push(core.otherT[j]);
      isMusic.push(false);
      recording.push(-1);
      videoId.push("");
      j++;
    }
  }
  const rows = computeTiming({ t, isMusic, recording, videoId }, known);

  const firstRow = new Map<number, TimingRow>();
  recordingOf.forEach((r, k) => {
    if (r >= 0 && !firstRow.has(r)) firstRow.set(r, rows[k]);
  });
  const recordings: Recording[] = drafts.map((d, r) => {
    const row = firstRow.get(r);
    const albumVid = d.videoIds.find((v) => core.library.has(v));
    const estimated = !row || row.durationSource === "listener-median";
    return {
      key: d.key,
      songKey: d.songKey,
      title: d.title,
      artist: artistIndex.get(d.artistKey) ?? -1,
      guests: d.guests,
      version: d.version,
      videoIds: d.videoIds,
      clipVideoIds: d.videoIds.filter((_, k) => d.isVideoClip[k]),
      ...(albumVid !== undefined ? { album: core.library.get(albumVid) } : {}),
      inLibrary: albumVid !== undefined,
      durationSec: estimated ? null : row.durationSec,
      durationSource: estimated ? null : row.durationSource,
      intent: 0,
    };
  });
  return { recordings, recordingOf, rows };
}

/** Year, intent, queues and report from the timed result. */
function finishPart(
  core: Core,
  timed: Timed,
  fixed: Omit<ExtractResult, "summaryYear" | "monthsWithData" | "report" | "artists" | "recordings" | "songs" | "events" | "enrichQueue" | "enrichQueueBackground" | "saved" | "searches" | "channels" | "otherT"> & {
    report: Pick<ExtractReport, "skipped" | "mergedExports">;
  },
  opts: { summaryYear?: number; seedAll?: boolean }
): ExtractResult {
  const { ev } = core;
  const { rows, recordings, recordingOf } = timed;
  const local = ev.t.map((t) => localParts(t, core.deviceZone));
  const n = ev.t.length;

  const events: EventColumns = {
    ...ev,
    recording: recordingOf,
    kind: rows.map((r) => r.kind),
    gapSec: rows.map((r) => r.gapSec),
    listenedSec: rows.map((r) => r.listenedSec),
    loopCount: rows.map((r) => r.loopCount),
    loopExtraSec: rows.map((r) => r.loopExtraSec),
    session: rows.map((r) => r.session),
    durationSource: rows.map((r) => r.durationSource),
    estimated: rows.map((r) => r.estimated),
  };
  const isPlay = (k: number) => events.kind[k] === "play" || events.kind[k] === "loop";

  // months with data and the summary year
  const months = new Map<number, Set<number>>();
  const playsByYear: Record<number, number> = {};
  for (let k = 0; k < n; k++) {
    const { year, month } = local[k];
    if (!months.has(year)) months.set(year, new Set());
    months.get(year)!.add(month);
    if (isPlay(k)) playsByYear[year] = (playsByYear[year] ?? 0) + 1;
  }
  const monthsWithData: Record<number, number> = {};
  for (const [y, m] of months) monthsWithData[y] = m.size;
  const latestYear = n ? local[n - 1].year : new Date().getUTCFullYear();
  const summaryYear = opts.summaryYear ?? pickSummaryYear(monthsWithData, playsByYear, latestYear);
  const inYear = local.map((l) => l.year === summaryYear);

  // intent: days with a (non-skip) entry, confirmed searches, saved or library
  const artistDays = new Map<number, Set<string>>();
  const recDays = new Map<number, Set<string>>();
  for (let k = 0; k < n; k++) {
    if (events.kind[k] === "skip") continue;
    const day = local[k].dateKey;
    const a = ev.artist[k];
    const r = recordingOf[k];
    if (a >= 0) (artistDays.get(a) ?? artistDays.set(a, new Set()).get(a)!).add(day);
    if (r >= 0) (recDays.get(r) ?? recDays.set(r, new Set()).get(r)!).add(day);
  }
  const searched = new Set(core.searches.map((s) => s.artist));
  const savedVideos = new Set(core.saved.map((s) => s.videoId));
  const artistKept = new Set<number>(core.saved.filter((s) => s.artist >= 0).map((s) => s.artist));
  for (const r of recordings) if (r.inLibrary && r.artist >= 0) artistKept.add(r.artist);
  for (const [r, rec] of recordings.entries()) {
    const kept = rec.inLibrary || rec.videoIds.some((v) => savedVideos.has(v));
    // a recording counts as searched when its artist was (searches are kept per artist)
    recordings[r] = { ...rec, intent: intentScore(recDays.get(r)?.size ?? 0, rec.artist >= 0 && searched.has(rec.artist), kept) };
  }
  const artists = core.artists.map((a, i) => ({ ...a, intent: intentScore(artistDays.get(i)?.size ?? 0, searched.has(i), artistKept.has(i)) }));

  // songs: recordings grouped by song key
  const songIndex = new Map<string, number[]>();
  recordings.forEach((r, i) => (songIndex.get(r.songKey) ?? songIndex.set(r.songKey, []).get(r.songKey)!).push(i));
  const songs = [...songIndex].map(([key, recs]) => ({ key, recordings: recs }));

  // queues
  const plays: { artist: number; year: number; videoId: string }[] = [];
  for (let k = 0; k < n; k++) if (isPlay(k) && ev.artist[k] >= 0) plays.push({ artist: ev.artist[k], year: local[k].year, videoId: ev.videoId[k] });
  const savedThisYear = new Set<number>();
  for (const s of core.saved) if (s.artist >= 0 && localParts(s.addedAt, core.deviceZone).year === summaryYear) savedThisYear.add(s.artist);
  const queues = buildQueues(artists, recordings, plays, summaryYear, savedThisYear, { seedAll: opts.seedAll });

  // report
  const musicByRule: Record<Rule, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const byChannel = new Map<number, number>();
  for (let k = 0; k < n; k++) {
    musicByRule[ev.rule[k]] += 1;
    if (ev.channel[k] >= 0) byChannel.set(ev.channel[k], (byChannel.get(ev.channel[k]) ?? 0) + 1);
  }
  const topicChannel = core.channels.map((c) => TOPIC_RE.test(c.name));
  const recWithTopic = new Set<number>();
  for (let k = 0; k < n; k++) if (recordingOf[k] >= 0 && ev.channel[k] >= 0 && topicChannel[ev.channel[k]]) recWithTopic.add(recordingOf[k]);
  const yearRows = rows.filter((_, k) => inYear[k]);
  const counts = { plays: 0, skips: 0, loops: 0, loopControl: countLoopControl(yearRows), longForms: 0, sessions: 0, deleted: 0, noArtist: 0, background: 0 };
  const sessions = new Set<number>();
  let videoAudioJoined = 0;
  for (let k = 0; k < n; k++) {
    if (!inYear[k]) continue;
    const kind = events.kind[k];
    if (kind === "play" || kind === "loop") counts.plays += 1;
    if (kind === "skip") counts.skips += 1;
    if (kind === "loop") counts.loops += 1;
    if (kind === "long") counts.longForms += 1;
    if (ev.deleted[k]) counts.deleted += 1;
    else if (ev.artist[k] < 0) counts.noArtist += 1;
    if (rows[k].background) counts.background += 1;
    sessions.add(rows[k].session);
    if (isPlay(k) && recordingOf[k] >= 0 && recWithTopic.has(recordingOf[k]) && ev.channel[k] >= 0 && !topicChannel[ev.channel[k]]) videoAudioJoined += 1;
  }
  counts.sessions = sessions.size;
  const minutes = minutesReport(rows, inYear);
  const round = (x: number) => Math.round(x);

  const report: ExtractReport = {
    skipped: fixed.report.skipped,
    musicByRule,
    musicByChannel: [...byChannel].map(([channel, entries]) => ({ channel, entries })).sort((a, b) => b.entries - a.entries || a.channel - b.channel),
    mergedExports: fixed.report.mergedExports,
    minutes: { main: round(minutes.main), capped5: round(minutes.capped5), capped10: round(minutes.capped10), longForm: round(minutes.longForm), loopKnown: round(minutes.loopKnown) },
    counts,
    videoAudioJoined,
    tooLittleMusic: (playsByYear[summaryYear] ?? 0) < TOO_LITTLE_PLAYS,
  };

  return {
    schemaVersion: 1,
    createdAt: fixed.createdAt,
    summaryYear,
    historyStart: fixed.historyStart,
    monthsWithData,
    sources: fixed.sources,
    timezone: fixed.timezone,
    report,
    channels: core.channels,
    artists,
    recordings,
    songs,
    events,
    otherT: core.otherT,
    saved: core.saved,
    searches: core.searches,
    enrichQueue: queues.enrichQueue,
    enrichQueueBackground: queues.enrichQueueBackground,
    exclusions: fixed.exclusions,
  };
}

// ---------------------------------------------------------------------------
// extract

function channelIsArtist(e: Entry, a: Attribution): boolean {
  return a.artistKey !== null && !TOPIC_RE.test(e.channelName) && artistKey(e.channelName) === a.artistKey;
}

export async function extract(ingested: IngestTakeoutResult, opts: ExtractOptions): Promise<ExtractResult> {
  const { deviceZone, signal } = opts;
  const progress = opts.onProgress ?? (() => {});
  const check = () => {
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");
  };
  const known = opts.knownDurations ?? new Map();
  const knownArtistChannels = opts.knownArtistChannels ?? new Set<string>();

  // ---- music
  progress("music", 0);
  const built = buildEntries(ingested.watch, deviceZone);
  const topicKeys = topicArtistKeys(built.entries);
  // rules are always stored in full; the regular-YouTube switch is a filter later (adapter)
  const rules = classifyMusic(built.entries, { includeRegularYt: true, knownArtistChannels, topicArtistKeys: topicKeys });
  const music: Entry[] = [];
  const musicRule: Rule[] = [];
  const otherT: number[] = [];
  built.entries.forEach((e, i) => {
    const r = rules[i];
    if (r) {
      music.push(e);
      musicRule.push(r);
    } else otherT.push(e.t);
  });
  progress("music", 1);
  check();

  // ---- artists, channels, recordings
  progress("artists", 0);
  const ctx = { topicKeys, knownArtistChannels };
  const artists: Artist[] = [];
  const artistIndex = new Map<string, number>();
  const ensureArtist = (name: string, key: string, t: number): number => {
    let i = artistIndex.get(key);
    if (i === undefined) {
      i = artists.length;
      artists.push({ key, name, channelIds: [], collective: false, firstSeen: t, intent: 0 });
      artistIndex.set(key, i);
    } else if (t < artists[i].firstSeen) artists[i].firstSeen = t;
    return i;
  };
  const channels: { id: string; name: string }[] = [];
  const channelIndex = new Map<string, number>();
  const ev: Core["ev"] = { t: [], videoId: [], source: [], rule: [], channel: [], artist: [], deleted: [] };
  const items: { videoId: string; artistKey: string; title: string; channelIsArtist: boolean; guests: string[] }[] = [];
  const itemEvent: number[] = [];
  music.forEach((e, k) => {
    const a = attribute(e, ctx);
    let ci = -1;
    if (e.channelName || e.channelId) {
      const ck = e.channelId ?? `name:${e.channelName}`;
      ci = channelIndex.get(ck) ?? -1;
      if (ci < 0) {
        ci = channels.length;
        channels.push({ id: e.channelId ?? "", name: e.channelName });
        channelIndex.set(ck, ci);
      }
    }
    let ai = -1;
    if (a.artist && a.artistKey) {
      ai = ensureArtist(a.artist, a.artistKey, e.t);
      if (e.channelId && (a.via === "topic" || a.via === "channel" || a.via === "channel-name" || channelIsArtist(e, a)) && !artists[ai].channelIds.includes(e.channelId)) {
        artists[ai].channelIds.push(e.channelId);
      }
      items.push({ videoId: e.videoId, artistKey: a.artistKey, title: a.titleForRecording, channelIsArtist: channelIsArtist(e, a), guests: a.guests });
      itemEvent.push(k);
    }
    ev.t.push(e.t);
    ev.videoId.push(e.videoId);
    ev.source.push(e.source);
    ev.rule.push(musicRule[k]);
    ev.channel.push(ci);
    ev.artist.push(ai);
    ev.deleted.push(e.deleted);
  });
  const { groups, itemBase } = buildGroups(items);
  const eventBase: (string | null)[] = music.map(() => null);
  itemEvent.forEach((k, i) => (eventBase[k] = itemBase[i]));
  const lib = libraryIndex(ingested.library);
  const library = new Map<string, string>();
  for (const [v, row] of lib) library.set(v, row.album);
  progress("artists", 1);
  check();

  const core: Core = { deviceZone, ev, eventBase, groups, otherT, channels, artists, saved: [], searches: [], library };

  // ---- timing
  progress("timing", 0);
  const timed = timePart(core, known);
  progress("timing", 1);
  check();

  // ---- saved
  progress("saved", 0);
  const played = new Set(built.entries.map((e) => e.videoId));
  const saved = buildSaved(ingested.playlists, played);
  if (opts.oembed) {
    await fillFromOEmbed(saved, opts.oembed, { concurrency: 4, signal, onProgress: (d, total) => progress("saved", total ? d / total : 1) });
  }
  const lastArtistOfVideo = new Map<string, number>();
  ev.videoId.forEach((v, k) => {
    if (ev.artist[k] >= 0) lastArtistOfVideo.set(v, ev.artist[k]);
  });
  for (const s of saved) {
    const fromHistory = lastArtistOfVideo.get(s.videoId);
    if (fromHistory !== undefined) s.artist = fromHistory;
    else if (s.title) {
      const a = attribute({ t: s.addedAt, videoId: s.videoId, source: "yt", title: s.title, channelName: s.channel ?? "", channelId: null, deleted: false }, ctx);
      if (a.artist && a.artistKey) s.artist = ensureArtist(a.artist, a.artistKey, s.addedAt);
    }
  }
  core.saved = saved;
  progress("saved", 1);
  check();

  // ---- searches: confirmed by a play (play, loop or long form; not a skip) of the artist within 10 minutes
  progress("searches", 0);
  const recWords = groups.map((g) => ({ index: 0, artist: artistIndex.get(g.artistKey) ?? -1, words: artistWords(g.title) }));
  core.searches = matchSearches(
    searchTimes(ingested.searches, deviceZone),
    artists.map((a, i) => ({ index: i, words: artistWords(a.name) })),
    recWords,
    ev.t
      .map((t, k) => ({ t, artist: ev.artist[k], kind: timed.rows[k].kind }))
      .filter((p) => p.artist >= 0 && p.kind !== "skip")
  );
  progress("searches", 1);
  check();

  const sources: ExtractResult["sources"] = built.sources.map((s) => ({ ...s }));
  if (ingested.searches.length) {
    const st = searchTimes(ingested.searches, deviceZone).map((s) => s.t);
    sources.push({
      name: "search history",
      kind: ingested.searches[0].timeIsUtc ? "json" : "html",
      role: "search",
      entries: ingested.searches.length,
      from: st.length ? new Date(Math.min(...st)).toISOString() : "",
      to: st.length ? new Date(Math.max(...st)).toISOString() : "",
    });
  }
  if (ingested.library) sources.push({ name: ingested.library.name, kind: "csv", role: "library", entries: ingested.library.rows.length - 1, from: "", to: "" });
  for (const p of ingested.playlists) {
    const times = p.rows.slice(1).map((r) => Date.parse(r[1] ?? "")).filter((x) => !Number.isNaN(x));
    sources.push({
      name: p.name,
      kind: "csv",
      role: "playlist",
      entries: p.rows.length - 1,
      from: times.length ? new Date(Math.min(...times)).toISOString() : "",
      to: times.length ? new Date(Math.max(...times)).toISOString() : "",
    });
  }

  return finishPart(
    core,
    timed,
    {
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      historyStart: new Date(built.historyStart).toISOString(),
      sources,
      timezone: built.timezone,
      report: { skipped: built.skipped, mergedExports: built.merged },
      exclusions: { channels: [] },
    },
    { summaryYear: opts.summaryYear, seedAll: opts.seedAll }
  );
}

// ---------------------------------------------------------------------------
// retime

/**
 * Recompute timing, recording splits, songs, intent, queues and the report
 * with newly known lengths. Entries, artists, channels, saved items, searches
 * and exclusions stay as they are; the summary year is kept unless `opts`
 * names another one.
 */
export function retime(result: ExtractResult, durations: KnownDurations, opts: { summaryYear?: number } = {}): ExtractResult {
  const ev = result.events;
  // "key#n" is a split only when its plain key is a recording of the same
  // artist, title and version; a version like "remix#2" stays its own key.
  const keyIndex = new Map(result.recordings.map((r, i) => [r.key, i]));
  const baseKeys = result.recordings.map((r) => {
    const m = r.key.match(/^(.*)#\d+$/);
    const o = m ? result.recordings[keyIndex.get(m[1]) ?? -1] : undefined;
    return m && o && o.artist === r.artist && o.title === r.title && o.version === r.version ? m[1] : r.key;
  });
  const eventBase = ev.recording.map((r) => (r < 0 ? null : baseKeys[r]));

  // rebuild the pre-split groups from the recordings
  const groups = new Map<string, RecordingGroup>();
  result.recordings.forEach((r, i) => {
    const b = baseKeys[i];
    let g = groups.get(b);
    if (!g) {
      g = { base: b, artistKey: result.artists[r.artist]?.key ?? "", title: r.title, version: r.version, videos: [], plays: new Map(), clips: new Set(), guests: [] };
      groups.set(b, g);
    }
    for (const c of r.clipVideoIds) g.clips.add(c);
    for (const x of r.guests) if (!g.guests.includes(x)) g.guests.push(x);
  });
  ev.recording.forEach((r, k) => {
    const b = eventBase[k];
    if (b === null || r < 0) return;
    const g = groups.get(b)!;
    const v = ev.videoId[k];
    if (!g.plays.has(v)) g.videos.push(v);
    g.plays.set(v, (g.plays.get(v) ?? 0) + 1);
  });

  const library = new Map<string, string>();
  for (const r of result.recordings) if (r.inLibrary) for (const v of r.videoIds) library.set(v, r.album ?? "");

  const core: Core = {
    deviceZone: result.timezone.deviceZone,
    ev: { t: ev.t, videoId: ev.videoId, source: ev.source, rule: ev.rule, channel: ev.channel, artist: ev.artist, deleted: ev.deleted },
    eventBase,
    groups: [...groups.values()],
    otherT: result.otherT,
    channels: result.channels,
    artists: result.artists,
    saved: result.saved,
    searches: result.searches,
    library,
  };
  const seedAll = false;
  return finishPart(core, timePart(core, durations), { ...result, report: result.report }, { summaryYear: opts.summaryYear ?? result.summaryYear, seedAll });
}

/**
 * The same result summarised for another year: report, queues and intent are
 * recomputed for it; entries, recordings, lengths and exclusions stay.
 */
export function withSummaryYear(result: ExtractResult, year: number): ExtractResult {
  return retime(result, knownDurationsOf(result), { summaryYear: year });
}

/** Known (YouTube/Deezer) lengths already in a result, for a retime that must not lose them. */
export function knownDurationsOf(result: ExtractResult): KnownDurations {
  const m: KnownDurations = new Map();
  for (const r of result.recordings) {
    if ((r.durationSource === "youtube" || r.durationSource === "deezer") && r.durationSec !== null) {
      for (const v of r.videoIds) m.set(v, { sec: r.durationSec, source: r.durationSource });
    }
  }
  return m;
}

const CHECKPOINT_MS = 60_000;

/**
 * Saved but never played videos: title and channel from oEmbed, then the
 * artist (S10). Runs after the cards are shown; `onCheckpoint` gets the
 * partial result at most once a minute (each save rewrites the whole result,
 * ~18 MB) so the work survives an interruption, and
 * items that already have a title are skipped (resume).
 */
export async function completeSaved(
  result: ExtractResult,
  fetcher: OEmbedFetch,
  opts: { signal?: AbortSignal; onCheckpoint?: (partial: ExtractResult) => void | Promise<void> } = {}
): Promise<ExtractResult> {
  const saved = result.saved.map((s) => ({ ...s }));
  const skip = new Set(saved.filter((s) => s.title).map((s) => s.videoId));
  const artists = result.artists.map((a) => ({ ...a }));
  const index = new Map(artists.map((a, i) => [a.key, i]));
  // same topic keys as extract(): only "- Topic" channels, not every known artist
  const ctx = { topicKeys: topicArtistKeysOf(result.channels.map((c) => c.name)), knownArtistChannels: new Set<string>() };
  const attributeNew = () => {
    for (const s of saved) {
      if (s.artist >= 0 || !s.title) continue;
      const a = attribute({ t: s.addedAt, videoId: s.videoId, source: "yt", title: s.title, channelName: s.channel ?? "", channelId: null, deleted: false }, ctx);
      if (!a.artist || !a.artistKey) continue;
      let i = index.get(a.artistKey);
      if (i === undefined) {
        i = artists.length;
        artists.push({ key: a.artistKey, name: a.artist, channelIds: [], collective: false, firstSeen: s.addedAt, intent: 0 });
        index.set(a.artistKey, i);
      }
      s.artist = i;
    }
  };
  let pending: Promise<void> = Promise.resolve();
  let lastCheckpoint = Date.now();
  await fillFromOEmbed(saved, fetcher, {
    concurrency: 4,
    signal: opts.signal,
    skip,
    onProgress: () => {
      const now = Date.now();
      if (now - lastCheckpoint >= CHECKPOINT_MS && opts.onCheckpoint) {
        lastCheckpoint = now;
        const partial = { ...result, saved: saved.map((s) => ({ ...s })) };
        pending = pending.then(() => opts.onCheckpoint!(partial));
      }
    },
  });
  await pending;
  attributeNew();
  return retime({ ...result, artists, saved }, knownDurationsOf(result));
}
