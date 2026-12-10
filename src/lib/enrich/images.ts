/**
 * Photos and covers are stored in the dataset as data URLs, as with the old covers
 * before: the cards then work offline after a reload and export to images
 * without cross-origin fetches. Deezer pictures are asked for at 500 px.
 */
export type FetchImage = (url: string) => Promise<string | null>;

const IMAGE_FIELDS = new Set(["image", "cover"]);
const smaller = (url: string) => url.replace(/\/1000x1000-(\d{6}-\d+-\d+-\d+)\.jpg$/, "/500x500-$1.jpg");

/** A copy of `value` with every http(s) `image`/`cover` string replaced by a data URL (null when it fails). */
export async function inlineImages<T>(value: T, fetchImage: FetchImage): Promise<T> {
  const cache = new Map<string, Promise<string | null>>();
  const get = (url: string) => {
    let p = cache.get(url);
    if (!p) {
      p = fetchImage(smaller(url)).catch(() => null);
      cache.set(url, p);
    }
    return p;
  };
  const walk = async (v: unknown): Promise<unknown> => {
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        out[k] = IMAGE_FIELDS.has(k) && typeof x === "string" && /^https?:\/\//.test(x) ? await get(x) : await walk(x);
      }
      return out;
    }
    return v;
  };
  return (await walk(value)) as T;
}

/** Browser/worker image fetch → data URL. */
export const browserFetchImage: FetchImage = async (url) => {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};
