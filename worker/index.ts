/**
 * Bootleg on Cloudflare Workers. Every path is served straight from the static assets
 * (see wrangler.jsonc); this code runs only for /badge.svg (run_worker_first).
 *
 * /badge.svg is requested only by copies of the app running on other domains: the
 * "unofficial copy" notice (src/components/shell/OriginNotice.tsx) loads it from the
 * original site. The original never requests it. We log the copy's origin (from the
 * Referer header, origin only, no IP, no path) so copies show up in Workers Logs.
 */
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const BADGE = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#FF1E42"/><g transform="translate(5.5 4.4) scale(2.3)"><rect x="3.6" y="2" width="3.4" height="20" rx="1.4" fill="#fff"/><circle cx="12.4" cy="14.6" r="5.9" fill="none" stroke="#fff" stroke-width="3.4"/><circle cx="12.4" cy="14.6" r="1.5" fill="#fff"/></g></svg>`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/badge.svg") {
      let origin: string | null = null;
      try {
        const ref = request.headers.get("Referer");
        if (ref) origin = new URL(ref).origin;
      } catch {
        origin = null;
      }
      if (origin && new URL(origin).hostname !== url.hostname) {
        console.log(JSON.stringify({ event: "copy-detected", origin }));
      }
      return new Response(BADGE, {
        headers: {
          "content-type": "image/svg+xml",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
