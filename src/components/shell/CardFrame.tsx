import type { ReactNode } from "react";

/**
 * Shows a 1080×1920 (or 1080×1350) card at a given scale. It only scales the
 * card; what the card renders stays untouched.
 */
export function CardFrame({
  scale,
  height = 1920,
  radius = 20,
  className = "",
  children,
}: {
  scale: number;
  height?: number;
  radius?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{ width: 1080 * scale, height: height * scale, borderRadius: radius }}
      className={`relative overflow-hidden shrink-0 bg-raised ${className}`}
    >
      <div
        style={{ width: 1080, height, transform: `scale(${scale})`, transformOrigin: "top left" }}
        className="absolute left-0 top-0"
      >
        {children}
      </div>
    </div>
  );
}
