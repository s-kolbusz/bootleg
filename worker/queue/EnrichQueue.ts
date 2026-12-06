/**
 * The single queue object (spec W5): asks the sources at their own pace and
 * writes raw facts to D1. Filled in by plan task 4.
 */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

export class EnrichQueue extends DurableObject<Env> {
  async alarm(): Promise<void> {}
}
