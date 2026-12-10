/**
 * The single queue object (spec W5): asks the sources at their own pace and
 * writes raw facts to D1. API requests call kick() after enqueueing; the alarm
 * then works through the queue one item at a time and sleeps when nothing is
 * due, waking for the earliest retry (or the YouTube quota reset).
 */
import { DurableObject } from "cloudflare:workers";
import { d1Db } from "../db/db";
import type { Env } from "../env";
import { recordUsage } from "../api/limits";
import { cleanup, kickAlarmAt, nextUtcMidnight, Pacer, processOne, queueWritePaused } from "./process";

const DAY = 86_400_000;

export class EnrichQueue extends DurableObject<Env> {
  private readonly pacer = new Pacer();

  /** Start the alarm loop now unless it is already running (see kickAlarmAt). */
  async kick(): Promise<void> {
    const at = kickAlarmAt(await this.ctx.storage.getAlarm(), Date.now());
    if (at !== null) await this.ctx.storage.setAlarm(at);
  }

  async alarm(): Promise<void> {
    // paused: no work and no next alarm; a kick() after resuming starts it again
    if (this.env.QUEUE_PAUSED === "1") return;
    const db = d1Db(this.env.DB);
    const now = Date.now();
    const lastCleanup = (await this.ctx.storage.get<number>("lastCleanup")) ?? 0;
    if (now - lastCleanup > DAY) {
      await cleanup(db, now);
      await this.ctx.storage.put("lastCleanup", now);
    }
    let result: "done" | "idle" | "limit" = "done";
    try {
      result = await processOne(db, (url, init) => fetch(url, init), this.env, this.pacer, now);
    } catch (e) {
      console.log(JSON.stringify({ event: "queue-error", message: e instanceof Error ? e.message.slice(0, 200) : "unknown" }));
    }
    await recordUsage(db, now).catch(() => {});
    // over the day's write budget: sleep until a minute past 00:00 UTC instead of polling
    if (result === "limit" && (await queueWritePaused(db, Date.now()))) {
      await this.ctx.storage.setAlarm(nextUtcMidnight(Date.now()) + 60_000);
      return;
    }
    if (result === "done") {
      await this.ctx.storage.setAlarm(Date.now() + 200);
      return;
    }
    const next = await db.all<{ t: number | null }>("SELECT MIN(next_try) AS t FROM queue");
    const t = next[0]?.t;
    if (t != null) await this.ctx.storage.setAlarm(Math.max(t, Date.now() + 1000));
  }
}
