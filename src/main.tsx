/*! Bootleg · (c) 2026 Sebastian Kolbusz · https://bootleg.kolbusz.xyz · PolyForm Strict 1.0.0 · ref ad133d42 */
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// Dev-only card gallery (/#gallery). In a normal production build this branch is
// dead code and the gallery chunk is not emitted; set VITE_GALLERY=1 to include it.
const galleryEnabled = import.meta.env.DEV || import.meta.env.VITE_GALLERY === "1";
const Gallery = galleryEnabled ? lazy(() => import("./gallery/Gallery")) : null;
const showGallery = Gallery !== null && window.location.hash.startsWith("#gallery");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {showGallery && Gallery ? (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>
);
