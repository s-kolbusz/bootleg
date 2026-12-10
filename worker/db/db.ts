/**
 * The slice of D1 the enrichment code uses. Production wraps env.DB
 * (d1Db); tests use the same schema on node:sqlite (worker/test/sqlite.ts).
 */
export interface Db {
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<void>;
  batch(stmts: [string, unknown[]][]): Promise<void>;
  /** Rows read since this object was created (D1 meta.rows_read). */
  rowsRead(): number;
  /** Rows written since this object was created (D1 meta.rows_written; the free plan allows 100 000 a day). */
  rowsWritten(): number;
  /** Database size in bytes after the last query, when D1 reports it. */
  sizeBytes(): number | null;
}

/** D1 accepts at most 100 bound parameters per query. */
export function inChunks<T>(items: T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function d1Db(d1: D1Database): Db {
  let read = 0;
  let written = 0;
  let size: number | null = null;
  const count = (meta: { rows_read?: number; rows_written?: number; size_after?: number } | undefined) => {
    read += meta?.rows_read ?? 0;
    written += meta?.rows_written ?? 0;
    if (meta?.size_after) size = meta.size_after;
  };
  return {
    async all<T>(sql: string, ...params: unknown[]) {
      const r = await d1.prepare(sql).bind(...params).all<T>();
      count(r.meta);
      return r.results;
    },
    async run(sql: string, ...params: unknown[]) {
      const r = await d1.prepare(sql).bind(...params).run();
      count(r.meta);
    },
    async batch(stmts) {
      if (stmts.length === 0) return;
      const rs = await d1.batch(stmts.map(([sql, p]) => d1.prepare(sql).bind(...p)));
      for (const r of rs) count(r.meta);
    },
    rowsRead: () => read,
    rowsWritten: () => written,
    sizeBytes: () => size,
  };
}
