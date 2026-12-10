import { useRef, useState } from "react";
import { DeviceMobile, FileArchive, ImageSquare, ShieldCheck, UploadSimple, WifiSlash, X } from "@phosphor-icons/react";
import { SwitchRow } from "../components/shell/Switch";
import type { Dict } from "../i18n";

const ACCEPT =
  ".zip,.html,.htm,.json,application/zip,application/x-zip-compressed,application/octet-stream,text/html,application/json";

export type OS = "ios" | "android" | "other";

/* ---------------- Trust facts ---------------- */

const TRUST_ICONS = [DeviceMobile, ShieldCheck, ImageSquare];

export function TrustFacts({ t, size = "sm" }: { t: Dict; size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <ul className={`flex flex-col ${lg ? "gap-5" : "gap-4"}`}>
      {t.trust.items.map((it, i) => {
        const I = TRUST_ICONS[i];
        return (
          <li key={it.t} className="flex gap-3.5">
            <span
              aria-hidden="true"
              className={`shrink-0 grid place-items-center rounded-full bg-white/[0.06] shadow-[inset_0_0_0_1px_var(--color-line)] ${
                lg ? "w-11 h-11" : "w-9 h-9"
              }`}
            >
              <I size={lg ? 22 : 18} />
            </span>
            <span className="min-w-0 pt-0.5">
              <span className={`block font-display font-bold ${lg ? "text-[17px]" : "text-[15px]"}`}>{it.t}</span>
              <span className={`block mt-0.5 leading-snug text-muted text-pretty ${lg ? "text-[15px]" : "text-[13px]"}`}>{it.d}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function TrustFootnotes({ t }: { t: Dict }) {
  return (
    <div className="flex flex-col gap-1.5 text-[13px] leading-snug text-muted text-pretty">
      <p className="flex gap-2">
        <WifiSlash size={16} aria-hidden="true" className="shrink-0 mt-px" />
        <span>{t.trust.check}</span>
      </p>
      <p className="pl-6">{t.trust.stays}</p>
      <p className="pl-6">
        <a href="#privacy" className="inline-flex items-center min-h-[44px] text-[14px] font-semibold link-quiet">
          {t.privacy.more}
        </a>
      </p>
    </div>
  );
}

/* ---------------- Upload dock ---------------- */

export interface DockProps {
  t: Dict;
  files: File[];
  setFiles: (f: File[]) => void;
  coversEnabled: boolean;
  onCovers: (v: boolean) => void;
  online: boolean;
  touch: boolean;
  disabled?: boolean;
  /** Hide the start button (mobile puts it in the sticky bar). */
  hideStart?: boolean;
  onStart: () => void;
  startLabel: string;
}

export function UploadDock(p: DockProps) {
  const { t, files } = p;
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const totalMb = files.reduce((s, f) => s + f.size, 0) / 1024 / 1024;

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const merged = [...files];
    for (const f of Array.from(list)) {
      if (!merged.some((m) => m.name === f.name && m.size === f.size)) merged.push(f);
    }
    p.setFiles(merged);
  };

  return (
    <div className="flex flex-col">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!p.disabled) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!p.disabled) add(e.dataTransfer.files);
        }}
        aria-disabled={p.disabled || undefined}
        className={`relative flex flex-col items-center justify-center text-center gap-2 px-5 rounded-ui-m transition-[background-color,box-shadow] duration-(--dur-press) ease-out ${
          p.disabled ? "opacity-50 cursor-default" : "cursor-pointer"
        } ${files.length ? "py-5" : "py-8"} ${
          drag
            ? "bg-white/[0.07] shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
            : "bg-white/[0.03] shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-white/[0.05]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          disabled={p.disabled}
          className="sr-only"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        <span aria-hidden="true" className="w-11 h-11 rounded-full grid place-items-center bg-white/[0.07]">
          <UploadSimple size={22} />
        </span>
        <span className="font-display font-bold text-[16px] text-balance">
          {drag ? t.setup.dropActive : p.touch ? t.setup.dropTitleTouch : t.setup.dropTitle}
        </span>
        {!p.touch && !drag && <span className="text-[14px] text-muted">{t.setup.dropOr}</span>}
        {!files.length && <span className="mt-1 text-[13px] leading-snug text-muted max-w-[320px] text-pretty">{t.setup.dropFormats}</span>}
      </label>

      {files.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-1.5" aria-label={t.setup.filesCount(files.length)}>
          {files.map((f) => (
            <li key={f.name + f.size} className="flex items-center gap-3 pl-3.5 pr-1 min-h-[52px] rounded-ui-s bg-white/[0.05]">
              <FileArchive size={20} aria-hidden="true" className="text-muted shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block truncate text-[14px] font-semibold">{f.name}</span>
                <span className="block text-[12px] text-muted tnum">
                  {f.size > 1024 * 1024 ? `${(f.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={t.setup.removeFile(f.name)}
                disabled={p.disabled}
                onClick={() => p.setFiles(files.filter((x) => x !== f))}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {p.touch && totalMb > 1200 && <p className="mt-2 text-[13px] leading-snug text-danger text-pretty">{t.setup.tooLargeWarn}</p>}

      <div className="mt-4 py-2 border-y border-line">
        <SwitchRow
          checked={p.coversEnabled && p.online}
          onChange={p.onCovers}
          disabled={!p.online || p.disabled}
          label={t.setup.covers}
          help={p.online ? t.setup.coversHelp : t.setup.coversOffline}
        />
      </div>

      {!p.hideStart && (
        <button
          type="button"
          className="btn btn-lg btn-primary w-full mt-4"
          disabled={!files.length || p.disabled}
          onClick={p.onStart}
        >
          {p.startLabel}
        </button>
      )}
      <ConsentNote t={t} enrich={p.coversEnabled && p.online} />
    </div>
  );
}

/** Starting counts as accepting the privacy page and, with enrichment, YouTube's terms (YouTube API Services policy III.A). */
function ConsentNote({ t, enrich }: { t: Dict; enrich: boolean }) {
  const parts = (enrich ? t.setup.consent : t.setup.consentOff).split(/(\{privacy\}|\{youtube\})/);
  return (
    <p className="mt-3 text-[13px] leading-snug text-muted text-pretty">
      {parts.map((part, i) =>
        part === "{privacy}" ? (
          <a key={i} href="#privacy" className="link-quiet underline underline-offset-2">
            {t.setup.consentPrivacy}
          </a>
        ) : part === "{youtube}" ? (
          <a key={i} href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="link-quiet underline underline-offset-2">
            {t.setup.consentYoutube}
          </a>
        ) : (
          part
        )
      )}
    </p>
  );
}

export function PhoneHints({ t, touch, os }: { t: Dict; touch: boolean; os: OS }) {
  return (
    <div className="flex flex-col gap-2 text-[13px] leading-snug text-muted text-pretty">
      {!touch && <p>{t.setup.phoneHint}</p>}
      {touch && os !== "android" && <p>{t.setup.iosHint}</p>}
      {touch && os !== "ios" && <p>{t.setup.androidHint}</p>}
    </div>
  );
}
