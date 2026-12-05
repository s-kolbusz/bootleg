import type { PosterPalette } from "../types/wrapped";

interface MediaAvatarProps {
  src: string | null | undefined;
  name: string;
  size: number;
  theme: PosterPalette;
  rounded?: "full" | "2xl" | "3xl";
  className?: string;
}

export function MediaAvatar({
  src,
  name,
  size,
  theme,
  rounded = "2xl",
  className = "",
}: MediaAvatarProps) {
  const radiusClass =
    rounded === "full" ? "rounded-full" : rounded === "3xl" ? "rounded-[34px]" : "rounded-[22px]";

  const initials = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: theme.surfaceStrong,
        borderColor: theme.stroke,
      }}
      className={`relative shrink-0 overflow-hidden border-2 ${radiusClass} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          className="w-full h-full object-cover"
          loading="eager"
          decoding="sync"
        />
      ) : (
        <div
          style={{
            background: `linear-gradient(135deg, ${theme.accent}, ${theme.secondary})`,
            color: theme.accentText,
          }}
          className="w-full h-full flex items-center justify-center font-display font-black"
        >
          <span style={{ fontSize: Math.max(20, Math.round(size * 0.36)) }}>{initials}</span>
        </div>
      )}
    </div>
  );
}
