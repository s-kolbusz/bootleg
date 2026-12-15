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
import { fromOtherUpload } from "./lib/extractLink";
import { lacksNewCardData, NO_OVERRIDES, type CardOverrides } from "./lib/cards/pool";
import { clearResult, loadResult, waiting, wizardStep, loadSettings, saveCardOverrides, saveRebuild, saveSettings, saveUpload, type ShellSettings } from "./lib/persist";
import type { Choices, EnrichSession, EnrichState, TakeoutSession } from "./lib/takeoutClient";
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
  /** A saved result being rebuilt for the new cards on boot: the "upload again" note waits for it. */
  const [upgrading, setUpgrading] = useState(false);
  /** Cards switched on or off by hand: saved with the user's own result; the demo's live only in memory. */
  const [ownOverrides, setOwnOverrides] = useState<CardOverrides>(NO_OVERRIDES);
  const [demoOverrides, setDemoOverrides] = useState<CardOverrides>(NO_OVERRIDES);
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
  const resultRef = useRef(result);
  resultRef.current = result;
  /** Worker of an enrichment resumed at app start (no upload in this visit). */
  const resumedRef = useRef<EnrichSession | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /** Year switch and channel exclusions (Customize): what the kept result offers. */
  const [edits, setEdits] = useState<{ status: "idle" | "loading" | "missing" | "ready"; choices: Choices | null }>({ status: "idle", choices: null });
  const [editBusy, setEditBusy] = useState(false);
  const [editEnrich, setEditEnrich] = useState<EnrichState | null>(null);
  /** The worker the panel edits through: the upload's session, or one opened on the kept result after a reload. */
  const editRef = useRef<EnrichSession | null>(null);
  /** A worker opened only for the panel (no upload in this visit); disposed with the result. */
  const keptRef = useRef<EnrichSession | null>(null);
  /** Bumped when the result is replaced or cleared: late answers of an older one are dropped. */
  const editEpoch = useRef(0);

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
        setOwnOverrides(saved.card_overrides ?? NO_OVERRIDES);
        // saved before the new cards: rebuild from the stored extraction, as a year change does (spec etap 3, U13)
        if (lacksNewCardData(saved.dataset)) {
          setUpgrading(true);
          import("./lib/upgradeSaved")
            .then(async ({ createUpgradeMarks, upgradeSavedResult }) => {
              const marks = createUpgradeMarks(typeof localStorage === "undefined" ? null : localStorage);
              // tried before and it can never work for this result: no second worker reading the whole extraction
              if (marks.skip(saved.dataset)) return null;
              const { openKeptSession } = await import("./lib/takeoutClient");
              const up = await upgradeSavedResult(saved, openKeptSession);
              if (up === "unavailable") {
                marks.markUnavailable(saved.dataset);
                return null;
              }
              return up;
            })
            .then((up) => {
              if (!alive || !up) return;
              let replaced = false;
              setResult((r) => {
                // a new upload, the demo, or a rebuild that already has the new cards took over
                if (!r || r.isDemo || r.session || !lacksNewCardData(r.dataset)) return r;
                replaced = true;
                return { ...r, dataset: up.dataset, regularYtPlays: up.regularYtPlays };
              });
              if (replaced) saveRebuild(up);
            })
            .catch(() => {
              /* no worker or no stored extraction: the saved cards stay, the new ones have no data */
            })
            .finally(() => {
              if (alive) setUpgrading(false);
            });
        }
        // an unfinished enrichment (limit, closed tab) or a newer genre table: carry on in the background
        const st = loadSettings();
        if (st.coversEnabled && navigator.onLine) {
          const includeRegularYt = saved.includeRegularYt ?? true;
          import("./lib/takeoutClient").then(({ resumeEnrichment }) =>
            resumeEnrichment(
              // only over a result from the kept upload: another upload's cards must not replace it
              { includeRegularYt, enabled: true, extractId: saved.dataset.meta.extract_id },
              () => {},
              (dataset) => {
                if (!alive) return;
                let replaced = false;
                setResult((r) => {
                  if (!r || r.isDemo || r.session) return r; // a new upload took over
                  replaced = true;
                  return { ...r, dataset };
                });
                if (replaced) saveRebuild({ dataset, regularYtPlays: saved.regularYtPlays, includeRegularYt });
              },
              (s) => (resumedRef.current = s)
            ).then((res) => {
              // the run is over (or had nothing to do): an edit later must not take it for one still going
              if (res && resumedRef.current === res.session) {
                res.session.dispose();
                resumedRef.current = null;
              } else if (!res) resumedRef.current = null;
            })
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
    resetEdits();
    setDemoOverrides(NO_OVERRIDES);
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

  /** Every rebuild of the cards saves through here; the saved card overrides are kept (persist.ts). */
  const persist = (dataset: WrappedDataset, regularYtPlays: number, includeRegularYt: boolean) => {
    saveRebuild({ dataset, regularYtPlays, includeRegularYt });
    setHasSaved(true);
  };

  const changeCardOverrides = (o: CardOverrides) => {
    if (result?.isDemo) {
      setDemoOverrides(o);
      return;
    }
    setOwnOverrides(o);
    saveCardOverrides(o);
  };

  /** The regular-YouTube toggle and the panel's edits both rebuild the cards: one at a time, so the last reply matches the switches. */
  const opBusy = useRef(false);
  const recomputeId = useRef(0);
  const toggleRegularYt = async (on: boolean) => {
    const current = result;
    const session = current?.session;
    if (!current || !session || opBusy.current) return;
    opBusy.current = true;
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
      opBusy.current = false;
      if (recomputeId.current === id) setRecomputing(false);
    }
  };

  const resetEdits = () => {
    editEpoch.current++;
    keptRef.current?.dispose();
    keptRef.current = null;
    editRef.current = null;
    setEdits({ status: "idle", choices: null });
    setEditBusy(false);
    setEditEnrich(null);
  };

  /** Customize opened on the user's own cards: find what can be changed (loads the kept result on demand). */
  const loadEdits = useCallback(() => {
    if (edits.status !== "idle") return;
    const epoch = editEpoch.current;
    setEdits({ status: "loading", choices: null });
    (async () => {
      let session: EnrichSession | null = sessionRef.current;
      if (!session) {
        const { openKeptSession } = await import("./lib/takeoutClient");
        keptRef.current ??= openKeptSession();
        session = keptRef.current;
      }
      let choices = session ? await session.choices().catch(() => null) : null;
      if (editEpoch.current !== epoch) return;
      // the kept extraction is another upload's: editing would replace these cards with that upload's
      const shown = resultRef.current?.dataset;
      if (choices && shown && fromOtherUpload(shown, choices)) choices = null;
      editRef.current = choices ? session : null;
      setEdits(choices ? { status: "ready", choices } : { status: "missing", choices: null });
    })();
  }, [edits.status]);

  /** Photos and genres of the new year's artists in the background, as after an upload. */
  const enrichRunId = useRef(0);
  const enrichEdited = (session: EnrichSession, epoch: number) => {
    if (!settingsRef.current.coversEnabled) return;
    const run = ++enrichRunId.current;
    const mine = () => editEpoch.current === epoch && enrichRunId.current === run;
    const includeRegularYt = settingsRef.current.includeRegularYt;
    session
      .enrich(
        (st) => {
          if (mine()) setEditEnrich(st.phase === "done" || st.phase === "error" ? null : st);
        },
        async (dataset) => {
          const inc = settingsRef.current.includeRegularYt;
          const ds = inc === includeRegularYt ? dataset : await session.recompute({ includeRegularYt: inc }).catch(() => null);
          const r = resultRef.current;
          if (!ds || editEpoch.current !== epoch || !r || r.isDemo) return;
          setResult((cur) => (cur && !cur.isDemo ? { ...cur, dataset: ds } : cur));
          persist(ds, r.regularYtPlays, inc);
        },
        { includeRegularYt, enabled: true }
      )
      .catch(() => {
        /* the worker was closed (new upload, data cleared) */
      })
      .finally(() => {
        if (mine()) setEditEnrich((st) => (st && st.phase === "waiting-limit" ? st : null));
      });
  };

  const applyEdit = async (change: (s: EnrichSession, o: { includeRegularYt: boolean }) => Promise<import("./lib/takeoutClient").Changed>, yearChanged: boolean) => {
    const session = editRef.current;
    if (!session || opBusy.current) return;
    opBusy.current = true;
    const epoch = editEpoch.current;
    // a run resumed at app start would save the old year or the old exclusions over the change: this worker takes over
    const resumed = resumedRef.current;
    if (resumed && resumed !== session) {
      resumed.dispose();
      resumedRef.current = null;
    }
    const includeRegularYt = settingsRef.current.includeRegularYt;
    setEditBusy(true);
    try {
      const ch = await change(session, { includeRegularYt });
      if (editEpoch.current !== epoch) return;
      setResult((r) => (r && !r.isDemo ? { ...r, dataset: ch.dataset, regularYtPlays: ch.regularYtPlays } : r));
      persist(ch.dataset, ch.regularYtPlays, includeRegularYt);
      setEdits({ status: "ready", choices: ch.choices });
      if (yearChanged || resumed) enrichEdited(session, epoch);
    } catch {
      if (editEpoch.current === epoch) setToast(t.customize.changeFailed);
    } finally {
      opBusy.current = false;
      if (editEpoch.current === epoch) setEditBusy(false);
    }
  };

  const changeYear = (year: number) => applyEdit((s, o) => s.setYear(year, o), true);
  const toggleChannel = (id: string, counted: boolean) => {
    const now = edits.choices?.channels.filter((c) => c.excluded).map((c) => c.id) ?? [];
    const next = counted ? now.filter((x) => x !== id) : [...now, id];
    return applyEdit((s, o) => s.setExclusions(next, o), false);
  };

  const clearData = async () => {
    resetEdits();
    // stop the workers first so no background save lands after the clear
    result?.session?.dispose();
    resumedRef.current?.dispose();
    resumedRef.current = null;
    await clearResult();
    waiting.clear();
    wizardStep.clear();
    setResult(null);
    setOwnOverrides(NO_OVERRIDES);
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
          resetEdits();
          result?.session?.dispose();
          resumedRef.current?.dispose();
          resumedRef.current = null;
          patchSettings({ includeRegularYt: true });
          setResult({ dataset, isDemo: false, regularYtPlays: session.info.regularYtPlays, session });
          setOwnOverrides(NO_OVERRIDES); // a new file starts from the automatic choice
          saveUpload({ dataset, regularYtPlays: session.info.regularYtPlays, includeRegularYt: true });
          setHasSaved(true);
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
        cardOverrides={result.isDemo ? demoOverrides : ownOverrides}
        onCardOverrides={changeCardOverrides}
        settings={settings}
        onSettings={patchSettings}
        regularYt={
          result.isDemo || !result.session
            ? null
            : {
                plays: result.regularYtPlays,
                available: Boolean(result.session),
                busy: recomputing || editBusy,
                onChange: toggleRegularYt,
              }
        }
        blendCode={blendCode}
        autoOpenCompare={blendPending && !result.isDemo}
        suspended={privacyOpen}
        onCompareAutoOpened={() => setBlendPending(false)}
        onHome={() => go("landing")}
        edits={
          result.isDemo
            ? null
            : {
                status: edits.status,
                choices: edits.choices,
                busy: editBusy || recomputing,
                enrich: editEnrich,
                load: loadEdits,
                onYear: changeYear,
                onChannel: toggleChannel,
                onNewFile: () => startSetup("upload"),
                newCardsNeedFile: !upgrading && lacksNewCardData(result.dataset),
              }
        }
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
