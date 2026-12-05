export type TakeoutErrorCode =
  | "no-history"
  | "not-takeout"
  | "unsupported-format"
  | "too-few-plays"
  | "too-large"
  | "read-failed"
  | "aborted";

/** Error with a stable code. `message` is for logs; the UI maps `code` to copy. */
export class TakeoutError extends Error {
  code: TakeoutErrorCode;
  constructor(code: TakeoutErrorCode, message?: string) {
    super(message ?? code);
    this.name = "TakeoutError";
    this.code = code;
  }
}

export function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && (err as { name?: string }).name === "AbortError");
}
