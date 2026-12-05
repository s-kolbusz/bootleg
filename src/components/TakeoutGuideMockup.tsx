import { Check, CursorClick, EnvelopeSimple, FileArchive, Lock } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import type { Lang } from "../types/wrapped";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface TakeoutGuideMockupProps {
  step: 0 | 1 | 2 | 3;
  lang: Lang;
}

export function TakeoutGuideMockup({ step, lang }: TakeoutGuideMockupProps) {
  return (
    <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#12121a] shadow-[0_18px_48px_rgba(0,0,0,0.45)] max-w-full">
      {/* Realistic browser/OS top bar */}
      <div className="px-3.5 py-2 bg-[#1a1a24] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
          <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
          <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/35 border border-white/10 text-[11px] font-semibold text-[#c7c5d4] truncate">
          <Lock size={11} weight="bold" className="text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {step === 3
              ? lang === "pl"
                ? "Pliki · iCloud Drive · Pobrane"
                : "Files · Downloads"
              : step === 2
              ? "mail.google.com"
              : "takeout.google.com"}
          </span>
        </div>
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8d8c9e] shrink-0 tabular-nums">
          {step + 1}/4
        </span>
      </div>

      {/* Visual Screen Viewport */}
      <div className="p-3 sm:p-4 bg-[#0d0d13]">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div
              key="screen-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE_OUT }}
              className="rounded-xl bg-[#f8f9fa] text-[#1f1f1f] p-3.5 sm:p-4 space-y-2.5 shadow-inner overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#dadce0]">
                <div className="font-display font-extrabold text-xs sm:text-sm text-[#202124]">
                  {lang === "pl" ? "Google Takeout · Wybierz dane" : "Google Takeout · Select data"}
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#1a73e8] text-[10px] font-extrabold shrink-0">
                  {lang === "pl" ? "Odznacz wszystko" : "Deselect all"}
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/70 text-[#5f6368] opacity-60">
                  <div className="flex items-center gap-2.5">
                    <span className="w-4 h-4 rounded border border-[#9aa0a6] bg-white shrink-0" />
                    <span>{lang === "pl" ? "Dysk Google, Zdjęcia, Gmail" : "Google Drive, Photos, Gmail"}</span>
                  </div>
                  <span className="text-[10px] font-bold">24&nbsp;GB</span>
                </div>

                {/* Highlighted Target Row */}
                <div className="relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#e8f0fe] ring-2 ring-[#ff1e42] text-[#202124] font-bold">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-4 h-4 rounded bg-[#1a73e8] text-white flex items-center justify-center shrink-0">
                      <Check size={11} weight="bold" />
                    </span>
                    <span className="truncate">
                      {lang === "pl" ? "YouTube i YouTube Music" : "YouTube and YouTube Music"}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ff1e42] text-white text-[10px] font-black shrink-0">
                    <CursorClick size={11} weight="fill" aria-hidden="true" />
                    <span>{lang === "pl" ? "TYLKO TO!" : "ONLY THIS"}</span>
                  </span>
                </div>
              </div>

              <p className="text-[11px] font-semibold text-[#444746] pt-0.5 leading-snug">
                {lang === "pl"
                  ? "Wskazówka: zaznaczenie samego YouTube zamiast wszystkich usług Google skraca eksport z godzin do 1-3 minut."
                  : "Tip: choosing only YouTube skips photos & Drive so export finishes in 1-3 minutes."}
              </p>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="screen-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE_OUT }}
              className="rounded-xl bg-[#f8f9fa] text-[#1f1f1f] p-3.5 sm:p-4 space-y-2.5 shadow-inner overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#dadce0]">
                <span className="font-display font-extrabold text-xs sm:text-sm text-[#202124] truncate">
                  {lang === "pl" ? "Opcje zawartości YouTube" : "YouTube content options"}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                  ~3&nbsp;MB zamiast 15&nbsp;GB
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white text-[#5f6368] opacity-60">
                  <span className="w-4 h-4 rounded border border-[#9aa0a6] shrink-0" />
                  <span className="truncate">{lang === "pl" ? "filmy (wgrane)" : "videos (uploads)"}</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white text-[#5f6368] opacity-60">
                  <span className="w-4 h-4 rounded border border-[#9aa0a6] shrink-0" />
                  <span className="truncate">{lang === "pl" ? "playlisty i suby" : "playlists & subs"}</span>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#e8f0fe] ring-2 ring-[#ff1e42] font-bold text-[#202124]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-4 h-4 rounded bg-[#1a73e8] text-white flex items-center justify-center shrink-0">
                      <Check size={11} weight="bold" />
                    </span>
                    <span>{lang === "pl" ? "historia (odtworzenia)" : "history (watch history)"}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#1a73e8] text-white text-[10px] font-extrabold">
                    OK
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="screen-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE_OUT }}
              className="rounded-xl bg-[#f8f9fa] text-[#1f1f1f] p-3.5 sm:p-4 space-y-3 shadow-inner overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#dadce0]">
                <div className="flex items-center gap-2 font-display font-extrabold text-xs sm:text-sm text-[#202124]">
                  <EnvelopeSimple size={16} weight="bold" className="text-[#1a73e8]" aria-hidden="true" />
                  <span>{lang === "pl" ? "Mail od Google Takeout (1-3 min)" : "Google Takeout email (1-3 min)"}</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#e8f0fe] text-[#1a73e8] text-[10px] font-bold shrink-0">
                  .ZIP
                </span>
              </div>

              <div className="rounded-lg bg-white border border-[#dadce0] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-xs text-[#202124]">
                    {lang === "pl" ? "Twoje dane Google są gotowe do pobrania" : "Your Google data is ready to download"}
                  </div>
                  <div className="text-[11px] text-[#5f6368]">
                    {lang === "pl" ? "Archiwum YouTube · takeout-*.zip (~3 MB)" : "YouTube archive · takeout-*.zip (~3 MB)"}
                  </div>
                </div>
                <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-md bg-[#1a73e8] text-white font-bold text-xs ring-2 ring-[#ff1e42] ring-offset-2 shrink-0">
                  {lang === "pl" ? "Pobierz pliki" : "Download your files"}
                </span>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="screen-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: EASE_OUT }}
              className="rounded-xl bg-[#1c1c24] text-white p-3.5 sm:p-4 space-y-2.5 border border-white/10 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <span className="font-display font-extrabold text-xs text-[#c7c5d4]">
                  {lang === "pl" ? "Pobrane na telefonie lub komputerze" : "Downloads folder"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">
                  {lang === "pl" ? "Bez rozpakowywania!" : "Keep zipped!"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.06] ring-2 ring-emerald-400/70">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#ff1e42]/20 text-[#ff4775] flex items-center justify-center shrink-0">
                    <FileArchive size={18} weight="duotone" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs truncate">takeout-20261205-youtube.zip</div>
                    <div className="text-[11px] text-[#9b9aad] tabular-nums">3,8&nbsp;MB · ZIP archive</div>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-1 rounded-full bg-emerald-400 text-[#09090d] shrink-0">
                  {lang === "pl" ? "Wybierz ten" : "Pick this"}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
