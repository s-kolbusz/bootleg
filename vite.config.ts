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
  };
  return {
    name: "brand-html",
    transformIndexHtml(html) {
      return html.replace(/%(BRAND_[A-Z_]+)%/g, (m, key: string) => vars[key] ?? m);
    },
  };
}

export default defineConfig({
  plugins: [brandHtml(), react(), tailwindcss()],
});
