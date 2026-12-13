import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  Check,
  ClipboardText,
  Copy,
  DownloadSimple,
  Export,
  LinkSimple,
  PaperPlaneTilt,
  Percent,
  Plus,
  UploadSimple,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { dict, type Dict } from "../i18n";
import { DUR, EASE, fadeUp } from "../lib/motion";
import {
  buildSampleFriendProfile,
  computeBlendComparison,
  datasetToBlendProfile,
  decodeWrappedBlendCode,
  encodeWrappedBlendCode,
  type BlendComparison,
  type BlendProfile,
} from "../lib/compareWrapped";
import { canNativeShareFiles, dataUrlToBlob, renderStoryElementToPngDataUrl, triggerDataUrlDownload } from "../lib/exportStory";
import type { Lang, PosterPalette, WrappedDataset } from "../types/wrapped";
import { FullView } from "./shell/FullView";
import { StoryCanvas } from "./StoryCanvas";


interface Props {
  open: boolean;
  onClose: () => void;
  data: WrappedDataset;
  theme: PosterPalette;
  lang: Lang;
  initialName?: string;
  initialBlendParam: string | null;
  /** How many cards the listener's story has: the poster's counter reads "N / N", as the last card. */
  cardCount: number;
  onStatusMessage: (msg: string) => void;
}

const initials = (name: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

export function CompareView({ open, onClose, data, theme, lang, initialName, initialBlendParam, cardCount, onStatusMessage }: Props) {
  const t = dict(lang);
  const exportCardRef = useRef<HTMLDivElement | null>(null);
  const [myName, setMyName] = useState(initialName?.trim() || t.compare.defaultName);
  const [friendInput, setFriendInput] = useState("");
  const [friendProfile, setFriendProfile] = useState<BlendProfile | null>(() =>
    initialBlendParam ? decodeWrappedBlendCode(initialBlendParam) : null
  );
  const [copied, setCopied] = useState(false);
  const [parseError, setParseError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const canShareFiles = canNativeShareFiles();
  const canShareLink = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const myCode = useMemo(() => encodeWrappedBlendCode(data, myName), [data, myName]);
  const myProfile = useMemo(() => datasetToBlendProfile(data, myName), [data, myName]);
  const shareUrl = `${window.location.origin}${window.location.pathname}#blend=${myCode}`;

  const comparison = useMemo(
    () => (friendProfile ? computeBlendComparison(myProfile, friendProfile, lang) : null),
    [myProfile, friendProfile, lang]
  );
  const example = useMemo(() => {
    const friend = buildSampleFriendProfile(lang);
    return { friend, cmp: computeBlendComparison(myProfile, friend, lang) };
  }, [myProfile, lang]);

  // Focus the result when a pairing appears.
  useEffect(() => {
    if (!comparison) return;
    const h = window.setTimeout(() => resultRef.current?.focus({ preventScroll: false }), 80);
    return () => window.clearTimeout(h);
  }, [Boolean(comparison)]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onStatusMessage(t.compare.copyFailed);
    }
  };

  const invite = async () => {
    if (canShareLink) {
      try {
        await navigator.share({ title: t.compare.shareTitle, text: t.compare.shareText, url: shareUrl });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copyLink();
  };

  const pasteFriend = (raw: string) => {
    if (!raw.trim()) return;
    const decoded = decodeWrappedBlendCode(raw);
    if (!decoded) {
      setParseError(true);
      return;
    }
    setParseError(false);
    setFriendProfile(decoded);
  };

  const exportCard = async () => {
    if (!exportCardRef.current || !comparison || !friendProfile || exporting) return;
    setExporting(true);
    try {
      const dataUrl = await renderStoryElementToPngDataUrl(exportCardRef.current);
      const filename = `bootleg-blend-${data.meta.year}.png`;
      if (canShareFiles) {
        const blob = await dataUrlToBlob(dataUrl);
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: t.compare.title });
            onStatusMessage(t.compare.shared);
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") return;
          }
        }
      }
      triggerDataUrlDownload(dataUrl, filename);
      onStatusMessage(t.compare.saved);
    } catch {
      onStatusMessage(t.compare.failed);
    } finally {
      setExporting(false);
    }
  };

  const archetype = lang === "pl" ? myProfile.archetypePl : myProfile.archetypeEn;
  const covers = data.top_artists.slice(0, 3);

  return (
    <FullView id="compare-view" open={open} onClose={onClose} title={t.compare.title} closeLabel={t.compare.close}>
      {comparison && friendProfile ? (
        <motion.div key="result" initial={fadeUp.initial} animate={fadeUp.animate} className="max-w-[720px] mx-auto">
          <div ref={resultRef} tabIndex={-1}>
            <ResultCard t={t} lang={lang} me={myProfile} friend={friendProfile} cmp={comparison} />
          </div>
          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <button type="button" className="btn btn-lg btn-primary sm:flex-1" disabled={exporting} onClick={exportCard}>
              {canShareFiles ? <Export size={20} aria-hidden="true" /> : <DownloadSimple size={20} aria-hidden="true" />}
              <span>{exporting ? t.compare.rendering : canShareFiles ? t.compare.share : t.compare.save}</span>
            </button>
            <button
              type="button"
              className="btn btn-lg btn-quiet"
              onClick={() => {
                setFriendProfile(null);
                setFriendInput("");
              }}
            >
              <ArrowCounterClockwise size={20} aria-hidden="true" />
              <span>{t.compare.again}</span>
            </button>
          </div>
        </motion.div>
      ) : (
        <motion.div key="setup" initial={false} animate={fadeUp.animate} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14 items-start">
          <div className="min-w-0">
            {/* Duet */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2 sm:gap-4">
              <div className="rounded-ui-l p-4 sm:p-6 bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong)] flex flex-col items-center text-center">
                <div className="flex -space-x-3" aria-hidden="true">
                  {covers.map((a, i) => (
                    <Face key={a.name} src={a.image} name={a.name} size={52} z={3 - i} />
                  ))}
                </div>
                <p className="eyebrow mt-3">{t.compare.you}</p>
                <p className="mt-0.5 font-display font-bold text-[18px] sm:text-[22px] leading-tight truncate max-w-full">{myProfile.name}</p>
                <p className="mt-1 text-[13px] text-muted leading-snug line-clamp-2 text-balance">{archetype}</p>
              </div>
              <span aria-hidden="true" className="self-center w-9 h-9 rounded-full grid place-items-center bg-white/[0.07] text-muted">
                <Plus size={16} weight="bold" />
              </span>
              <div className="rounded-ui-l p-4 sm:p-6 flex flex-col items-center justify-center text-center border-[1.5px] border-dashed border-white/25">
                <span aria-hidden="true" className="w-[52px] h-[52px] rounded-full grid place-items-center bg-white/[0.06] font-display font-bold text-[26px] text-muted">
                  ?
                </span>
                <p className="mt-3 font-display font-bold text-[18px] sm:text-[22px] leading-tight text-muted text-balance">{t.compare.friendSlot}</p>
              </div>
            </div>

            <label className="mt-5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span className="text-[14px] font-semibold text-muted shrink-0">{t.compare.yourName}</span>
              <input
                type="text"
                value={myName}
                maxLength={24}
                onChange={(e) => setMyName(e.target.value)}
                placeholder={t.compare.namePlaceholder}
                className="field sm:max-w-[260px]"
              />
            </label>

            {/* Steps */}
            <ol className="mt-9 grid gap-4 sm:grid-cols-3">
              {t.compare.steps.map((s, i) => {
                const I = [PaperPlaneTilt, UploadSimple, Percent][i];
                return (
                  <li key={s.t} className="flex sm:flex-col gap-3.5 sm:gap-3">
                    <span aria-hidden="true" className="relative shrink-0 w-12 h-12 rounded-full grid place-items-center bg-white/[0.07] shadow-[inset_0_0_0_1px_var(--color-line)]">
                      <I size={22} />
                      <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full grid place-items-center bg-ink text-bg text-[11px] font-bold tnum">
                        {i + 1}
                      </span>
                    </span>
                    <span>
                      <span className="block font-display font-bold text-[16px] leading-snug text-balance">{s.t}</span>
                      <span className="block mt-0.5 text-[14px] leading-snug text-muted text-pretty">{s.d}</span>
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* Invite */}
            <div className="mt-8 flex flex-col sm:flex-row gap-2.5">
              <button type="button" className="btn btn-lg btn-primary" onClick={invite}>
                <PaperPlaneTilt size={20} aria-hidden="true" />
                <span>{t.compare.invite}</span>
              </button>
              <button type="button" className="btn btn-lg btn-quiet" onClick={copyLink} aria-live="polite">
                {copied ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
                <span>{copied ? t.compare.linkCopied : t.compare.copyLink}</span>
              </button>
            </div>

            <div className="callout mt-6 p-4 sm:p-5">
              <p className="flex items-center gap-2 font-display font-bold text-[15px]">
                <LinkSimple size={18} aria-hidden="true" />
                {t.compare.containsTitle}
              </p>
              <ul className="mt-2.5 flex flex-col gap-1.5 text-[14px] leading-snug list-disc pl-5 marker:text-white/30 text-pretty">
                {t.compare.contains.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p className="mt-3 text-[13px] leading-snug text-muted text-pretty">
                {t.compare.containsNote}{" "}
                <a href="#privacy" className="hit link-quiet font-semibold whitespace-nowrap">
                  {t.privacy.more}
                </a>
              </p>
            </div>
          </div>

          <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
            <section aria-labelledby="paste-title" className="rounded-ui-l p-5 bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
              <h3 id="paste-title" className="flex items-start gap-2 font-display font-bold text-[18px] leading-snug text-balance">
                <ClipboardText size={20} aria-hidden="true" className="shrink-0 mt-[3px]" />
                {t.compare.pasteTitle}
              </h3>
              <p className="mt-1 text-[14px] leading-snug text-muted text-pretty">{t.compare.pasteBody}</p>
              <form
                className="mt-3.5 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  pasteFriend(friendInput);
                }}
              >
                <input
                  type="text"
                  value={friendInput}
                  onChange={(e) => {
                    setFriendInput(e.target.value);
                    setParseError(false);
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (decodeWrappedBlendCode(text)) {
                      e.preventDefault();
                      setFriendInput(text);
                      pasteFriend(text);
                    }
                  }}
                  aria-label={t.compare.pasteLabel}
                  aria-invalid={parseError || undefined}
                  aria-describedby={parseError ? "paste-error" : undefined}
                  placeholder={t.compare.pastePlaceholder}
                  className="field"
                />
                {parseError && (
                  <p id="paste-error" role="alert" className="text-[13px] leading-snug text-danger text-pretty">
                    {t.compare.pasteError}
                  </p>
                )}
                <button type="submit" className="btn btn-quiet" disabled={!friendInput.trim()}>
                  {t.compare.pasteCta}
                </button>
              </form>
              <button
                type="button"
                className="mt-2 min-h-[44px] text-[14px] font-semibold link-quiet"
                onClick={() => {
                  setParseError(false);
                  setFriendProfile(buildSampleFriendProfile(lang));
                }}
              >
                {t.compare.sample}
              </button>
            </section>

            <figure aria-hidden="true" className="relative select-none">
              <figcaption className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-muted">
                <span className="px-2 py-0.5 rounded-full shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-ink/85">{t.compare.example}</span>
                {t.compare.exampleCaption}
              </figcaption>
              <div className="pointer-events-none">
                <ResultCard t={t} lang={lang} me={myProfile} friend={example.friend} cmp={example.cmp} compact blurred />
              </div>
            </figure>
          </aside>
        </motion.div>
      )}

      {/* Hidden 1080×1920 render target for the comparison PNG (unchanged card). */}
      <div
        aria-hidden="true"
        style={{ position: "fixed", left: "-99999px", top: 0, width: 1080, height: 1920, pointerEvents: "none", zIndex: -1 }}
      >
        <div ref={exportCardRef} style={{ width: 1080, height: 1920 }}>
          {comparison && friendProfile && (
            <BlendPoster theme={theme} lang={lang} me={myProfile} friend={friendProfile} cmp={comparison} cardCount={cardCount} />
          )}
        </div>
      </div>
    </FullView>
  );
}

/* ---------------- Pieces ---------------- */

function Face({ src, name, size, z }: { src: string | null | undefined; name: string; size: number; z: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className="relative rounded-full overflow-hidden grid place-items-center bg-[#26262e] ring-[3px] ring-raised font-display font-bold text-[15px] text-muted"
      style={{ width: size, height: size, zIndex: z }}
    >
      {src && !broken ? <img src={src} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

function ResultCard({
  t,
  lang,
  me,
  friend,
  cmp,
  compact,
  blurred,
}: {
  t: Dict;
  lang: Lang;
  me: BlendProfile;
  friend: BlendProfile;
  cmp: BlendComparison;
  compact?: boolean;
  blurred?: boolean;
}) {
  const r = compact ? 34 : 54;
  const sw = compact ? 7 : 10;
  const box = (r + sw) * 2;
  const circ = 2 * Math.PI * r;
  const off = circ * (1 - Math.max(0, Math.min(100, cmp.compatibilityPct)) / 100);
  const data = blurred ? "blur-[5px]" : "";
  return (
    <section
      aria-label={blurred ? undefined : t.compare.matchAria(cmp.compatibilityPct, me.name, friend.name)}
      className={`rounded-ui-l bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong),0_30px_80px_rgba(0,0,0,0.35)] ${
        compact ? "p-4" : "p-5 sm:p-8"
      }`}
    >
      <div className={`flex items-center ${compact ? "gap-4" : "gap-5 sm:gap-8"}`}>
        <div className="relative shrink-0" style={{ width: box, height: box }}>
          <svg viewBox={`0 0 ${box} ${box}`} width={box} height={box} className="-rotate-90" aria-hidden="true">
            <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={sw} />
            <motion.circle
              cx={box / 2}
              cy={box / 2}
              r={r}
              fill="none"
              stroke="#f5f4f0"
              strokeWidth={sw}
              strokeLinecap="round"
              strokeDasharray={circ}
              initial={{ strokeDashoffset: blurred ? off : circ }}
              animate={{ strokeDashoffset: off }}
              transition={{ duration: DUR.ambient, ease: EASE.out }}
            />
          </svg>
          <span className={`absolute inset-0 grid place-items-center font-display font-bold tnum ${compact ? "text-[22px]" : "text-[34px] sm:text-[38px]"} ${data}`}>
            {cmp.compatibilityPct}%
          </span>
        </div>
        <div className="min-w-0">
          <p className={`eyebrow truncate ${data}`}>
            {me.name} + {friend.name}
          </p>
          <p className={`font-display font-bold leading-tight tracking-[-0.02em] ${compact ? "text-[22px]" : "text-[30px] sm:text-[40px]"}`}>
            {t.compare.match}
          </p>
          {!compact && <p className="mt-2 text-[15px] sm:text-[16px] leading-snug text-muted text-pretty">{lang === "pl" ? cmp.verdictPl : cmp.verdictEn}</p>}
        </div>
      </div>

      <div className={compact ? "mt-4" : "mt-7"}>
        <p className="eyebrow">{t.compare.sharedArtists}</p>
        <div className={`mt-2 flex flex-wrap gap-1.5 ${data}`}>
          {cmp.sharedArtists.length > 0 ? (
            cmp.sharedArtists.slice(0, compact ? 4 : 8).map((a) => (
              <span key={a} className="px-3 py-1 rounded-full bg-white/[0.08] text-[14px] font-semibold">
                {a}
              </span>
            ))
          ) : (
            <span className="text-[14px] text-muted">{t.compare.noShared}</span>
          )}
        </div>
      </div>

      <dl className={`${compact ? "mt-4" : "mt-7"} flex flex-col`}>
        {cmp.stats.slice(0, compact ? 2 : 4).map((row) => (
          <div key={row.labelEn} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5 border-t border-line tnum">
            <dd className={`text-[15px] ${row.winner === "me" ? "font-bold text-ink" : "text-muted"} ${data}`}>{row.me}</dd>
            <dt className="eyebrow text-center text-balance">{lang === "pl" ? row.labelPl : row.labelEn}</dt>
            <dd className={`text-[15px] text-right ${row.winner === "friend" ? "font-bold text-ink" : "text-muted"} ${data}`}>{row.friend}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The shareable 1080×1920 comparison card. Kept exactly as in round 1. */
function BlendPoster({
  theme,
  lang,
  me: myProfile,
  friend: friendProfile,
  cmp: comparison,
  cardCount,
}: {
  theme: PosterPalette;
  lang: Lang;
  me: BlendProfile;
  friend: BlendProfile;
  cmp: BlendComparison;
  cardCount: number;
}) {
  return (
    <StoryCanvas theme={theme} lang={lang} slideIndex={cardCount - 1} totalSlides={cardCount} year={myProfile.year}>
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
            <div className="font-display font-black text-[40px] leading-[1.02]">{lang === "pl" ? "zgodności" : "match"}</div>
          </div>

          <p style={{ color: theme.textMuted }} className="font-sans text-[25px] font-semibold leading-[1.34] mt-2">
            {lang === "pl" ? comparison.verdictPl : comparison.verdictEn}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 shrink-0">
          <div style={{ backgroundColor: theme.accent, color: theme.accentText }} className="rounded-[28px] p-6">
            <div className="font-display text-[18px] font-extrabold uppercase tracking-[0.08em] opacity-80 truncate">{myProfile.name}</div>
            <div className="font-display font-black text-[34px] leading-tight mt-2 truncate">
              {lang === "pl" ? myProfile.archetypePl : myProfile.archetypeEn}
            </div>
            <div className="font-sans text-[22px] font-bold opacity-85 mt-1 tabular-nums">{myProfile.archetypeCode}</div>
          </div>

          <div style={{ backgroundColor: theme.surfaceStrong, color: "#FFFFFF" }} className="rounded-[28px] p-6">
            <div style={{ color: theme.secondary }} className="font-display text-[18px] font-extrabold uppercase tracking-[0.08em] truncate">
              {friendProfile.name}
            </div>
            <div className="font-display font-black text-[34px] leading-tight mt-2 truncate">
              {lang === "pl" ? friendProfile.archetypePl : friendProfile.archetypeEn}
            </div>
            <div className="font-sans text-[22px] font-bold text-white/75 mt-1 tabular-nums">{friendProfile.archetypeCode}</div>
          </div>
        </div>

        <div style={{ backgroundColor: theme.surface }} className="rounded-[28px] p-7 shrink-0">
          <div style={{ color: theme.secondary }} className="font-display text-[19px] font-extrabold uppercase tracking-[0.08em]">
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
                {lang === "pl" ? "Brak wspólnych artystów w Top 25. Dwa różne światy." : "Zero overlap in Top 25: completely opposite queues."}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-rows-4 gap-3">
          {comparison.stats.map((row) => (
            <div key={row.labelEn} style={{ backgroundColor: theme.surface }} className="rounded-[22px] px-6 flex items-center justify-between gap-4">
              <span className="font-display font-black text-[30px] tabular-nums">{row.me}</span>
              <span style={{ color: theme.textMuted }} className="font-display text-[19px] font-extrabold uppercase tracking-[0.06em] text-center">
                {lang === "pl" ? row.labelPl : row.labelEn}
              </span>
              <span className="font-display font-black text-[30px] tabular-nums">{row.friend}</span>
            </div>
          ))}
        </div>
      </div>
    </StoryCanvas>
  );
}
