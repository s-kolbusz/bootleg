/**
 * A gallery dataset (`public/gallery/<id>.json`, synthetic listeners built by
 * scripts/gallery/build-datasets.ts), loaded the way the gallery loads it.
 */
import { readFileSync } from "node:fs";
import { refreshDatasetCopy } from "../takeout/copy";
import type { WrappedDataset } from "../../types/wrapped";

export function galleryDataset(id: string): WrappedDataset {
  return refreshDatasetCopy(JSON.parse(readFileSync(`public/gallery/${id}.json`, "utf8")) as WrappedDataset);
}
