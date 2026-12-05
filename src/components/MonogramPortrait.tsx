import { initialsOf } from "../cards/cardData";
import type { PosterPalette } from "../types/wrapped";

/**
 * Full-bleed placeholder for a missing artist photo (covers off / offline):
 * the same accent → secondary gradient as MediaAvatar's initials, at poster
 * scale, with oversized initials. Fills its (relative) parent.
 */
export function MonogramPortrait({
  name,
  theme,
  fontSize,
  align = "center",
}: {
  name: string;
  theme: PosterPalette;
  /** Initials size in px. */
  fontSize: number;
  /** Vertical placement of the initials (keep them clear of a caption at the bottom). */
  align?: "center" | "top";
}) {
  return (
    <div
      aria-hidden="true"
      style={{ background: `linear-gradient(135deg, ${theme.accent} 0%, ${theme.secondary} 100%)` }}
      className={`absolute inset-0 flex justify-center overflow-hidden ${align === "top" ? "items-start" : "items-center"}`}
    >
      <span
        style={{
          fontSize,
          color: theme.accentText,
          opacity: 0.9,
          paddingTop: align === "top" ? Math.round(fontSize * 0.18) : 0,
        }}
        className="font-display font-black leading-none tracking-[-0.06em] select-none"
      >
        {initialsOf(name)}
      </span>
    </div>
  );
}
