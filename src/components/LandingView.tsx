import {
  ArrowRight,
  Compass,
  GithubLogo,
  Globe,
  InstagramLogo,
  Play,
  Users,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import type { Lang } from "../types/wrapped";
import { YtMusicDisc } from "./StoryCanvas";

export const AUTHOR_LINKS = [
  {
    id: "kolbusz",
    label: "kolbusz.xyz",
    href: "https://kolbusz.xyz",
    icon: Globe,
  },
  {
    id: "podhale",
    label: "stronypodhale.pl",
    href: "https://stronypodhale.pl",
    icon: Compass,
  },
  {
    id: "github",
    label: "GitHub",
    href: "https://github.com/s-kolbusz",
    icon: GithubLogo,
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://instagram.com/hunterofhope",
    icon: InstagramLogo,
  },
] as const;

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface LandingViewProps {
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  hasBlendInvite: boolean;
  onStartSetup: () => void;
  onOpenDemo: () => void;
}

export function LandingView({
  lang,
  onChangeLang,
  hasBlendInvite,
  onStartSetup,
  onOpenDemo,
}: LandingViewProps) {
  const pillars = [
    {
      index: "01",
      titlePl: "Zero wysyłania",
      titleEn: "100% browser-only",
      descPl: "Parsowanie pliku .ZIP działa wyłącznie w pamięci przeglądarki.",
      descEn: "Takeout history stays strictly inside your browser session.",
    },
    {
      index: "02",
      titlePl: "YT Music + YouTube",
      titleEn: "YT Music + YouTube",
      descPl: "Łączy streamy audio z teledyskami, setami DJ-skimi i ukrytymi pętlami.",
      descEn: "Combines audio plays with music videos, DJ sets, and loops.",
    },
    {
      index: "03",
      titlePl: "9:16, 4:5 i Blend",
      titleEn: "9:16, 4:5 & Blend",
      descPl: "Eksport pod Instagram Stories i karuzelę oraz porównanie ze znajomymi.",
      descEn: "Ready for IG Stories or feed carousels plus friend comparisons.",
    },
  ];

  return (
    <div
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      className="min-h-[100dvh] w-full bg-[#09090d] text-[#f8f7f3] flex flex-col overflow-x-clip relative"
    >
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_OUT }}
        className="relative z-10 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-4 sm:py-6 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <YtMusicDisc fill="#FF1E42" size={32} />
          <span className="font-display font-black text-base sm:text-lg tracking-tight">
            YouTube Music Wrapped 2026
          </span>
        </div>

        <div
          role="group"
          aria-label={lang === "pl" ? "Język" : "Language"}
          className="flex items-center rounded-full bg-white/[0.06] p-0.5 border border-white/10"
        >
          {(["pl", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={lang === code}
              onClick={() => onChangeLang(code)}
              className={`px-3 py-1 rounded-full font-display text-xs font-extrabold uppercase transition-colors active:scale-95 cursor-pointer ${
                lang === code ? "bg-white text-[#09090d]" : "text-[#b5b4c2] hover:text-white"
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </motion.header>

      {/* Main Hero */}
      <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-4 sm:py-10 flex flex-col lg:grid lg:grid-cols-12 items-center gap-10 lg:gap-12">
        <div className="lg:col-span-7 flex flex-col items-start">
          {hasBlendInvite && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, ease: EASE_OUT }}
              className="mb-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#ff1e42]/15 border border-[#ff1e42]/40 text-xs font-bold text-[#ff9aa8]"
            >
              <Users size={15} weight="bold" aria-hidden="true" />
              <span>
                {lang === "pl"
                  ? "Znajomy wysłał Ci porównanie gustów! Wgraj swoje dane lub wejdź do podsumowania."
                  : "A friend sent you a Taste Blend invite! Upload your Takeout or open demo."}
              </span>
            </motion.div>
          )}

          {/* Minimal editorial eyebrow */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.04, ease: EASE_OUT }}
            className="inline-flex items-center gap-2.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] text-[#b5b4c2]"
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ff1e42] opacity-70" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ff1e42]" />
            </span>
            <span>{lang === "pl" ? "WYDANIE 2026 · YT MUSIC + YOUTUBE" : "2026 EDITION · YT MUSIC + YOUTUBE"}</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.09, ease: EASE_OUT }}
            className="font-display font-black text-4xl sm:text-6xl leading-[0.95] tracking-[-0.035em] mt-4"
          >
            {lang === "pl"
              ? "Oficjalne podsumowanie YT Music znów zawiodło?"
              : "Official YT Music Recap felt half-baked?"}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.14, ease: EASE_OUT }}
            className="font-sans text-base sm:text-xl font-medium text-[#b5b4c2] leading-relaxed mt-4 max-w-[590px]"
          >
            {lang === "pl"
              ? "Zrób własne Wrapped z pliku Google Takeout: prawdziwe minuty z YT Music i YouTube, ukryte pętle, wiek muzyczny, archetyp i szybki eksport prosto na Instagram."
              : "Build your real Wrapped from Google Takeout: combined YT Music & YouTube plays, repeat loops, listening age, music archetype, and 1-tap Instagram export."}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.19, ease: EASE_OUT }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto mt-7"
          >
            <motion.button
              type="button"
              onClick={onStartSetup}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center justify-center gap-2.5 px-7 min-h-[52px] rounded-full bg-[#ff1e42] hover:bg-[#e5193a] text-white font-display font-extrabold text-base transition-colors shadow-[0_12px_36px_rgba(255,30,66,0.35)] cursor-pointer"
            >
              <span>{lang === "pl" ? "Zrób własne Wrapped" : "Build Your Wrapped"}</span>
              <ArrowRight size={19} weight="bold" aria-hidden="true" />
            </motion.button>

            <motion.button
              type="button"
              onClick={onOpenDemo}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center justify-center gap-2 px-6 min-h-[52px] rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-white font-display font-bold text-base transition-colors cursor-pointer"
            >
              <Play size={16} weight="fill" aria-hidden="true" />
              <span>{lang === "pl" ? "Zobacz gotowy przykład" : "Preview Demo"}</span>
            </motion.button>
          </motion.div>

          {/* Hairline-divided editorial ledger instead of 3 boxed cards */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.25, ease: EASE_OUT }}
            className="w-full mt-9 rounded-2xl bg-white/[0.025] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10"
          >
            {pillars.map((item) => (
              <div key={item.index} className="p-4 sm:px-5 sm:py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-black text-sm text-white">
                    {lang === "pl" ? item.titlePl : item.titleEn}
                  </span>
                  <span className="font-display text-[11px] font-black text-[#ff4775] tabular-nums">
                    {item.index}
                  </span>
                </div>
                <p className="text-xs text-[#9b9aad] mt-1.5 leading-relaxed">
                  {lang === "pl" ? item.descPl : item.descEn}
                </p>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Visual Showcase Stack with focused studio spotlight */}
        <div className="lg:col-span-5 w-full flex items-center justify-center py-2 relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[340px] h-[340px] rounded-full bg-[#ff1e42]/16 blur-[110px]"
          />

          <div className="relative w-[300px] sm:w-[340px] h-[440px] sm:h-[490px]">
            {/* Back Card Left */}
            <motion.div
              initial={{ opacity: 0, y: 24, rotate: -10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, rotate: -6, scale: 1 }}
              whileHover={{ y: -6, rotate: -7 }}
              transition={{ duration: 0.48, delay: 0.18, ease: EASE_OUT }}
              className="absolute left-0 top-8 w-[210px] sm:w-[230px] h-[360px] sm:h-[400px] rounded-[28px] bg-[#161524] border border-white/15 p-5 shadow-2xl flex flex-col justify-between"
            >
              <div>
                <span className="inline-block px-3 py-1 rounded-full bg-[#2ef2c9] text-[#111216] font-display text-[10px] font-black uppercase tracking-wider">
                  {lang === "pl" ? "WIEK MUZYCZNY" : "LISTENING AGE"}
                </span>
                <div className="font-display font-black text-5xl mt-4 tabular-nums">24</div>
                <div className="font-sans text-xs font-bold text-[#b5b4c2] mt-1">
                  {lang === "pl" ? "lata (57% premier 2025-26)" : "years (57% 2025-26 drops)"}
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-3 text-xs font-semibold text-white/85">
                {lang === "pl" ? "260 wykrytych mikrogatunków" : "260 detected microgenres"}
              </div>
            </motion.div>

            {/* Front Hero Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 26, rotate: 7, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, rotate: 3, scale: 1 }}
              whileHover={{ y: -6, rotate: 2 }}
              transition={{ duration: 0.5, delay: 0.24, ease: EASE_OUT }}
              className="absolute right-0 top-0 w-[235px] sm:w-[260px] h-[400px] sm:h-[445px] rounded-[30px] bg-gradient-to-br from-[#ff1e42] via-[#d91235] to-[#790922] text-white p-6 shadow-[0_28px_70px_rgba(255,30,66,0.35)] border border-white/25 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-display text-[11px] font-black uppercase tracking-widest opacity-90">
                    2026 WRAPPED
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-black/25 font-display text-[10px] font-black">
                    ENLM
                  </span>
                </div>
                <div className="font-display font-black text-6xl tracking-tight mt-4 tabular-nums">
                  53&nbsp;243
                </div>
                <div className="text-xs font-bold uppercase tracking-wider opacity-90">
                  {lang === "pl" ? "minut z muzyką" : "minutes listened"}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-2xl bg-black/25 backdrop-blur-sm p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/75">
                    {lang === "pl" ? "ARCHETYP" : "ARCHETYPE"}
                  </div>
                  <div className="font-display font-black text-lg leading-tight mt-1">
                    {lang === "pl" ? "Koneser Jednej Randki" : "Serial Artist Ghoster"}
                  </div>
                </div>
                <div className="rounded-2xl bg-white text-[#111216] px-4 py-2.5 font-display font-extrabold text-xs text-center">
                  {lang === "pl" ? "Gotowe na Instagram 9:16" : "9:16 Instagram Ready"}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-6 mt-4 border-t border-white/10">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="font-display font-extrabold text-sm text-white">
              Sebastian Kolbusz · 2026
            </div>
            <p className="text-xs text-[#9b9aad]">
              {lang === "pl"
                ? "Niezależny generator podsumowania YouTube Music & YouTube. Działa lokalnie w przeglądarce."
                : "Independent YouTube Music & YouTube Wrapped generator. Runs locally in your browser."}
            </p>
          </div>

          <nav
            aria-label={lang === "pl" ? "Linki autora" : "Author links"}
            className="flex flex-wrap items-center gap-2"
          >
            {AUTHOR_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/10 text-xs font-bold text-[#e6e4f0] hover:text-white transition-all active:scale-[0.97]"
                >
                  <Icon size={15} weight="bold" className="text-[#ff4775]" aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </footer>
    </div>
  );
}
