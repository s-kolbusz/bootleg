/** Db on node:sqlite with the production schema, for tests only. */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Db } from "../db/db";

const DIR = new URL("../db/migrations/", import.meta.url);
const SCHEMA = readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(f, DIR), "utf8"))
  .join("\n");

/** Test Db; `plans` collects SQLite's query plan for every SELECT that reads the queue. */
export function sqliteDb(path = ":memory:", o: { plans?: boolean } = {}): Db & { plans: string[]; exec(sql: string): void } {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  let read = 0;
  let written = 0;
  const p = (params: unknown[]) => params.map((x) => (x === undefined ? null : x)) as SQLInputValue[];
  const plans: string[] = [];
  return {
    plans,
    /** Raw DatabaseSync.exec: several statements at once, no counting. */
    exec: (sql: string) => db.exec(sql),
    async all<T>(sql: string, ...params: unknown[]) {
      if (o.plans !== false && /^\s*SELECT/i.test(sql) && /FROM queue\b/.test(sql)) {
        const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...p(params)) as { detail: string }[];
        plans.push(`${sql}\n  ${plan.map((r) => r.detail).join("\n  ")}`);
      }
      const rows = db.prepare(sql).all(...p(params)) as T[];
      read += rows.length;
      return rows;
    },
    async run(sql: string, ...params: unknown[]) {
      written += Number(db.prepare(sql).run(...p(params)).changes);
    },
    async batch(stmts) {
      db.exec("BEGIN");
      try {
        for (const [sql, params] of stmts) written += Number(db.prepare(sql).run(...p(params)).changes);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    rowsRead: () => read,
    rowsWritten: () => written,
    sizeBytes: () => null,
  };
}
