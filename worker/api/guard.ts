/**
 * Request guard for /api/enrich/* (spec W4.5). The Origin check only keeps
 * copies of the site from using the API by accident (curl ignores it); the
 * rate limiter makes bulk scraping of the shared memory slow. The limiter key
 * is the client IP, held only inside the limiter, never stored by us.
 */
export interface GuardEnv {
  RATE: { limit(o: { key: string }): Promise<{ success: boolean }> };
  ADMIN_TOKEN?: string;
}

/** Seeding (plan task 9) sends `Authorization: Bearer <ADMIN_TOKEN>`: no origin check, no rate limit, batches up to 1 000. */
export function isAdmin(req: Request, env: { ADMIN_TOKEN?: string }): boolean {
  const token = env.ADMIN_TOKEN;
  const got = req.headers.get("Authorization") ?? "";
  if (!token) return false;
  const want = `Bearer ${token}`;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

const ALLOWED = new Set(["https://bootleg.kolbusz.xyz", "http://bootleg.kolbusz.xyz", "http://localhost:8787", "http://localhost:5173"]);
const PUBLIC_GET = new Set(["/api/enrich/known"]);

export async function guard(req: Request, env: GuardEnv): Promise<Response | null> {
  const path = new URL(req.url).pathname;
  if (req.method === "GET" && PUBLIC_GET.has(path)) return null;
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (isAdmin(req, env)) return null;
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED.has(origin)) return new Response("Forbidden", { status: 403 });
  const { success } = await env.RATE.limit({ key: req.headers.get("CF-Connecting-IP") ?? "local" });
  if (!success) return new Response("Too many requests", { status: 429, headers: { "Retry-After": "10" } });
  return null;
}
