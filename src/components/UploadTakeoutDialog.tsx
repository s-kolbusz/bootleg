import { useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, FileArchive, ShieldCheck, UploadSimple, X } from "@phosphor-icons/react";
import { parseTakeoutFile } from "../lib/parseTakeoutBrowser";
import type { Lang, WrappedDataset } from "../types/wrapped";

interface UploadTakeoutDialogProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  isCustomData: boolean;
  onLoadedDataset: (dataset: WrappedDataset, filename: string) => void;
  onResetDemo: () => void;
}

export function UploadTakeoutDialog({
  open,
  onClose,
  lang,
  isCustomData,
  onLoadedDataset,
  onResetDemo,
}: UploadTakeoutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorMsg(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const processFile = async (file: File | undefined) => {
    if (!file || busyMsg) return;
    setErrorMsg(null);
    setBusyMsg(lang === "pl" ? "Otwieram plik..." : "Reading file...");
    try {
      const ds = await parseTakeoutFile(file, (msg) => setBusyMsg(msg));
      onLoadedDataset(ds, file.name);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyMsg(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby={busyMsg ? "none" : "any"}
      aria-labelledby="upload-takeout-title"
      onClose={() => {
        if (!busyMsg) onClose();
      }}
      className="mt-auto mb-0 mx-auto w-full max-w-[560px] sm:m-auto sm:w-[min(94vw,560px)] max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#111118] text-[#f8f7f3] border border-white/15 p-0 shadow-2xl overflow-hidden"
    >
      <div
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        className="flex flex-col max-h-[88dvh]"
      >
        <div className="shrink-0 flex items-center justify-between px-4 py-4 sm:px-6 sm:py-5 border-b border-white/10">
          <div>
            <h2 id="upload-takeout-title" className="font-display text-lg sm:text-xl font-black tracking-tight">
              {lang === "pl" ? "Wygeneruj własne Wrapped" : "Generate Your Own Wrapped"}
            </h2>
            <p className="text-xs text-[#b5b4c2] font-semibold mt-0.5">
              {lang === "pl"
                ? "Wrzuć swój eksport z Google Takeout (YouTube + YouTube Music)."
                : "Drop your Google Takeout archive (YouTube + YouTube Music)."}
            </p>
          </div>
          <button
            type="button"
            disabled={busyMsg !== null}
            onClick={() => dialogRef.current?.close()}
            aria-label={lang === "pl" ? "Zamknij okno wgrywania" : "Close upload dialog"}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              processFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center gap-2.5 px-5 py-8 rounded-3xl border-2 border-dashed transition-colors cursor-pointer text-center ${
              dragActive
                ? "border-[#ff1e42] bg-[#ff1e42]/10"
                : "border-white/20 bg-white/[0.03] hover:border-white/35 hover:bg-white/[0.06]"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".zip,.html,.htm,.json"
              className="sr-only"
              onChange={(e) => processFile(e.target.files?.[0])}
            />
            <div className="w-12 h-12 rounded-2xl bg-[#ff1e42]/15 text-[#ff1e42] flex items-center justify-center">
              {busyMsg ? (
                <FileArchive size={26} weight="duotone" aria-hidden="true" />
              ) : (
                <UploadSimple size={26} weight="bold" aria-hidden="true" />
              )}
            </div>
            <div className="font-display font-extrabold text-sm sm:text-base">
              {busyMsg ||
                (lang === "pl"
                  ? "Wybierz plik takeout-*.zip, .html lub .json"
                  : "Pick takeout-*.zip, .html, or .json")}
            </div>
            <p className="text-xs text-[#b5b4c2] max-w-[380px]">
              {lang === "pl"
                ? "Obsługujemy zarówno HTML, jak i JSON z paczki Takeout."
                : "Supports both HTML and JSON history from Google Takeout."}
            </p>
          </label>

          {errorMsg && (
            <div className="rounded-2xl bg-[#ff1e42]/15 border border-[#ff1e42]/40 px-4 py-3 text-xs font-semibold text-[#ff9aa8]">
              {errorMsg}
            </div>
          )}

          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-4 py-3 flex items-start gap-3">
            <ShieldCheck size={20} weight="fill" className="text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-[#d6f5e6] leading-relaxed">
              {lang === "pl"
                ? "100% prywatności: cała analiza odbywa się lokalnie w Twojej przeglądarce. Twoja historia nigdy nie opuszcza urządzenia."
                : "100% private: all parsing runs locally in your browser. Your watch history never leaves your device."}
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-2">
            <div className="font-display text-xs font-extrabold uppercase tracking-wider text-[#b5b4c2]">
              {lang === "pl" ? "Jak pobrać dane z Google Takeout (2 min)" : "How to export from Google Takeout"}
            </div>
            <ol className="text-xs text-[#d5d4e0] space-y-1.5 list-decimal list-inside">
              <li>
                {lang === "pl"
                  ? "Wejdź na takeout.google.com i kliknij „Odznacz wszystko”."
                  : "Open takeout.google.com and click Deselect all."}
              </li>
              <li>
                {lang === "pl"
                  ? "Zaznacz tylko „YouTube i YouTube Music” (wystarczy sama Historia)."
                  : "Select only YouTube and YouTube Music (History only is enough)."}
              </li>
              <li>
                {lang === "pl"
                  ? "Pobierz paczkę .ZIP i wrzuć ją powyżej na telefonie lub komputerze."
                  : "Download the .ZIP file and drop it above on phone or desktop."}
              </li>
            </ol>
          </div>

          {isCustomData && (
            <button
              type="button"
              disabled={busyMsg !== null}
              onClick={() => {
                onResetDemo();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-full bg-white/10 hover:bg-white/15 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
              <span>{lang === "pl" ? "Wróć do wbudowanego podsumowania" : "Reset to built-in Wrapped"}</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
