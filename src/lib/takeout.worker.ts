import { TakeoutError } from "./takeout/errors";
import { TakeoutEngine } from "./takeout/engine";
import { browserOEmbed } from "./extract/saved";
import { createIdbStore } from "./extract/store";
import { httpApi } from "./enrich/api";
import { loadSnapshot } from "./enrich/snapshot";
import { browserFetchImage } from "./enrich/images";
import type { WorkerRequest, WorkerResponse } from "./takeout/protocol";

// a worker made from a blob: URL cannot resolve relative URLs, so the API base is the page origin
const engine = new TakeoutEngine(undefined, browserOEmbed(), {
  api: httpApi(self.location.origin),
  kv: createIdbStore(),
  fetchImage: browserFetchImage,
  snapshot: () => loadSnapshot((...a) => fetch(...a), self.location.origin),
});
const post = (msg: WorkerResponse) => (self as unknown as { postMessage(m: WorkerResponse): void }).postMessage(msg);

function errorPayload(id: number, err: unknown): WorkerResponse {
  if (err instanceof TakeoutError) return { type: "error", id, code: err.code, message: err.message };
  if (err instanceof RangeError) return { type: "error", id, code: "too-large", message: err.message };
  return { type: "error", id, code: "read-failed", message: err instanceof Error ? err.message : String(err) };
}

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    if (msg.type === "parse") {
      const res = await engine.parse(msg.files, { onProgress: (p) => post({ type: "progress", id: msg.id, progress: p }) });
      post({ type: "parsed", id: msg.id, dataset: res.dataset, info: res.info });
      // titles of saved, never played videos from oEmbed: background work that does not change the cards
      engine.completeSaved().catch(() => {});
    } else if (msg.type === "load") {
      const r = await engine.load();
      post(r ? { type: "parsed", id: msg.id, ...r } : { type: "none", id: msg.id });
    } else if (msg.type === "recompute") {
      post({ type: "recomputed", id: msg.id, dataset: await engine.recompute({ includeRegularYt: msg.includeRegularYt }) });
    } else if (msg.type === "enrich" || msg.type === "resume") {
      const onState = (state: import("./enrich/client").EnrichState) => post({ type: "enrich-state", id: msg.id, state });
      const onDataset = (dataset: import("../types/wrapped").WrappedDataset) => post({ type: "enriched", id: msg.id, dataset });
      const opts = { includeRegularYt: msg.includeRegularYt, enabled: msg.enabled };
      let ran = true;
      if (msg.type === "enrich") await engine.enrich(onState, onDataset, opts);
      else ran = await engine.resume(onState, onDataset, { ...opts, extractId: msg.extractId });
      post({ type: "enrich-end", id: msg.id, ran });
    } else if (msg.type === "choices") {
      post({ type: "choices", id: msg.id, choices: await engine.choices() });
    } else if (msg.type === "set-year") {
      post({ type: "changed", id: msg.id, ...(await engine.setYear(msg.year, { includeRegularYt: msg.includeRegularYt })) });
    } else if (msg.type === "set-exclusions") {
      post({ type: "changed", id: msg.id, ...(await engine.setExclusions(msg.channels, { includeRegularYt: msg.includeRegularYt })) });
    } else if (msg.type === "show-now") {
      post({ type: "shown", id: msg.id, dataset: await engine.showNow({ includeRegularYt: msg.includeRegularYt }) });
    }
  } catch (err) {
    post(errorPayload(msg.id, err));
  }
};
