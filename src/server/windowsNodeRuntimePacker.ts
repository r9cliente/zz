import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const BUNDLED_NODE_VERSION = 'v20.18.3';
export const BUNDLED_NODE_DOWNLOAD_URL = `https://nodejs.org/dist/${BUNDLED_NODE_VERSION}/win-x64/node.exe`;
export const BUNDLED_NODE_EXPECTED_SHA256 =
  '528a9aa64888a2a3ba71c6aea89434dd5ab5cb3caa9f0f31345cf5facf685ab0';

export interface BundledWindowsNodeRuntime {
  version: string;
  deflatedBuffer: Buffer;
  rawBytes: number;
  rawSha256: string;
  deflatedSha256: string;
}

const DEFAULT_CACHE_DIR = path.resolve(process.cwd(), 'data', 'runtime-cache');
const RAW_FILENAME = `node-${BUNDLED_NODE_VERSION}-win-x64.exe`;
const DEFLATED_FILENAME = `node-${BUNDLED_NODE_VERSION}-win-x64.deflate`;

let cachedRuntime: BundledWindowsNodeRuntime | null | undefined;
let inflightDownload: Promise<BundledWindowsNodeRuntime | null> | null = null;

function isValidPeHeader(buf: Buffer): boolean {
  if (buf.length < 0x100) return false;
  if (buf.readUInt16LE(0) !== 0x5a4d) return false; // MZ
  const peOff = buf.readUInt32LE(0x3c);
  if (peOff <= 0 || peOff + 6 > buf.length) return false;
  if (buf.readUInt32LE(peOff) !== 0x00004550) return false; // PE\0\0
  return buf.readUInt16LE(peOff + 4) === 0x8664; // AMD64
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Loads the official SHA-256 verified Windows x64 `node.exe` runtime from disk cache,
 * Deflate-compressing once into a companion `.deflate` cache file so `.exe` builds stay fast.
 * Returns `null` if the runtime binary has not been cached yet or fails checksum verification.
 */
export function getBundledWindowsNodeRuntime(
  cacheDir = DEFAULT_CACHE_DIR,
): BundledWindowsNodeRuntime | null {
  if (cachedRuntime !== undefined && cacheDir === DEFAULT_CACHE_DIR) {
    return cachedRuntime;
  }

  const rawPath = path.join(cacheDir, RAW_FILENAME);
  const deflatedPath = path.join(cacheDir, DEFLATED_FILENAME);
  if (!fs.existsSync(rawPath)) {
    if (cacheDir === DEFAULT_CACHE_DIR) cachedRuntime = null;
    return null;
  }

  try {
    const rawBuf = fs.readFileSync(rawPath);
    if (!isValidPeHeader(rawBuf)) {
      if (cacheDir === DEFAULT_CACHE_DIR) cachedRuntime = null;
      return null;
    }
    const rawSha256 = sha256Hex(rawBuf);
    if (rawSha256 !== BUNDLED_NODE_EXPECTED_SHA256) {
      if (cacheDir === DEFAULT_CACHE_DIR) cachedRuntime = null;
      return null;
    }

    let deflatedBuffer: Buffer;
    if (fs.existsSync(deflatedPath)) {
      deflatedBuffer = fs.readFileSync(deflatedPath);
    } else {
      deflatedBuffer = zlib.deflateRawSync(rawBuf, { level: 6 });
      fs.mkdirSync(cacheDir, { recursive: true });
      const tmpPath = `${deflatedPath}.tmp`;
      fs.writeFileSync(tmpPath, deflatedBuffer);
      fs.renameSync(tmpPath, deflatedPath);
    }

    const runtime: BundledWindowsNodeRuntime = {
      version: BUNDLED_NODE_VERSION,
      deflatedBuffer,
      rawBytes: rawBuf.length,
      rawSha256,
      deflatedSha256: sha256Hex(deflatedBuffer),
    };

    if (cacheDir === DEFAULT_CACHE_DIR) {
      cachedRuntime = runtime;
    }
    return runtime;
  } catch {
    if (cacheDir === DEFAULT_CACHE_DIR) cachedRuntime = null;
    return null;
  }
}

/**
 * Ensures the official SHA-256 verified Windows x64 `node.exe` runtime is present in cache.
 * Safe to call concurrently (deduplicates downloads) and returns `null` if offline.
 */
export async function ensureBundledWindowsNodeRuntime(
  cacheDir = DEFAULT_CACHE_DIR,
): Promise<BundledWindowsNodeRuntime | null> {
  const existing = getBundledWindowsNodeRuntime(cacheDir);
  if (existing) return existing;
  if (inflightDownload && cacheDir === DEFAULT_CACHE_DIR) return inflightDownload;

  const task = (async (): Promise<BundledWindowsNodeRuntime | null> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90_000);
      try {
        const res = await fetch(BUNDLED_NODE_DOWNLOAD_URL, { signal: controller.signal });
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const buf = Buffer.from(arr);
        if (!isValidPeHeader(buf) || sha256Hex(buf) !== BUNDLED_NODE_EXPECTED_SHA256) {
          return null;
        }
        fs.mkdirSync(cacheDir, { recursive: true });
        const rawPath = path.join(cacheDir, RAW_FILENAME);
        const tmpRaw = `${rawPath}.tmp`;
        fs.writeFileSync(tmpRaw, buf);
        fs.renameSync(tmpRaw, rawPath);
        if (cacheDir === DEFAULT_CACHE_DIR) cachedRuntime = undefined;
        return getBundledWindowsNodeRuntime(cacheDir);
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      return null;
    } finally {
      if (cacheDir === DEFAULT_CACHE_DIR) inflightDownload = null;
    }
  })();

  if (cacheDir === DEFAULT_CACHE_DIR) {
    inflightDownload = task;
  }
  return task;
}

/** Clears the in-memory reference (useful in unit tests). */
export function resetBundledWindowsNodeRuntimeCache(): void {
  cachedRuntime = undefined;
}
