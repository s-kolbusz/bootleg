import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isEnrichPending } from "./lib/enrich/pending";
import { MotionConfig } from "motion/react";
import { LandingView } from "./components/LandingView";
import { Toast } from "./components/shell/Toast";
import { OriginNotice } from "./components/shell/OriginNotice";
import { BRAND } from "./config/brand";
import { useOnline } from "./hooks/useOnline";
import { dict } from "./i18n";
import { refreshDatasetCopy } from "./lib/takeout/copy";
import { clearResult, loadResult, waiting, wizardStep, loadSettings, saveResult, saveSettings, type ShellSettings } from "./lib/persist";
import type { EnrichSession, TakeoutSession } from "./lib/takeoutClient";
import { withViewTransition } from "./lib/viewTransition";
import type { WrappedDataset } from "./types/wrapped";

const SetupFlow = lazy(() => import("./setup/SetupFlow"));
const Player = lazy(() => import("./player/Player"));
const PrivacyView = lazy(() => import("./components/PrivacyView").then((m) => ({ default: m.PrivacyView })));

type View = "boot" | "landing" | "setup" | "player";

interface Result {
  dataset: WrappedDataset;
  isDemo: boolean;
  regularYtPlays: number;
  session: TakeoutSession | null;
}

/** Blend code from `#blend=` (new) or `?blend=` (old links keep working). */
function readBlendCode(): string | null {
  const hash = window.location.hash.match(/blend=([A-Za-z0-9\-_]+)/);
  if (hash) return hash[1];
  return new URLSearchParams(window.location.search).get("blend");
}

function clearHash() {
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const isPrivacyHash = () => window.location.hash === "#privacy";

const hasViewTransitions = typeof document !== "undefined" && "startViewTransition" in document;

export function App() {
  const [settings, setSettings] = useState<ShellSettings>(loadSettings);
  const [view, setView] = useState<View>("boot");
  const [setupEntry, setSetupEntry] = useState<{ entry: "resume" | "upload" | "enrich"; welcomeBack: boolean }>({
    entry: "resume",
    welcomeBack: false,
  });
  const [demo, setDemo] = useState<WrappedDataset | null>(null);
  const [demoError, setDemoError] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [hasSaved, setHasSaved] = useState(false);
  const [recomputing, setRecomputing] = useState(false);
  const [blendCode] = useState(readBlendCode);
  const [blendPending, setBlendPending] = useState(() => readBlendCode() !== null);
  const [toast, setToast] = useState("");
  // The privacy page is addressable: it is open whenever the hash is #privacy.
  const [privacyOpen, setPrivacyOpen] = useState(isPrivacyHash);
  const [privacySeen, setPrivacySeen] = useState(isPrivacyHash);
  const online = useOnline();
  const pendingDemoOpen = useRef(false);
  const sessionRef = useRef<TakeoutSession | null>(null);
  sessionRef.current = result?.session ?? null;
  /** Worker of an enrichment resumed at app start (no upload in this visit). */
  const resumedRef = useRef<EnrichSession | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const { lang } = settings;
  const t = dict(lang);

  const patchSettings = useCallback((patch: Partial<ShellSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  useEffect(() => saveSettings(settings), [settings]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${BRAND.name} · ${t.brand.tagline}`;
  }, [lang, t]);

  useEffect(() => {
    const onHash = () => {
      const open = isPrivacyHash();
      setPrivacyOpen(open);
      if (open) setPrivacySeen(true);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const closePrivacy = useCallback(() => {
    setPrivacyOpen(false);
    if (isPrivacyHash()) clearHash();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const h = window.setTimeout(() => setToast(""), 3600);
    return () => window.clearTimeout(h);
  }, [toast]);

  // Boot: #wracam → upload; a saved result → player; otherwise the landing page.
  useEffect(() => {
    const comingBack = /^#wracam/.test(window.location.hash);
    if (comingBack) {
      clearHash();
      setSetupEntry({ entry: "upload", welcomeBack: true });
      setView("setup");
    }
    let alive = true;
    loadResult().then((saved) => {
      if (!alive) return;
      if (saved) {
        setHasSaved(true);
        setResult({ dataset: refreshDatasetCopy(saved.dataset), isDemo: false, regularYtPlays: saved.regularYtPlays, session: null });
        setSettings((st) => ({ ...st, includeRegularYt: saved.includeRegularYt ?? true }));
        // an unfinished enrichment (limit, closed tab) or a newer genre table: carry on in the background
        const st = loadSettings();
        if (st.coversEnabled && navigator.onLine) {
          const includeRegularYt = saved.includeRegularYt ?? true;
          import("./lib/takeoutClient").then(({ resumeEnrichment }) =>
            resumeEnrichment(
              { includeRegularYt, enabled: true },
              () => {},
              (dataset) => {
                if (!alive) return;
                let replaced = false;
                setResult((r) => {
                  if (!r || r.isDemo || r.session) return r; // a new upload took over
                  replaced = true;
                  return { ...r, dataset };
                });
                if (replaced) saveResult({ dataset, regularYtPlays: saved.regularYtPlays, includeRegularYt, savedAt: Date.now() });
              },
              (s) => (resumedRef.current = s)
            )
          );
        }
      }
      if (comingBack) return;
      // an upload whose tab closed while its first enrichment waited: back to the waiting screen
      const st = loadSettings();
      if (!saved && isEnrichPending() && st.coversEnabled && navigator.onLine) {
        setSetupEntry({ entry: "enrich", welcomeBack: false });
        setView("setup");
        return;
      }
      setView(saved ? "player" : "landing");
    });
    return () => {
      alive = false;
    };
  }, []);

  // Demo dataset: the live card on the landing page and "See an example".
  useEffect(() => {
    fetch("/data/wrapped-2026.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((json: WrappedDataset) => setDemo(refreshDatasetCopy(json)))
      .catch(() => setDemoError(true));
  }, []);

  const go = useCallback((v: View) => {
    withViewTransition(() => setView(v));
    window.scrollTo({ top: 0 });
  }, []);

  const openDemo = useCallback(() => {
    if (!demo) {
      if (demoError) setToast(t.demoFailed);
      else pendingDemoOpen.current = true;
      return;
    }
    setResult({ dataset: demo, isDemo: true, regularYtPlays: 0, session: null });
    go("player");
  }, [demo, demoError, go, t]);

  useEffect(() => {
    if (demo && pendingDemoOpen.current) {
      pendingDemoOpen.current = false;
      openDemo();
    }
  }, [demo, openDemo]);

  const startSetup = (entry: "resume" | "upload" = "resume") => {
    setSetupEntry({ entry, welcomeBack: false });
    go("setup");
  };

  const persist = (dataset: WrappedDataset, regularYtPlays: number, includeRegularYt: boolean) => {
    saveResult({ dataset, regularYtPlays, includeRegularYt, savedAt: Date.now() });
    setHasSaved(true);
  };

  const recomputeId = useRef(0);
  const toggleRegularYt = async (on: boolean) => {
    const current = result;
    const session = current?.session;
    if (!current || !session) return;
    const id = ++recomputeId.current;
    const isCurrent = () => recomputeId.current === id && sessionRef.current === session;
    patchSettings({ includeRegularYt: on });
    setRecomputing(true);
    try {
      const ds = await session.recompute({ includeRegularYt: on });
      if (!isCurrent()) return;
      setResult((r) => (r && r.session === session ? { ...r, dataset: ds } : r));
      persist(ds, current.regularYtPlays, on);
    } catch {
      if (isCurrent()) patchSettings({ includeRegularYt: !on });
    } finally {
      if (recomputeId.current === id) setRecomputing(false);
    }
  };

  const clearData = async () => {
    // stop the workers first so no background save lands after the clear
    result?.session?.dispose();
    resumedRef.current?.dispose();
    resumedRef.current = null;
    await clearResult();
    waiting.clear();
    wizardStep.clear();
    setResult(null);
    setHasSaved(false);
    patchSettings({ userName: "" });
    closePrivacy();
    setToast(t.more.cleared);
    go("landing");
  };

  const fallback = <div className="min-h-[100dvh] bg-bg" aria-busy="true" />;

  let screen: ReactNode = fallback;
  if (view === "landing") {
    screen = (
      <LandingView
        lang={lang}
        onChangeLang={(l) => patchSettings({ lang: l })}
        demo={demo}
        hasSaved={hasSaved}
        hasBlendInvite={Boolean(blendCode)}
        onResume={() => go("player")}
        onStartSetup={() => startSetup("resume")}
        onOpenDemo={openDemo}
      />
    );
  } else if (view === "setup") {
    screen = (
      <SetupFlow
        lang={lang}
        onChangeLang={(l) => patchSettings({ lang: l })}
        entry={setupEntry.entry}
        welcomeBack={setupEntry.welcomeBack}
        coversEnabled={settings.coversEnabled}
        onCovers={(v) => patchSettings({ coversEnabled: v })}
        onBack={() => go(result && !result.isDemo ? "player" : "landing")}
        onDone={({ session, dataset }) => {
          result?.session?.dispose();
          resumedRef.current?.dispose();
          resumedRef.current = null;
          patchSettings({ includeRegularYt: true });
          setResult({ dataset, isDemo: false, regularYtPlays: session.info.regularYtPlays, session });
          persist(dataset, session.info.regularYtPlays, true);
          go("player");
        }}
        onEnriched={async (session, dataset) => {
          if (sessionRef.current !== session) return; // still in setup: SetupFlow keeps it until hand-over
          const includeRegularYt = settingsRef.current.includeRegularYt;
          const ds = includeRegularYt ? dataset : await session.recompute({ includeRegularYt: false }).catch(() => null);
          if (!ds || sessionRef.current !== session) return;
          setResult((r) => (r && r.session === session ? { ...r, dataset: ds } : r));
          persist(ds, session.info.regularYtPlays, includeRegularYt);
        }}
      />
    );
  } else if (view === "player" && result) {
    screen = (
      <Player
        key={result.isDemo ? "demo" : "own"}
        dataset={result.dataset}
        isDemo={result.isDemo}
        settings={settings}
        onSettings={patchSettings}
        regularYt={
          result.isDemo || !result.session
            ? null
            : {
                plays: result.regularYtPlays,
                available: Boolean(result.session),
                busy: recomputing,
                onChange: toggleRegularYt,
              }
        }
        blendCode={blendCode}
        autoOpenCompare={blendPending && !result.isDemo}
        suspended={privacyOpen}
        onCompareAutoOpened={() => setBlendPending(false)}
        onHome={() => go("landing")}
        onNewFile={() => startSetup("upload")}
        onClearData={clearData}
        onToast={setToast}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={fallback}>
        <div key={view} className={hasViewTransitions ? undefined : "screen-in"}>
          {screen}
        </div>
      </Suspense>
      {privacySeen && (
        <Suspense fallback={null}>
          <PrivacyView
            open={privacyOpen}
            onClose={closePrivacy}
            lang={lang}
            online={online}
            coversEnabled={settings.coversEnabled}
            onCovers={(v) => patchSettings({ coversEnabled: v })}
            hasSaved={hasSaved}
            onDelete={clearData}
          />
        </Suspense>
      )}
      <Toast message={toast} />
      <OriginNotice t={t} />
    </MotionConfig>
  );
}

export default App;
