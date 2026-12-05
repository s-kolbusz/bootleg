import { BRAND } from "../../config/brand";

/**
 * Shell mark: a musical end-repeat sign (:‖), i.e. "play it again" / encore.
 * Neutral on purpose: colour on screen comes from the cards, not the logo.
 */
export function BrandGlyph({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="5.5" cy="9" r="1.9" />
      <circle cx="5.5" cy="15" r="1.9" />
      <rect x="10" y="3.5" width="1.9" height="17" rx="0.5" />
      <rect x="14.5" y="3.5" width="5" height="17" rx="0.8" />
    </svg>
  );
}

export function Wordmark({ size = "md" }: { size?: "sm" | "md" }) {
  const glyph = size === "sm" ? 18 : 20;
  return (
    <span className="inline-flex items-center gap-2 text-ink">
      <BrandGlyph size={glyph} />
      <span
        className={`font-display font-extrabold tracking-[-0.02em] leading-none ${
          size === "sm" ? "text-[17px]" : "text-[19px]"
        }`}
      >
        {BRAND.name.toLowerCase()}
      </span>
    </span>
  );
}
