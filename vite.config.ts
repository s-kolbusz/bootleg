import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { BRAND } from "./src/config/brand";

/** Keeps index.html meta tags in sync with src/config/brand.ts (%BRAND_*% placeholders). */
function brandHtml(): Plugin {
  const vars: Record<string, string> = {
    BRAND_NAME: BRAND.name,
    BRAND_TAGLINE: BRAND.taglinePl,
    BRAND_DESCRIPTION: BRAND.descriptionPl,
    // Social previews need an absolute image URL: set SITE_URL (e.g. https://bootleg.example) when building for release.
    BRAND_SITE_URL: (process.env.SITE_URL ?? "").replace(/\/$/, ""),
  };
  return {
    name: "brand-html",
    transformIndexHtml(html) {
      return html.replace(/%(BRAND_[A-Z_]+)%/g, (m, key: string) => vars[key] ?? m);
    },
  };
}

/**
 * Keep dev-only files out of release builds: the card gallery's synthetic datasets (public/gallery)
 * and the demo's audio clips (public/media/audio), which nothing in the app plays and which are
 * copyrighted recordings we should not serve.
 */
function dropDevOnlyAssets(): Plugin {
  let outDir = "dist";
  return {
    name: "drop-dev-only-assets",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      if (process.env.VITE_GALLERY !== "1") rmSync(resolve(outDir, "gallery"), { recursive: true, force: true });
      rmSync(resolve(outDir, "media/audio"), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  plugins: [brandHtml(), dropDevOnlyAssets(), react(), tailwindcss()],
});
