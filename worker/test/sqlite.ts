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

export function sqliteDb(): Db {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  let read = 0;
  const p = (params: unknown[]) => params.map((x) => (x === undefined ? null : x)) as SQLInputValue[];
  return {
    async all<T>(sql: string, ...params: unknown[]) {
      const rows = db.prepare(sql).all(...p(params)) as T[];
      read += rows.length;
      return rows;
    },
    async run(sql: string, ...params: unknown[]) {
      db.prepare(sql).run(...p(params));
    },
    async batch(stmts) {
      db.exec("BEGIN");
      try {
        for (const [sql, params] of stmts) db.prepare(sql).run(...p(params));
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    rowsRead: () => read,
  };
}
