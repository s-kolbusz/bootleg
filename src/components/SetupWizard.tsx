import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  FileArchive,
  Flame,
  ShieldCheck,
  Smiley,
  Sparkle,
  UploadSimple,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { enrichDatasetInBrowser } from "../lib/enrichDatasetBrowser";
import { parseTakeoutFile } from "../lib/parseTakeoutBrowser";
import { COLORWAY_OPTIONS, resolveSlidePalette } from "../theme/colorways";
import type { ColorwayId, Lang, Tone, WrappedDataset } from "../types/wrapped";
import { YtMusicDisc } from "./StoryCanvas";
import { TakeoutGuideMockup } from "./TakeoutGuideMockup";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface SetupWizardProps {
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  defaultDataset: WrappedDataset | null;
  initialTone: Tone;
  initialColorway: ColorwayId;
  initialName: string;
  onBack: () => void;
  onComplete: (result: {
    dataset: WrappedDataset;
    isCustom: boolean;
    filename: string;
    tone: Tone;
    colorwayId: ColorwayId;
    userName: string;
  }) => void;
}

const GUIDE_TABS = [
  {
    id: 0 as const,
    tabPl: "1. Tylko YouTube",
    tabEn: "1. Only YouTube",
    titlePl: "Zaznacz wyłącznie „YouTube i YouTube Music”",
    titleEn: "Select ONLY \"YouTube and YouTube Music\"",
    descPl:
      "Domyślnie Google Takeout zaznacza wszystkie usługi (Zdjęcia, Dysk, Gmail), przez co paczka waży kilkadziesiąt GB i robi się godzinami. Przycisk poniżej otwiera gotowy filtr tylko na YouTube, albo kliknij „Odznacz wszystko” i wybierz sam YouTube.",
    descEn:
      "By default Google Takeout exports Drive, Photos, and Gmail (tens of GB). Our shortcut pre-selects only YouTube & YouTube Music, or click \"Deselect all\" first and pick YouTube alone.",
  },
  {
    id: 1 as const,
    tabPl: "2. Tylko historia",
    tabEn: "2. History only",
    titlePl: "W danych YouTube zostaw zaznaczoną wyłącznie „historia”",
    titleEn: "Inside YouTube data, keep ONLY \"history\"",
    descPl:
      "Kliknij „Uwzględniono wszystkie dane YouTube”, potem „Odznacz wszystko” i zaznacz wyłącznie „historia” -> OK. Paczka będzie ważyć ~3 MB zamiast 15 GB i wygeneruje się błyskawicznie.",
    descEn:
      "Click \"All YouTube data included\", click \"Deselect all\", check ONLY \"history\", and confirm OK. Your archive drops from 15 GB to ~3 MB.",
  },
  {
    id: 2 as const,
    tabPl: "3. Mail i .ZIP",
    tabEn: "3. Email & .ZIP",
    titlePl: "Zjedź na dół -> „Utwórz eksport” -> pobierz z maila",
    titleEn: "Scroll down -> \"Create export\" -> download from email",
    descPl:
      "Kliknij „Następny krok” i „Utwórz eksport”. Po 1-3 minutach przyjdzie mail od Google z przyciskiem „Pobierz pliki” (czasem trzeba podać hasło do konta Google).",
    descEn:
      "Tap \"Next step\" then \"Create export\". In 1-3 minutes Google emails a \"Download your files\" link.",
  },
  {
    id: 3 as const,
    tabPl: "4. Wrzuć plik",
    tabEn: "4. Drop file",
    titlePl: "Wybierz pobrany .ZIP w panelu obok (nie rozpakowuj!)",
    titleEn: "Drop the downloaded .ZIP file (do NOT unzip!)",
    descPl:
      "Wrzuć plik takeout-*.zip prosto z Pobranych. Na iPhonie: kliknij pole wyboru -> Przeglądaj -> Pobrane -> wskaż plik .zip. Przeglądarka wszystko rozpakuje i policzy lokalnie.",
    descEn:
      "Select the takeout-*.zip straight from Downloads. On iPhone: tap the upload box -> Browse -> Downloads -> pick the .zip.",
  },
];

export function SetupWizard({
  lang,
  onChangeLang,
  defaultDataset,
  initialTone,
  initialColorway,
  initialName,
  onBack,
  onComplete,
}: SetupWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [guideStep, setGuideStep] = useState<0 | 1 | 2 | 3>(0);
  const [visitedGuide, setVisitedGuide] = useState<number[]>([0]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [useDemo, setUseDemo] = useState(false);
  const [includeRegularYt, setIncludeRegularYt] = useState(true);
  const [userName, setUserName] = useState(initialName);
  const [tone, setTone] = useState<Tone>(initialTone);
  const [colorwayId, setColorwayId] = useState<ColorwayId>(initialColorway);
  const [dragActive, setDragActive] = useState(false);

  const [stageIdx, setStageIdx] = useState(0);
  const [stageDetail, setStageDetail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectGuideStep = (idx: 0 | 1 | 2 | 3) => {
    setGuideStep(idx);
    setVisitedGuide((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  };

  const handleStartGenerate = async () => {
    setErrorMsg(null);
    setStep(3);
    setStageIdx(0);
    setStageDetail("");

    try {
      let ds: WrappedDataset;
      if (!useDemo && selectedFile) {
        setStageIdx(1);
        ds = await parseTakeoutFile(
          selectedFile,
          (msg) => setStageDetail(msg),
          { includeRegularYt }
        );

        setStageIdx(2);
        setStageDetail(
          lang === "pl" ? "Szukam okładek i lat wydania..." : "Fetching covers and release years..."
        );
        ds = await enrichDatasetInBrowser(ds, (done, total) => {
          setStageDetail(
            lang === "pl"
              ? `Uzupełniono ${done}/${total} utworów i artystów`
              : `Enriched ${done}/${total} tracks and artists`
          );
        });
      } else if (defaultDataset) {
        setStageIdx(1);
        await new Promise((r) => window.setTimeout(r, 240));
        setStageIdx(2);
        await new Promise((r) => window.setTimeout(r, 240));
        ds = defaultDataset;
      } else {
        throw new Error(lang === "pl" ? "Brak danych wejściowych." : "Missing input dataset.");
      }

      setStageIdx(3);
      setStageDetail(lang === "pl" ? "Składam 12 kart..." : "Building 12 cards...");
      await new Promise((r) => window.setTimeout(r, 240));

      onComplete({
        dataset: ds,
        isCustom: Boolean(!useDemo && selectedFile),
        filename: selectedFile?.name || "demo",
        tone,
        colorwayId,
        userName: userName.trim() || (lang === "pl" ? "Ja" : "Me"),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStep(1);
    }
  };

  const canProceedStep1 = Boolean(selectedFile || (useDemo && defaultDataset));
  const currentGuide = GUIDE_TABS[guideStep];
  const previewTheme = resolveSlidePalette(colorwayId, 0);

  return (
    <div
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      className="min-h-[100dvh] w-full bg-[#09090d] text-[#f8f7f3] flex flex-col overflow-x-clip"
    >
      {/* Top Bar */}
      <header className="w-full max-w-[1060px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={step === 2 ? () => setStep(1) : onBack}
          disabled={step === 3}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-xs font-bold transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft size={15} weight="bold" aria-hidden="true" />
          <span>{lang === "pl" ? "Wróć" : "Back"}</span>
        </button>

        <div className="flex items-center gap-2.5">
          <YtMusicDisc fill="#FF1E42" size={24} />
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === n ? "w-7 bg-[#ff1e42]" : step > n ? "w-3 bg-emerald-400" : "w-3 bg-white/15"
                }`}
              />
            ))}
          </div>
        </div>

        <div
          role="group"
          aria-label={lang === "pl" ? "Język" : "Language"}
          className="flex items-center rounded-full bg-white/[0.07] p-0.5 border border-white/10"
        >
          {(["pl", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              disabled={step === 3}
              onClick={() => onChangeLang(code)}
              className={`px-2.5 py-1 rounded-full font-display text-[11px] font-extrabold uppercase transition-colors cursor-pointer ${
                lang === code ? "bg-white text-[#09090d]" : "text-[#b5b4c2]"
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1060px] mx-auto px-4 sm:px-6 py-3 sm:py-6 flex flex-col overflow-x-clip">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="wizard-step-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex-1 flex flex-col gap-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className="font-display text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ff4775]">
                    {lang === "pl" ? "KROK 1 Z 3 · DANE Z GOOGLE TAKEOUT" : "STEP 1 OF 3 · GOOGLE TAKEOUT"}
                  </span>
                  <h1 className="font-display font-black text-2xl sm:text-4xl tracking-tight mt-1">
                    {lang === "pl" ? "Pobierz historię i wrzuć tutaj" : "Export your history & drop it here"}
                  </h1>
                </div>
                <a
                  href="https://takeout.google.com/settings/takeout/custom/youtube"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-full bg-white text-[#09090d] font-display font-extrabold text-xs hover:bg-white/90 transition-transform active:scale-[0.98] shrink-0 self-start sm:self-auto"
                >
                  <span>{lang === "pl" ? "Otwórz Google Takeout (tylko YouTube)" : "Open Takeout (YouTube only)"}</span>
                  <ArrowSquareOut size={15} weight="bold" aria-hidden="true" />
                </a>
              </div>

              {/* Split Studio Layout: Visual Guide Left, Upload Dock Right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Visual Walkthrough */}
                <div className="lg:col-span-7 space-y-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {GUIDE_TABS.map((g, idx) => {
                      const active = guideStep === idx;
                      const visited = visitedGuide.includes(idx) && !active;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => selectGuideStep(g.id)}
                          className={`relative px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                            active
                              ? "border-[#ff1e42]/70 bg-[#ff1e42]/16 text-white"
                              : visited
                              ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/15"
                              : "border-white/[0.08] bg-white/[0.03] text-[#b5b4c2] hover:bg-white/[0.08]"
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
                              active
                                ? "bg-[#ff1e42] text-white"
                                : visited
                                ? "bg-emerald-400 text-[#09090d]"
                                : "bg-white/10 text-white"
                            }`}
                          >
                            {visited ? <Check size={12} weight="bold" /> : idx + 1}
                          </span>
                          <span className="font-display font-bold text-xs truncate">
                            {lang === "pl" ? g.tabPl.replace(/^\d+\.\s*/, "") : g.tabEn.replace(/^\d+\.\s*/, "")}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Screen Mockup */}
                  <TakeoutGuideMockup step={guideStep} lang={lang} />

                  {/* Step Caption & Prev/Next */}
                  <div className="px-1 space-y-2.5">
                    <div className="font-display font-extrabold text-sm sm:text-base text-white">
                      {lang === "pl" ? currentGuide.titlePl : currentGuide.titleEn}
                    </div>
                    <p className="text-xs sm:text-sm text-[#c7c5d4] leading-relaxed">
                      {lang === "pl" ? currentGuide.descPl : currentGuide.descEn}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        disabled={guideStep === 0}
                        onClick={() => selectGuideStep((guideStep - 1) as 0 | 1 | 2 | 3)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#9b9aad] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <CaretLeft size={14} weight="bold" />
                        <span>{lang === "pl" ? "Poprzedni ekran" : "Previous screen"}</span>
                      </button>

                      {guideStep < 3 ? (
                        <button
                          type="button"
                          onClick={() => selectGuideStep((guideStep + 1) as 0 | 1 | 2 | 3)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ff4775] hover:text-[#ff7597] cursor-pointer"
                        >
                          <span>{lang === "pl" ? "Następny ekran" : "Next screen"}</span>
                          <CaretRight size={14} weight="bold" />
                        </button>
                      ) : (
                        <span className="text-xs font-bold text-emerald-300">
                          {lang === "pl" ? "Gotowe! Wybierz plik w panelu obok" : "Ready! Drop your file on the right"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Cohesive Upload Dock */}
                <div className="lg:col-span-5 rounded-3xl studio-surface border border-white/12 p-4 sm:p-5 space-y-4">
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) {
                        setSelectedFile(f);
                        setUseDemo(false);
                        setErrorMsg(null);
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-2.5 px-4 py-8 rounded-2xl border-2 border-dashed transition-colors cursor-pointer text-center ${
                      selectedFile
                        ? "border-emerald-400/70 bg-emerald-500/10"
                        : dragActive
                        ? "border-[#ff1e42] bg-[#ff1e42]/10"
                        : "border-white/20 bg-white/[0.025] hover:border-white/35"
                    }`}
                  >
                    <input
                      type="file"
                      accept=".zip,.html,.htm,.json"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setSelectedFile(f);
                          setUseDemo(false);
                          setErrorMsg(null);
                        }
                      }}
                    />
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                        selectedFile ? "bg-emerald-500/20 text-emerald-300" : "bg-[#ff1e42]/20 text-[#ff4775]"
                      }`}
                    >
                      {selectedFile ? (
                        <FileArchive size={26} weight="duotone" />
                      ) : (
                        <UploadSimple size={26} weight="bold" />
                      )}
                    </div>
                    <div className="font-display font-extrabold text-sm sm:text-base max-w-full truncate px-2">
                      {selectedFile
                        ? selectedFile.name
                        : lang === "pl"
                        ? "Wybierz plik takeout-*.zip"
                        : "Select takeout-*.zip"}
                    </div>
                    <span className="text-xs text-[#9b9aad]">
                      {selectedFile
                        ? `${Math.round(selectedFile.size / 1024).toLocaleString("pl-PL")}\u00a0KB · ${
                            lang === "pl" ? "Kliknij, aby zmienić" : "Tap to replace"
                          }`
                        : lang === "pl"
                        ? "Obsługuje .zip, .html oraz .json · 100% lokalnie"
                        : "Supports .zip, .html & .json · 100% local"}
                    </span>
                  </label>

                  {errorMsg && (
                    <div className="rounded-xl bg-[#ff1e42]/15 border border-[#ff1e42]/40 px-3.5 py-2.5 text-xs font-semibold text-[#ff9aa8]">
                      {errorMsg}
                    </div>
                  )}

                  {/* Hairline Toggle inside Dock */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeRegularYt}
                    onClick={() => setIncludeRegularYt((v) => !v)}
                    className="w-full pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs sm:text-sm text-white">
                        {lang === "pl" ? "Uwzględnij muzykę ze zwykłego YouTube" : "Include music videos & sets"}
                      </div>
                      <div className="text-[11px] text-[#9b9aad] mt-0.5 leading-snug">
                        {lang === "pl"
                          ? "Dodaje teledyski, sety DJ-skie i kanały Topic (bez podcastów i Shorts)."
                          : "Adds music videos, DJ sets, and Topic tracks (skips podcasts & Shorts)."}
                      </div>
                    </div>
                    <div
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        includeRegularYt ? "bg-[#ff1e42]" : "bg-white/20"
                      }`}
                    >
                      <motion.div
                        initial={false}
                        animate={{ x: includeRegularYt ? 20 : 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 32 }}
                        className="w-5 h-5 rounded-full bg-white"
                      />
                    </div>
                  </button>

                  <div className="pt-2 space-y-2.5">
                    <button
                      type="button"
                      disabled={!canProceedStep1}
                      onClick={() => setStep(2)}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-sm transition-all active:scale-[0.98] disabled:opacity-40 cursor-pointer shadow-[0_10px_30px_rgba(255,30,66,0.3)]"
                    >
                      <span>{lang === "pl" ? "Dalej: dopasuj styl kart" : "Next: customize style"}</span>
                      <ArrowRight size={17} weight="bold" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setUseDemo(true);
                        setSelectedFile(null);
                        setErrorMsg(null);
                        setStep(2);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-[#9b9aad] hover:text-white transition-colors cursor-pointer"
                    >
                      <Sparkle size={14} weight="fill" className="text-[#2ef2c9]" aria-hidden="true" />
                      <span>
                        {lang === "pl"
                          ? "Nie masz teraz pliku? Przetestuj na danych demo"
                          : "No file handy? Try the demo dataset"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="wizard-step-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex-1 flex flex-col gap-6"
            >
              <div>
                <span className="font-display text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#ff4775]">
                  {lang === "pl" ? "KROK 2 Z 3 · STYL I TON" : "STEP 2 OF 3 · STYLE & TONE"}
                </span>
                <h1 className="font-display font-black text-2xl sm:text-4xl tracking-tight mt-1">
                  {lang === "pl" ? "Dopasuj wygląd i humor kart" : "Customize your card look & tone"}
                </h1>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
                {/* Left Column: Authentic 9:16 Live Mini-Poster Preview */}
                <div className="lg:col-span-5 flex flex-col items-center">
                  <div
                    style={{
                      backgroundColor: previewTheme.bg,
                      color: previewTheme.text,
                      borderColor: previewTheme.stroke,
                    }}
                    className="w-full max-w-[270px] aspect-[9/16] rounded-[28px] border p-5 flex flex-col justify-between shadow-[0_24px_70px_rgba(0,0,0,0.6)] transition-colors duration-300"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={{
                            backgroundColor: previewTheme.accent,
                            color: previewTheme.accentText,
                          }}
                          className="px-3 py-1 rounded-full font-display text-[10px] font-black uppercase tracking-wider truncate max-w-[140px]"
                        >
                          {userName.trim() ? userName.trim() : lang === "pl" ? "TWÓJ PODGLĄD" : "YOUR PREVIEW"}
                        </span>
                        <span style={{ color: previewTheme.textMuted }} className="font-display text-[11px] font-black">
                          2026
                        </span>
                      </div>

                      <div>
                        <div className="font-display font-black text-5xl tracking-tight leading-none mt-2 tabular-nums">
                          53&nbsp;243
                        </div>
                        <div
                          style={{ color: previewTheme.secondary }}
                          className="font-display font-extrabold text-xs uppercase tracking-wider mt-1"
                        >
                          {lang === "pl" ? "minut z muzyką" : "minutes listened"}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div
                        style={{
                          backgroundColor: previewTheme.surface,
                          borderColor: previewTheme.stroke,
                        }}
                        className="rounded-2xl border p-3.5"
                      >
                        <div
                          style={{ color: previewTheme.secondary }}
                          className="font-display text-[10px] font-black uppercase tracking-wider mb-1"
                        >
                          {tone === "roast" ? (lang === "pl" ? "NA OSTRO" : "ROAST") : lang === "pl" ? "GRZECZNIEJ" : "POLITE"}
                        </div>
                        <p className="text-xs font-semibold leading-snug">
                          {tone === "roast"
                            ? lang === "pl"
                              ? "Algorytm przestał podsuwać nowe hity i po prostu podaje chusteczki."
                              : "The algorithm stopped recommending tracks and just hands out tissues."
                            : lang === "pl"
                            ? "Twój pełny muzyczny portret roku w 12 kartach pod Instagram."
                            : "Your complete listening portrait in 12 Instagram-ready cards."}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[10px] font-bold opacity-70 px-1">
                        <span>{lang === "pl" ? previewTheme.namePl : previewTheme.nameEn}</span>
                        <span>1080×1920</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Clean Editorial Controls */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Nickname */}
                  <div className="space-y-2">
                    <label htmlFor="setup-nickname" className="block font-display text-xs font-extrabold uppercase tracking-wider text-[#b5b4c2]">
                      {lang === "pl" ? "Imię lub ksywka (opcjonalnie pod porównania Blend)" : "Nickname (optional, for Blend)"}
                    </label>
                    <input
                      id="setup-nickname"
                      type="text"
                      maxLength={24}
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder={lang === "pl" ? "np. Kuba" : "e.g. Alex"}
                      className="w-full px-4 py-3 rounded-xl bg-white/[0.04] border border-white/15 focus:border-[#ff1e42] focus:outline-none text-sm font-semibold text-white placeholder:text-white/35 transition-colors"
                    />
                  </div>

                  {/* Tone Selector */}
                  <div className="space-y-2">
                    <div className="font-display text-xs font-extrabold uppercase tracking-wider text-[#b5b4c2]">
                      {lang === "pl" ? "Ton komentarzy na kartach" : "Commentary tone"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        aria-pressed={tone === "roast"}
                        onClick={() => setTone("roast")}
                        className={`rounded-2xl p-4 border text-left transition-all active:scale-[0.98] cursor-pointer ${
                          tone === "roast"
                            ? "bg-[#ff1e42]/18 border-[#ff1e42] text-white"
                            : "bg-white/[0.03] border-white/[0.08] text-[#b5b4c2] hover:bg-white/[0.07]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Flame size={20} weight="fill" className="text-[#ff4775]" aria-hidden="true" />
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#ff1e42] text-white">
                            {lang === "pl" ? "Domyślny" : "Default"}
                          </span>
                        </div>
                        <div className="font-display font-black text-base mt-2 text-white">
                          {lang === "pl" ? "Na ostro (Roast)" : "Roast Mode"}
                        </div>
                        <p className="text-xs text-[#c7c5d4] mt-0.5">
                          {lang === "pl"
                            ? "Sarkastyczne komentarze z Twoich liczb. Najlepsze na Stories."
                            : "Sharp jokes pulled straight from your numbers."}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-pressed={tone === "classic"}
                        onClick={() => setTone("classic")}
                        className={`rounded-2xl p-4 border text-left transition-all active:scale-[0.98] cursor-pointer ${
                          tone === "classic"
                            ? "bg-white/14 border-white text-white"
                            : "bg-white/[0.03] border-white/[0.08] text-[#b5b4c2] hover:bg-white/[0.07]"
                        }`}
                      >
                        <Smiley size={20} weight="fill" className="text-[#2ef2c9]" aria-hidden="true" />
                        <div className="font-display font-black text-base mt-2 text-white">
                          {lang === "pl" ? "Grzeczniej" : "Polite Mode"}
                        </div>
                        <p className="text-xs text-[#c7c5d4] mt-0.5">
                          {lang === "pl"
                            ? "Klasyczny opis Twojego roku bez dogryzania."
                            : "Cleaner editorial commentary without roasts."}
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Colorways */}
                  <div className="space-y-2">
                    <div className="font-display text-xs font-extrabold uppercase tracking-wider text-[#b5b4c2]">
                      {lang === "pl" ? "Paleta kolorystyczna" : "Colorway"}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {COLORWAY_OPTIONS.map((cw) => {
                        const active = cw.id === colorwayId;
                        return (
                          <button
                            key={cw.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setColorwayId(cw.id)}
                            className={`rounded-xl p-2.5 border flex items-center gap-2.5 text-left transition-all active:scale-[0.97] cursor-pointer ${
                              active
                                ? "bg-white/12 border-white text-white"
                                : "bg-white/[0.03] border-white/[0.08] text-[#b5b4c2] hover:bg-white/[0.07]"
                            }`}
                          >
                            <span
                              style={{ background: cw.swatch }}
                              className="w-6 h-6 rounded-full shrink-0 border border-white/20 flex items-center justify-center"
                            >
                              {active && <Check size={12} weight="bold" className="text-white drop-shadow" />}
                            </span>
                            <span className="font-display font-bold text-xs truncate">
                              {lang === "pl" ? cw.labelPl : cw.labelEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
                      <ShieldCheck size={17} weight="fill" aria-hidden="true" />
                      <span>{lang === "pl" ? "100% prywatnie w przeglądarce" : "100% browser-only"}</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartGenerate}
                      className="inline-flex items-center justify-center gap-2 px-7 min-h-[50px] rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-sm sm:text-base transition-all active:scale-[0.98] shadow-[0_12px_36px_rgba(255,30,66,0.35)] cursor-pointer"
                    >
                      <span>{lang === "pl" ? "Generuj moje Wrapped" : "Generate My Wrapped"}</span>
                      <ArrowRight size={18} weight="bold" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="wizard-step-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="flex-1 flex flex-col items-center justify-center py-8 max-w-[460px] mx-auto w-full text-center"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
              >
                <YtMusicDisc fill="#FF1E42" size={64} />
              </motion.div>
              <h1 className="font-display font-black text-2xl sm:text-3xl mt-5">
                {lang === "pl" ? "Składamy Twoje Wrapped 2026" : "Building Your 2026 Wrapped"}
              </h1>
              <p className="text-xs sm:text-sm text-[#b5b4c2] mt-2 min-h-[20px]">
                {stageDetail || (lang === "pl" ? "Przygotowuję dane..." : "Preparing dataset...")}
              </p>

              <div className="w-full space-y-2.5 mt-7 text-left">
                {[
                  {
                    id: 1,
                    pl: "Analiza historii odsłuchów i ukrytych pętli",
                    en: "Parsing watch history & repeat loops",
                  },
                  {
                    id: 2,
                    pl: "Dociąganie okładek, zdjęć i lat wydania",
                    en: "Fetching album covers & release years",
                  },
                  {
                    id: 3,
                    pl: "Składanie 12 kart 1080×1920 pod Instagram",
                    en: "Assembling 12 Instagram-ready cards",
                  },
                ].map((item) => {
                  const done = stageIdx > item.id;
                  const active = stageIdx === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl px-4 py-3.5 border flex items-center gap-3 transition-colors ${
                        done
                          ? "bg-emerald-500/12 border-emerald-400/35 text-white"
                          : active
                          ? "bg-[#ff1e42]/15 border-[#ff1e42]/50 text-white"
                          : "bg-white/[0.03] border-white/[0.08] text-[#8d8c9e]"
                      }`}
                    >
                      {done ? (
                        <CheckCircle size={20} weight="fill" className="text-emerald-400 shrink-0" />
                      ) : active ? (
                        <CircleNotch size={20} weight="bold" className="text-[#ff4775] animate-spin shrink-0" />
                      ) : (
                        <div className="w-5 h-5 rounded-full border border-white/20 shrink-0" />
                      )}
                      <span className="font-display font-bold text-sm">
                        {lang === "pl" ? item.pl : item.en}
                      </span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
