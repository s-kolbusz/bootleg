import { BRAND } from "../../config/brand";
import type { Dict } from "../../i18n";

/** Hosts where no notice is shown: the original and local development. */
export function isOfficialHost(hostname: string): boolean {
  return hostname === BRAND.originHost || hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/**
 * Shown only when the app runs on someone else's domain (a copy of this repo).
 * The badge image is loaded from the original site, so copies show up in its logs.
 * On the original site nothing here renders and nothing is requested.
 */
export function OriginNotice({ t }: { t: Dict }) {
  if (typeof window === "undefined" || isOfficialHost(window.location.hostname)) return null;
  const href = `https://${BRAND.originHost}/?from=copy`;
  return (
    <a
      href={href}
      data-origin={BRAND.originId}
      className="fixed left-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-[60] inline-flex items-center gap-2 rounded-full border border-line-strong bg-raised/95 px-3 py-2 text-[13px] font-semibold text-ink shadow-lg backdrop-blur"
    >
      <img src={`https://${BRAND.originHost}/badge.svg`} width={16} height={16} alt="" />
      <span>
        {t.copyNotice} <span className="underline underline-offset-2">{BRAND.originHost}</span>
      </span>
    </a>
  );
}
