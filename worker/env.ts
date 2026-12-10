import type { EnrichQueue } from "./queue/EnrichQueue";

/** Bindings and secrets of the Bootleg Worker (wrangler.jsonc). */
export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1Database;
  QUEUE: DurableObjectNamespace<EnrichQueue>;
  RATE: RateLimit;
  /** Set only while the Last.fm Pro account is active (E11). */
  LASTFM_API_KEY?: string;
  YOUTUBE_API_KEY?: string;
  ADMIN_TOKEN?: string;
  /** "1" stops the queue's alarm (seeding runs locally, scripts/local-queue.ts); API answers keep working. */
  QUEUE_PAUSED?: string;
}
