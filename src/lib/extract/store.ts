/**
 * The extraction result in IndexedDB (spec S12, D9). A different
 * schemaVersion loads as null: the app asks for a new upload.
 */
import type { ExtractResult } from "./types";

export interface KvStore {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

const KEY = "extract-result";

export function createMemoryStore(): KvStore {
  const m = new Map<string, unknown>();
  return {
    get: async (k) => structuredClone(m.get(k)),
    put: async (k, v) => void m.set(k, structuredClone(v)),
    delete: async (k) => void m.delete(k),
  };
}

const DB = "bootleg-extract";
const STORE = "kv";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no-idb"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export function createIdbStore(): KvStore {
  return {
    get: (k) => idb("readonly", (s) => s.get(k)),
    put: async (k, v) => void (await idb("readwrite", (s) => s.put(v, k))),
    delete: async (k) => void (await idb("readwrite", (s) => s.delete(k))),
  };
}

export function createExtractStore(kv: KvStore) {
  const loadExtract = async (): Promise<ExtractResult | null> => {
    try {
      const r = (await kv.get(KEY)) as ExtractResult | undefined;
      return r && r.schemaVersion === 1 ? r : null;
    } catch {
      return null;
    }
  };
  return {
    saveExtract: (r: ExtractResult) => kv.put(KEY, r),
    loadExtract,
    clearExtract: async () => {
      try {
        await kv.delete(KEY);
      } catch {
        /* nothing stored */
      }
    },
    /** One-click channel exclusions; later stages skip these channels, extraction is not repeated. */
    setExclusions: async (channels: string[]) => {
      const r = await loadExtract();
      if (r) await kv.put(KEY, { ...r, exclusions: { channels } });
    },
  };
}

const defaultStore = createExtractStore(createIdbStore());
export const saveExtract = defaultStore.saveExtract;
export const loadExtract = defaultStore.loadExtract;
export const clearExtract = defaultStore.clearExtract;
export const setExclusions = defaultStore.setExclusions;
