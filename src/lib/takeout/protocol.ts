import type { WrappedDataset } from "../../types/wrapped";
import type { EnrichState } from "../enrich/client";
import type { Changed, Choices, ParseProgress, SessionInfo } from "./engine";
import type { TakeoutErrorCode } from "./errors";

export type WorkerCall =
  | { type: "parse"; files: File[] }
  /** The stored extract, answered like "parse" (or "none"). */
  | { type: "load" }
  | { type: "recompute"; includeRegularYt: boolean }
  /** Enrichment (spec W10): states and datasets stream back with the same id until "enrich-end". */
  | { type: "enrich"; includeRegularYt: boolean; enabled: boolean }
  | { type: "resume"; includeRegularYt: boolean; enabled: boolean; extractId?: string }
  | { type: "show-now"; includeRegularYt: boolean }
  /** Years and suspect channels of the kept result (loaded from the store when needed). */
  | { type: "choices" }
  | { type: "set-year"; year: number; includeRegularYt: boolean }
  | { type: "set-exclusions"; channels: string[]; includeRegularYt: boolean };
export type WorkerRequest = WorkerCall & { id: number };

export type WorkerResponse =
  | { type: "progress"; id: number; progress: ParseProgress }
  | { type: "parsed"; id: number; dataset: WrappedDataset; info: SessionInfo }
  | { type: "recomputed"; id: number; dataset: WrappedDataset }
  | { type: "enrich-state"; id: number; state: EnrichState }
  | { type: "enriched"; id: number; dataset: WrappedDataset }
  | { type: "enrich-end"; id: number; ran: boolean }
  | { type: "none"; id: number }
  | { type: "shown"; id: number; dataset: WrappedDataset | null }
  | { type: "choices"; id: number; choices: Choices | null }
  | ({ type: "changed"; id: number } & Changed)
  | { type: "error"; id: number; code: TakeoutErrorCode; message: string };
