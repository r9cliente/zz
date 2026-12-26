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

function writeBuildInfo(version) {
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
    signatureAlgorithm: 'Ed25519',
  };
  fs.writeFileSync(path.join(STAGE_DIR, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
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
    'INSTALAR.bat',
    'INICIAR.bat',
    'ATUALIZAR.bat',
    'PARAR.bat',
    'DESINSTALAR.bat',
    'installer/install.ps1',
    'installer/launch.ps1',
    'installer/update.ps1',
    'installer/stop.ps1',
    'installer/windows/ZapSaaSPro-Launcher.vbs',
    'installer/windows/ZapSaaSPro-Tray.ps1',
    'installer/windows/ZapSaaSPro-Setup-GUI.ps1',
    'installer/windows/ZapSaaSPro-Update-GUI.ps1',
    'installer/windows/ZapSaaSPro-Stop.ps1',
    'installer/linux/install.sh',
  ];

  for (const rel of entries) copyIfExists(rel);

  // Ensure UTF-8 BOM on staged PowerShell 5.1 scripts so Portuguese accents render cleanly
  const psFilesToBom = [
    'installer/windows/ZapSaaSPro-Tray.ps1',
    'installer/windows/ZapSaaSPro-Setup-GUI.ps1',
    'installer/windows/ZapSaaSPro-Update-GUI.ps1',
    'installer/windows/ZapSaaSPro-Stop.ps1',
  ];
  for (const rel of psFilesToBom) {
    const full = path.join(STAGE_DIR, rel);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full);
    if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) continue;
    fs.writeFileSync(full, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), raw]));
  }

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
  writeBuildInfo(version);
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
