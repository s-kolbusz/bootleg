/**
 * Find and read the watch history inside whatever the user dropped in:
 * one or more Takeout zips (multi-part -001/-002), or a loose .html/.json.
 * Files are recognized by their bytes, not their names (iOS renames files and
 * Takeout localizes folder names).
 */
import { TakeoutError, isAbortError } from "./errors";
import {
  createParser,
  createSearchParser,
  looksLikeWatchHistory,
  nameScore,
  sniffHistory,
  stripTitleAffixes,
  type HistoryKind,
  type RawBlock,
  type RawSearch,
  type SniffResult,
} from "./history";
import { WATCH_LATER_NAMES } from "../extract/lexicon";
import { isZip, listZipEntries, streamZipEntry, ZipFormatError, type NamedBlob, type ZipEntry } from "./zip";

export interface IngestProgress {
  stage: "unzip" | "read";
  /** 0..1 within the stage */
  fraction: number;
}

export interface IngestResult {
  blocks: RawBlock[];
  /** Names of the history sources used, e.g. "takeout-001.zip › Takeout/…/watch-history.html". */
  sourceFiles: string[];
  historyEntriesFound: number;
}

interface HistorySource {
  label: string;
  kind: HistoryKind;
  file: NamedBlob;
  entry: ZipEntry | null;
  size: number; // bytes we will read (compressed for zip entries)
}

const SNIFF_BYTES = 256 * 1024;
/** Above this uncompressed size we refuse instead of risking a crashed tab. */
export const MAX_HISTORY_BYTES = 1.5 * 1024 * 1024 * 1024;


function decodeSample(bytes: Uint8Array[]): string {
  const dec = new TextDecoder("utf-8");
  let s = "";
  for (const b of bytes) s += dec.decode(b, { stream: true });
  return s;
}

async function sniffLoose(file: NamedBlob): Promise<SniffResult | null> {
  const bytes = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  return sniffHistory(decodeSample([bytes]));
}

async function sniffEntry(file: NamedBlob, entry: ZipEntry, signal?: AbortSignal): Promise<SniffResult | null> {
  const chunks: Uint8Array[] = [];
  await streamZipEntry(file, entry, (c) => chunks.push(c), { maxOutput: SNIFF_BYTES, signal });
  return sniffHistory(decodeSample(chunks));
}

function isCandidateName(name: string): boolean {
  return /\.(html?|json)$/i.test(name) && !name.endsWith("/");
}

export async function ingestFiles(
  files: NamedBlob[],
  opts: { onProgress?: (p: IngestProgress) => void; signal?: AbortSignal } = {}
): Promise<IngestResult> {
  const { onProgress, signal } = opts;
  const checkAbort = () => {
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");
  };

  const sources: HistorySource[] = [];
  let sawTakeoutShape = false;
  let readFailures = 0;

  try {
    // ---- locate
    for (let fi = 0; fi < files.length; fi++) {
      checkAbort();
      const file = files[fi];
      onProgress?.({ stage: "unzip", fraction: fi / files.length });
      if (await isZip(file)) {
        let entries: ZipEntry[];
        try {
          entries = await listZipEntries(file);
        } catch (err) {
          if (err instanceof ZipFormatError) {
            readFailures += 1;
            continue;
          }
          throw err;
        }
        if (entries.some((e) => /^Takeout\//i.test(e.name) || /youtube/i.test(e.name))) sawTakeoutShape = true;
        const cands = entries
          .filter((e) => isCandidateName(e.name) && !e.encrypted)
          .sort((a, b) => nameScore(b.name) - nameScore(a.name) || b.uncompressedSize - a.uncompressedSize);
        for (const entry of cands) {
          checkAbort();
          let sniff: SniffResult | null = null;
          try {
            sniff = await sniffEntry(file, entry, signal);
          } catch (err) {
            if (err instanceof ZipFormatError) {
              readFailures += 1;
              continue;
            }
            throw err;
          }
          if (sniff) sawTakeoutShape = true;
          if (sniff && looksLikeWatchHistory(sniff, entry.name)) {
            if (entry.uncompressedSize > MAX_HISTORY_BYTES) {
              throw new TakeoutError("too-large", `History entry is ${entry.uncompressedSize} bytes`);
            }
            sources.push({ label: `${file.name} › ${entry.name}`, kind: sniff.kind, file, entry, size: entry.compressedSize });
          }
        }
      } else {
        const sniff = await sniffLoose(file);
        if (sniff) sawTakeoutShape = true;
        if (sniff && looksLikeWatchHistory(sniff, file.name)) {
          if (file.size > MAX_HISTORY_BYTES) throw new TakeoutError("too-large", `History file is ${file.size} bytes`);
          sources.push({ label: file.name, kind: sniff.kind, file, entry: null, size: file.size });
        }
      }
    }
    onProgress?.({ stage: "unzip", fraction: 1 });

    if (sources.length === 0) {
      if (readFailures > 0 && !sawTakeoutShape) throw new TakeoutError("read-failed", "Could not read the zip archive");
      if (sawTakeoutShape) throw new TakeoutError("no-history", "No watch history found in the provided files");
      throw new TakeoutError("not-takeout", "Files do not look like a Google Takeout export");
    }

    // ---- read
    const totalBytes = sources.reduce((s, x) => s + x.size, 0) || 1;
    let doneBytes = 0;
    const all: RawBlock[][] = [];
    for (const src of sources) {
      checkAbort();
      const parser = createParser(src.kind);
      const dec = new TextDecoder("utf-8");
      const base = doneBytes;
      if (src.entry) {
        await streamZipEntry(src.file, src.entry, (c) => parser.push(dec.decode(c, { stream: true })), {
          signal,
          onBytes: (n) => onProgress?.({ stage: "read", fraction: (base + n) / totalBytes }),
        });
      } else {
        const STEP = 4 << 20;
        for (let pos = 0; pos < src.file.size; pos += STEP) {
          checkAbort();
          const bytes = new Uint8Array(await src.file.slice(pos, pos + STEP).arrayBuffer());
          parser.push(dec.decode(bytes, { stream: true }));
          onProgress?.({ stage: "read", fraction: (base + Math.min(src.file.size, pos + STEP)) / totalBytes });
        }
      }
      parser.push(dec.decode());
      const blocks = parser.end();
      if (src.kind === "json") stripTitleAffixes(blocks);
      all.push(blocks);
      doneBytes += src.size;
    }

    // ---- merge (several parts, or the same history exported twice)
    let blocks: RawBlock[];
    if (all.length === 1) {
      blocks = all[0];
    } else {
      const seen = new Set<string>();
      blocks = [];
      for (const list of all) {
        for (const b of list) {
          const k = `${b.timeRaw}|${b.url}|${b.title}`;
          if (seen.has(k)) continue;
          seen.add(k);
          blocks.push(b);
        }
      }
    }

    return { blocks, sourceFiles: sources.map((s) => s.label), historyEntriesFound: sources.length };
  } catch (err) {
    if (err instanceof TakeoutError) throw err;
    if (isAbortError(err)) throw new TakeoutError("aborted", "Aborted");
    if (err instanceof RangeError) throw new TakeoutError("too-large", `Out of memory while reading: ${err.message}`);
    if (err instanceof ZipFormatError) throw new TakeoutError("read-failed", err.message);
    throw new TakeoutError("read-failed", err instanceof Error ? err.message : String(err));
  }
}

// ---------------------------------------------------------------------------
// Extraction input: every watch history kept apart, searches, CSV files.

/** A CSV file from the export; the header is rows[0]. */
export interface CsvFile {
  name: string;
  rows: string[][];
}

export interface IngestTakeoutResult {
  /** One element per watch-history file (one export each). */
  watch: { label: string; kind: HistoryKind; blocks: RawBlock[] }[];
  searches: RawSearch[];
  library: CsvFile | null;
  /** Playlists recognized by shape, without Watch later. */
  playlists: CsvFile[];
  /** playlist(y).csv: one row per playlist. */
  playlistIndex: CsvFile | null;
}


const MAX_CSV_BYTES = 32 * 1024 * 1024;

/** RFC 4180: quoted fields, doubled quotes, line breaks inside quotes. Blank lines dropped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  const endRow = () => {
    row.push(field);
    field = "";
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      endRow();
    } else field += c;
  }
  if (field !== "" || row.length > 0) endRow();
  return rows;
}

function baseName(path: string): string {
  // NFC: macOS hands loose files over in NFD ("Später" as "Spa\u0308ter").
  return path.slice(path.lastIndexOf("/") + 1).normalize("NFC");
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function isLibrary(rows: string[][]): boolean {
  const h = rows[0] ?? [];
  return h.includes("Song Title") && h.includes("Artist Name 1");
}

function isPlaylistShape(rows: string[][]): boolean {
  if (rows.length < 2 || rows[0].length !== 2) return false;
  return rows.slice(1).every((r) => r.length === 2 && VIDEO_ID_RE.test(r[0].trim()) && ISO_DATE_RE.test(r[1].trim()));
}

function isPlaylistIndex(name: string, rows: string[][]): boolean {
  return /^playlist/i.test(name) && (rows[0]?.length ?? 0) >= 3;
}

const watchLaterLower = new Set(WATCH_LATER_NAMES.map((n) => n.normalize("NFC").toLowerCase()));

/** "Watch later-filmy.csv" → "watch later": the playlist title is the name before the last "-". */
function isWatchLaterFile(name: string): boolean {
  const stem = name.normalize("NFC").replace(/\.csv$/i, "");
  const title = stem.includes("-") ? stem.slice(0, stem.lastIndexOf("-")) : stem;
  return watchLaterLower.has(title.trim().toLowerCase()) || watchLaterLower.has(stem.trim().toLowerCase());
}

interface TextSource {
  label: string;
  name: string;
  kind: HistoryKind | "csv";
  role: "watch" | "search" | "csv";
  file: NamedBlob;
  entry: ZipEntry | null;
  size: number;
}

async function readSource(
  src: TextSource,
  push: (text: string) => void,
  signal: AbortSignal | undefined,
  onBytes: (n: number) => void
): Promise<void> {
  const dec = new TextDecoder("utf-8");
  if (src.entry) {
    await streamZipEntry(src.file, src.entry, (c) => push(dec.decode(c, { stream: true })), { signal, onBytes });
  } else {
    const STEP = 4 << 20;
    for (let pos = 0; pos < src.file.size; pos += STEP) {
      if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");
      const bytes = new Uint8Array(await src.file.slice(pos, pos + STEP).arrayBuffer());
      push(dec.decode(bytes, { stream: true }));
      onBytes(Math.min(src.file.size, pos + STEP));
    }
  }
  push(dec.decode());
}

/**
 * Read everything the extraction uses from the dropped files: each watch
 * history separately (merging is the extraction's job), search history and
 * the CSV files (library, playlists). Files are recognized by content.
 */
export async function ingestTakeout(
  files: NamedBlob[],
  opts: { onProgress?: (p: IngestProgress) => void; signal?: AbortSignal } = {}
): Promise<IngestTakeoutResult> {
  const { onProgress, signal } = opts;
  const checkAbort = () => {
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");
  };
  const sources: TextSource[] = [];
  let sawTakeoutShape = false;
  let readFailures = 0;

  const consider = (sniff: SniffResult | null, name: string, label: string, file: NamedBlob, entry: ZipEntry | null, size: number, uncompressed: number) => {
    if (sniff) sawTakeoutShape = true;
    if (!sniff) return;
    if (looksLikeWatchHistory(sniff, name)) {
      if (uncompressed > MAX_HISTORY_BYTES) throw new TakeoutError("too-large", `History is ${uncompressed} bytes`);
      sources.push({ label, name, kind: sniff.kind, role: "watch", file, entry, size });
    } else if (sniff.searchLinks > 0) {
      sources.push({ label, name, kind: sniff.kind, role: "search", file, entry, size });
    }
  };

  try {
    for (let fi = 0; fi < files.length; fi++) {
      checkAbort();
      const file = files[fi];
      onProgress?.({ stage: "unzip", fraction: fi / files.length });
      if (await isZip(file)) {
        let entries: ZipEntry[];
        try {
          entries = await listZipEntries(file);
        } catch (err) {
          if (err instanceof ZipFormatError) {
            readFailures += 1;
            continue;
          }
          throw err;
        }
        if (entries.some((e) => /^Takeout\//i.test(e.name) || /youtube/i.test(e.name))) sawTakeoutShape = true;
        const cands = entries
          .filter((e) => isCandidateName(e.name) && !e.encrypted)
          .sort((a, b) => nameScore(b.name) - nameScore(a.name) || b.uncompressedSize - a.uncompressedSize);
        for (const entry of cands) {
          checkAbort();
          try {
            const sniff = await sniffEntry(file, entry, signal);
            consider(sniff, entry.name, `${file.name} › ${entry.name}`, file, entry, entry.compressedSize, entry.uncompressedSize);
          } catch (err) {
            if (err instanceof ZipFormatError) {
              readFailures += 1;
              continue;
            }
            throw err;
          }
        }
        for (const entry of entries) {
          if (/\.csv$/i.test(entry.name) && !entry.encrypted && entry.uncompressedSize <= MAX_CSV_BYTES) {
            sources.push({ label: `${file.name} › ${entry.name}`, name: baseName(entry.name), kind: "csv", role: "csv", file, entry, size: entry.compressedSize });
          }
        }
      } else if (/\.csv$/i.test(file.name)) {
        if (file.size <= MAX_CSV_BYTES) sources.push({ label: file.name, name: baseName(file.name), kind: "csv", role: "csv", file, entry: null, size: file.size });
      } else {
        consider(await sniffLoose(file), file.name, file.name, file, null, file.size, file.size);
      }
    }
    onProgress?.({ stage: "unzip", fraction: 1 });

    if (!sources.some((s) => s.role === "watch")) {
      if (readFailures > 0 && !sawTakeoutShape) throw new TakeoutError("read-failed", "Could not read the zip archive");
      if (sawTakeoutShape || sources.length > 0) throw new TakeoutError("no-history", "No watch history found in the provided files");
      throw new TakeoutError("not-takeout", "Files do not look like a Google Takeout export");
    }

    const out: IngestTakeoutResult = { watch: [], searches: [], library: null, playlists: [], playlistIndex: null };
    const seenCsv = new Set<string>();
    const totalBytes = sources.reduce((s, x) => s + x.size, 0) || 1;
    let doneBytes = 0;
    for (const src of sources) {
      checkAbort();
      const base = doneBytes;
      const onBytes = (n: number) => onProgress?.({ stage: "read", fraction: (base + n) / totalBytes });
      if (src.role === "watch") {
        const parser = createParser(src.kind as HistoryKind);
        await readSource(src, (t) => parser.push(t), signal, onBytes);
        const blocks = parser.end();
        if (src.kind === "json") stripTitleAffixes(blocks);
        out.watch.push({ label: src.label, kind: src.kind as HistoryKind, blocks });
      } else if (src.role === "search") {
        const parser = createSearchParser(src.kind as HistoryKind);
        await readSource(src, (t) => parser.push(t), signal, onBytes);
        out.searches.push(...parser.end());
      } else {
        let text = "";
        await readSource(src, (t) => (text += t), signal, onBytes);
        const rows = parseCsv(text);
        const csv = { name: src.name, rows };
        // the same file from a second copy of the export is read once
        const fingerprint = `${src.name}\u0000${text}`;
        if (seenCsv.has(fingerprint)) {
          doneBytes += src.size;
          continue;
        }
        seenCsv.add(fingerprint);
        if (isLibrary(rows)) out.library ??= csv;
        else if (isPlaylistIndex(src.name, rows)) out.playlistIndex ??= csv;
        else if (isPlaylistShape(rows) && !isWatchLaterFile(src.name)) out.playlists.push(csv);
      }
      doneBytes += src.size;
    }
    onProgress?.({ stage: "read", fraction: 1 });
    return out;
  } catch (err) {
    if (err instanceof TakeoutError) throw err;
    if (isAbortError(err)) throw new TakeoutError("aborted", "Aborted");
    if (err instanceof RangeError) throw new TakeoutError("too-large", `Out of memory while reading: ${err.message}`);
    if (err instanceof ZipFormatError) throw new TakeoutError("read-failed", err.message);
    throw new TakeoutError("read-failed", err instanceof Error ? err.message : String(err));
  }
}
