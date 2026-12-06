/** Shared plumbing for the source clients: injected fetch, one User-Agent, JSON or null. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export const USER_AGENT = "Bootleg/1.0 ( https://bootleg.kolbusz.xyz )";

/** Thrown when a source says its daily or monthly quota is used up. */
export class QuotaError extends Error {
  constructor(public readonly source: string) {
    super(`${source} quota exceeded`);
  }
}

/** Thrown on a temporary failure (429, 5xx, network) so the queue retries later. */
export class SourceError extends Error {}

export async function getJson<T>(f: Fetch, url: string): Promise<T | null> {
  let res: Response;
  try {
    res = await f(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  } catch (e) {
    throw new SourceError(String(e));
  }
  if (res.status === 429 || res.status >= 500) throw new SourceError(`${res.status} ${url.split("?")[0]}`);
  if (res.status === 404) return null;
  if (!res.ok) return null;
  return (await res.json()) as T;
}

export const qs = (params: Record<string, string | number>) =>
  Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
