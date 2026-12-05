/**
 * Public API for reading a Google Takeout in the browser.
 *
 * Parsing runs in a Web Worker; only the watch-history entry of each zip is
 * read (central directory + that entry, in slices). The worker keeps the parsed
 * history so `recompute` can rebuild the dataset without touching the file.
 * Where Worker is unavailable (tests, Node) the same engine runs inline.
 */
import type { WrappedDataset } from "../types/wrapped";
import type { ParseProgress, ParseStage, SessionInfo, TakeoutEngine } from "./takeout/engine";
import { TakeoutError, type TakeoutErrorCode } from "./takeout/errors";
import type { WorkerCall, WorkerRequest, WorkerResponse } from "./takeout/protocol";
import workerUrl from "./takeout.worker.ts?worker&url";

export { TakeoutError };
export type { ParseProgress, ParseStage, SessionInfo, TakeoutErrorCode };

export interface TakeoutSession {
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

function parseInWorker(files: File[], opts: ParseOptions): Promise<TakeoutSession> {
  const { onProgress, signal } = opts;
  let worker: Worker | null = warmWorker ?? spawnWorker();
  if (warmWorker) {
    // keep one spare ready, so "try another file" also works offline
    warmWorker = null;
    warmTakeout();
  }
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: WorkerResponse) => void; reject: (e: TakeoutError) => void }>();

  const terminate = (reason: TakeoutError) => {
    if (!worker) return;
    worker.terminate();
    worker = null;
    signal?.removeEventListener("abort", onAbort);
    for (const p of pending.values()) p.reject(reason);
    pending.clear();
  };
  const onAbort = () => terminate(abortedError());
  signal?.addEventListener("abort", onAbort, { once: true });

  worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
    const msg = ev.data;
    if (msg.type === "progress") {
      onProgress?.(msg.progress);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.type === "error") p.reject(new TakeoutError(msg.code, msg.message));
    else p.resolve(msg);
  };
  worker.onerror = (ev) => {
    ev.preventDefault();
    const text = String(ev.message || "");
    terminate(new TakeoutError(/memory|allocation|range/i.test(text) ? "too-large" : "read-failed", text || "Worker crashed"));
  };

  const call = (req: WorkerCall) =>
    new Promise<WorkerResponse>((resolve, reject) => {
      if (!worker) {
        reject(abortedError());
        return;
      }
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const msg: WorkerRequest = { ...req, id };
      worker.postMessage(msg);
    });

  return call({ type: "parse", files })
    .then((res) => {
      if (res.type !== "parsed") throw new TakeoutError("read-failed", "Unexpected worker reply");
      const session: TakeoutSession = {
        dataset: res.dataset,
        info: res.info,
        recompute: async ({ includeRegularYt }) => {
          const r = await call({ type: "recompute", includeRegularYt });
          if (r.type !== "recomputed") throw new TakeoutError("read-failed", "Unexpected worker reply");
          return r.dataset;
        },
        dispose: () => terminate(abortedError()),
      };
      return session;
    })
    .catch((err) => {
      terminate(err instanceof TakeoutError ? err : abortedError());
      throw err;
    });
}
