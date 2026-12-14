import { useEffect, useState } from "react";
import { CaretRight, Check, DownloadSimple, Export, FileZip } from "@phosphor-icons/react";
import { Collapse } from "../components/shell/Collapse";
import { Segmented } from "../components/shell/Segmented";
import { Sheet } from "../components/shell/Sheet";
import type { Dict } from "../i18n";
import type { ExportFormat } from "../types/wrapped";
import type { RenderedCard } from "./useCardRenderer";

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  t: Dict;
  slideIdx: number;
  format: ExportFormat;
  onFormat: (f: ExportFormat) => void;
  render: (idx: number, format: ExportFormat) => Promise<RenderedCard>;
  peek: (idx: number, format: ExportFormat) => RenderedCard | null;
  /** bumps whenever the render cache changes */
  version: number;
  /** The cards being shown, in order; indices here are positions in this list. */
  cards: { id: string; title: string }[];
  filePrefix: string;
  lang: string;
  onToast: (msg: string) => void;
}

function canShareFiles(file?: File) {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function")
    return false;
  try {
    return navigator.canShare({ files: [file ?? new File([""], "x.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}

export function ShareSheet(p: ShareSheetProps) {
  const { open, onClose, t, slideIdx, format, onFormat, render, peek, version, onToast } = p;
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<number[]>([slideIdx]);
  const [busy, setBusy] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const nativeShare = canShareFiles();
  const n = slideIdx + 1;
  const total = p.cards.length;
  const cardKey = p.cards.map((c) => c.id).join(",");

  const current = peek(slideIdx, format);
  void version;

  useEffect(() => {
    if (!open) {
      setPicking(false);
      return;
    }
    setSelected([slideIdx]);
    setFailed(false);
    render(slideIdx, format).catch(() => setFailed(true));
  }, [open, slideIdx, format, render, cardKey]);

  const share = async () => {
    if (!current) return;
    if (nativeShare && canShareFiles(current.file)) {
      try {
        // Called synchronously in the click: the file was rendered in advance.
        await navigator.share({ files: [current.file] });
        onToast(t.share.shared);
        onClose();
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) onToast(t.share.failed);
      }
      return;
    }
    const { triggerDataUrlDownload } = await import("../lib/exportStory");
    triggerDataUrlDownload(current.dataUrl, current.file.name);
    onToast(t.share.saved);
  };

  const exportMany = async (indices: number[], mode: "share" | "zip") => {
    if (busy || !indices.length) return;
    const sorted = [...indices].filter((i) => i < total).sort((a, b) => a - b);
    if (!sorted.length) return;
    setBusyAll(sorted.length === total && mode === "zip");
    try {
      const rendered: RenderedCard[] = [];
      for (let i = 0; i < sorted.length; i++) {
        setBusy(t.share.rendering(i + 1, sorted.length));
        rendered.push(await render(sorted[i], format));
      }
      if (mode === "share") {
        const files = rendered.map((r) => r.file);
        try {
          await navigator.share({ files });
          onToast(t.share.shared);
          onClose();
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          // NotAllowedError (activation expired while rendering) → fall back to ZIP
        }
      }
      const { exportSelectedSlidesToZip } = await import("../lib/exportStory");
      const byIdx = new Map(sorted.map((idx, i) => [idx, rendered[i].dataUrl]));
      await exportSelectedSlidesToZip(
        sorted,
        p.cards.map((c) => c.id),
        async (idx) => byIdx.get(idx)!,
        p.lang,
        undefined,
        format === "carousel" ? "4x5" : "9x16",
        p.filePrefix
      );
      onToast(t.share.zipped);
      onClose();
    } catch {
      onToast(t.share.failed);
    } finally {
      setBusy(null);
      setBusyAll(false);
    }
  };

  const toggle = (idx: number) =>
    setSelected((s) => (s.includes(idx) ? s.filter((x) => x !== idx) : [...s, idx]));

  const ratio = format === "carousel" ? "1080 / 1350" : "1080 / 1920";

  return (
    <Sheet id="share-sheet" open={open} onClose={onClose} title={t.share.title} closeLabel={t.common.close} width={560} locked={busy !== null}>
      <div className="flex flex-col sm:flex-row gap-5 pt-2">
        <div className="mx-auto sm:mx-0 shrink-0 w-[132px] sm:w-[168px]">
          <div
            style={{ aspectRatio: ratio }}
            className="w-full rounded-ui-s overflow-hidden bg-raised-2 shadow-[inset_0_0_0_1px_var(--color-line)] transition-[aspect-ratio] duration-(--dur-state) ease-out"
          >
            {current ? (
              <img src={current.dataUrl} alt={t.share.preview(n)} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full grid place-items-center px-3 text-center text-[13px] leading-snug text-muted text-balance" aria-live="polite">
                {failed ? t.share.failed : t.share.preparing}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <div>
            <div className="text-[14px] font-semibold text-muted mb-2">{t.share.format}</div>
            <Segmented
              label={t.share.format}
              value={format}
              onChange={onFormat}
              disabled={busy !== null}
              options={[
                { id: "stories", label: t.share.stories },
                { id: "carousel", label: t.share.feed },
              ]}
            />
          </div>

          <button type="button" className="btn btn-lg btn-primary w-full" onClick={share} disabled={!current || busy !== null}>
            {nativeShare ? <Export size={20} aria-hidden="true" /> : <DownloadSimple size={20} aria-hidden="true" />}
            <span>{current ? (nativeShare ? t.share.shareCard(n) : t.share.saveImage) : t.share.preparing}</span>
          </button>
          {!nativeShare && <p className="text-[13px] leading-snug text-muted -mt-1 text-pretty">{t.share.saveHint}</p>}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-line">
        <button
          type="button"
          className="btn btn-ghost px-0 text-ink hover:bg-transparent"
          aria-expanded={picking}
          aria-controls="share-pick"
          onClick={() => setPicking((v) => !v)}
        >
          {t.share.pickCards}
          <CaretRight size={16} aria-hidden="true" className={`transition-transform duration-(--dur-state) ease-out ${picking ? "rotate-90" : ""}`} />
        </button>

        <Collapse id="share-pick" open={picking} className="pt-2 pb-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" role="group" aria-label={t.share.pickCards}>
              {p.cards.map(({ id, title }, idx) => {
                const on = selected.includes(idx);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(idx)}
                    disabled={busy !== null}
                    className={`press min-w-0 min-h-[44px] py-1.5 flex items-center gap-2.5 px-3 rounded-ui-s text-left text-[14px] leading-tight font-semibold ${
                      on ? "bg-white/10 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:bg-white/5 hover:text-ink"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid place-items-center w-[18px] h-[18px] rounded-[5px] shrink-0 transition-colors duration-(--dur-press) ease-out ${
                        on ? "bg-ink text-bg" : "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.3)]"
                      }`}
                    >
                      {on && <Check size={12} weight="bold" />}
                    </span>
                    <span className="font-display tnum text-muted w-5 shrink-0">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 text-pretty">{title}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mt-3">
              <span className="text-[14px] text-muted tnum">{t.share.selected(selected.length, total)}</span>
              <button
                type="button"
                className="btn btn-quiet tnum"
                disabled={busy !== null || selected.length === 0}
                onClick={() => exportMany(selected, nativeShare ? "share" : "zip")}
              >
                {(!busyAll && busy) || (nativeShare ? t.share.shareSelected(selected.length) : t.share.downloadSelected(selected.length))}
              </button>
            </div>
        </Collapse>

        <button
          type="button"
          className="btn btn-quiet w-full mt-3"
          disabled={busy !== null}
          onClick={() => exportMany(p.cards.map((_, i) => i), "zip")}
        >
          <FileZip size={20} aria-hidden="true" />
          <span>{busyAll && busy ? busy : t.share.downloadAll}</span>
        </button>
      </div>
    </Sheet>
  );
}
