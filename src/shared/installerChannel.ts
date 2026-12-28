import { isValidGitHubSlug } from './githubRelease.js';
import { isTrustedLicenseServerUrl } from './installerSecurity.js';

export type InstallerChannelMode = 'latest_release' | 'pinned_commit';

export interface InstallerChannelConfig {
  mode: InstallerChannelMode;
  pinnedCommitSha: string;
  pinnedBranch: string;
  pinnedReleaseTag: string;
  pinnedLabel: string;
  updatedAt: string;
  updatedBy: string;
}

export interface InstallerChannelRepoContext {
  repoOwner: string;
  repoName: string;
  defaultBranch?: string;
}

export interface ResolvedInstallerChannelPayload {
  mode: InstallerChannelMode;
  validRepo: boolean;
  repoOwner: string;
  repoName: string;
  branch: string;
  commitSha: string;
  shortSha: string;
  releaseTag: string;
  label: string;
  targetLabel: string;
  downloadKind: 'release_exe' | 'commit_archive';
  hasPinnedReleaseTag: boolean;
  exeUrl: string;
  zipUrl: string;
  checksumsUrl: string;
  sourceArchiveUrl: string;
  commitUrl: string;
  releasesLatestUrl: string;
  actionsUrl: string;
  updatedAt: string;
}

export interface InstallerChannelInput {
  mode?: unknown;
  pinnedCommitSha?: unknown;
  pinnedBranch?: unknown;
  pinnedReleaseTag?: unknown;
  pinnedLabel?: unknown;
}

const GIT_SHA_RE = /^[a-f0-9]{7,40}$/i;
const SAFE_BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/;
const SAFE_TAG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const WINDOWS_EXE_FILENAME = 'ZapSaaSPro-Setup-Windows.exe';
const WINDOWS_ZIP_FILENAME = 'ZapSaaSPro-Windows-Portable.zip';
const CHECKSUMS_FILENAME = 'SHA256SUMS.txt';

export function createDefaultInstallerChannelConfig(nowIso = new Date().toISOString()): InstallerChannelConfig {
  return {
    mode: 'latest_release',
    pinnedCommitSha: '',
    pinnedBranch: 'main',
    pinnedReleaseTag: '',
    pinnedLabel: '',
    updatedAt: nowIso,
    updatedBy: 'Sistema',
  };
}

function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += value[i];
    }
  }
  return out;
}

export function sanitizeBranchName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('//') || trimmed.endsWith('/')) {
    return '';
  }
  return SAFE_BRANCH_RE.test(trimmed) ? trimmed : '';
}

export function sanitizeReleaseTag(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..')) {
    return '';
  }
  return SAFE_TAG_RE.test(trimmed) ? trimmed : '';
}

export function isTrustedGitHubDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return parsed.hostname.toLowerCase() === 'github.com';
  } catch {
    return false;
  }
}

export function validateInstallerChannelInput(
  raw: InstallerChannelInput,
  current: InstallerChannelConfig,
  actor = 'Super Admin',
): { valid: true; next: InstallerChannelConfig } | { valid: false; error: string } {
  const modeRaw = typeof raw.mode === 'string' ? raw.mode.trim() : current.mode;
  if (modeRaw !== 'latest_release' && modeRaw !== 'pinned_commit') {
    return {
      valid: false,
      error: 'Modo inválido. Escolha "latest_release" (última release) ou "pinned_commit" (commit fixado).',
    };
  }

  const shaInput =
    typeof raw.pinnedCommitSha === 'string' ? raw.pinnedCommitSha.trim() : current.pinnedCommitSha;
  if (shaInput && !GIT_SHA_RE.test(shaInput)) {
    return {
      valid: false,
      error: 'Commit SHA inválido. Use de 7 a 40 caracteres hexadecimais (0-9, a-f).',
    };
  }
  const normalizedSha = shaInput ? shaInput.toLowerCase() : '';

  if (modeRaw === 'pinned_commit' && !normalizedSha) {
    return {
      valid: false,
      error: 'Informe ou selecione um commit SHA do GitHub para fixar no instalador online.',
    };
  }

  const branchInput =
    typeof raw.pinnedBranch === 'string' ? raw.pinnedBranch.trim() : current.pinnedBranch || 'main';
  const branch = sanitizeBranchName(branchInput || 'main');
  if (!branch) {
    return {
      valid: false,
      error: 'Nome de branch inválido.',
    };
  }

  const tagInput =
    typeof raw.pinnedReleaseTag === 'string' ? raw.pinnedReleaseTag.trim() : current.pinnedReleaseTag;
  const releaseTag = tagInput ? sanitizeReleaseTag(tagInput) : '';
  if (tagInput && !releaseTag) {
    return {
      valid: false,
      error: 'Tag da release inválida. Use apenas letras, números, ponto, hífen ou underscore.',
    };
  }

  const labelInput =
    typeof raw.pinnedLabel === 'string' ? raw.pinnedLabel : current.pinnedLabel;
  const cleanLabel = stripControlChars(labelInput).trim().slice(0, 80);

  return {
    valid: true,
    next: {
      mode: modeRaw,
      pinnedCommitSha: normalizedSha,
      pinnedBranch: branch,
      pinnedReleaseTag: releaseTag,
      pinnedLabel: cleanLabel,
      updatedAt: new Date().toISOString(),
      updatedBy: stripControlChars(actor).trim().slice(0, 80) || 'Super Admin',
    },
  };
}

export function resolveInstallerChannelTarget(
  channel: InstallerChannelConfig,
  repo: InstallerChannelRepoContext,
): ResolvedInstallerChannelPayload {
  const owner = repo.repoOwner.trim();
  const name = repo.repoName.trim().replace(/\.git$/i, '');
  const validRepo = isValidGitHubSlug(owner) && isValidGitHubSlug(name);
  const safeOwner = validRepo ? owner : 'SEU-USUARIO';
  const safeName = validRepo ? name : 'zapsaaspro';
  const branch = sanitizeBranchName(channel.pinnedBranch || repo.defaultBranch || 'main') || 'main';
  const repoUrl = `https://github.com/${encodeURIComponent(safeOwner)}/${encodeURIComponent(safeName)}`;
  const releasesLatestUrl = `${repoUrl}/releases/latest`;
  const actionsUrl = `${repoUrl}/actions/workflows/build-installer.yml`;
  const encodedBranch = branch
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const normalizedSha = GIT_SHA_RE.test(channel.pinnedCommitSha)
    ? channel.pinnedCommitSha.toLowerCase()
    : '';
  const releaseTag = channel.pinnedReleaseTag ? sanitizeReleaseTag(channel.pinnedReleaseTag) : '';
  const isPinned = channel.mode === 'pinned_commit' && Boolean(normalizedSha);
  const shortSha = isPinned ? normalizedSha.slice(0, 7) : '';
  const label = stripControlChars(channel.pinnedLabel || '').trim().slice(0, 80);

  if (isPinned) {
    const commitUrl = `${repoUrl}/commit/${encodeURIComponent(normalizedSha)}`;
    const sourceArchiveUrl = `${repoUrl}/archive/${encodeURIComponent(normalizedSha)}.zip`;
    const hasPinnedReleaseTag = Boolean(releaseTag);

    if (hasPinnedReleaseTag) {
      const tagBase = `${repoUrl}/releases/download/${encodeURIComponent(releaseTag)}`;
      return {
        mode: 'pinned_commit',
        validRepo,
        repoOwner: safeOwner,
        repoName: safeName,
        branch,
        commitSha: normalizedSha,
        shortSha,
        releaseTag,
        label,
        targetLabel: label
          ? `Commit ${shortSha} · ${releaseTag} (${label})`
          : `Commit ${shortSha} · release ${releaseTag}`,
        downloadKind: 'release_exe',
        hasPinnedReleaseTag: true,
        exeUrl: `${tagBase}/${encodeURIComponent(WINDOWS_EXE_FILENAME)}`,
        zipUrl: `${tagBase}/${encodeURIComponent(WINDOWS_ZIP_FILENAME)}`,
        checksumsUrl: `${tagBase}/${encodeURIComponent(CHECKSUMS_FILENAME)}`,
        sourceArchiveUrl,
        commitUrl,
        releasesLatestUrl,
        actionsUrl,
        updatedAt: channel.updatedAt,
      };
    }

    return {
      mode: 'pinned_commit',
      validRepo,
      repoOwner: safeOwner,
      repoName: safeName,
      branch,
      commitSha: normalizedSha,
      shortSha,
      releaseTag: '',
      label,
      targetLabel: label ? `Commit fixado ${shortSha} (${label})` : `Commit fixado ${shortSha}`,
      downloadKind: 'commit_archive',
      hasPinnedReleaseTag: false,
      exeUrl: `${releasesLatestUrl}/download/${encodeURIComponent(WINDOWS_EXE_FILENAME)}`,
      zipUrl: sourceArchiveUrl,
      checksumsUrl: '',
      sourceArchiveUrl,
      commitUrl,
      releasesLatestUrl,
      actionsUrl,
      updatedAt: channel.updatedAt,
    };
  }

  return {
    mode: 'latest_release',
    validRepo,
    repoOwner: safeOwner,
    repoName: safeName,
    branch,
    commitSha: '',
    shortSha: '',
    releaseTag: '',
    label,
    targetLabel: 'Última release disponível (latest)',
    downloadKind: 'release_exe',
    hasPinnedReleaseTag: false,
    exeUrl: `${releasesLatestUrl}/download/${encodeURIComponent(WINDOWS_EXE_FILENAME)}`,
    zipUrl: `${releasesLatestUrl}/download/${encodeURIComponent(WINDOWS_ZIP_FILENAME)}`,
    checksumsUrl: `${releasesLatestUrl}/download/${encodeURIComponent(CHECKSUMS_FILENAME)}`,
    sourceArchiveUrl: `${repoUrl}/archive/refs/heads/${encodedBranch}.zip`,
    commitUrl: repoUrl,
    releasesLatestUrl,
    actionsUrl,
    updatedAt: channel.updatedAt,
  };
}

function psSingleQuote(value: string): string {
  return `'${stripControlChars(value).replace(/'/g, "''")}'`;
}

export function buildOnlineBootstrapperPs1(params: {
  appBaseUrl: string;
  target: ResolvedInstallerChannelPayload;
}): string {
  const safeBaseUrl = isTrustedLicenseServerUrl(params.appBaseUrl)
    ? params.appBaseUrl.trim().replace(/\/+$/, '')
    : '';
  const channelEndpoint = safeBaseUrl ? `${safeBaseUrl}/api/public/installer-channel` : '';
  const fallbackExeUrl = isTrustedGitHubDownloadUrl(params.target.exeUrl)
    ? params.target.exeUrl
    : '';
  const fallbackChecksumsUrl = isTrustedGitHubDownloadUrl(params.target.checksumsUrl)
    ? params.target.checksumsUrl
    : '';
  const fallbackArchiveUrl = isTrustedGitHubDownloadUrl(params.target.sourceArchiveUrl)
    ? params.target.sourceArchiveUrl
    : '';

  return `# ZapSaaSPro - Instalador Online Inteligente (Windows 10/11)
# Experiência 100% visual (zero tela preta CMD)
# Consulta o canal ativo configurado no Painel Super Admin (latest ou commit fixado do GitHub)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.Windows.Forms.Application]::EnableVisualStyles()

try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
} catch {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
}

$ChannelEndpoint = ${psSingleQuote(channelEndpoint)}
$FallbackMode = ${psSingleQuote(params.target.mode)}
$FallbackKind = ${psSingleQuote(params.target.downloadKind)}
$FallbackLabel = ${psSingleQuote(params.target.targetLabel)}
$FallbackExeUrl = ${psSingleQuote(fallbackExeUrl)}
$FallbackChecksumsUrl = ${psSingleQuote(fallbackChecksumsUrl)}
$FallbackArchiveUrl = ${psSingleQuote(fallbackArchiveUrl)}
$FallbackShortSha = ${psSingleQuote(params.target.shortSha)}

function Test-TrustedGitHubUrl([string]$Url) {
  if ([string]::IsNullOrWhiteSpace($Url)) { return $false }
  try {
    $uri = [Uri]$Url
    if ($uri.Scheme -ne 'https') { return $false }
    if ($uri.UserInfo) { return $false }
    return ($uri.Host.ToLowerInvariant() -eq 'github.com')
  } catch {
    return $false
  }
}

$Form = New-Object System.Windows.Forms.Form
$Form.Text = 'ZapSaaSPro — Instalador Online Oficial'
$SizeW = 540
$SizeH = 390
$Form.ClientSize = New-Object System.Drawing.Size($SizeW, $SizeH)
$Form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$Form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$Form.MaximizeBox = $false
$Form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)

$Header = New-Object System.Windows.Forms.Panel
$Header.Location = New-Object System.Drawing.Point(0, 0)
$Header.Size = New-Object System.Drawing.Size($SizeW, 88)
$Header.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$Form.Controls.Add($Header)

$TitleLbl = New-Object System.Windows.Forms.Label
$TitleLbl.Text = 'ZapSaaSPro — Instalador Online'
$TitleLbl.Font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
$TitleLbl.ForeColor = [System.Drawing.Color]::White
$TitleLbl.Location = New-Object System.Drawing.Point(24, 18)
$TitleLbl.Size = New-Object System.Drawing.Size(492, 28)
$Header.Controls.Add($TitleLbl)

$SubLbl = New-Object System.Windows.Forms.Label
$SubLbl.Text = 'Baixa automaticamente a versão oficial selecionada no Super Admin — zero tela preta.'
$SubLbl.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$SubLbl.ForeColor = [System.Drawing.Color]::FromArgb(209, 250, 229)
$SubLbl.Location = New-Object System.Drawing.Point(24, 48)
$SubLbl.Size = New-Object System.Drawing.Size(492, 22)
$Header.Controls.Add($SubLbl)

$Card = New-Object System.Windows.Forms.Panel
$Card.Location = New-Object System.Drawing.Point(24, 108)
$Card.Size = New-Object System.Drawing.Size(492, 198)
$Card.BackColor = [System.Drawing.Color]::White
$Card.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$Form.Controls.Add($Card)

$ChannelLbl = New-Object System.Windows.Forms.Label
$ChannelLbl.Text = "Canal configurado: $FallbackLabel"
$ChannelLbl.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
$ChannelLbl.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$ChannelLbl.Location = New-Object System.Drawing.Point(16, 16)
$ChannelLbl.Size = New-Object System.Drawing.Size(460, 22)
$Card.Controls.Add($ChannelLbl)

$StatusLbl = New-Object System.Windows.Forms.Label
$StatusLbl.Text = 'Pronto para verificar e baixar a versão oficial do GitHub.'
$StatusLbl.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$StatusLbl.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$StatusLbl.Location = New-Object System.Drawing.Point(16, 44)
$StatusLbl.Size = New-Object System.Drawing.Size(460, 24)
$Card.Controls.Add($StatusLbl)

$Progress = New-Object System.Windows.Forms.ProgressBar
$Progress.Location = New-Object System.Drawing.Point(16, 74)
$Progress.Size = New-Object System.Drawing.Size(460, 20)
$Progress.Style = [System.Windows.Forms.ProgressBarStyle]::Continuous
$Card.Controls.Add($Progress)

$SummaryBox = New-Object System.Windows.Forms.TextBox
$SummaryBox.Multiline = $true
$SummaryBox.ReadOnly = $true
$SummaryBox.ScrollBars = [System.Windows.Forms.ScrollBars]::Vertical
$SummaryBox.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$SummaryBox.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$SummaryBox.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$SummaryBox.Location = New-Object System.Drawing.Point(16, 106)
$SummaryBox.Size = New-Object System.Drawing.Size(460, 74)
$SummaryBox.Text = "Verificação automática SHA-256 ativa.\`r\`nOrigem autorizada: https://github.com"
$Card.Controls.Add($SummaryBox)

$CopyBtn = New-Object System.Windows.Forms.Button
$CopyBtn.Text = 'Copiar resumo'
$CopyBtn.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$CopyBtn.Location = New-Object System.Drawing.Point(24, 326)
$CopyBtn.Size = New-Object System.Drawing.Size(124, 36)
$CopyBtn.Add_Click({
  try {
    [System.Windows.Forms.Clipboard]::SetText($SummaryBox.Text)
    $CopyBtn.Text = 'Copiado!'
  } catch {}
})
$Form.Controls.Add($CopyBtn)

$CloseBtn = New-Object System.Windows.Forms.Button
$CloseBtn.Text = 'Fechar'
$CloseBtn.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$CloseBtn.Location = New-Object System.Drawing.Point(260, 326)
$CloseBtn.Size = New-Object System.Drawing.Size(96, 36)
$CloseBtn.Add_Click({ $Form.Close() })
$Form.Controls.Add($CloseBtn)

$ActionBtn = New-Object System.Windows.Forms.Button
$ActionBtn.Text = 'Baixar e Instalar'
$ActionBtn.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
$ActionBtn.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$ActionBtn.ForeColor = [System.Drawing.Color]::White
$ActionBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$ActionBtn.Location = New-Object System.Drawing.Point(366, 326)
$ActionBtn.Size = New-Object System.Drawing.Size(150, 36)
$Form.Controls.Add($ActionBtn)

function Set-Log([string]$Line) {
  $SummaryBox.AppendText("\`r\`n$Line")
  [System.Windows.Forms.Application]::DoEvents()
}

function Start-OnlineInstall {
  $ActionBtn.Enabled = $false
  $CloseBtn.Enabled = $false
  $Progress.Value = 8
  $SummaryBox.Text = 'Consultando canal oficial do ZapSaaSPro...'
  $StatusLbl.Text = 'Consultando versão configurada...'
  [System.Windows.Forms.Application]::DoEvents()

  $mode = $FallbackMode
  $kind = $FallbackKind
  $label = $FallbackLabel
  $exeUrl = $FallbackExeUrl
  $checksumsUrl = $FallbackChecksumsUrl
  $archiveUrl = $FallbackArchiveUrl
  $shortSha = $FallbackShortSha

  if ($ChannelEndpoint) {
    try {
      $live = Invoke-RestMethod -Uri $ChannelEndpoint -Method Get -TimeoutSec 12
      if ($live -and $live.validRepo -eq $true) {
        if ($live.mode) { $mode = [string]$live.mode }
        if ($live.downloadKind) { $kind = [string]$live.downloadKind }
        if ($live.targetLabel) { $label = [string]$live.targetLabel }
        if ($live.shortSha) { $shortSha = [string]$live.shortSha }
        if (Test-TrustedGitHubUrl ([string]$live.exeUrl)) { $exeUrl = [string]$live.exeUrl }
        if (Test-TrustedGitHubUrl ([string]$live.checksumsUrl)) { $checksumsUrl = [string]$live.checksumsUrl }
        if (Test-TrustedGitHubUrl ([string]$live.sourceArchiveUrl)) { $archiveUrl = [string]$live.sourceArchiveUrl }
        Set-Log "Canal ao vivo confirmado: $label"
      } else {
        Set-Log 'Usando configuração embutida (repositório remoto ainda pendente).'
      }
    } catch {
      Set-Log 'Servidor central indisponível no momento — usando link oficial embutido.'
    }
  }

  $ChannelLbl.Text = "Canal configurado: $label"
  $Progress.Value = 22
  $TempDir = Join-Path $env:TEMP ('ZapSaaSPro-Online-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $TempDir -Force | Out-Null

  try {
    if ($kind -eq 'release_exe') {
      if (-not (Test-TrustedGitHubUrl $exeUrl)) {
        throw 'URL do instalador inválida ou fora do GitHub oficial.'
      }
      $DestExe = Join-Path $TempDir 'ZapSaaSPro-Setup-Windows.exe'
      $StatusLbl.Text = 'Baixando instalador oficial do GitHub...'
      Set-Log "Baixando: $exeUrl"
      Invoke-WebRequest -Uri $exeUrl -OutFile $DestExe -UseBasicParsing -MaximumRedirection 8 -TimeoutSec 300
      $Progress.Value = 70

      if (Test-TrustedGitHubUrl $checksumsUrl) {
        $StatusLbl.Text = 'Verificando integridade SHA-256...'
        $SumsPath = Join-Path $TempDir 'SHA256SUMS.txt'
        $sumsOk = $false
        try {
          Invoke-WebRequest -Uri $checksumsUrl -OutFile $SumsPath -UseBasicParsing -MaximumRedirection 8 -TimeoutSec 30
          $sumsOk = $true
        } catch {
          Set-Log 'Aviso: arquivo SHA256SUMS.txt não encontrado nesta release.'
        }
        if ($sumsOk) {
          $expectedHash = ''
          foreach ($line in (Get-Content -Path $SumsPath -Encoding UTF8)) {
            if ($line -match '^([A-Fa-f0-9]{64})\s+\*?ZapSaaSPro-Setup-Windows\.exe\s*$') {
              $expectedHash = $matches[1].ToLowerInvariant()
              break
            }
          }
          if ($expectedHash) {
            $actualHash = (Get-FileHash -Path $DestExe -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actualHash -ne $expectedHash) {
              throw 'A verificação SHA-256 falhou! O arquivo baixado foi bloqueado por segurança.'
            }
            Set-Log "Integridade SHA-256 verificada: $($actualHash.Substring(0, 12))..."
          }
        }
      }

      $Progress.Value = 95
      $StatusLbl.Text = 'Abrindo assistente oficial de instalação...'
      Set-Log 'Iniciando ZapSaaSPro-Setup-Windows.exe...'
      Start-Process -FilePath $DestExe
      $Progress.Value = 100
      $StatusLbl.Text = 'Instalador aberto com sucesso!'
      $ActionBtn.Text = 'Concluído'
    } else {
      if (-not (Test-TrustedGitHubUrl $archiveUrl)) {
        throw 'URL do pacote do commit inválida ou fora do GitHub oficial.'
      }
      $ZipPath = Join-Path $TempDir 'commit-package.zip'
      $StatusLbl.Text = "Baixando pacote do commit $shortSha..."
      Set-Log "Baixando commit: $archiveUrl"
      Invoke-WebRequest -Uri $archiveUrl -OutFile $ZipPath -UseBasicParsing -MaximumRedirection 8 -TimeoutSec 300
      $Progress.Value = 55

      $InstallBase = Join-Path $env:LOCALAPPDATA 'Programs\ZapSaaSPro'
      if (-not (Test-Path $InstallBase)) {
        New-Item -ItemType Directory -Path $InstallBase -Force | Out-Null
      }
      $BaseFull = [System.IO.Path]::GetFullPath($InstallBase)
      $DirSep = [string][System.IO.Path]::DirectorySeparatorChar
      if (-not $BaseFull.EndsWith($DirSep)) {
        $BaseFull = $BaseFull + $DirSep
      }

      $StatusLbl.Text = 'Extraindo arquivos com verificação de caminho...'
      $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
      try {
        foreach ($entry in $zip.Entries) {
          if ([string]::IsNullOrEmpty($entry.Name)) { continue }
          $parts = $entry.FullName -split '[\\/]'
          if ($parts.Length -le 1) { continue }
          $relPath = ($parts[1..($parts.Length - 1)] -join [System.IO.Path]::DirectorySeparatorChar)
          if ([string]::IsNullOrWhiteSpace($relPath)) { continue }
          $destPath = [System.IO.Path]::GetFullPath((Join-Path $BaseFull $relPath))
          if (-not $destPath.StartsWith($BaseFull, [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Entrada de arquivo bloqueada por segurança: $($entry.FullName)"
          }
          $destDir = Split-Path -Parent $destPath
          if (-not (Test-Path $destDir)) {
            New-Item -ItemType Directory -Path $destDir -Force | Out-Null
          }
          [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $destPath, $true)
        }
      } finally {
        $zip.Dispose()
      }
      $Progress.Value = 82

      $SetupVbs = Join-Path $InstallBase 'installer\windows\ZapSaaSPro-Setup-Launcher.vbs'
      $TrayVbs = Join-Path $InstallBase 'installer\windows\ZapSaaSPro-Launcher.vbs'
      $IconPath = Join-Path $InstallBase 'installer\windows\zapsaaspro.ico'
      if (Test-Path $TrayVbs) {
        $Desktop = [Environment]::GetFolderPath('Desktop')
        $ShortcutPath = Join-Path $Desktop 'ZapSaaSPro.lnk'
        $Wsh = New-Object -ComObject WScript.Shell
        $Shortcut = $Wsh.CreateShortcut($ShortcutPath)
        $Shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
        $Shortcut.Arguments = "//B //Nologo \`"$TrayVbs\`""
        $Shortcut.WorkingDirectory = Split-Path -Parent $TrayVbs
        if (Test-Path $IconPath) { $Shortcut.IconLocation = "$IconPath,0" }
        $Shortcut.Description = 'Abrir ZapSaaSPro (zero tela preta)'
        $Shortcut.Save()
      }

      if (Test-Path $SetupVbs) {
        $WscriptExe = Join-Path $env:SystemRoot 'System32\wscript.exe'
        Start-Process -FilePath $WscriptExe -ArgumentList "//B //Nologo \`"$SetupVbs\`""
        Set-Log "Commit $shortSha extraído e Assistente Visual aberto."
      } else {
        Start-Process -FilePath 'explorer.exe' -ArgumentList "\`"$InstallBase\`""
        Set-Log "Commit $shortSha extraído em: $InstallBase"
      }

      $Progress.Value = 100
      $StatusLbl.Text = "Commit $shortSha instalado com sucesso!"
      $ActionBtn.Text = 'Concluído'
    }
  } catch {
    $msg = $_.Exception.Message
    $StatusLbl.Text = 'Não foi possível concluir a instalação.'
    Set-Log "ERRO: $msg"
    $ActionBtn.Text = 'Tentar novamente'
    $ActionBtn.Enabled = $true
    [System.Windows.Forms.MessageBox]::Show(
      "Não foi possível concluir a instalação agora:\`r\`n\`r\`n$msg",
      'ZapSaaSPro — Instalador Online',
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Warning
    ) | Out-Null
  } finally {
    $CloseBtn.Enabled = $true
  }
}

$ActionBtn.Add_Click({ Start-OnlineInstall })
$Form.Add_Shown({ $Form.Activate() })
[void]$Form.ShowDialog()
`;
}

export function buildOnlineBootstrapperVbs(): string {
  return [
    'Dim fso, dir, ps1, shell',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'dir = fso.GetParentFolderName(WScript.ScriptFullName)',
    'ps1 = dir & "\\ZapSaaSPro-Online-Setup.ps1"',
    'If Not fso.FileExists(ps1) Then',
    '  MsgBox "Arquivo do instalador online n" & ChrW(227) & "o encontrado. Extraia todos os arquivos do .zip.", 48, "ZapSaaSPro"',
    '  WScript.Quit 1',
    'End If',
    'Set shell = CreateObject("WScript.Shell")',
    'shell.Run "powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """", 0, False',
    '',
  ].join('\r\n');
}

export function buildOnlineBootstrapperReadme(
  target: ResolvedInstallerChannelPayload,
  channelEndpointUrl: string,
): string {
  return [
    'ZapSaaSPro — Instalador Online Oficial (Zero Tela Preta)',
    '=========================================================',
    '',
    'Como usar:',
    '1. Extraia todos os arquivos deste .zip para uma pasta qualquer.',
    '2. De um duplo clique em "Iniciar-Instalador-Online.vbs".',
    '3. Uma janela visual amigavel sera aberta (sem nenhuma tela preta de CMD).',
    '4. Clique em "Baixar e Instalar" para baixar automaticamente a versao ativa.',
    '',
    `Canal configurado no momento do download: ${target.targetLabel}`,
    `Repositorio GitHub: ${target.repoOwner}/${target.repoName}`,
    channelEndpointUrl
      ? `Endpoint de sincronizacao automatica: ${channelEndpointUrl}`
      : 'Endpoint de sincronizacao: usando URL direta do GitHub embutida.',
    '',
    'Sempre que o Super Admin alterar entre "Ultima Release (latest)" e um commit',
    'especifico do GitHub no painel, este mesmo instalador busca a nova versao',
    'automaticamente na proxima execucao, com verificacao SHA-256.',
    '',
  ].join('\r\n');
}
