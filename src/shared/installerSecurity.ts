export interface IntegrityManifestEntry {
  path: string;
  sha256: string;
  sizeBytes: number;
}

export interface IntegrityManifest {
  schemaVersion: 1;
  appName: string;
  version: string;
  generatedAt: string;
  fileCount: number;
  entries: IntegrityManifestEntry[];
}

export interface IntegrityVerificationResult {
  valid: boolean;
  checkedCount: number;
  tamperedFiles: string[];
  missingFiles: string[];
  reason: string;
}

export const PUBLIC_INSTALLER_PROTECTIONS: ReadonlyArray<string> = [
  'Assistente visual 100% amigável (zero tela preta CMD e sem janelas de terminal)',
  'Runtime Node.js e todos os pacotes WhatsApp/QR/IA embarcados dentro do instalador',
  'Verificação anti-adulteração SHA-256 (manifesto integrity-manifest.json) em cada inicialização',
  'Proteção contra cópia e cracking com bloqueio de hardware SHA-256 e licença assinada Ed25519',
  'Assinatura digital Authenticode PKCS#7 e checksums SHA-256 públicos na release',
];

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

function normalizeManifestPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
}

/**
 * Build a deterministic SHA-256 integrity manifest from already-hashed file records.
 */
export function buildIntegrityManifest(params: {
  appName?: string;
  version: string;
  generatedAt?: string;
  files: ReadonlyArray<IntegrityManifestEntry>;
}): IntegrityManifest {
  const deduped = new Map<string, IntegrityManifestEntry>();
  for (const entry of params.files) {
    const cleanPath = normalizeManifestPath(entry.path);
    const cleanHash = entry.sha256.trim().toLowerCase();
    if (!cleanPath || !SHA256_HEX_RE.test(cleanHash)) continue;
    deduped.set(cleanPath, {
      path: cleanPath,
      sha256: cleanHash,
      sizeBytes: Math.max(0, Math.round(entry.sizeBytes)),
    });
  }

  const entries = Array.from(deduped.values()).sort((a, b) =>
    a.path.localeCompare(b.path, 'en'),
  );

  return {
    schemaVersion: 1,
    appName: params.appName?.trim() || 'ZapSaaSPro',
    version: params.version.trim().replace(/^v/i, '') || '1.0.0',
    generatedAt: params.generatedAt ?? new Date().toISOString(),
    fileCount: entries.length,
    entries,
  };
}

/**
 * Compare live on-disk SHA-256 hashes against the official integrity manifest to detect
 * patched, replaced, or deleted files (anti-crack / anti-tamper safeguard).
 */
export function verifyIntegrityManifest(
  manifest: IntegrityManifest,
  actualHashesByPath: ReadonlyMap<string, string> | Record<string, string>,
): IntegrityVerificationResult {
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries) || manifest.entries.length === 0) {
    return {
      valid: false,
      checkedCount: 0,
      tamperedFiles: [],
      missingFiles: [],
      reason: 'Manifesto de integridade inválido ou vazio.',
    };
  }

  const lookup = (filePath: string): string | undefined => {
    if (actualHashesByPath instanceof Map) {
      return actualHashesByPath.get(filePath);
    }
    return (actualHashesByPath as Record<string, string>)[filePath];
  };

  const tamperedFiles: string[] = [];
  const missingFiles: string[] = [];

  for (const entry of manifest.entries) {
    const cleanPath = normalizeManifestPath(entry.path);
    const expected = entry.sha256.trim().toLowerCase();
    if (!SHA256_HEX_RE.test(expected)) {
      tamperedFiles.push(cleanPath);
      continue;
    }
    const actualRaw = lookup(cleanPath);
    if (!actualRaw) {
      missingFiles.push(cleanPath);
      continue;
    }
    if (actualRaw.trim().toLowerCase() !== expected) {
      tamperedFiles.push(cleanPath);
    }
  }

  if (missingFiles.length > 0 || tamperedFiles.length > 0) {
    const parts: string[] = [];
    if (tamperedFiles.length > 0) {
      parts.push(`${tamperedFiles.length} arquivo(s) alterado(s)`);
    }
    if (missingFiles.length > 0) {
      parts.push(`${missingFiles.length} arquivo(s) ausente(s)`);
    }
    return {
      valid: false,
      checkedCount: manifest.entries.length,
      tamperedFiles,
      missingFiles,
      reason: `Integridade comprometida: ${parts.join(' e ')}.`,
    };
  }

  return {
    valid: true,
    checkedCount: manifest.entries.length,
    tamperedFiles: [],
    missingFiles: [],
    reason: 'Todos os arquivos oficiais foram verificados com sucesso.',
  };
}

/**
 * Enforce HTTPS on non-local license validation servers to stop MITM/fake-license cracks.
 */
export function isTrustedLicenseServerUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface ConsoleLeakFinding {
  rule: string;
  snippet: string;
}

/**
 * Static safeguard detector that catches accidental visible CMD windows or blocking
 * terminal prompts in generated Windows installer/launcher scripts.
 */
export function detectConsoleLaunchPatterns(scriptContent: string): ConsoleLeakFinding[] {
  const findings: ConsoleLeakFinding[] = [];
  const rules: Array<{ rule: string; pattern: RegExp }> = [
    { rule: 'cmd_exe_shortcut', pattern: /TargetPath\s*=\s*["']cmd\.exe["']/i },
    { rule: 'cmd_exe_exec', pattern: /Start-Process\s+-FilePath\s+["']cmd\.exe["']/i },
    { rule: 'cmd_read_host', pattern: /\bRead-Host\b/i },
    { rule: 'cmd_pause', pattern: /^\s*pause(?:\s|>nul|$)/im },
  ];

  for (const item of rules) {
    const match = scriptContent.match(item.pattern);
    if (match) {
      findings.push({ rule: item.rule, snippet: match[0].trim() });
    }
  }
  return findings;
}
