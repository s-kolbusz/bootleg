import { BRAND } from "../config/brand";
import { BrandGlyph } from "./shell/Wordmark";
import type { ReactNode } from "react";
import type { ExportFormat, Lang, PosterPalette } from "../types/wrapped";

interface StoryCanvasProps {
  theme: PosterPalette;
  lang: Lang;
  slideIndex: number;
  totalSlides: number;
  backdrop?: ReactNode;
  format?: ExportFormat;
  /** Year the card summarizes (data.meta.year). */
  year?: number;
  children: ReactNode;
}

export function YtMusicDisc({
  fill = "#FF1E42",
  ringColor = "#FFFFFF",
  size = 48,
}: {
  fill?: string;
  ringColor?: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="24" cy="24" r="23" fill={fill} />
      <circle cx="24" cy="24" r="15.2" stroke={ringColor} strokeWidth="2.4" strokeOpacity="0.95" />
      <path d="M20.5 17.2L31.5 24L20.5 30.8V17.2Z" fill={ringColor} />
    </svg>
  );
}

export function StoryCanvas({
  theme,
  lang,
  slideIndex,
  totalSlides,
  backdrop,
  format = "stories",
  year = 2026,
  children,
}: StoryCanvasProps) {
  const isCarousel = format === "carousel";

  const headerPadTop = isCarousel ? 48 : 184;
  const footerPadBottom = isCarousel ? 44 : 176;

  const innerPoster = (
    <>
      {/* Top IG-safe header */}
      <header
        style={{ paddingTop: headerPadTop, paddingLeft: 72, paddingRight: 72 }}
        className="relative z-10 flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-3.5">
          <YtMusicDisc
            fill={theme.isLight ? "#FF1E42" : theme.accent}
            ringColor="#FFFFFF"
            size={46}
          />
          <div className="flex flex-col">
            <span className="font-display text-[27px] font-black tracking-tight leading-none">
              YouTube Music
            </span>
            <span
              style={{ color: theme.textMuted }}
              className="text-[16px] font-bold tracking-[0.06em] uppercase mt-1"
            >
              {year} Wrapped
            </span>
          </div>
        </div>

        <div
          style={{
            backgroundColor: theme.isLight ? "#111216" : "rgba(255,255,255,0.12)",
            color: "#FFFFFF",
          }}
          className="rounded-full px-5 py-2 font-display text-[19px] font-extrabold tracking-[0.06em] uppercase tabular-nums"
        >
          {String(slideIndex + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
        </div>
      </header>

      {/* Main poster content */}
      <main
        style={{ paddingLeft: 72, paddingRight: 72, paddingTop: 24, paddingBottom: 20 }}
        className="relative z-10 flex-1 flex flex-col min-h-0"
      >
        {children}
      </main>

      {/* Bottom footer with crisp hairline */}
      <footer
        style={{
          paddingLeft: 72,
          paddingRight: 72,
          paddingBottom: footerPadBottom,
        }}
        className="relative z-10 shrink-0"
      >
        <div
          style={{
            borderColor: theme.isLight ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.14)",
          }}
          className="pt-5 border-t flex items-center justify-between"
        >
          <span style={{ color: theme.textMuted }} className="inline-flex items-center gap-2.5">
            <BrandGlyph size={30} />
            <span className="font-display text-[28px] font-extrabold tracking-[-0.03em] leading-none">
              {BRAND.name.toLowerCase()}
            </span>
          </span>

          <span
            style={{ color: theme.textMuted }}
            className="text-[18px] font-bold"
          >
            {lang === "pl" ? "Dane z Twojego konta" : "From your listening history"}
          </span>
        </div>
      </footer>
    </>
  );

  if (isCarousel) {
    return (
      <div
        style={{
          width: 1080,
          height: 1350,
          backgroundColor: theme.bg,
          color: theme.text,
        }}
        className="relative overflow-hidden select-none flex items-center justify-center font-sans"
      >
        {backdrop}
        <div className="story-noise pointer-events-none absolute inset-0 opacity-65" />
        <div
          style={{
            width: 1080,
            height: 1560,
            transform: "scale(0.84)",
            transformOrigin: "center center",
          }}
          className="relative z-10 shrink-0 flex flex-col"
        >
          {innerPoster}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        backgroundColor: theme.bg,
        color: theme.text,
      }}
      className="relative overflow-hidden select-none flex flex-col font-sans"
    >
      {/* Kinetic geometric backdrop */}
      {backdrop}

      {/* Static grain */}
      <div className="story-noise pointer-events-none absolute inset-0 opacity-65" />

      {innerPoster}
    </div>
  );
}
