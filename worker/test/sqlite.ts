/** Db on node:sqlite with the production schema, for tests only. */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Db } from "../db/db";

const DIR = new URL("../db/migrations/", import.meta.url);
/** Migration files in order; the schema version of a database is how many of them it has. */
export const MIGRATIONS = readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(f, DIR), "utf8"));

/**
 * The schema version of a local database: PRAGMA user_version, or 1 for a file made
 * before versions were kept (0001 tables, user_version 0), or 0 when it is empty.
 */
export function schemaVersion(db: DatabaseSync): number {
  const v = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (v > 0) return v;
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'artists'").get() ? 1 : 0;
}

/** Applies the migrations after `from` in one transaction and records the version. */
export function migrate(db: DatabaseSync, from = schemaVersion(db)): number {
  if (from >= MIGRATIONS.length) return from;
  db.exec("BEGIN");
  try {
    for (const sql of MIGRATIONS.slice(from)) db.exec(sql);
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return MIGRATIONS.length;
}

/** Test Db; `plans` collects SQLite's query plan for every SELECT that reads the queue. */
export function sqliteDb(path = ":memory:", o: { plans?: boolean } = {}): Db & { plans: string[]; exec(sql: string): void } {
  const db = new DatabaseSync(path);
  const v = schemaVersion(db);
  // a new database gets the whole schema; an older memory.sqlite is migrated only on purpose
  if (v === 0) migrate(db, 0);
  else if (v < MIGRATIONS.length) throw new Error(`${path}: schemat w wersji ${v} z ${MIGRATIONS.length}; najpierw pnpm memory:migrate`);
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
