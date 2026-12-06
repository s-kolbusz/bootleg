/**
 * What counts as music (spec S6). First matching rule wins; 0 = not music.
 * Non-music words only veto rules 4 and 5.
 */
import { artistKey, fold } from "./artist";
import type { Entry } from "./entries";
import { MUSIC_TITLE_SIGNALS, NON_MUSIC_WORDS } from "./lexicon";

export type Rule = 1 | 2 | 3 | 4 | 5;

export interface MusicOptions {
  includeRegularYt: boolean;
  knownArtistChannels: Set<string>;
  topicArtistKeys: Set<string>;
}

const wordRe = (words: string[]) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${words.map((w) => fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=$|[^\\p{L}\\p{N}])`, "u");
const NON_MUSIC_RE = wordRe(NON_MUSIC_WORDS);
const SIGNAL_RE = wordRe(MUSIC_TITLE_SIGNALS);
const TOPIC_RE = /\s-\sTopic$/;
const VEVO_RE = /vevo$/i;

export function classifyMusic(entries: Entry[], opts: MusicOptions): (Rule | 0)[] {
  const ytmVideos = new Set<string>();
  const ytmChannels = new Set<string>();
  for (const e of entries) {
    if (e.source !== "ytm") continue;
    ytmVideos.add(e.videoId);
    if (e.channelId) ytmChannels.add(e.channelId);
  }
  return entries.map((e): Rule | 0 => {
    if (e.source === "ytm") return 1;
    if (!opts.includeRegularYt) return 0;
    if (TOPIC_RE.test(e.channelName)) return 2;
    if (ytmVideos.has(e.videoId)) return 3;
    const nonMusic = NON_MUSIC_RE.test(fold(e.title));
    const artistChannel =
      (e.channelId !== null && (ytmChannels.has(e.channelId) || opts.knownArtistChannels.has(e.channelId))) ||
      (e.channelName !== "" && opts.topicArtistKeys.has(artistKey(e.channelName)));
    if (artistChannel) return nonMusic ? 0 : 4;
    if (VEVO_RE.test(e.channelName.trim()) || SIGNAL_RE.test(fold(e.title))) return nonMusic ? 0 : 5;
    return 0;
  });
}
