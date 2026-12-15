/**
 * Public API for reading a Google Takeout in the browser.
 *
 * Parsing runs in a Web Worker; only the watch-history entry of each zip is
 * read (central directory + that entry, in slices). The worker keeps the parsed
 * history so `recompute` can rebuild the dataset without touching the file.
 * Where Worker is unavailable (tests, Node) the same engine runs inline.
 */
import type { WrappedDataset } from "../types/wrapped";
import type { EnrichState } from "./enrich/client";
import type { Changed, Choices, ParseProgress, ParseStage, SessionInfo, TakeoutEngine } from "./takeout/engine";
import { TakeoutError, type TakeoutErrorCode } from "./takeout/errors";
import type { WorkerCall, WorkerRequest, WorkerResponse } from "./takeout/protocol";
import workerUrl from "./takeout.worker.ts?worker&url";

export { TakeoutError };
export type { Changed, Choices, EnrichState, ParseProgress, ParseStage, SessionInfo, TakeoutErrorCode };

export interface EnrichOptions {
  includeRegularYt: boolean;
  /** Settings toggle; off = no request to /api/enrich. */
  enabled: boolean;
}

/** The enrichment side of a session (spec W10). */
export interface EnrichSession {
  /** Runs until every queue is settled, a limit, an error or dispose(); onDataset gets new cards. */
  enrich(onState: (s: EnrichState) => void, onDataset: (d: WrappedDataset) => void, opts: EnrichOptions): Promise<void>;
  /** Partial cards now (they arrive through the running enrich's onDataset). */
  showNow(opts: { includeRegularYt: boolean }): Promise<void>;
  recompute(opts: { includeRegularYt: boolean }): Promise<WrappedDataset>;
  /** Years and suspect channels; null = the kept result cannot be loaded (a new upload is needed). */
  choices(): Promise<Choices | null>;
  /** Summarise another year (stops an enrichment of the old one; call enrich for the new one). */
  setYear(year: number, opts: { includeRegularYt: boolean }): Promise<Changed>;
  /** Replace the excluded channel IDs. */
  setExclusions(channels: string[], opts: { includeRegularYt: boolean }): Promise<Changed>;
  dispose(): void;
}

export interface TakeoutSession extends EnrichSession {
  /** Built with includeRegularYt = true. */
  dataset: WrappedDataset;
  info: SessionInfo;
  /** Rebuild for the same year from the history kept in memory. */
  recompute(opts: { includeRegularYt: boolean }): Promise<WrappedDataset>;
  /** Terminate the worker and free the kept history. */
  dispose(): void;
}

export interface ParseOptions {
  onProgress?: (p: ParseProgress) => void;
  signal?: AbortSignal;
}

const abortedError = () => new TakeoutError("aborted", "Aborted");

export function parseTakeout(files: File[], opts: ParseOptions = {}): Promise<TakeoutSession> {
  if (opts.signal?.aborted) return Promise.reject(abortedError());
  if (files.length === 0) return Promise.reject(new TakeoutError("not-takeout", "No files given"));
  if (typeof Worker === "undefined") return parseInline(files, opts);
  return parseInWorker(files, opts);
}

async function parseInline(files: File[], opts: ParseOptions): Promise<TakeoutSession> {
  // loaded lazily so the parsing code stays out of the main bundle
  const { TakeoutEngine: Engine } = await import("./takeout/engine");
  let engine: TakeoutEngine | null = new Engine();
  const res = await engine.parse(files, opts);
  return {
    dataset: res.dataset,
    info: res.info,
    recompute: async (o) => {
      if (!engine) throw abortedError();
      return engine.recompute(o);
    },
    choices: async () => (engine ? engine.choices() : null),
    setYear: async (year, o) => {
      if (!engine) throw abortedError();
      return engine.setYear(year, o);
    },
    setExclusions: async (channels, o) => {
      if (!engine) throw abortedError();
      return engine.setExclusions(channels, o);
    },
    // no worker, no enrichment environment: enrichment is a no-op inline
    enrich: async () => {},
    showNow: async () => {},
    dispose: () => {
      engine?.dispose();
      engine = null;
    },
  };
}

/**
 * The worker's code as a blob: URL, fetched once while online. Workers made
 * from it start without the network, so a second parse (another file, a
 * retry) also works offline. The dev server serves the worker as ES modules
 * with imports, so there we always load it by URL.
 */
let blobUrl: string | null = null;
let blobLoading: Promise<void> | null = null;
function loadWorkerCode() {
  if (import.meta.env.DEV || blobUrl || blobLoading || typeof fetch === "undefined") return;
  blobLoading = fetch(workerUrl)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    })
    .then((b) => {
      blobUrl = URL.createObjectURL(new Blob([b], { type: "text/javascript" }));
    })
    .catch(() => {
      blobLoading = null;
    });
}

const spawnWorker = () => new Worker(blobUrl ?? workerUrl, { type: "module" });

/** An idle worker started ahead of time, so parsing works even if the network is off by then. */
let warmWorker: Worker | null = null;
let warmInline: Promise<unknown> | null = null;

/**
 * Load the parser now (start an idle worker and keep its code, or fetch the
 * inline engine where there is no Worker). Call it when the upload step may be
 * near; after that a parse needs no network.
 */
export function warmTakeout(): void {
  if (typeof Worker === "undefined") {
    warmInline ??= import("./takeout/engine").catch(() => (warmInline = null));
    return;
  }
  loadWorkerCode();
  if (!warmWorker) {
    try {
      const w = spawnWorker();
      // a worker whose script failed to load would never answer: drop it
      w.addEventListener("error", () => {
        if (warmWorker !== w) return;
        warmWorker = null;
        w.terminate();
      });
      warmWorker = w;
    } catch {
      warmWorker = null;
    }
  }
}

/** Drop the idle worker started by warmTakeout (a running parse is not affected). */
export function coolTakeout(): void {
  warmWorker?.terminate();
  warmWorker = null;
}

function changedOf(r: WorkerResponse): Changed {
  if (r.type !== "changed") throw new TakeoutError("read-failed", "Unexpected worker reply");
  return { dataset: r.dataset, regularYtPlays: r.regularYtPlays, choices: r.choices };
}

/** One worker with request/response plumbing; streams (progress, enrichment) go to listeners by id. */
function connect(signal?: AbortSignal) {
  let worker: Worker | null = warmWorker ?? spawnWorker();
  if (warmWorker) {
    // keep one spare ready, so "try another file" also works offline
    warmWorker = null;
    warmTakeout();
  }
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: WorkerResponse) => void; reject: (e: TakeoutError) => void }>();
  const listeners = new Map<number, (msg: WorkerResponse) => void>();

  const terminate = (reason: TakeoutError) => {
    if (!worker) return;
    worker.terminate();
    worker = null;
    signal?.removeEventListener("abort", onAbort);
    for (const p of pending.values()) p.reject(reason);
    pending.clear();
    listeners.clear();
  };
  const onAbort = () => terminate(abortedError());
  signal?.addEventListener("abort", onAbort, { once: true });

  worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
    const msg = ev.data;
    if (msg.type === "progress" || msg.type === "enrich-state" || msg.type === "enriched") {
      listeners.get(msg.id)?.(msg);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    listeners.delete(msg.id);
    if (msg.type === "error") p.reject(new TakeoutError(msg.code, msg.message));
    else p.resolve(msg);
  };
  worker.onerror = (ev) => {
    ev.preventDefault();
    const text = String(ev.message || "");
    terminate(new TakeoutError(/memory|allocation|range/i.test(text) ? "too-large" : "read-failed", text || "Worker crashed"));
  };

  const call = (req: WorkerCall, listen?: (msg: WorkerResponse) => void) =>
    new Promise<WorkerResponse>((resolve, reject) => {
      if (!worker) {
        reject(abortedError());
        return;
      }
      const id = nextId++;
      pending.set(id, { resolve, reject });
      if (listen) listeners.set(id, listen);
      const msg: WorkerRequest = { ...req, id };
      worker.postMessage(msg);
    });

  const enrichStream = (onState: (s: EnrichState) => void, onDataset: (d: WrappedDataset) => void) => (msg: WorkerResponse) => {
    if (msg.type === "enrich-state") onState(msg.state);
    else if (msg.type === "enriched") onDataset(msg.dataset);
  };

  const session: EnrichSession = {
    recompute: async ({ includeRegularYt }) => {
      const r = await call({ type: "recompute", includeRegularYt });
      if (r.type !== "recomputed") throw new TakeoutError("read-failed", "Unexpected worker reply");
      return r.dataset;
    },
    choices: async () => {
      const r = await call({ type: "choices" });
      if (r.type !== "choices") throw new TakeoutError("read-failed", "Unexpected worker reply");
      return r.choices;
    },
    setYear: async (year, { includeRegularYt }) => changedOf(await call({ type: "set-year", year, includeRegularYt })),
    setExclusions: async (channels, { includeRegularYt }) => changedOf(await call({ type: "set-exclusions", channels, includeRegularYt })),
    enrich: async (onState, onDataset, opts) => {
      if (!opts.enabled) return;
      await call({ type: "enrich", ...opts }, enrichStream(onState, onDataset));
    },
    showNow: async ({ includeRegularYt }) => {
      await call({ type: "show-now", includeRegularYt });
    },
    dispose: () => terminate(abortedError()),
  };
  return { call, terminate, session, enrichStream };
}

function parseInWorker(files: File[], opts: ParseOptions): Promise<TakeoutSession> {
  const { onProgress, signal } = opts;
  const w = connect(signal);
  return w
    .call({ type: "parse", files }, (msg) => {
      if (msg.type === "progress") onProgress?.(msg.progress);
    })
    .then((res) => {
      if (res.type !== "parsed") throw new TakeoutError("read-failed", "Unexpected worker reply");
      return { dataset: res.dataset, info: res.info, ...w.session } satisfies TakeoutSession;
    })
    .catch((err) => {
      w.terminate(err instanceof TakeoutError ? err : abortedError());
      throw err;
    });
}

/**
 * The extract stored by an upload whose tab closed while enrichment waited,
 * before any cards were kept: a session as if just parsed, so the setup can
 * carry on enriching. null = nothing stored (or no worker).
 */
export async function loadKeptSession(): Promise<TakeoutSession | null> {
  if (typeof Worker === "undefined") return null;
  const w = connect();
  try {
    const res = await w.call({ type: "load" });
    if (res.type !== "parsed") {
      w.terminate(abortedError());
      return null;
    }
    return { dataset: res.dataset, info: res.info, ...w.session };
  } catch {
    w.terminate(abortedError());
    return null;
  }
}

/**
 * App opened with a kept result (spec W10): a worker loads the stored
 * extraction and continues an unfinished enrichment, or re-fetches genres
 * after a taxonomy change. Resolves when that run ends; `ran` false = nothing
 * to do (the worker is then closed). The returned session stays usable.
 */
export async function resumeEnrichment(
  opts: EnrichOptions & { extractId?: string },
  onState: (s: EnrichState) => void,
  onDataset: (d: WrappedDataset) => void,
  started?: (session: EnrichSession) => void
): Promise<{ ran: boolean; session: EnrichSession } | null> {
  if (!opts.enabled || typeof Worker === "undefined") return null;
  const w = connect();
  started?.(w.session);
  try {
    const res = await w.call({ type: "resume", ...opts }, w.enrichStream(onState, onDataset));
    const ran = res.type === "enrich-end" && res.ran;
    if (!ran) w.terminate(abortedError());
    return { ran, session: w.session };
  } catch {
    w.terminate(abortedError());
    return null;
  }
}

/**
 * A worker holding the kept result, for the "Customize" panel when no upload
 * happened in this visit. null = no worker here.
 */
export function openKeptSession(): EnrichSession | null {
  if (typeof Worker === "undefined") return null;
  return connect().session;
}
