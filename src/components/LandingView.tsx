import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CaretDown, Compass, GithubLogo, Globe, InstagramLogo } from "@phosphor-icons/react";
import { useReducedMotion } from "motion/react";
import { renderSlideContent } from "../cards/slideRegistry";
import { chooseCopy } from "../lib/cards/copyPool";
import { evaluatePool, selectCards } from "../lib/cards/pool";
import { dict } from "../i18n";
import { resolveSlidePalette } from "../theme/colorways";
import type { Lang, WrappedDataset } from "../types/wrapped";
import { StoryCanvas } from "./StoryCanvas";
import { CardFrame } from "./shell/CardFrame";
import { Collapse } from "./shell/Collapse";
import { LangSwitch } from "./shell/LangSwitch";
import { Wordmark } from "./shell/Wordmark";

export const AUTHOR_LINKS = [
  { id: "kolbusz", label: "kolbusz.xyz", href: "https://kolbusz.xyz", icon: Globe },
  { id: "podhale", label: "stronypodhale.pl", href: "https://stronypodhale.pl", icon: Compass },
  { id: "github", label: "GitHub", href: "https://github.com/s-kolbusz", icon: GithubLogo },
  { id: "instagram", label: "Instagram", href: "https://instagram.com/hunterofhope", icon: InstagramLogo },
] as const;

/** Cards shown in the live demo: minutes, #1 artist (quiz already revealed), summary. */
const DEMO_SLIDES = ["minutes", "top-artist", "summary"];
const CYCLE_MS = 4200;

interface LandingViewProps {
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  demo: WrappedDataset | null;
  hasSaved: boolean;
  hasBlendInvite: boolean;
  onResume: () => void;
  onStartSetup: () => void;
  onOpenDemo: (cardId?: string) => void;
}

function useCardScale() {
  const pick = () => (window.innerWidth >= 1024 ? 0.3 : window.innerWidth >= 640 ? 0.27 : 0.24);
  const [s, setS] = useState(pick);
  useEffect(() => {
    const on = () => setS(pick());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return s;
}

function LiveDemo({ lang, demo, onOpen }: { lang: Lang; demo: WrappedDataset | null; onOpen: (cardId: string) => void }) {
  const t = dict(lang);
  const reduced = useReducedMotion();
  const scale = useCardScale();
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(false);
  const [userPicked, setUserPicked] = useState(false);

  useEffect(() => {
    if (reduced || hold || userPicked || !demo) return;
    const h = window.setInterval(() => {
      if (!document.hidden) setActive((a) => (a + 1) % DEMO_SLIDES.length);
    }, CYCLE_MS);
    return () => window.clearInterval(h);
  }, [reduced, hold, userPicked, demo]);

  const cards = useMemo(() => {
    if (!demo) return null;
    // positions in the demo's own story, so counter and colours match the player
    const shown = selectCards(evaluatePool(demo));
    // the texts the player would show for the demo: picked over its whole story, not only the cards shown here
    const copy = chooseCopy(demo, lang, "roast", shown);
    return DEMO_SLIDES.map((id) => {
      const idx = Math.max(0, shown.indexOf(id));
      const theme = resolveSlidePalette("wrapped-mix", idx);
      const s = renderSlideContent(id, idx, demo, theme, lang, { isExport: true, tone: "roast", copy });
      return { id, idx, total: shown.length, theme, s };
    });
  }, [demo, lang]);

  const w = 1080 * scale;
  return (
    <figure
      className="flex flex-col items-center gap-4"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <button
        type="button"
        onClick={() => onOpen(DEMO_SLIDES[active])}
        aria-label={t.landing.example}
        className="press relative block text-left rounded-[18px]"
        style={{ width: w, height: 1920 * scale }}
      >
        {cards ? (
          cards.map(({ id, idx, total, theme, s }, i) => (
            <div
              key={id}
              aria-hidden={i !== active}
              className="absolute inset-0 transition-opacity duration-(--dur-ambient) ease-out"
              style={{ opacity: i === active ? 1 : 0 }}
            >
              <CardFrame scale={scale} radius={18} className="shadow-[0_40px_90px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.06)]">
                <StoryCanvas theme={theme} lang={lang} slideIndex={idx} totalSlides={total} backdrop={s.backdrop} year={demo?.meta.year}>
                  {s.content}
                </StoryCanvas>
              </CardFrame>
            </div>
          ))
        ) : (
          <div className="absolute inset-0 rounded-[18px] bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]" />
        )}
      </button>
      <figcaption className="flex items-center gap-3 text-[13px] text-muted">
        <span>{t.landing.demoCaption}</span>
        <span className="flex items-center" role="group" aria-label={t.player.cards}>
          {DEMO_SLIDES.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={t.landing.demoPick((cards?.[i].idx ?? 0) + 1, t.slideTitles[id])}
              aria-pressed={i === active}
              onClick={() => {
                setActive(i);
                setUserPicked(true);
              }}
              className="hit w-7 h-7 grid place-items-center cursor-pointer rounded-full"
            >
              <span className={`block h-1.5 rounded-full transition-all duration-(--dur-state) ease-out ${i === active ? "w-4 bg-ink" : "w-1.5 bg-white/30"}`} />
            </button>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

export function LandingView(p: LandingViewProps) {
  const { lang } = p;
  const t = dict(lang);
  const [howOpen, setHowOpen] = useState(false);

  return (
    <div
      className="min-h-[100dvh] w-full bg-bg text-ink flex flex-col overflow-x-clip"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <header className="w-full max-w-[1160px] mx-auto h-16 sm:h-20 px-5 sm:px-8 flex items-center justify-between">
        <Wordmark />
        <LangSwitch lang={lang} onChange={p.onChangeLang} />
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-6 sm:pt-10 lg:pt-6 pb-16 grid lg:grid-cols-[minmax(0,1fr)_auto] gap-14 lg:gap-20 items-center">
        <div className="max-w-[660px]">
          {p.hasBlendInvite && (
            <p className="mb-6 text-[15px] leading-snug text-ink border-l-2 border-ink/60 pl-3">{t.landing.blendInvite}</p>
          )}

          <h1 className="font-display font-black text-[42px] sm:text-[60px] lg:text-[64px] leading-[1] tracking-[-0.035em] text-balance">
            <span className="block">{t.landing.titleA}</span>
            <span className="block text-muted">{t.landing.titleB}</span>
          </h1>

          <p className="mt-6 text-[17px] sm:text-[19px] leading-relaxed text-ink/85 max-w-[540px] text-pretty">{t.landing.sub}</p>

          <div className="mt-9 flex flex-col sm:flex-row gap-2.5">
            <button type="button" className="btn btn-lg btn-primary" onClick={p.onStartSetup}>
              <span>{t.landing.cta}</span>
              <ArrowRight size={20} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn-lg btn-quiet" onClick={() => p.onOpenDemo()}>
              {t.landing.example}
            </button>
          </div>

          {p.hasSaved && (
            <p className="mt-5 text-[15px] text-muted">
              {t.landing.resume}{" "}
              <button type="button" onClick={p.onResume} className="hit link-quiet font-semibold">
                {t.landing.resumeCta}
              </button>
            </p>
          )}

          <div className="mt-7 text-[15px]">
            <span className="text-muted">{t.landing.privacy} </span>
            <button
              type="button"
              aria-expanded={howOpen}
              aria-controls="how-it-works"
              onClick={() => setHowOpen((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold link-quiet cursor-pointer min-h-[44px]"
            >
              {t.landing.how}
              <CaretDown size={16} aria-hidden="true" className={`transition-transform duration-(--dur-state) ease-out ${howOpen ? "rotate-180" : ""}`} />
            </button>
            <Collapse id="how-it-works" open={howOpen} className="mt-3 grid sm:grid-cols-2 gap-x-8 gap-y-5 max-w-[600px] pt-4 border-t border-line">
              {t.landing.howItems.map((it) => (
                <div key={it.t}>
                  <h2 className="font-display font-bold text-[15px]">{it.t}</h2>
                  <p className="mt-1 text-[14px] leading-relaxed text-muted text-pretty">{it.d}</p>
                </div>
              ))}
              <p className="sm:col-span-2">
                <a href="#privacy" className="inline-flex items-center min-h-[44px] text-[15px] font-semibold link-quiet">
                  {t.privacy.more}
                </a>
              </p>
            </Collapse>
          </div>
        </div>

        <div className="justify-self-center">
          <LiveDemo lang={lang} demo={p.demo} onOpen={(s) => p.onOpenDemo(s)} />
        </div>
      </main>

      <footer className="w-full max-w-[1160px] mx-auto px-5 sm:px-8 py-8 border-t border-line flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="text-[13px] leading-relaxed text-muted">
          <p className="text-ink font-semibold">{t.landing.footerAuthor}</p>
          <p className="text-pretty">{t.brand.disclaimer}</p>
          <a href="#privacy" className="inline-flex items-center min-h-[44px] text-[14px] font-semibold link-quiet">
            {t.privacy.linkLabel}
          </a>
        </div>
        <nav aria-label={t.landing.footerLinks} className="flex flex-wrap gap-x-5 gap-y-1">
          {AUTHOR_LINKS.map(({ id, label, href, icon: I }) => (
            <a
              key={id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="press inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-muted hover:text-ink"
            >
              <I size={18} aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
