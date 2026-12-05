import { getFontEmbedCSS, toPng } from "html-to-image";
import JSZip from "jszip";

let fontCssCache: string | null = null;

async function waitForImages(node: HTMLElement): Promise<void> {
  const imgs = Array.from(node.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((res) => {
          img.addEventListener("load", () => res(), { once: true });
          img.addEventListener("error", () => res(), { once: true });
        });
      }
      await img.decode?.().catch(() => {});
    })
  );
}

export async function renderStoryElementToPngDataUrl(
  node: HTMLElement,
  dims: { width: number; height: number } = { width: 1080, height: 1920 }
): Promise<string> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  await waitForImages(node);

  if (fontCssCache === null) {
    fontCssCache = await getFontEmbedCSS(node).catch(() => "");
  }

  return toPng(node, {
    width: dims.width,
    height: dims.height,
    pixelRatio: 1,
    cacheBust: false,
    ...(fontCssCache ? { fontEmbedCSS: fontCssCache } : {}),
    style: {
      transform: "scale(1)",
      transformOrigin: "top left",
      width: `${dims.width}px`,
      height: `${dims.height}px`,
    },
  });
}

export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function canNativeShareFiles(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  );
}

export async function exportSelectedSlidesToFiles(
  indices: number[],
  slideIds: string[],
  captureSlideByIndex: (idx: number) => Promise<string>,
  lang: string,
  onProgress?: (current: number, total: number) => void,
  formatSuffix = "9x16"
): Promise<File[]> {
  const files: File[] = [];
  for (let pos = 0; pos < indices.length; pos++) {
    const idx = indices[pos];
    onProgress?.(pos + 1, indices.length);
    const dataUrl = await captureSlideByIndex(idx);
    const blob = await dataUrlToBlob(dataUrl);
    const num = String(idx + 1).padStart(2, "0");
    files.push(
      new File([blob], `ytm-wrapped-2026-${num}-${slideIds[idx]}-${lang}-${formatSuffix}.png`, {
        type: "image/png",
      })
    );
  }
  return files;
}

export async function exportSelectedSlidesToZip(
  indices: number[],
  slideIds: string[],
  captureSlideByIndex: (idx: number) => Promise<string>,
  lang: string,
  onProgress?: (current: number, total: number) => void,
  formatSuffix = "9x16"
) {
  const zip = new JSZip();
  const folder = zip.folder(`yt-music-wrapped-2026-${lang}-${formatSuffix}`);
  if (!folder) throw new Error("Failed to create zip folder");

  for (let pos = 0; pos < indices.length; pos++) {
    const idx = indices[pos];
    onProgress?.(pos + 1, indices.length);
    const dataUrl = await captureSlideByIndex(idx);
    const base64 = dataUrl.split(",")[1];
    const num = String(idx + 1).padStart(2, "0");
    folder.file(`${num}-${slideIds[idx]}-${lang}-${formatSuffix}.png`, base64, { base64: true });
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `yt-music-wrapped-2026-${lang}-${formatSuffix}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportSlidesToZip(
  slideIds: string[],
  captureSlideByIndex: (idx: number) => Promise<string>,
  lang: string,
  onProgress?: (current: number, total: number) => void
) {
  return exportSelectedSlidesToZip(
    slideIds.map((_, i) => i),
    slideIds,
    captureSlideByIndex,
    lang,
    onProgress
  );
}
