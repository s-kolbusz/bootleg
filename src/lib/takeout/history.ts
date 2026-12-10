import { parseTakeoutDateParts } from "./dates";

/**
 * Streaming parsers for the two watch-history formats Google Takeout produces
 * (My Activity HTML and JSON). Both accept text in chunks, so a 100+ MB history
 * never has to exist as one string.
 */

export interface RawBlock {
  sourceApp: "YouTube Music" | "YouTube";
  title: string;
  artistRaw: string;
  url: string;
  timeRaw: string;
  /** Entry came from an ad ("From Google Ads"), not a chosen play. */
  isAd: boolean;
  /** Channel link ("https://www.youtube.com/channel/UC…"), "" when none. */
  channelUrl: string;
  /** Timezone label printed after the time in HTML ("CET", "PST", "UTC+1"); null in JSON. */
  tzLabel: string | null;
  /** JSON timestamps are real UTC instants; HTML ones are wall clock plus label. */
  timeIsUtc: boolean;
}

/** One search-history entry: the query and when it was made. */
export interface RawSearch {
  query: string;
  timeRaw: string;
  tzLabel: string | null;
  timeIsUtc: boolean;
}

export type HistoryKind = "html" | "json";

export interface HistoryParser {
  push(chunk: string): void;
  /** Flush and return all blocks. */
  end(): RawBlock[];
}

// ---------------------------------------------------------------------------
// shape sniffing

export interface SniffResult {
  kind: HistoryKind;
  watchLinks: number;
  searchLinks: number;
}

/**
 * Decide whether a text sample (the first few hundred KB of a file) looks like
 * a YouTube watch history, independent of the file's (localized) name.
 */
export function sniffHistory(sample: string): SniffResult | null {
  const head = sample.replace(/^\uFEFF/, "").trimStart();
  // the JSON export writes "=" as =
  const watchLinks = (sample.match(/youtube\.com\/watch\?v(?:=|\\u003d)/g) || []).length;
  const searchLinks = (sample.match(/youtube\.com\/results\?search_query(?:=|\\u003d)/g) || []).length;
  if (head.startsWith("<")) {
    // My Activity HTML: Material Design Lite cells; an empty export has the shell only
    if (!sample.includes("outer-cell") && !sample.includes("mdl-typography")) return null;
    if (sample.includes("outer-cell") && !/mdl-typography--title">\s*YouTube/.test(sample)) return null;
    return { kind: "html", watchLinks, searchLinks };
  }
  if (head.startsWith("[")) {
    if (/^\[\s*\]\s*$/.test(head)) return { kind: "json", watchLinks: 0, searchLinks: 0 };
    if (!/"header"\s*:\s*"YouTube/.test(sample) || !/"time"\s*:/.test(sample)) return null;
    return { kind: "json", watchLinks, searchLinks };
  }
  return null;
}

const SEARCH_NAME_RE = /search|wyszukiw|such|recherche|b[uú]squeda|ricerche|pesquisa|zoek/i;
const WATCH_NAME_RE = /watch|ogl[aą]d|wiedergabe|regard|reproducc|visualiz|cronologia|kijk|myactivity|moja aktywno/i;

export function nameScore(name: string): number {
  name = name.normalize("NFC");
  return (SEARCH_NAME_RE.test(name) ? -2 : 0) + (WATCH_NAME_RE.test(name) ? 1 : 0) + (/youtube/i.test(name) ? 1 : 0);
}

/**
 * Content decides; the (localized) name only breaks the tie for a history
 * with no entries at all, so an empty watch history still counts as found.
 */
export function looksLikeWatchHistory(s: SniffResult | null, name = ""): boolean {
  if (!s) return false;
  if (s.watchLinks > 0) return s.watchLinks >= s.searchLinks;
  name = name.normalize("NFC");
  return s.searchLinks === 0 && WATCH_NAME_RE.test(name) && !SEARCH_NAME_RE.test(name);
}

// ---------------------------------------------------------------------------
// HTML

function decodeHtml(str: string): string {
  return str
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&emsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Copy a string so it does not keep its (multi-megabyte) source chunk alive.
 * JS engines represent substrings as views into the parent string; without
 * this, every parsed title would pin the whole history text in memory.
 */
function own(s: string): string {
  return s.length === 0 ? s : (JSON.parse(JSON.stringify(s)) as string);
}

const BLOCK_MARK = '<div class="outer-cell';
const LINK_RE = /<a\s+[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs;

interface HtmlCell {
  header: "YouTube Music" | "YouTube";
  links: { href: string; text: string }[];
  /** Text lines of the body; the last one is the timestamp. */
  parts: string[];
}

function readHtmlCell(blk: string): HtmlCell | null {
  const headerMatch = blk.match(/mdl-typography--title">([^<]*)</);
  const header = headerMatch ? decodeHtml(headerMatch[1]) : "";
  if (header !== "YouTube Music" && header !== "YouTube") return null;

  const bodyMatch = blk.match(/mdl-typography--body-1">(.*?)<\/div>/s);
  if (!bodyMatch) return null;
  const body = bodyMatch[1];

  const links: { href: string; text: string }[] = [];
  LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LINK_RE.exec(body)) !== null) {
    links.push({ href: decodeHtml(m[1]), text: decodeHtml(m[2].replace(/<[^>]+>/g, "")) });
  }

  const parts = body
    .split(/<br\s*\/?>/i)
    .map((p) => decodeHtml(p.replace(/<[^>]+>/g, "")))
    .filter(Boolean);
  if (parts.length === 0) return null;
  return { header, links, parts };
}

export function parseHtmlBlock(blk: string): RawBlock | null {
  const cell = readHtmlCell(blk);
  if (!cell) return null;
  const { header, links, parts } = cell;
  if (links.length === 0) return null;
  const timeRaw = own(parts[parts.length - 1]);

  // Normal entries list two captions (Products, Why is this here). Ads carry an
  // extra "Details: From Google Ads" section. Counting sections is locale-proof.
  const caption = blk.match(/mdl-typography--caption">(.*?)<\/div>/s)?.[1] ?? "";
  const sections = (caption.match(/<b>/g) || []).length;

  return {
    sourceApp: header,
    title: own(links[0].text),
    artistRaw: own(links[1]?.text || ""),
    url: own(links[0].href),
    timeRaw,
    isAd: sections >= 3,
    channelUrl: own(links[1]?.href || ""),
    tzLabel: parseTakeoutDateParts(timeRaw)?.tzLabel ?? null,
    timeIsUtc: false,
  };
}

const SEARCH_URL_RE = /results\?search_query=([^&#]*)/;

function queryFromUrl(url: string): string | null {
  const m = url.match(SEARCH_URL_RE);
  if (!m) return null;
  const raw = m[1].replace(/\+/g, " ");
  try {
    return decodeURIComponent(raw).trim() || null;
  } catch {
    return raw.trim() || null;
  }
}

export function parseHtmlSearchBlock(blk: string): RawSearch | null {
  const cell = readHtmlCell(blk);
  if (!cell) return null;
  const link = cell.links.find((l) => SEARCH_URL_RE.test(l.href));
  const query = link ? queryFromUrl(link.href) : null;
  if (!query) return null;
  const timeRaw = own(cell.parts[cell.parts.length - 1]);
  return { query: own(query), timeRaw, tzLabel: parseTakeoutDateParts(timeRaw)?.tzLabel ?? null, timeIsUtc: false };
}

interface StreamParser<T> {
  push(chunk: string): void;
  end(): T[];
}

function createHtmlCellParser<T>(parse: (blk: string) => T | null): StreamParser<T> {
  let buf = "";
  const out: T[] = [];
  const drain = (final: boolean) => {
    const cut = final ? buf.length : buf.lastIndexOf(BLOCK_MARK);
    if (cut <= 0) return;
    const ready = buf.slice(0, cut);
    buf = buf.slice(cut);
    const pieces = ready.split(BLOCK_MARK);
    for (let i = 1; i < pieces.length; i++) {
      const b = parse(pieces[i]);
      if (b) out.push(b);
    }
  };
  return {
    push(chunk) {
      buf += chunk;
      if (buf.length > 1 << 20) drain(false);
    },
    end() {
      drain(false);
      if (buf.startsWith(BLOCK_MARK)) {
        const b = parse(buf.slice(BLOCK_MARK.length));
        if (b) out.push(b);
      }
      buf = "";
      return out;
    },
  };
}

export function createHtmlParser(): HistoryParser {
  return createHtmlCellParser(parseHtmlBlock);
}

// ---------------------------------------------------------------------------
// JSON

export function jsonItemToBlock(item: unknown): RawBlock | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as Record<string, unknown>;
  const header = String(rec.header ?? "");
  if (header !== "YouTube Music" && header !== "YouTube") return null;
  const title = String(rec.title ?? "").trim();
  const timeRaw = String(rec.time ?? "");
  if (!title || !timeRaw) return null;
  const subs = Array.isArray(rec.subtitles) ? rec.subtitles : [];
  const sub0 = subs[0] && typeof subs[0] === "object" ? (subs[0] as Record<string, unknown>) : null;
  const first = sub0 ? String(sub0.name ?? "") : "";
  return {
    sourceApp: header,
    title,
    artistRaw: first,
    url: String(rec.titleUrl ?? ""),
    timeRaw,
    isAd: Array.isArray(rec.details) && rec.details.length > 0,
    channelUrl: sub0 ? String(sub0.url ?? "") : "",
    tzLabel: null,
    timeIsUtc: true,
  };
}

export function jsonItemToSearch(item: unknown): RawSearch | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as Record<string, unknown>;
  const query = queryFromUrl(String(rec.titleUrl ?? ""));
  const timeRaw = String(rec.time ?? "");
  if (!query || !timeRaw) return null;
  return { query, timeRaw, tzLabel: null, timeIsUtc: true };
}

/**
 * Splits a top-level JSON array into its object elements as they stream in,
 * parsing each element on its own.
 */
export function createJsonParser(): HistoryParser {
  return createJsonItemParser(jsonItemToBlock);
}

function createJsonItemParser<T>(map: (item: unknown) => T | null): StreamParser<T> {
  const out: T[] = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let pending = ""; // text of the current top-level element so far
  let capturing = false;

  const emit = (text: string) => {
    try {
      const b = map(JSON.parse(text));
      if (b) out.push(b);
    } catch {
      /* malformed element: skip */
    }
  };

  return {
    push(chunk) {
      let start = capturing ? 0 : -1;
      for (let i = 0; i < chunk.length; i++) {
        const c = chunk.charCodeAt(i);
        if (inString) {
          if (escape) escape = false;
          else if (c === 92 /* \ */) escape = true;
          else if (c === 34 /* " */) inString = false;
          continue;
        }
        if (c === 34) {
          inString = true;
        } else if (c === 123 /* { */ || c === 91 /* [ */) {
          depth += 1;
          if (depth === 2 && c === 123) {
            capturing = true;
            start = i;
          }
        } else if (c === 125 /* } */ || c === 93 /* ] */) {
          depth -= 1;
          if (depth === 1 && capturing) {
            emit(pending + chunk.slice(start, i + 1));
            pending = "";
            capturing = false;
            start = -1;
          }
        }
      }
      if (capturing) pending += chunk.slice(start < 0 ? 0 : start);
    },
    end() {
      pending = "";
      return out;
    },
  };
}

export function createParser(kind: HistoryKind): HistoryParser {
  return kind === "html" ? createHtmlParser() : createJsonParser();
}

export function createSearchParser(kind: HistoryKind): { push(c: string): void; end(): RawSearch[] } {
  return kind === "html" ? createHtmlCellParser(parseHtmlSearchBlock) : createJsonItemParser(jsonItemToSearch);
}

// ---------------------------------------------------------------------------
// localized "Watched …" prefixes in JSON titles

const KNOWN_PREFIX_RE =
  /^(Watched|Obejrzano:?|Vous avez regardé|Has visto|Hai guardato|Assistiu a|Assistiu|Assistido|Bekeken:?|Visto:?|Zhlédnuto:?|Просмотрено:?|Переглянуто:?)\s+/i;
const KNOWN_SUFFIX_RE = /\s*(angesehen|angeschaut|bekeken|izlendi|を視聴しました|을\(를\) 시청했습니다)$/i;

/**
 * JSON titles look like "Watched <video title>" in the account language
 * ("Obejrzano: …", "… angesehen"). Strip the known affixes; if the language is
 * not on the list, strip a single leading word only when nearly every title
 * starts with it (several words can't be told apart from a common title start).
 */
export function stripTitleAffixes(blocks: RawBlock[]): void {
  const sample = blocks.filter((b) => b.url.includes("watch?v=")).slice(0, 2000);
  const known = sample.filter((b) => KNOWN_PREFIX_RE.test(b.title) || KNOWN_SUFFIX_RE.test(b.title)).length;
  let prefix: string | null = null;
  if (sample.length >= 20 && known < sample.length * 0.5) {
    const counts = new Map<string, number>();
    for (const b of sample) {
      const sp = b.title.indexOf(" ");
      if (sp > 0) {
        const w = b.title.slice(0, sp + 1);
        counts.set(w, (counts.get(w) || 0) + 1);
      }
    }
    for (const [w, c] of counts) if (c >= sample.length * 0.9) prefix = w;
  }
  for (const b of blocks) {
    let t = b.title;
    if (prefix && t.startsWith(prefix)) t = t.slice(prefix.length);
    t = t.replace(KNOWN_PREFIX_RE, "").replace(KNOWN_SUFFIX_RE, "");
    b.title = t.trim();
  }
}
