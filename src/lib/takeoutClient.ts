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

function parseInWorker(files: File[], opts: ParseOptions): Promise<TakeoutSession> {
  const { onProgress, signal } = opts;
  let worker: Worker | null = new Worker(new URL("./takeout.worker.ts", import.meta.url), { type: "module" });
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
