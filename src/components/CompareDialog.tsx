import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, DownloadSimple, InstagramLogo, Sparkle, Users, X } from "@phosphor-icons/react";
import { motion } from "motion/react";
import {
  buildSampleFriendProfile,
  computeBlendComparison,
  datasetToBlendProfile,
  decodeWrappedBlendCode,
  encodeWrappedBlendCode,
  type BlendProfile,
} from "../lib/compareWrapped";
import {
  canNativeShareFiles,
  dataUrlToBlob,
  renderStoryElementToPngDataUrl,
  triggerDataUrlDownload,
} from "../lib/exportStory";
import type { Lang, PosterPalette, WrappedDataset } from "../types/wrapped";
import { StoryCanvas } from "./StoryCanvas";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface CompareDialogProps {
  open: boolean;
  onClose: () => void;
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  initialName?: string;
  initialBlendParam: string | null;
  onStatusMessage: (msg: string) => void;
}

export function CompareDialog({
  open,
  onClose,
  data,
  theme,
  lang,
  initialName,
  initialBlendParam,
  onStatusMessage,
}: CompareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const exportCardRef = useRef<HTMLDivElement | null>(null);
  const [myName, setMyName] = useState(initialName?.trim() || "Ja");
  const [friendInput, setFriendInput] = useState("");
  const [friendProfile, setFriendProfile] = useState<BlendProfile | null>(null);
  const [copiedType, setCopiedType] = useState<"link" | "code" | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const canShare = canNativeShareFiles();

  useEffect(() => {
    if (initialName && initialName.trim()) {
      setMyName(initialName.trim());
    }
  }, [initialName]);

  useEffect(() => {
    if (initialBlendParam) {
      const decoded = decodeWrappedBlendCode(initialBlendParam);
      if (decoded) {
        setFriendProfile(decoded);
      }
    }
  }, [initialBlendParam]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const myCode = useMemo(() => encodeWrappedBlendCode(data, myName), [data, myName]);
  const myProfile = useMemo(() => datasetToBlendProfile(data, myName), [data, myName]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}${window.location.pathname}?blend=${myCode}`;
  }, [myCode]);

  const comparison = useMemo(() => {
    if (!friendProfile) return null;
    return computeBlendComparison(myProfile, friendProfile, lang);
  }, [myProfile, friendProfile, lang]);

  const handleCopy = async (kind: "link" | "code") => {
    try {
      await navigator.clipboard.writeText(kind === "link" ? shareUrl : myCode);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      onStatusMessage(lang === "pl" ? "Nie udało się skopiować do schowka" : "Clipboard copy failed");
    }
  };

  const handleParseFriend = (raw: string) => {
    setFriendInput(raw);
    if (!raw.trim()) {
      setParseError(null);
      return;
    }
    const decoded = decodeWrappedBlendCode(raw);
    if (!decoded) {
      setParseError(lang === "pl" ? "Niepoprawny kod lub link porównania." : "Invalid compare link or code.");
      return;
    }
    setParseError(null);
    setFriendProfile(decoded);
  };

  const handleExportBlendPng = async () => {
    if (!exportCardRef.current || !comparison || !friendProfile || exporting) return;
    setExporting(true);
    try {
      const dataUrl = await renderStoryElementToPngDataUrl(exportCardRef.current);
      const filename = `ytm-wrapped-blend-${lang}.png`;
      if (canShare) {
        const blob = await dataUrlToBlob(dataUrl);
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: "YouTube Music Blend 2026" });
            onStatusMessage(lang === "pl" ? "Udostępniono kartę porównania" : "Shared comparison card");
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") return;
          }
        }
      }
      triggerDataUrlDownload(dataUrl, filename);
      onStatusMessage(lang === "pl" ? "Pobrano kartę porównania (1080×1920 PNG)" : "Downloaded blend PNG");
    } catch (err) {
      onStatusMessage(String(err));
    } finally {
      setExporting(false);
    }
  };

  const renderBlendPoster = () => {
    if (!comparison || !friendProfile) return null;
    return (
      <StoryCanvas theme={theme} lang={lang} slideIndex={11} totalSlides={12}>
        <div className="flex flex-col h-full gap-5">
          <div className="shrink-0">
            <span
              style={{ backgroundColor: theme.secondary, color: "#111216" }}
              className="inline-block px-5 py-2 rounded-full font-display font-black text-[19px] leading-[1.2] tracking-[0.08em] uppercase"
            >
              {lang === "pl" ? "PORÓWNANIE GUSTÓW 2026" : "2026 TASTE BLEND"}
            </span>

            <div className="flex items-baseline gap-5 mt-4">
              <div className="font-display font-black text-[152px] leading-[0.86] tracking-[-0.05em] tabular-nums">
                {comparison.compatibilityPct}%
              </div>
              <div className="font-display font-black text-[40px] leading-[1.02]">
                {lang === "pl" ? "zgodności" : "match"}
              </div>
            </div>

            <p style={{ color: theme.textMuted }} className="font-sans text-[25px] font-semibold leading-[1.34] mt-2">
              {lang === "pl" ? comparison.verdictPl : comparison.verdictEn}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 shrink-0">
            <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="rounded-[28px] p-6">
              <div className="font-display text-[18px] font-extrabold uppercase tracking-[0.08em] opacity-80 truncate">
                {myProfile.name}
              </div>
              <div className="font-display font-black text-[34px] leading-tight mt-2 truncate">
                {lang === "pl" ? myProfile.archetypePl : myProfile.archetypeEn}
              </div>
              <div className="font-sans text-[22px] font-bold opacity-85 mt-1 tabular-nums">
                {myProfile.archetypeCode}
              </div>
            </div>

            <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="rounded-[28px] p-6">
              <div
                style={{ color: theme.secondary }}
                className="font-display text-[18px] font-extrabold uppercase tracking-[0.08em] truncate"
              >
                {friendProfile.name}
              </div>
              <div className="font-display font-black text-[34px] leading-tight mt-2 truncate">
                {lang === "pl" ? friendProfile.archetypePl : friendProfile.archetypeEn}
              </div>
              <div className="font-sans text-[22px] font-bold text-white/75 mt-1 tabular-nums">
                {friendProfile.archetypeCode}
              </div>
            </div>
          </div>

          <div style={{ backgroundColor: theme.surface }} className="rounded-[28px] p-7 shrink-0">
            <div
              style={{ color: theme.secondary }}
              className="font-display text-[19px] font-extrabold uppercase tracking-[0.08em]"
            >
              {lang === "pl" ? "WSPÓLNI ARTYŚCI" : "SHARED ARTISTS"}
            </div>
            <div className="flex flex-wrap gap-2.5 mt-4">
              {comparison.sharedArtists.length > 0 ? (
                comparison.sharedArtists.map((artist) => (
                  <span
                    key={artist}
                    style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }}
                    className="px-4 py-2 rounded-full font-display text-[24px] font-bold"
                  >
                    {artist}
                  </span>
                ))
              ) : (
                <span className="font-sans text-[24px] font-semibold opacity-75">
                  {lang === "pl"
                    ? "Zero wspólnych artystów w Top 25, czyli dwa osobne światy."
                    : "Zero overlap in Top 25: completely opposite queues."}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-rows-4 gap-3">
            {comparison.stats.map((row) => (
              <div
                key={row.labelEn}
                style={{ backgroundColor: theme.surface }}
                className="rounded-[22px] px-6 flex items-center justify-between gap-4"
              >
                <span className="font-display font-black text-[30px] tabular-nums">{row.me}</span>
                <span
                  style={{ color: theme.textMuted }}
                  className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em] text-center"
                >
                  {lang === "pl" ? row.labelPl : row.labelEn}
                </span>
                <span className="font-display font-black text-[30px] tabular-nums">{row.friend}</span>
              </div>
            ))}
          </div>
        </div>
      </StoryCanvas>
    );
  };

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = comparison
    ? ringCircumference * (1 - Math.max(0, Math.min(100, comparison.compatibilityPct)) / 100)
    : ringCircumference;

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="compare-dialog-title"
      onClose={onClose}
      className="mt-auto mb-0 mx-auto w-full max-w-[620px] sm:m-auto sm:w-[min(94vw,620px)] max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] studio-surface text-[#f8f7f3] border border-white/15 p-0 overflow-hidden"
    >
      <div
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        className="flex flex-col max-h-[88dvh]"
      >
        <div aria-hidden="true" className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 sm:hidden shrink-0" />

        <div className="shrink-0 flex items-center justify-between gap-3 px-4 pt-3 pb-3.5 sm:px-6 sm:py-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#ff1e42]/18 border border-[#ff1e42]/35 flex items-center justify-center text-[#ff4775] shrink-0">
              <Users size={19} weight="bold" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="compare-dialog-title" className="font-display text-lg sm:text-xl font-black tracking-tight truncate">
                {lang === "pl" ? "Porównaj gust ze znajomym" : "Taste Blend Studio"}
              </h2>
              <p className="text-xs text-[#b5b4c2] font-semibold truncate">
                {lang === "pl"
                  ? "Wyślij swój link lub wklej kod znajomego i wyeksportuj wspólną kartę."
                  : "Share your link or paste a friend's code to generate a blend card."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={lang === "pl" ? "Zamknij porównanie" : "Close compare"}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto studio-scroll px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          {/* Step 1: Share your own link */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-[#9b9aad]">
                {lang === "pl" ? "1. Twój profil do wysłania" : "1. Your profile to share"}
              </span>
              <input
                type="text"
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                maxLength={24}
                aria-label={lang === "pl" ? "Twoje imię lub pseudonim" : "Your name"}
                placeholder={lang === "pl" ? "Twoje imię" : "Your name"}
                className="w-36 px-3 py-1 rounded-full bg-black/45 border border-white/15 focus:border-[#ff1e42] focus:outline-none text-xs font-bold text-white transition-colors"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCopy("link")}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-xs transition-all active:scale-[0.98] cursor-pointer"
              >
                {copiedType === "link" ? <Check size={15} weight="bold" /> : <Copy size={15} weight="bold" />}
                <span>
                  {copiedType === "link"
                    ? lang === "pl"
                      ? "Skopiowano link!"
                      : "Link copied!"
                    : lang === "pl"
                    ? "Kopiuj link porównania"
                    : "Copy compare link"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleCopy("code")}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 rounded-full bg-white/[0.09] hover:bg-white/[0.15] text-white font-bold text-xs transition-all active:scale-[0.98] cursor-pointer"
              >
                {copiedType === "code" ? <Check size={15} weight="bold" /> : <Copy size={15} weight="bold" />}
                <span>
                  {copiedType === "code"
                    ? lang === "pl"
                      ? "Skopiowano!"
                      : "Copied!"
                    : lang === "pl"
                    ? "Kopiuj kod"
                    : "Copy code"}
                </span>
              </button>
            </div>
          </div>

          {/* Step 2: Paste friend's code */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-[#9b9aad]">
                {lang === "pl" ? "2. Wklej link lub kod znajomego" : "2. Paste friend's link or code"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setParseError(null);
                  setFriendProfile(buildSampleFriendProfile(lang));
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#ff6b81] hover:text-[#ff8da0] cursor-pointer"
              >
                <Sparkle size={14} weight="fill" aria-hidden="true" />
                <span>{lang === "pl" ? "Przykładowy znajomy" : "Load demo friend"}</span>
              </button>
            </div>

            <input
              type="text"
              value={friendInput}
              onChange={(e) => handleParseFriend(e.target.value)}
              placeholder={
                lang === "pl" ? "Wklej tutaj link ?blend=... albo sam kod" : "Paste ?blend=... link or raw code"
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 focus:border-[#ff1e42] focus:outline-none text-xs text-white placeholder:text-white/40 transition-colors"
            />
            {parseError && <p className="text-xs font-semibold text-[#ff7a9c]">{parseError}</p>}
          </div>

          {/* Step 3: Visual Blend Result */}
          {comparison && friendProfile && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="rounded-3xl bg-[#181722] border border-white/15 p-4 sm:p-5 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Animated Compatibility Ring */}
                  <div className="relative w-[68px] h-[68px] shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 68 68" className="w-[68px] h-[68px] -rotate-90" aria-hidden="true">
                      <circle
                        cx="34"
                        cy="34"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="6"
                      />
                      <motion.circle
                        cx="34"
                        cy="34"
                        r={ringRadius}
                        fill="none"
                        stroke="#ff1e42"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        initial={{ strokeDashoffset: ringCircumference }}
                        animate={{ strokeDashoffset: ringOffset }}
                        transition={{ duration: 0.65, ease: EASE_OUT }}
                      />
                    </svg>
                    <span className="absolute font-display font-black text-base tabular-nums text-white">
                      {comparison.compatibilityPct}%
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff6b81] truncate">
                      {myProfile.name} + {friendProfile.name}
                    </div>
                    <div className="font-display font-black text-xl sm:text-2xl leading-tight mt-0.5 text-white">
                      {lang === "pl" ? "Zgodność gustów" : "Taste Match"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportBlendPng}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-xs transition-all active:scale-[0.97] cursor-pointer disabled:opacity-50 shrink-0 shadow-[0_8px_24px_rgba(255,30,66,0.3)]"
                >
                  {canShare ? <InstagramLogo size={16} weight="bold" /> : <DownloadSimple size={16} weight="bold" />}
                  <span>
                    {exporting
                      ? lang === "pl"
                        ? "Renderuję..."
                        : "Rendering..."
                      : canShare
                      ? lang === "pl"
                        ? "Karta na IG"
                        : "Share PNG"
                      : lang === "pl"
                      ? "Pobierz PNG"
                      : "Save PNG"}
                  </span>
                </button>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-[#d9d8e6] leading-relaxed">
                {lang === "pl" ? comparison.verdictPl : comparison.verdictEn}
              </p>

              {comparison.sharedArtists.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8d8c9e]">
                    {lang === "pl" ? "Wspólni artyści" : "Shared artists"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {comparison.sharedArtists.map((a) => (
                      <span
                        key={a}
                        className="px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-bold text-white"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                {comparison.stats.map((row) => (
                  <div
                    key={row.labelEn}
                    className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/[0.06] text-xs tabular-nums"
                  >
                    <div className="flex justify-start">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          row.winner === "me"
                            ? "bg-[#ff1e42]/20 text-white font-extrabold"
                            : "text-[#b5b4c2] font-semibold"
                        }`}
                      >
                        {row.me}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#8d8c9e] text-center">
                      {lang === "pl" ? row.labelPl : row.labelEn}
                    </span>
                    <div className="flex justify-end">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          row.winner === "friend"
                            ? "bg-[#2ef2c9]/20 text-[#b8fff0] font-extrabold"
                            : "text-[#b5b4c2] font-semibold"
                        }`}
                      >
                        {row.friend}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Hidden 1080x1920 render target for Blend PNG export */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          width: 1080,
          height: 1920,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <div ref={exportCardRef} style={{ width: 1080, height: 1920 }}>
          {renderBlendPoster()}
        </div>
      </div>
    </dialog>
  );
}
