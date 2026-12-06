/**
 * YouTube Data API: real video lengths (D35). videos.list costs 1 unit for up
 * to 50 ids; the daily quota resets at midnight Pacific Time.
 */
import { QuotaError, SourceError, USER_AGENT, qs, type Fetch } from "./http";

export function parseIsoDuration(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m) return 0;
  const [d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + mi * 60 + s;
}

export async function ytDurations(f: Fetch, key: string, ids: string[]): Promise<Record<string, number>> {
  if (ids.length > 50) throw new Error("videos.list takes at most 50 ids");
  if (ids.length === 0) return {};
  let res: Response;
  try {
    res = await f(`https://www.googleapis.com/youtube/v3/videos?${qs({ part: "contentDetails", id: ids.join(","), key })}`, {
      headers: { "User-Agent": USER_AGENT },
    });
  } catch (e) {
    throw new SourceError(String(e));
  }
  if (res.status === 403) {
    const body = (await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null;
    if (body?.error?.errors?.some((e) => e.reason === "quotaExceeded" || e.reason === "dailyLimitExceeded")) throw new QuotaError("youtube");
    throw new SourceError("youtube 403");
  }
  if (res.status === 429 || res.status >= 500) throw new SourceError(`youtube ${res.status}`);
  if (!res.ok) return {};
  const body = (await res.json()) as { items?: { id: string; contentDetails?: { duration?: string } }[] };
  const out: Record<string, number> = {};
  for (const it of body.items ?? []) {
    const sec = parseIsoDuration(it.contentDetails?.duration ?? "");
    if (sec > 0) out[it.id] = sec;
  }
  return out;
}
