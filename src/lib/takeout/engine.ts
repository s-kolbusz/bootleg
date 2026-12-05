/**
 * The whole pipeline (find history → parse → classify → build), independent of
 * where it runs: inside the Web Worker, inline in tests, or in a Node script.
 * Keeps the raw history blocks so a recompute never re-reads the file.
 */
import type { WrappedDataset } from "../../types/wrapped";
import { buildDataset } from "./build";
import { classifyEvents } from "./classify";
import { TakeoutError } from "./errors";
import type { RawBlock } from "./history";
import { ingestFiles } from "./ingest";
import type { NamedBlob } from "./zip";

export type ParseStage = "unzip" | "read" | "compute" | "done";
export interface ParseProgress {
  stage: ParseStage;
  /** 0..1 overall */
  pct: number;
  events?: number;
}

export interface SessionInfo {
  year: number;
  ytmPlays: number;
  regularYtPlays: number;
  sourceFiles: string[];
  historyEntriesFound: number;
  coverage: { firstDate: string; lastDate: string; monthsInYear: number };
  /** Video entries whose date could not be read (dropped). */
  unparsedDates: number;
}

const SPAN = { unzip: [0, 0.1], read: [0.1, 0.85], compute: [0.85, 1] } as const;

/** More than this share of unreadable dates means we don't understand the format. */
const MAX_UNPARSED_SHARE = 0.2;

export class TakeoutEngine {
  private blocks: RawBlock[] | null = null;
  private year: number | null = null;

  async parse(
    files: NamedBlob[],
    opts: { onProgress?: (p: ParseProgress) => void; signal?: AbortSignal } = {}
  ): Promise<{ dataset: WrappedDataset; info: SessionInfo }> {
    const { onProgress, signal } = opts;
    const ingest = await ingestFiles(files, {
      signal,
      onProgress: (p) => {
        const [a, b] = SPAN[p.stage];
        onProgress?.({ stage: p.stage, pct: a + (b - a) * p.fraction });
      },
    });
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");

    onProgress?.({ stage: "compute", pct: SPAN.compute[0], events: ingest.blocks.length });
    const cls = classifyEvents(ingest.blocks, true);
    if (cls.videoEntries > 0 && cls.unparsedDates / cls.videoEntries > MAX_UNPARSED_SHARE) {
      const sample = ingest.blocks.find((b) => b.url.includes("watch?v="))?.timeRaw ?? "";
      throw new TakeoutError(
        "unsupported-format",
        `Could not read ${cls.unparsedDates}/${cls.videoEntries} timestamps (e.g. "${sample}")`
      );
    }
    onProgress?.({ stage: "compute", pct: 0.9, events: cls.events.length });
    const built = buildDataset(cls.events, { includeRegularYt: true });
    this.blocks = ingest.blocks;
    this.year = built.dataset.meta.year;
    onProgress?.({ stage: "done", pct: 1, events: cls.events.length });

    return {
      dataset: built.dataset,
      info: {
        year: built.dataset.meta.year,
        ytmPlays: built.ytmPlays,
        regularYtPlays: built.regularYtPlays,
        sourceFiles: ingest.sourceFiles,
        historyEntriesFound: ingest.historyEntriesFound,
        coverage: built.coverage,
        unparsedDates: cls.unparsedDates,
      },
    };
  }

  /** Rebuild from kept blocks for the same year (so the toggle never switches years). */
  recompute(opts: { includeRegularYt: boolean }): WrappedDataset {
    if (!this.blocks || this.year === null) throw new TakeoutError("read-failed", "Nothing parsed yet");
    const cls = classifyEvents(this.blocks, opts.includeRegularYt);
    return buildDataset(cls.events, { includeRegularYt: opts.includeRegularYt, year: this.year }).dataset;
  }

  dispose() {
    this.blocks = null;
  }
}
