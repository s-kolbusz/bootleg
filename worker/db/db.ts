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
}

/** D1 accepts at most 100 bound parameters per query. */
export function inChunks<T>(items: T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function d1Db(d1: D1Database): Db {
  let read = 0;
  return {
    async all<T>(sql: string, ...params: unknown[]) {
      const r = await d1.prepare(sql).bind(...params).all<T>();
      read += r.meta?.rows_read ?? 0;
      return r.results;
    },
    async run(sql: string, ...params: unknown[]) {
      const r = await d1.prepare(sql).bind(...params).run();
      read += r.meta?.rows_read ?? 0;
    },
    async batch(stmts) {
      if (stmts.length === 0) return;
      const rs = await d1.batch(stmts.map(([sql, p]) => d1.prepare(sql).bind(...p)));
      for (const r of rs) read += r.meta?.rows_read ?? 0;
    },
    rowsRead: () => read,
  };
}
