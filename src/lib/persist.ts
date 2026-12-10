/**
 * Tiny IndexedDB key-value store for the last result (dataset + settings),
 * so a reload goes straight back to the player. No dependencies.
 */
import type { ColorwayId, ExportFormat, Lang, Tone, WrappedDataset } from "../types/wrapped";
import { clearExtract, createIdbStore } from "./extract/store";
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
  savedAt: number;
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

export async function loadResult(): Promise<SavedResult | null> {
  try {
    return ((await tx("readonly", (s) => s.get(KEY))) as SavedResult | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveResult(r: SavedResult): Promise<void> {
  try {
    await tx("readwrite", (s) => s.put(r, KEY));
  } catch {
    /* private mode or quota: the app still works, it just won't survive a reload */
  }
}

/** Removes the saved cards, the extraction result and the enrichment progress: the same button (D9). */
export async function clearResult(): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(KEY));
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
