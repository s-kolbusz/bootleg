/**
 * Who an entry belongs to (spec S7): order topic → set channel → known artist
 * channel → "A - T" title → channel name unless it looks like a label → none.
 */
import type { Entry } from "./entries";
import { ARTIST_KEY_DROP, COLLECTIVE_CHANNELS, KNOWN_LABELS, LABEL_WORDS, SET_CHANNELS } from "./lexicon";

/** Lower case without diacritics (ł → l). */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase();
}

const DROP_RE = new RegExp(`(?:\\b|(?<=[a-z0-9]))(?:${ARTIST_KEY_DROP.join("|")})\\b`, "g");

/** Lower case, no diacritics, no VEVO/Official, dots and spaces collapsed ("Fred again . ." = "Fred again.."). */
export function artistKey(name: string): string {
  return fold(name)
    .replace(DROP_RE, " ")
    .replace(/\s*\.\s*/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words for search matching: lower case, no diacritics, split on anything not a letter or digit. */
export function artistWords(name: string): string[] {
  return fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const TOPIC_RE = /^(.*\S)\s+-\s+Topic$/;
const collectiveKeys = new Set(COLLECTIVE_CHANNELS.map(artistKey));
const setKeys = new Set(SET_CHANNELS.map(artistKey));
const labelKeys = new Set(KNOWN_LABELS.map(artistKey));
const LABEL_RE = new RegExp(`(?:^|\\s|[a-z])(?:${LABEL_WORDS.map((w) => w.replace(/\s+/g, "\\s*")).join("|")})$`, "i");

function topicName(channelName: string): string | null {
  return channelName.match(TOPIC_RE)?.[1] ?? null;
}

export function topicArtistKeys(entries: Entry[]): Set<string> {
  return topicArtistKeysOf(entries.map((e) => e.channelName));
}

/** Artist keys of "Artist - Topic" channel names (collectives excluded). */
export function topicArtistKeysOf(channelNames: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const name of channelNames) {
    const n = topicName(name);
    if (!n) continue;
    const k = artistKey(n);
    if (k && !collectiveKeys.has(k)) out.add(k);
  }
  return out;
}

export interface Attribution {
  artist: string | null;
  artistKey: string | null;
  collective: boolean;
  guests: string[];
  /** Title to build the recording from (the artist part removed). */
  titleForRecording: string;
  via: "topic" | "set" | "channel" | "title" | "channel-name" | "none";
}

export interface AttributionContext {
  topicKeys: Set<string>;
  knownArtistChannels: Set<string>;
}

const BRACKET_GUEST_RE = /[([]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]/gi;
const GUEST_LIST_SPLIT = /\s*,\s*|\s+&\s+|\s+and\s+|\s+x\s+/i;

function bracketGuests(title: string): string[] {
  const out: string[] = [];
  for (const m of title.matchAll(BRACKET_GUEST_RE)) out.push(...m[1].split(GUEST_LIST_SPLIT).map((s) => s.trim()).filter(Boolean));
  return out;
}

const DASH_RE = /\s+[-–—]\s+/;
const TRAILING_BRACKETS_RE = /(\s*(?:\([^()]*\)|\[[^[\]]*\]))+\s*$/;

/** Artist part of "A - T": first name is the artist, the rest are guests. */
function splitArtistPart(part: string, ctx: AttributionContext): { artist: string; guests: string[] } {
  const whole = part.trim();
  if (ctx.topicKeys.has(artistKey(whole))) return { artist: whole, guests: [] };
  const byMarker = whole.split(/\s+(?:feat\.?|ft\.?|featuring)\s+|\s+&\s+|\s+x\s+/i);
  const names: string[] = [];
  for (const piece of byMarker) names.push(...piece.split(/\s*,\s*/));
  const clean = names.map((n) => n.trim()).filter(Boolean);
  return { artist: clean[0] ?? whole, guests: clean.slice(1) };
}

function result(artist: string | null, via: Attribution["via"], title: string, guests: string[], collective = false): Attribution {
  const uniq = [...new Set(guests)].filter((g) => !artist || artistKey(g) !== artistKey(artist));
  return { artist, artistKey: artist ? artistKey(artist) : null, collective, guests: uniq, titleForRecording: title.trim(), via };
}

function isLabel(channelName: string): boolean {
  return labelKeys.has(artistKey(channelName)) || LABEL_RE.test(channelName.trim());
}

export function attribute(e: Entry, ctx: AttributionContext): Attribution {
  const title = e.title;
  const guests = bracketGuests(title);
  if (e.deleted) return result(null, "none", title, []);

  // 1. "Artist - Topic"
  const topic = topicName(e.channelName);
  if (topic) {
    if (collectiveKeys.has(artistKey(topic))) return result(null, "topic", title, guests, true);
    return result(topic, "topic", title, guests);
  }
  const channelKey = artistKey(e.channelName);
  if (collectiveKeys.has(channelKey)) return result(null, "none", title, guests, true);

  // 2. set channels: "Artist | Boiler Room: City", "Artist: Tiny Desk Concert"
  if (setKeys.has(channelKey)) {
    const m = title.match(/^(.+?)(?:\s+\|\s+|:\s+)(.*)$/);
    if (m) return result(m[1].trim(), "set", m[2], guests);
  }

  // split off trailing brackets so "T - A (Official Video)" compares A without them
  const tail = title.match(TRAILING_BRACKETS_RE)?.[0] ?? "";
  const base = tail ? title.slice(0, title.length - tail.length) : title;
  const dash = base.split(DASH_RE);
  const sides = dash.length >= 2 ? [dash[0], dash.slice(1).join(" - ")] : null;

  // 3. known artist channel
  if (ctx.topicKeys.has(channelKey) || (e.channelId && ctx.knownArtistChannels.has(e.channelId))) {
    let t = title;
    let extra: string[] = [];
    if (sides) {
      // the artist side may carry guests: "Channel feat. X & Y - T"
      const left = splitArtistPart(sides[0], ctx);
      if (artistKey(left.artist) === channelKey) {
        t = sides[1] + tail;
        extra = left.guests;
      } else if (artistKey(sides[1]) === channelKey) t = sides[0] + tail;
    }
    return result(e.channelName, "channel", t, [...extra, ...guests]);
  }

  // 4. "A - T" (or "T - A" when A is the channel)
  if (sides) {
    if (channelKey && artistKey(sides[1]) === channelKey) return result(sides[1].trim(), "title", sides[0] + tail, guests);
    const { artist, guests: g } = splitArtistPart(sides[0], ctx);
    return result(artist, "title", sides[1] + tail, [...g, ...guests]);
  }

  // 5. channel name unless it is a label or uploader
  if (e.channelName && !isLabel(e.channelName)) return result(e.channelName, "channel-name", title, guests);

  return result(null, "none", title, guests);
}
