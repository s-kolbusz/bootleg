import { describe, expect, it } from "vitest";
import { guard, type GuardEnv } from "./guard";

const env = (ok = true): GuardEnv => ({ RATE: { limit: async () => ({ success: ok }) } });
const req = (method: string, path: string, origin?: string) =>
  new Request(`https://bootleg.kolbusz.xyz${path}`, {
    method,
    headers: origin ? { Origin: origin } : {},
    body: method === "POST" ? "{}" : undefined,
  });

describe("guard", () => {
  it("rejects GET on data endpoints", async () => {
    expect((await guard(req("GET", "/api/enrich/artists"), env()))?.status).toBe(405);
  });
  it("rejects a foreign origin", async () => {
    expect((await guard(req("POST", "/api/enrich/artists", "https://evil.example"), env()))?.status).toBe(403);
  });
  it("lets the site and local wrangler dev through", async () => {
    expect(await guard(req("POST", "/api/enrich/artists", "https://bootleg.kolbusz.xyz"), env())).toBeNull();
    expect(await guard(req("POST", "/api/enrich/artists", "http://localhost:8787"), env())).toBeNull();
    // wrangler dev rewrites a localhost Origin to the route host over http
    expect(await guard(req("POST", "/api/enrich/artists", "http://bootleg.kolbusz.xyz"), env())).toBeNull();
  });
  it("lets GET on the public list through without an origin", async () => {
    expect(await guard(req("GET", "/api/enrich/known"), env())).toBeNull();
  });
  it("answers 429 when the rate limiter says no", async () => {
    expect((await guard(req("POST", "/api/enrich/artists", "https://bootleg.kolbusz.xyz"), env(false)))?.status).toBe(429);
  });
  it("lets the admin token through without origin or rate limit, and rejects a wrong one", async () => {
    const e = { ...env(false), ADMIN_TOKEN: "s3cret" };
    const admin = (token: string) =>
      new Request("https://bootleg.kolbusz.xyz/api/enrich/artists", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" });
    expect(await guard(admin("s3cret"), e)).toBeNull();
    expect((await guard(admin("wrong"), e))?.status).toBe(403);
    expect((await guard(admin(""), { ...env(), ADMIN_TOKEN: "" }))?.status).toBe(403);
  });
});
