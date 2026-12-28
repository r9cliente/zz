import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RELEASE_DIR = path.join(ROOT, 'release');
const STAGE_DIR = path.join(RELEASE_DIR, 'stage');

const args = new Set(process.argv.slice(2));
const checksumsOnly = args.has('--checksums-only');
const buildWindows = args.has('--windows') || args.has('--all');
const buildLinux = args.has('--linux') || args.has('--all');
const bundleDeps = args.has('--bundle-deps') || (buildWindows && !args.has('--no-bundle-deps'));
const bundleNodePathArg = (process.env.ZAPSAASPRO_BUNDLE_NODE_EXE || '').trim();
const autoBundleNode = args.has('--bundle-node') || Boolean(bundleNodePathArg);

function copyIfExists(relSrc, relDest = relSrc) {
  const src = path.join(ROOT, relSrc);
  const dest = path.join(STAGE_DIR, relDest);
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

function readPackageVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  return String(process.env.RELEASE_VERSION || pkg.version || '1.0.0').replace(/^v/, '');
}

function stripReverseEngineeringArtifacts(targetDir) {
  if (!fs.existsSync(targetDir)) return 0;
  let removed = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const lower = entry.name.toLowerCase();
        if (lower.endsWith('.map') || lower.endsWith('.d.ts') || lower.endsWith('.d.mts') || lower.endsWith('.d.cts')) {
          fs.rmSync(full, { force: true });
          removed += 1;
        }
      }
    }
  };
  walk(targetDir);
  return removed;
}

function copyBundledNodeModules() {
  const srcNm = path.join(ROOT, 'node_modules');
  const destNm = path.join(STAGE_DIR, 'node_modules');
  if (!fs.existsSync(srcNm)) {
    console.warn('Aviso: node_modules não encontrado para embarque offline.');
    return { bundled: false, skippedDev: 0 };
  }

  // Read devDependencies to avoid bloating the installer with test/build-only packages
  let devDeps = new Set();
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    if (pkg.devDependencies && typeof pkg.devDependencies === 'object') {
      devDeps = new Set(Object.keys(pkg.devDependencies));
    }
  } catch {
    // keep going
  }

  fs.mkdirSync(destNm, { recursive: true });
  let skippedDev = 0;
  const entries = fs.readdirSync(srcNm, { withFileTypes: true });
  for (const entry of entries) {
    const name = entry.name;
    if (name === '.cache' || name === '.bin' || name === '.vite') continue;
    if (name.startsWith('@') && entry.isDirectory()) {
      const scopeSrc = path.join(srcNm, name);
      const scopeDest = path.join(destNm, name);
      for (const scoped of fs.readdirSync(scopeSrc, { withFileTypes: true })) {
        const pkgName = `${name}/${scoped.name}`;
        if (devDeps.has(pkgName)) {
          skippedDev += 1;
          continue;
        }
        fs.mkdirSync(scopeDest, { recursive: true });
        fs.cpSync(path.join(scopeSrc, scoped.name), path.join(scopeDest, scoped.name), {
          recursive: true,
          filter: (srcPath) => {
            const base = path.basename(srcPath).toLowerCase();
            if (base.endsWith('.map') || base.endsWith('.md') || base.endsWith('.d.ts')) return false;
            return true;
          },
        });
      }
      continue;
    }
    if (devDeps.has(name)) {
      skippedDev += 1;
      continue;
    }
    fs.cpSync(path.join(srcNm, name), path.join(destNm, name), {
      recursive: true,
      filter: (srcPath) => {
        const base = path.basename(srcPath).toLowerCase();
        if (base.endsWith('.map') || base.endsWith('.md') || base.endsWith('.d.ts')) return false;
        return true;
      },
    });
  }
  return { bundled: true, skippedDev };
}

function stagePortableNodeRuntime() {
  let sourceExe = bundleNodePathArg;
  if (!sourceExe && autoBundleNode && process.platform === 'win32') {
    sourceExe = process.execPath;
  }
  if (!sourceExe || !fs.existsSync(sourceExe)) {
    return false;
  }
  const runtimeDir = path.join(STAGE_DIR, 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  const destExe = path.join(runtimeDir, 'node.exe');
  fs.copyFileSync(sourceExe, destExe);
  console.log(`Bundled portable Node.js runtime: ${destExe}`);
  return true;
}

function writeBuildInfo(version, extras) {
  const repo = process.env.GITHUB_REPOSITORY || '';
  const commit = (process.env.GITHUB_SHA || 'local').slice(0, 7);
  const licenseServerUrl = (process.env.LICENSE_SERVER_URL || '').trim().replace(/\/+$/, '');
  const info = {
    name: 'ZapSaaSPro',
    version,
    commit,
    builtAt: new Date().toISOString(),
    repository: repo || null,
    releasesLatestUrl: repo ? `https://github.com/${repo}/releases/latest` : null,
    licenseServerUrl: licenseServerUrl || null,
    installSource: 'public-store-exe',
    licensePortalPath: '/licenca',
    singleUseTrial: true,
    hardwareLock: true,
    antiTamperManifest: 'integrity-manifest.json',
    signatureAlgorithm: 'Ed25519',
    zeroConsoleMode: true,
    offlineDepsBundled: Boolean(extras?.offlineDepsBundled),
    portableNodeBundled: Boolean(extras?.portableNodeBundled),
  };
  fs.writeFileSync(path.join(STAGE_DIR, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
}

function writeIntegrityManifest(version) {
  const criticalFiles = [];
  const collectDir = (relDir, allowedExts) => {
    const absDir = path.join(STAGE_DIR, relDir);
    if (!fs.existsSync(absDir)) return;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (!allowedExts.has(ext)) continue;
          const relPath = path.relative(STAGE_DIR, full).replace(/\\/g, '/');
          criticalFiles.push(relPath);
        }
      }
    };
    walk(absDir);
  };

  collectDir('dist', new Set(['.js', '.mjs', '.cjs']));
  collectDir('installer', new Set(['.ps1', '.vbs', '.sh']));

  for (const topFile of ['build-info.json', 'package.json', 'setup.js']) {
    if (fs.existsSync(path.join(STAGE_DIR, topFile))) {
      criticalFiles.push(topFile);
    }
  }

  const uniqueSorted = [...new Set(criticalFiles)].sort((a, b) => a.localeCompare(b, 'en'));
  const entries = uniqueSorted.map((relPath) => {
    const full = path.join(STAGE_DIR, relPath);
    const raw = fs.readFileSync(full);
    return {
      path: relPath,
      sha256: createHash('sha256').update(raw).digest('hex'),
      sizeBytes: raw.length,
    };
  });

  const manifest = {
    schemaVersion: 1,
    appName: 'ZapSaaSPro',
    version,
    generatedAt: new Date().toISOString(),
    fileCount: entries.length,
    entries,
  };
  const outPath = path.join(STAGE_DIR, 'integrity-manifest.json');
  fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Generated anti-tamper integrity manifest (${entries.length} files): ${outPath}`);
}

function writeChecksums() {
  fs.mkdirSync(RELEASE_DIR, { recursive: true });
  const files = fs
    .readdirSync(RELEASE_DIR)
    .filter((name) => {
      const full = path.join(RELEASE_DIR, name);
      return (
        fs.statSync(full).isFile() &&
        name !== 'SHA256SUMS.txt' &&
        (name.endsWith('.exe') || name.endsWith('.zip') || name.endsWith('.tar.gz'))
      );
    })
    .sort();

  const lines = files.map((name) => {
    const hash = createHash('sha256').update(fs.readFileSync(path.join(RELEASE_DIR, name))).digest('hex');
    return `${hash}  ${name}`;
  });
  const outPath = path.join(RELEASE_DIR, 'SHA256SUMS.txt');
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`);
  console.log(`Generated ${outPath} (${lines.length} files)`);
}

function stageAppFiles() {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('Diretório dist/ não encontrado. Execute "npm run build" antes.');
  }

  fs.rmSync(STAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGE_DIR, { recursive: true });

  const entries = [
    'dist',
    'public',
    'package.json',
    'package-lock.json',
    'bun.lock',
    'setup.js',
    '.env.example',
    'README.md',
    'LEIA-ME-AGENTE.md',
    'installer/install.ps1',
    'installer/launch.ps1',
    'installer/update.ps1',
    'installer/stop.ps1',
    'installer/windows/ZapSaaSPro-Launcher.vbs',
    'installer/windows/ZapSaaSPro-Setup-Launcher.vbs',
    'installer/windows/ZapSaaSPro-Update-Launcher.vbs',
    'installer/windows/ZapSaaSPro-Stop-Launcher.vbs',
    'installer/windows/ZapSaaSPro-Tray.ps1',
    'installer/windows/ZapSaaSPro-Setup-GUI.ps1',
    'installer/windows/ZapSaaSPro-Update-GUI.ps1',
    'installer/windows/ZapSaaSPro-Stop.ps1',
    'installer/linux/install.sh',
  ];

  // Keep .bat launchers ONLY for non-Windows-EXE portable fallback when explicitly requested
  if (args.has('--include-bat')) {
    entries.push('INSTALAR.bat', 'INICIAR.bat', 'ATUALIZAR.bat', 'PARAR.bat', 'DESINSTALAR.bat');
  }

  for (const rel of entries) copyIfExists(rel);

  // Strip source maps and TypeScript declarations to harden public downloads against tampering/reversing
  const strippedCount = stripReverseEngineeringArtifacts(path.join(STAGE_DIR, 'dist'));
  if (strippedCount > 0) {
    console.log(`Hardened dist/: removed ${strippedCount} source-map/declaration artifact(s)`);
  }

  // Ensure UTF-8 BOM on staged PowerShell 5.1 scripts so Portuguese accents render cleanly
  const psFilesToBom = [
    'installer/windows/ZapSaaSPro-Tray.ps1',
    'installer/windows/ZapSaaSPro-Setup-GUI.ps1',
    'installer/windows/ZapSaaSPro-Update-GUI.ps1',
    'installer/windows/ZapSaaSPro-Stop.ps1',
    'installer/install.ps1',
  ];
  for (const rel of psFilesToBom) {
    const full = path.join(STAGE_DIR, rel);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full);
    if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) continue;
    fs.writeFileSync(full, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), raw]));
  }

  let offlineDepsBundled = false;
  if (bundleDeps) {
    const nmRes = copyBundledNodeModules();
    offlineDepsBundled = nmRes.bundled;
    if (nmRes.bundled) {
      console.log(`Bundled production node_modules inside installer (skipped ${nmRes.skippedDev} dev packages)`);
    }
  }

  const portableNodeBundled = stagePortableNodeRuntime();

  // Generate multi-resolution mascot .ico for Inno Setup + Windows System Tray
  const icoOutPath = path.join(STAGE_DIR, 'installer', 'windows', 'zapsaaspro.ico');
  const tsxCliPath = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const iconScriptPath = path.join(ROOT, 'scripts', 'build-windows-icon.ts');
  fs.mkdirSync(path.dirname(icoOutPath), { recursive: true });
  try {
    if (!fs.existsSync(tsxCliPath)) {
      throw new Error(`tsx CLI não encontrado em ${tsxCliPath}. Execute npm install antes.`);
    }
    execFileSync(process.execPath, [tsxCliPath, iconScriptPath, icoOutPath], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    if (!fs.existsSync(icoOutPath) || fs.statSync(icoOutPath).size === 0) {
      throw new Error(`Ícone não foi criado ou está vazio em ${icoOutPath}.`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (buildWindows) {
      throw new Error(`Falha obrigatória ao gerar zapsaaspro.ico para o instalador Windows: ${msg}`);
    }
    console.warn('Aviso: falha ao gerar zapsaaspro.ico via sharp:', msg);
  }

  const version = readPackageVersion();
  writeBuildInfo(version, { offlineDepsBundled, portableNodeBundled });
  writeIntegrityManifest(version);
  console.log(`Staged ZapSaaSPro v${version} in ${STAGE_DIR}`);
  return version;
}

function createWindowsPortableZip() {
  const outZip = path.join(RELEASE_DIR, 'ZapSaaSPro-Windows-Portable.zip');
  fs.rmSync(outZip, { force: true });
  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:ZSP_STAGE_DIR, $env:ZSP_OUT_ZIP, [System.IO.Compression.CompressionLevel]::Optimal, $false)',
      ],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          ZSP_STAGE_DIR: STAGE_DIR,
          ZSP_OUT_ZIP: outZip,
        },
      },
    );
  } else {
    execFileSync('zip', ['-r', '-q', outZip, '.'], { cwd: STAGE_DIR, stdio: 'inherit' });
  }
  console.log(`Created ${outZip}`);
}

function createLinuxTarGz() {
  const outTar = path.join(RELEASE_DIR, 'ZapSaaSPro-Linux.tar.gz');
  fs.rmSync(outTar, { force: true });
  const installSh = path.join(STAGE_DIR, 'installer', 'linux', 'install.sh');
  if (fs.existsSync(installSh)) {
    fs.chmodSync(installSh, 0o755);
  }
  execFileSync('tar', ['-czf', outTar, '-C', STAGE_DIR, '.'], { stdio: 'inherit' });
  console.log(`Created ${outTar}`);
}

if (checksumsOnly) {
  writeChecksums();
  process.exit(0);
}

if (!buildWindows && !buildLinux) {
  throw new Error('Informe --windows, --linux, --all ou --checksums-only.');
}

stageAppFiles();

if (buildWindows) {
  createWindowsPortableZip();
}

if (buildLinux) {
  createLinuxTarGz();
}

writeChecksums();
