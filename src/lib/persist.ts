/**
 * Tiny IndexedDB key-value store for the last result (dataset + settings),
 * so a reload goes straight back to the player. No dependencies.
 */
import type { ColorwayId, ExportFormat, Lang, Tone, WrappedDataset } from "../types/wrapped";
import type { CardOverrides } from "./cards/pool";
import { clearExtract, createIdbStore, type KvStore } from "./extract/store";
import { clearEnrichPending } from "./enrich/pending";
import { clearEnrichment } from "./enrich/store";

const DB = "bis-store";
const STORE = "kv";
const KEY = "last-result";

export interface ShellSettings {
  lang: Lang;
  tone: Tone;
  colorwayId: ColorwayId;
  userName: string;
  autoAdvance: boolean;
  exportFormat: ExportFormat;
  coversEnabled: boolean;
  includeRegularYt: boolean;
}

export interface SavedResult {
  dataset: WrappedDataset;
  regularYtPlays: number;
  /** Whether `dataset` includes music from regular YouTube (needed after a reload, when there is no session). */
  includeRegularYt?: boolean;
  /** Cards the listener switched on or off (spec etap 3, ch. 4). Not part of the dataset, so a rebuild keeps them. */
  card_overrides?: CardOverrides;
  savedAt: number;
}

/** What every dataset rebuild saves: upload, year, regular YouTube, channels, enrichment. */
export interface Rebuilt {
  dataset: WrappedDataset;
  regularYtPlays: number;
  includeRegularYt: boolean;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no-idb"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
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

const idbKv: KvStore = {
  get: (k) => tx("readonly", (s) => s.get(k)),
  put: async (k, v) => void (await tx("readwrite", (s) => s.put(v, k))),
  delete: async (k) => void (await tx("readwrite", (s) => s.delete(k))),
};

/**
 * The last result. Writes run one at a time and each reads what is stored, so a
 * rebuild keeps the card overrides and an override change keeps the dataset.
 */
export function createResultStore(kv: KvStore) {
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.then(fn, fn);
    queue = p.catch(() => undefined);
    return p;
  };
  const read = async () => ((await kv.get(KEY)) as SavedResult | undefined) ?? null;
  return {
    load: () => serial(read),
    saveRebuild: (r: Rebuilt) =>
      serial(async () => {
        const prev = await read().catch(() => null);
        const next: SavedResult = { ...r, savedAt: Date.now() };
        if (prev?.card_overrides) next.card_overrides = prev.card_overrides;
        await kv.put(KEY, next);
      }),
    /** A new file upload: the overrides belonged to the previous file, so they go. */
    saveUpload: (r: Rebuilt) => serial(() => kv.put(KEY, { ...r, savedAt: Date.now() } satisfies SavedResult)),
    saveOverrides: (card_overrides: CardOverrides) =>
      serial(async () => {
        const prev = await read();
        if (prev) await kv.put(KEY, { ...prev, card_overrides, savedAt: Date.now() });
      }),
    clear: () => serial(() => kv.delete(KEY)),
  };
}

const results = createResultStore(idbKv);

export async function loadResult(): Promise<SavedResult | null> {
  try {
    return await results.load();
  } catch {
    return null;
  }
}

export async function saveRebuild(r: Rebuilt): Promise<void> {
  try {
    await results.saveRebuild(r);
  } catch {
    /* private mode or quota: the app still works, it just won't survive a reload */
  }
}

export async function saveUpload(r: Rebuilt): Promise<void> {
  try {
    await results.saveUpload(r);
  } catch {
    /* as above */
  }
}

export async function saveCardOverrides(o: CardOverrides): Promise<void> {
  try {
    await results.saveOverrides(o);
  } catch {
    /* as above */
  }
}

/** Removes the saved cards, the extraction result and the enrichment progress: the same button (D9). */
export async function clearResult(): Promise<void> {
  try {
    await results.clear();
  } catch {
    /* ignore */
  }
  await clearExtract();
  clearEnrichPending();
  await clearEnrichment(createIdbStore()).catch(() => {
    /* no IndexedDB */
  });
}

/* Settings are small and needed synchronously on first paint: localStorage. */
const SETTINGS_KEY = "bis_settings_v1";

export const DEFAULT_SETTINGS: ShellSettings = {
  lang: "pl",
  tone: "roast",
  colorwayId: "wrapped-mix",
  userName: "",
  autoAdvance: true,
  exportFormat: "stories",
  coversEnabled: true,
  includeRegularYt: true,
};

export function loadSettings(): ShellSettings {
  const s = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) Object.assign(s, JSON.parse(raw));
    else {
      // migrate the old per-key settings
      if (localStorage.getItem("ytm_wrapped_lang") === "en") s.lang = "en";
      if (localStorage.getItem("ytm_wrapped_tone_v2") === "classic") s.tone = "classic";
      const cw = localStorage.getItem("ytm_wrapped_colorway");
      if (cw) s.colorwayId = cw as ColorwayId;
      if (!localStorage.getItem("ytm_wrapped_lang") && navigator.language && !navigator.language.startsWith("pl"))
        s.lang = "en";
    }
  } catch {
    /* ignore */
  }
  return s;
}

export function saveSettings(s: ShellSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}


/* "Remember I'm waiting" for the Takeout email. */
const WAITING_KEY = "bis_waiting_since";
export const waiting = {
  get(): number | null {
    try {
      const v = Number(localStorage.getItem(WAITING_KEY));
      return Number.isFinite(v) && v > 0 ? v : null;
    } catch {
      return null;
    }
  },
  set(ts = Date.now()) {
    try {
      localStorage.setItem(WAITING_KEY, String(ts));
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      localStorage.removeItem(WAITING_KEY);
    } catch {
      /* ignore */
    }
  },
};

/* Where the setup wizard was left (steps 0–4), so coming back resumes there. */
const WIZARD_KEY = "bootleg_wizard_step";
export const wizardStep = {
  get(): number {
    try {
      const v = Number(localStorage.getItem(WIZARD_KEY));
      return Number.isInteger(v) && v >= 0 && v <= 4 ? v : 0;
    } catch {
      return 0;
    }
  },
  set(step: number) {
    try {
      localStorage.setItem(WIZARD_KEY, String(Math.max(0, Math.min(4, step))));
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      localStorage.removeItem(WIZARD_KEY);
    } catch {
      /* ignore */
    }
  },
};
