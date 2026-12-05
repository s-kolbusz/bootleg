/**
 * Find and read the watch history inside whatever the user dropped in:
 * one or more Takeout zips (multi-part -001/-002), or a loose .html/.json.
 * Files are recognized by their bytes, not their names (iOS renames files and
 * Takeout localizes folder names).
 */
import { TakeoutError, isAbortError } from "./errors";
import {
  createParser,
  looksLikeWatchHistory,
  nameScore,
  sniffHistory,
  stripTitleAffixes,
  type HistoryKind,
  type RawBlock,
  type SniffResult,
} from "./history";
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
