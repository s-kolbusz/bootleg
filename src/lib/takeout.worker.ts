import { TakeoutError } from "./takeout/errors";
import { TakeoutEngine } from "./takeout/engine";
import { browserOEmbed } from "./extract/saved";
import type { WorkerRequest, WorkerResponse } from "./takeout/protocol";

const engine = new TakeoutEngine(undefined, browserOEmbed());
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
    } else if (msg.type === "recompute") {
      post({ type: "recomputed", id: msg.id, dataset: engine.recompute({ includeRegularYt: msg.includeRegularYt }) });
    }
  } catch (err) {
    post(errorPayload(msg.id, err));
  }
};
