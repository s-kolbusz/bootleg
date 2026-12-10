/**
 * Brings a local memory.sqlite to the current schema (worker/db/migrations), the
 * same files wrangler applies to D1. Scripts refuse an older file until this ran.
 *
 *   pnpm memory:migrate [--db …]
 */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { migrate, schemaVersion } from "../worker/test/sqlite";
import { memoryPath, withLock } from "./memoryPath";

export function migrateLocal(path: string): { from: number; to: number } {
  const db = new DatabaseSync(path);
  try {
    const from = schemaVersion(db);
    return { from, to: migrate(db, from) };
  } finally {
    db.close();
  }
}

if (process.argv[1] && /migrate-local\.ts$/.test(process.argv[1])) {
  const path = memoryPath(process.argv.slice(2));
  if (!existsSync(path)) {
    console.error(`brak pamięci ${path}`);
    process.exit(1);
  }
  withLock(path, async () => migrateLocal(path)).then(
    (r) => console.log(`${path}: schemat ${r.from} → ${r.to}`),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
  );
}
