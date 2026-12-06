/**
 * Request guard for /api/enrich/* (spec W4.5). The Origin check only keeps
 * copies of the site from using the API by accident (curl ignores it); the
 * rate limiter makes bulk scraping of the shared memory slow. The limiter key
 * is the client IP, held only inside the limiter, never stored by us.
 */
export interface GuardEnv {
  RATE: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

const ALLOWED = new Set(["https://bootleg.kolbusz.xyz", "http://localhost:8787", "http://localhost:5173"]);
const PUBLIC_GET = new Set(["/api/enrich/known"]);

export async function guard(req: Request, env: GuardEnv): Promise<Response | null> {
  const path = new URL(req.url).pathname;
  if (req.method === "GET" && PUBLIC_GET.has(path)) return null;
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED.has(origin)) return new Response("Forbidden", { status: 403 });
  const { success } = await env.RATE.limit({ key: req.headers.get("CF-Connecting-IP") ?? "local" });
  if (!success) return new Response("Too many requests", { status: 429, headers: { "Retry-After": "10" } });
  return null;
}
