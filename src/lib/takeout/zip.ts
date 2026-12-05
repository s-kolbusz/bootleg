/**
 * Minimal random-access ZIP reader over a Blob.
 *
 * Reads only the central directory (from the end of the file) and then the
 * compressed bytes of the entries we ask for, in slices. The rest of a 1 GB
 * Takeout (videos, photos) is never touched. Inflate is done by fflate's
 * streaming `Inflate` (pure JS, works in every browser incl. iOS Safari).
 */
import { Inflate } from "fflate";

/** Anything File-like: browser File, or a Node Blob with a name attached. */
export interface NamedBlob {
  readonly name: string;
  readonly size: number;
  slice(start?: number, end?: number): Blob;
}

export interface ZipEntry {
  name: string;
  method: number; // 0 = stored, 8 = deflate
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  encrypted: boolean;
}

export class ZipFormatError extends Error {}

const SLICE = 256 * 1024; // compressed input per step (~2-3 MB of HTML out)

async function readBytes(blob: NamedBlob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

function u16(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8);
}
function u32(b: Uint8Array, o: number) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}
function u64(b: Uint8Array, o: number) {
  return u32(b, o) + u32(b, o + 4) * 0x100000000;
}

const utf8 = new TextDecoder("utf-8");

export async function isZip(blob: NamedBlob): Promise<boolean> {
  if (blob.size < 4) return false;
  const h = await readBytes(blob, 0, 4);
  return h[0] === 0x50 && h[1] === 0x4b && (h[2] === 3 || h[2] === 5) && (h[3] === 4 || h[3] === 6);
}

export async function listZipEntries(blob: NamedBlob): Promise<ZipEntry[]> {
  const size = blob.size;
  const tailLen = Math.min(size, 65535 + 22 + 20);
  const tailStart = size - tailLen;
  const tail = await readBytes(blob, tailStart, size);

  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipFormatError("End of central directory not found (truncated or not a zip)");

  let total = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);

  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc < 0 || u32(tail, loc) !== 0x07064b50) throw new ZipFormatError("Zip64 locator missing");
    const z64Off = u64(tail, loc + 8);
    const z64 = await readBytes(blob, z64Off, z64Off + 56);
    if (u32(z64, 0) !== 0x06064b50) throw new ZipFormatError("Zip64 end record missing");
    total = u64(z64, 32);
    cdSize = u64(z64, 40);
    cdOffset = u64(z64, 48);
  }
  if (cdOffset + cdSize > size) throw new ZipFormatError("Central directory outside file (incomplete download?)");

  const cd = await readBytes(blob, cdOffset, cdOffset + cdSize);
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < total && p + 46 <= cd.length; n++) {
    if (u32(cd, p) !== 0x02014b50) throw new ZipFormatError("Bad central directory entry");
    const flags = u16(cd, p + 8);
    const method = u16(cd, p + 10);
    let compressedSize = u32(cd, p + 20);
    let uncompressedSize = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let localHeaderOffset = u32(cd, p + 42);
    const name = utf8.decode(cd.subarray(p + 46, p + 46 + nameLen));

    // zip64 extra field
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = u16(cd, e);
      const len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncompressedSize === 0xffffffff) { uncompressedSize = u64(cd, q); q += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = u64(cd, q); q += 8; }
        if (localHeaderOffset === 0xffffffff) { localHeaderOffset = u64(cd, q); }
      }
      e += 4 + len;
    }

    entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset, encrypted: (flags & 1) === 1 });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export interface InflateOptions {
  /** Called with compressed bytes consumed so far. */
  onBytes?: (consumed: number) => void;
  /** Stop after this many output bytes (for sniffing). */
  maxOutput?: number;
  signal?: AbortSignal;
}

/**
 * Stream an entry's uncompressed bytes to `onChunk`, reading the compressed
 * data in 1 MiB slices.
 */
export async function streamZipEntry(
  blob: NamedBlob,
  entry: ZipEntry,
  onChunk: (chunk: Uint8Array) => void,
  opts: InflateOptions = {}
): Promise<void> {
  if (entry.encrypted) throw new ZipFormatError("Encrypted zip entry");
  if (entry.method !== 0 && entry.method !== 8) throw new ZipFormatError(`Unsupported zip method ${entry.method}`);

  const lh = await readBytes(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (u32(lh, 0) !== 0x04034b50) throw new ZipFormatError("Bad local file header");
  const dataStart = entry.localHeaderOffset + 30 + u16(lh, 26) + u16(lh, 28);
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > blob.size) throw new ZipFormatError("Entry data outside file (incomplete download?)");

  let produced = 0;
  let stop = false;
  const deliver = (chunk: Uint8Array) => {
    if (stop) return;
    produced += chunk.length;
    onChunk(chunk);
    if (opts.maxOutput && produced >= opts.maxOutput) stop = true;
  };

  const inflater = entry.method === 8 ? new Inflate((chunk) => deliver(chunk)) : null;

  for (let pos = dataStart; pos < dataEnd && !stop; pos += SLICE) {
    if (opts.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const end = Math.min(dataEnd, pos + SLICE);
    const bytes = await readBytes(blob, pos, end);
    if (inflater) inflater.push(bytes, end === dataEnd);
    else deliver(bytes);
    opts.onBytes?.(end - dataStart);
  }
}
