import { BRAND } from "../../config/brand";

/**
 * Shell mark: a lowercase "b" whose bowl is a record (ring + spindle hole).
 * A bootleg is a record that was never meant to be released.
 * Neutral on purpose: colour on screen comes from the cards, not the logo.
 */
export function BrandGlyph({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="3.6" y="2" width="3.4" height="20" rx="1.4" fill="currentColor" />
      <circle cx="12.4" cy="14.6" r="5.9" fill="none" stroke="currentColor" strokeWidth="3.2" />
      <circle cx="12.4" cy="14.6" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ size = "md" }: { size?: "sm" | "md" }) {
  const glyph = size === "sm" ? 18 : 20;
  return (
    <span className="inline-flex items-center gap-1.5 text-ink">
      <BrandGlyph size={glyph} />
      <span
        className={`font-display font-extrabold tracking-[-0.03em] leading-none ${
          size === "sm" ? "text-[18px]" : "text-[20px]"
        }`}
      >
        {BRAND.name.toLowerCase()}
      </span>
    </span>
  );
}
