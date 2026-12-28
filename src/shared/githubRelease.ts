export interface GitHubReleaseAssetSpec {
  id: 'windows_exe' | 'windows_zip' | 'linux_tar' | 'extension_zip' | 'checksums';
  filename: string;
  label: string;
  platform: string;
  description: string;
  downloadUrl: string;
}

export interface GitHubReleaseSummary {
  validRepo: boolean;
  owner: string;
  repo: string;
  repoUrl: string;
  releasesLatestUrl: string;
  actionsUrl: string;
  workflowFile: string;
  assets: GitHubReleaseAssetSpec[];
}

const VALID_GITHUB_SLUG_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;

export const RELEASE_ASSET_DEFINITIONS: ReadonlyArray<
  Omit<GitHubReleaseAssetSpec, 'downloadUrl'>
> = [
  {
    id: 'windows_exe',
    filename: 'ZapSaaSPro-Setup-Windows.exe',
    label: 'Instalador Windows (.exe)',
    platform: 'Windows 10/11 (x64)',
    description: 'Assistente 100% visual (zero tela preta CMD), pacotes embarcados e verificação anti-adulteração SHA-256.',
  },
  {
    id: 'windows_zip',
    filename: 'ZapSaaSPro-Windows-Portable.zip',
    label: 'Windows Portátil (.zip)',
    platform: 'Windows (sem instalação)',
    description: 'Extrair e executar INICIAR.bat com scripts completos.',
  },
  {
    id: 'linux_tar',
    filename: 'ZapSaaSPro-Linux.tar.gz',
    label: 'Pacote Linux / VPS (.tar.gz)',
    platform: 'Linux / Ubuntu / Debian',
    description: 'Inclui app compilado e script install.sh pronto para servidor.',
  },
  {
    id: 'extension_zip',
    filename: 'ZapSaaSPro-Extensao-WhatsApp.zip',
    label: 'Extensão WhatsApp Web (.zip)',
    platform: 'Chrome / Edge / Brave / Opera',
    description: 'Painel lateral Manifest V3 pronto para carregar no navegador.',
  },
  {
    id: 'checksums',
    filename: 'SHA256SUMS.txt',
    label: 'Checksums SHA-256',
    platform: 'Verificação de integridade',
    description: 'Hashes oficiais de todos os arquivos da última release.',
  },
];

export function isValidGitHubSlug(value: string): boolean {
  const trimmed = value.trim();
  return VALID_GITHUB_SLUG_RE.test(trimmed) && !trimmed.includes('..');
}

export function buildGitHubReleaseSummary(ownerRaw: string, repoRaw: string): GitHubReleaseSummary {
  const owner = ownerRaw.trim();
  const repo = repoRaw.trim().replace(/\.git$/i, '');
  const validRepo = isValidGitHubSlug(owner) && isValidGitHubSlug(repo);
  const safeOwner = validRepo ? owner : 'SEU-USUARIO';
  const safeRepo = validRepo ? repo : 'zapsaaspro';
  const repoUrl = `https://github.com/${encodeURIComponent(safeOwner)}/${encodeURIComponent(safeRepo)}`;
  const releasesLatestUrl = `${repoUrl}/releases/latest`;
  const actionsUrl = `${repoUrl}/actions/workflows/build-installer.yml`;

  return {
    validRepo,
    owner: safeOwner,
    repo: safeRepo,
    repoUrl,
    releasesLatestUrl,
    actionsUrl,
    workflowFile: '.github/workflows/build-installer.yml',
    assets: RELEASE_ASSET_DEFINITIONS.map((def) => ({
      ...def,
      downloadUrl: `${releasesLatestUrl}/download/${encodeURIComponent(def.filename)}`,
    })),
  };
}
