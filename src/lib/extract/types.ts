/**
 * The extraction result (spec S12), versioned and columnar. Additions to S12
 * made by the plan: `otherT`, `report.tooLittleMusic`, `SavedItem.artist`,
 * `Recording.clipVideoIds`, `report.counts.background`.
 */
import type { SavedItem } from "./saved";
import type { DurationSource, Kind } from "./timing";
import type { Rule } from "./music";

export type { SavedItem };

export interface ExtractResult {
  schemaVersion: 1;
  /** UTC ISO */
  createdAt: string;
  summaryYear: number;
  /** UTC ISO */
  historyStart: string;
  /** year → months with data (local time, at least one music entry) */
  monthsWithData: Record<number, number>;
  sources: { name: string; kind: "html" | "json" | "csv"; role: "watch" | "search" | "library" | "playlist"; entries: number; from: string; to: string }[];
  timezone: { label: string | null; offsetMin: number; deviceZone: string; assumed: boolean };
  report: ExtractReport;
  channels: { id: string; name: string }[];
  artists: Artist[];
  recordings: Recording[];
  /** indices into recordings */
  songs: { key: string; recordings: number[] }[];
  events: EventColumns;
  /** UTC ms of every non-music entry, needed by retime() to rebuild gaps. */
  otherT: number[];
  saved: SavedItem[];
  /** confirmed only */
  searches: { artist: number; t: number }[];
  enrichQueue: EnrichCandidate[];
  enrichQueueBackground: EnrichCandidate[];
  exclusions: { channels: string[] };
}

/** One row per music entry; every array has the same length. */
export interface EventColumns {
  t: number[];
  videoId: string[];
  source: ("ytm" | "yt")[];
  rule: Rule[];
  channel: number[];
  artist: number[];
  recording: number[];
  kind: Kind[];
  gapSec: number[];
  listenedSec: number[];
  loopCount: number[];
  loopExtraSec: number[];
  session: number[];
  durationSource: DurationSource[];
  estimated: boolean[];
  deleted: boolean[];
}

export interface Artist {
  key: string;
  name: string;
  channelIds: string[];
  collective: boolean;
  firstSeen: number;
  intent: number;
}

export interface Recording {
  key: string;
  songKey: string;
  title: string;
  artist: number;
  guests: string[];
  version: string | null;
  videoIds: string[];
  /** Video IDs that are artist-channel music videos; they never split from the audio. */
  clipVideoIds: string[];
  album?: string;
  inLibrary: boolean;
  durationSec: number | null;
  durationSource: string | null;
  intent: number;
}

export interface EnrichCandidate {
  key: string;
  name: string;
  channelIds: string[];
  sampleTitles: string[];
  videoIds: string[];
}

export interface ExtractReport {
  skipped: { ads: number; noVideoId: number; badDate: number };
  musicByRule: Record<Rule, number>;
  musicByChannel: { channel: number; entries: number }[];
  mergedExports: { files: number; exactDuplicates: number; nearPairs: number; titlesRestored: number };
  minutes: { main: number; capped5: number; capped10: number; longForm: number; loopKnown: number };
  /** Summary-year counts. */
  counts: { plays: number; skips: number; loops: number; loopControl: number; longForms: number; sessions: number; deleted: number; noArtist: number; background: number };
  videoAudioJoined: number;
  /** Fewer than 50 plays in the summary year: the app shows its message instead of cards. */
  tooLittleMusic: boolean;
}
