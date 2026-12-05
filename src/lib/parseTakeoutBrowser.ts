/**
 * Legacy entry point kept until the setup UI moves to `takeoutClient`.
 * New code should call `parseTakeout` from ./takeoutClient.
 */
import type { WrappedDataset } from "../types/wrapped";
import { parseTakeout, TakeoutError, type ParseStage, type TakeoutErrorCode } from "./takeoutClient";

const STAGE_PL: Record<ParseStage, string> = {
  unzip: "Szukam historii w archiwum...",
  read: "Czytam historię oglądania...",
  compute: "Liczę statystyki...",
  done: "Gotowe.",
};

/**
 * Temporary Polish copy for the old wizard, which shows `err.message` as is.
 * Worded so takeoutAdapter.ts's legacy message mapping still recognizes them;
 * the original code is also attached as `err.code`.
 */
const ERROR_PL: Record<TakeoutErrorCode, string> = {
  "no-history": "Nie znaleziono pliku historii oglądania w tym eksporcie Takeout.",
  "not-takeout": "Plik nie wygląda na archiwum zip ani historię z Google Takeout.",
  "unsupported-format": "Nierozpoznany format dat w historii. Spróbuj eksportu w formacie JSON.",
  "too-few-plays": "Za mało odsłuchów muzycznych, żeby policzyć podsumowanie.",
  "too-large": "Historia jest za duża dla tego urządzenia. Spróbuj na komputerze.",
  "read-failed": "Nie udało się odczytać pliku. Archiwum może być niepełne.",
  aborted: "Przerwano.",
};

async function readDatasetJson(file: File): Promise<WrappedDataset | null> {
  const head = (await file.slice(0, 64).text()).replace(/^\uFEFF/, "").trimStart();
  if (!head.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed && typeof parsed === "object" && "overview" in parsed && "top_artists" in parsed) return parsed as WrappedDataset;
  } catch {
    /* not a dataset */
  }
  return null;
}

export async function parseTakeoutFile(
  file: File,
  onProgress?: (msg: string) => void,
  options?: { includeRegularYt?: boolean }
): Promise<WrappedDataset> {
  const ready = await readDatasetJson(file);
  if (ready) return ready;

  let lastStage: ParseStage | null = null;
  try {
    const session = await parseTakeout([file], {
      onProgress: (p) => {
        if (p.stage !== lastStage) {
          lastStage = p.stage;
          onProgress?.(STAGE_PL[p.stage]);
        }
      },
    });
    try {
      return options?.includeRegularYt === false ? await session.recompute({ includeRegularYt: false }) : session.dataset;
    } finally {
      session.dispose();
    }
  } catch (err) {
    if (err instanceof TakeoutError) {
      const out = err.code === "too-large" ? new RangeError(ERROR_PL[err.code]) : new Error(ERROR_PL[err.code]);
      throw Object.assign(out, { code: err.code });
    }
    throw err;
  }
}
