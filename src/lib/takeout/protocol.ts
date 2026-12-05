import type { WrappedDataset } from "../../types/wrapped";
import type { ParseProgress, SessionInfo } from "./engine";
import type { TakeoutErrorCode } from "./errors";

export type WorkerCall = { type: "parse"; files: File[] } | { type: "recompute"; includeRegularYt: boolean };
export type WorkerRequest = WorkerCall & { id: number };

export type WorkerResponse =
  | { type: "progress"; id: number; progress: ParseProgress }
  | { type: "parsed"; id: number; dataset: WrappedDataset; info: SessionInfo }
  | { type: "recomputed"; id: number; dataset: WrappedDataset }
  | { type: "error"; id: number; code: TakeoutErrorCode; message: string };
