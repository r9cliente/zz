import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildZipBuffer, type ZipEntryInput } from './zipBuilder.js';

export interface BundledNodeModulesArchive {
  zipBuffer: Buffer;
  packageCount: number;
  fileCount: number;
  rawBytes: number;
  sha256: string;
}

const RUNTIME_ROOT_PACKAGES = ['@whiskeysockets/baileys', 'pino', 'qrcode'] as const;

let cachedArchive: BundledNodeModulesArchive | null = null;

function resolvePackageDir(rootNodeModules: string, fromPkgDir: string, depName: string): string | null {
  let current = fromPkgDir;
  while (current.startsWith(rootNodeModules)) {
    const nestedCandidate = path.join(current, 'node_modules', depName);
    if (fs.existsSync(path.join(nestedCandidate, 'package.json'))) {
      return nestedCandidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const topCandidate = path.join(rootNodeModules, depName);
  return fs.existsSync(path.join(topCandidate, 'package.json')) ? topCandidate : null;
}

function shouldSkipDirectory(dirName: string): boolean {
  const lower = dirName.toLowerCase();
  return (
    lower === 'node_modules' ||
    lower === '.bin' ||
    lower === '.git' ||
    lower === 'test' ||
    lower === 'tests' ||
    lower === '__tests__' ||
    lower === 'docs' ||
    lower === 'example' ||
    lower === 'examples' ||
    lower === 'benchmark' ||
    lower === 'benchmarks'
  );
}

function shouldSkipFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith('.md') ||
    lower.endsWith('.map') ||
    lower.endsWith('.d.ts') ||
    lower.endsWith('.d.mts') ||
    lower.endsWith('.d.cts') ||
    lower.endsWith('.ts') ||
    lower.endsWith('.mts') ||
    lower.endsWith('.flow') ||
    lower === 'tsconfig.json' ||
    lower === '.eslintrc' ||
    lower === '.eslintrc.json' ||
    lower === '.prettierrc'
  );
}

/**
 * Collects the full transitive runtime dependency tree of the standalone desktop WhatsApp agent
 * (`@whiskeysockets/baileys`, `pino`, `qrcode`, plus all nested/hoisted dependencies) into a single
 * deterministic ZIP buffer so the Windows `.exe` installs all dependencies completely offline
 * without needing `npm install` or internet access.
 */
export function getBundledNodeModulesArchive(
  projectRoot = process.cwd(),
): BundledNodeModulesArchive | null {
  if (cachedArchive && projectRoot === process.cwd()) {
    return cachedArchive;
  }

  const rootNodeModules = path.resolve(projectRoot, 'node_modules');
  if (!fs.existsSync(rootNodeModules)) {
    return null;
  }

  const visitedRealDirs = new Set<string>();
  const queue: string[] = [];
  for (const rootPkg of RUNTIME_ROOT_PACKAGES) {
    const dir = path.join(rootNodeModules, rootPkg);
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      queue.push(dir);
    }
  }

  if (queue.length === 0) {
    return null;
  }

  const fileEntries = new Map<string, Buffer>();
  let rawBytes = 0;

  while (queue.length > 0) {
    const pkgDir = queue.shift()!;
    let realDir: string;
    try {
      realDir = fs.realpathSync(pkgDir);
    } catch {
      continue;
    }
    if (visitedRealDirs.has(realDir)) continue;
    visitedRealDirs.add(realDir);

    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) continue;

    try {
      const pkgMeta = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8')) as {
        dependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
      };
      const allDeps = {
        ...(pkgMeta.dependencies ?? {}),
        ...(pkgMeta.optionalDependencies ?? {}),
      };
      for (const depName of Object.keys(allDeps)) {
        const resolved = resolvePackageDir(rootNodeModules, pkgDir, depName);
        if (resolved) queue.push(resolved);
      }
    } catch {
      // keep walking package files even if package.json had quirks
    }

    const walkFiles = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (shouldSkipDirectory(entry.name)) continue;
          walkFiles(fullPath);
        } else if (entry.isFile()) {
          if (shouldSkipFile(entry.name)) continue;
          const relPath = path.relative(rootNodeModules, fullPath).replace(/\\/g, '/');
          if (!fileEntries.has(relPath)) {
            const content = fs.readFileSync(fullPath);
            fileEntries.set(relPath, content);
            rawBytes += content.length;
          }
        }
      }
    };
    walkFiles(pkgDir);
  }

  const sortedNames = [...fileEntries.keys()].sort((a, b) => a.localeCompare(b));
  const zipInputs: ZipEntryInput[] = sortedNames.map((name) => ({
    name,
    content: fileEntries.get(name)!,
    compress: true,
  }));

  const zipBuffer = buildZipBuffer(zipInputs);
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

  const archive: BundledNodeModulesArchive = {
    zipBuffer,
    packageCount: visitedRealDirs.size,
    fileCount: sortedNames.length,
    rawBytes,
    sha256,
  };

  if (projectRoot === process.cwd()) {
    cachedArchive = archive;
  }
  return archive;
}
