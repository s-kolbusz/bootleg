import { useEffect, useRef, useState } from "react";
import { Check, DownloadSimple, FileZip, InstagramLogo, X } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { SLIDE_TITLES } from "../lib/i18n";
import {
  canNativeShareFiles,
  exportSelectedSlidesToFiles,
  exportSelectedSlidesToZip,
  triggerDataUrlDownload,
} from "../lib/exportStory";
import { resolveSlidePalette } from "../theme/colorways";
import type { ColorwayId, ExportFormat, Lang } from "../types/wrapped";

const BEST_FOUR_INDICES = [0, 5, 9, 11];
const ALL_INDICES = SLIDE_TITLES.map((_, i) => i);

interface ExportSheetDialogProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  currentSlideIdx: number;
  exportFormat: ExportFormat;
  colorwayId?: ColorwayId;
  onChangeFormat: (fmt: ExportFormat) => void;
  captureSlide: (idx: number) => Promise<string>;
  onDoneMessage: (msg: string) => void;
}

export function ExportSheetDialog({
  open,
  onClose,
  lang,
  currentSlideIdx,
  exportFormat,
  colorwayId = "wrapped-mix",
  onChangeFormat,
  captureSlide,
  onDoneMessage,
}: ExportSheetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [selected, setSelected] = useState<number[]>(BEST_FOUR_INDICES);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number } | null>(null);
  const nativeShareSupported = canNativeShareFiles();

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
      if (!busyLabel && pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [busyLabel]);

  const sortedSelected = [...selected].sort((a, b) => a - b);
  const count = sortedSelected.length;
  const dimsLabel = exportFormat === "carousel" ? "1080×1350" : "1080×1920";
  const formatSuffix = exportFormat === "carousel" ? "4x5" : "9x16";

  const toggleIndex = (idx: number) => {
    if (busyLabel) return;
    setSelected((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));
  };

  const isSameSet = (a: number[], b: number[]) =>
    a.length === b.length && a.every((v) => b.includes(v));

  const handlePrimaryExport = async () => {
    if (busyLabel || count === 0) return;
    const ids = SLIDE_TITLES.map((s) => s.id);
    try {
      setExportProgress({ current: 0, total: count });
      if (nativeShareSupported) {
        const files = await exportSelectedSlidesToFiles(
          sortedSelected,
          ids,
          captureSlide,
          lang,
          (c, t) => {
            setExportProgress({ current: c, total: t });
            setBusyLabel(lang === "pl" ? `Renderuję ${c}/${t}...` : `Rendering ${c}/${t}...`);
          },
          formatSuffix
        );
        if (navigator.canShare({ files })) {
          try {
            await navigator.share({ files, title: "YouTube Music Wrapped 2026" });
            onDoneMessage(
              lang === "pl"
                ? `Wysłano ${count} kart PNG (${dimsLabel})`
                : `Shared ${count} PNG cards (${dimsLabel})`
            );
            onClose();
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
          }
        }
      }

      if (count === 1) {
        const idx = sortedSelected[0];
        setBusyLabel(lang === "pl" ? "Renderuję PNG..." : "Rendering PNG...");
        setExportProgress({ current: 1, total: 1 });
        const dataUrl = await captureSlide(idx);
        const num = String(idx + 1).padStart(2, "0");
        triggerDataUrlDownload(dataUrl, `ytm-wrapped-2026-${num}-${ids[idx]}-${lang}-${formatSuffix}.png`);
        onDoneMessage(lang === "pl" ? `Pobrano kartę ${num} (${dimsLabel} PNG)` : `Downloaded slide ${num} PNG`);
      } else {
        await exportSelectedSlidesToZip(
          sortedSelected,
          ids,
          captureSlide,
          lang,
          (c, t) => {
            setExportProgress({ current: c, total: t });
            setBusyLabel(lang === "pl" ? `Pakuję .ZIP (${c}/${t})...` : `Zipping ${c}/${t}...`);
          },
          formatSuffix
        );
        onDoneMessage(lang === "pl" ? `Pobrano paczkę ${count} kart (.zip)` : `Downloaded ${count} cards (.zip)`);
      }
      onClose();
    } catch (err) {
      onDoneMessage(String(err));
    } finally {
      setBusyLabel(null);
      setExportProgress(null);
    }
  };

  const handleZipFallback = async () => {
    if (busyLabel || count === 0) return;
    const ids = SLIDE_TITLES.map((s) => s.id);
    try {
      setExportProgress({ current: 0, total: count });
      await exportSelectedSlidesToZip(
        sortedSelected,
        ids,
        captureSlide,
        lang,
        (c, t) => {
          setExportProgress({ current: c, total: t });
          setBusyLabel(lang === "pl" ? `Pakuję .ZIP (${c}/${t})...` : `Zipping ${c}/${t}...`);
        },
        formatSuffix
      );
      onDoneMessage(lang === "pl" ? `Pobrano paczkę ${count} kart (.zip)` : `Downloaded ${count} cards (.zip)`);
      onClose();
    } catch (err) {
      onDoneMessage(String(err));
    } finally {
      setBusyLabel(null);
      setExportProgress(null);
    }
  };

  const presets = [
    { id: "best4", pl: "Najlepsze 4", en: "Top 4", indices: BEST_FOUR_INDICES },
    { id: "all12", pl: "Wszystkie 12", en: "All 12", indices: ALL_INDICES },
    { id: "current", pl: "Tylko obecna", en: "Current only", indices: [currentSlideIdx] },
  ];

  const progressPct = exportProgress
    ? Math.max(8, Math.round((exportProgress.current / Math.max(1, exportProgress.total)) * 100))
    : 0;

  return (
    <dialog
      ref={dialogRef}
      closedby={busyLabel ? "none" : "any"}
      aria-labelledby="export-sheet-title"
      onClose={() => {
        if (!busyLabel) onClose();
      }}
      className="mt-auto mb-0 mx-auto w-full max-w-[580px] sm:m-auto sm:w-[min(92vw,580px)] max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] studio-surface text-[#f8f7f3] border border-white/15 p-0 overflow-hidden"
    >
      <div
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        className="flex flex-col max-h-[88dvh]"
      >
        <div aria-hidden="true" className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 sm:hidden shrink-0" />

        <div className="shrink-0 flex items-center justify-between px-4 pt-3 pb-3.5 sm:px-6 sm:py-5 border-b border-white/[0.08]">
          <div>
            <h2 id="export-sheet-title" className="font-display text-lg sm:text-xl font-black tracking-tight">
              {lang === "pl" ? "Studio eksportu Instagram" : "Instagram Export Studio"}
            </h2>
            <p className="text-xs text-[#b5b4c2] font-semibold mt-0.5">
              {nativeShareSupported
                ? lang === "pl"
                  ? `Karty PNG ${dimsLabel} prosto do Rolki albo Instagrama.`
                  : `${dimsLabel} PNG straight to Photos or Instagram.`
                : lang === "pl"
                ? `Wybierz proporcje i karty do zapisu (${dimsLabel} PNG lub .ZIP).`
                : `Pick aspect ratio and cards (${dimsLabel} PNG or .ZIP).`}
            </p>
          </div>
          <button
            type="button"
            disabled={busyLabel !== null}
            onClick={() => dialogRef.current?.close()}
            aria-label={lang === "pl" ? "Zamknij eksport" : "Close export"}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center transition-transform active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Visual Aspect Ratio Format Selector */}
        <div className="shrink-0 grid grid-cols-2 gap-2.5 px-4 py-3.5 sm:px-6 border-b border-white/[0.08]">
          {(
            [
              {
                id: "stories",
                titlePl: "Stories / Reels",
                titleEn: "Stories / Reels",
                subPl: "9:16 · 1080×1920",
                subEn: "9:16 · 1080×1920",
                frameClass: "w-[22px] h-[38px]",
              },
              {
                id: "carousel",
                titlePl: "Karuzela / Post",
                titleEn: "Carousel / Feed",
                subPl: "4:5 · 1080×1350",
                subEn: "4:5 · 1080×1350",
                frameClass: "w-[26px] h-[32px]",
              },
            ] as const
          ).map((fmt) => {
            const active = exportFormat === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                disabled={busyLabel !== null}
                aria-pressed={active}
                onClick={() => onChangeFormat(fmt.id)}
                className={`rounded-2xl px-3.5 py-3 border flex items-center gap-3 text-left transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                  active
                    ? "bg-white/12 border-white text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                    : "bg-white/[0.04] border-white/[0.08] text-[#b5b4c2] hover:bg-white/[0.08]"
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`${fmt.frameClass} rounded-[5px] border-2 shrink-0 flex items-center justify-center ${
                    active ? "border-[#ff4775] bg-[#ff1e42]/20" : "border-white/25 bg-white/[0.04]"
                  }`}
                >
                  <div className={`w-1.5 h-1.5 rounded-full ${active ? "bg-[#ff4775]" : "bg-white/25"}`} />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-xs sm:text-sm text-white truncate">
                    {lang === "pl" ? fmt.titlePl : fmt.titleEn}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5 tabular-nums">
                    {lang === "pl" ? fmt.subPl : fmt.subEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Presets + Selection Counter */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 sm:px-6 border-b border-white/[0.08] flex-wrap">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const active = isSameSet(sortedSelected, p.indices);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busyLabel !== null}
                  onClick={() => setSelected(p.indices)}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60 ${
                    active
                      ? "bg-[#ff1e42] text-white"
                      : "bg-white/[0.07] text-[#e2e0eb] hover:bg-white/[0.14]"
                  }`}
                >
                  {lang === "pl" ? p.pl : p.en}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#9b9aad] tabular-nums">
            {lang === "pl" ? `Wybrano ${count} z 12` : `${count} of 12 selected`}
          </span>
        </div>

        {/* Card Checklist */}
        <div className="min-h-0 overflow-y-auto studio-scroll px-4 py-3.5 sm:px-6 sm:py-4 grid grid-cols-2 gap-2 flex-1">
          {SLIDE_TITLES.map((item, idx) => {
            const checked = selected.includes(idx);
            const palette = resolveSlidePalette(colorwayId, idx);
            return (
              <button
                key={item.id}
                type="button"
                disabled={busyLabel !== null}
                onClick={() => toggleIndex(idx)}
                className={`relative overflow-hidden flex items-center justify-between gap-2 pl-4 pr-3 py-2.5 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                  checked
                    ? "bg-[#ff1e42]/14 border-[#ff1e42]/60 text-white"
                    : "bg-white/[0.04] border-white/[0.08] text-[#b5b4c2] hover:bg-white/[0.08]"
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: palette.accent }}
                  className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full opacity-85"
                />
                <span className="text-xs font-bold truncate">
                  <span className="font-display opacity-60 mr-1.5 tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {lang === "pl" ? item.pl : item.en}
                </span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    checked ? "bg-[#ff1e42] text-white" : "bg-white/10 text-transparent"
                  }`}
                >
                  <Check size={12} weight="bold" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Sticky Footer with Live Progress Bar */}
        <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 border-t border-white/[0.08] bg-[#0b0b10]">
          {exportProgress && (
            <div className="mb-3 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: "8%" }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className="h-full rounded-full bg-[#ff1e42]"
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyLabel !== null || count === 0}
              onClick={handlePrimaryExport}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 min-h-[46px] rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-sm transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-[0_8px_24px_rgba(255,30,66,0.3)]"
            >
              {nativeShareSupported ? (
                <InstagramLogo size={18} weight="bold" aria-hidden="true" />
              ) : count === 1 ? (
                <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              ) : (
                <FileZip size={18} weight="bold" aria-hidden="true" />
              )}
              <span>
                {busyLabel ||
                  (nativeShareSupported
                    ? lang === "pl"
                      ? `Udostępnij na IG / Zdjęcia (${count})`
                      : `Share to IG / Photos (${count})`
                    : count === 1
                    ? lang === "pl"
                      ? `Pobierz PNG (${dimsLabel})`
                      : `Download PNG (${dimsLabel})`
                    : lang === "pl"
                    ? `Pobierz paczkę .ZIP (${count})`
                    : `Download .ZIP (${count})`)}
              </span>
            </button>

            {nativeShareSupported && count > 1 && (
              <button
                type="button"
                disabled={busyLabel !== null}
                onClick={handleZipFallback}
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[46px] rounded-full bg-white/10 hover:bg-white/15 text-white font-bold text-xs sm:text-sm transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <FileZip size={17} weight="bold" aria-hidden="true" />
                <span>.ZIP</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
