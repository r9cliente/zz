export type AddonCodeLanguage =
  | 'typescript'
  | 'javascript'
  | 'java'
  | 'css'
  | 'html'
  | 'json'
  | 'sql'
  | 'python';

export interface AddonSourceFile {
  id: string;
  path: string;
  language: AddonCodeLanguage;
  content: string;
  updatedAt: string;
}

export interface AddonSecurityFinding {
  severity: 'info' | 'warning' | 'high';
  filePath: string;
  line: number;
  rule: string;
  message: string;
}

export interface AddonLanguageMeta {
  id: AddonCodeLanguage;
  label: string;
  extension: string;
  shortTag: string;
  accentClass: string;
}

export const ADDON_CODE_LANGUAGES: AddonLanguageMeta[] = [
  { id: 'typescript', label: 'TypeScript', extension: 'ts', shortTag: 'TS', accentClass: 'text-sky-300 bg-sky-950/70 border-sky-700/60' },
  { id: 'javascript', label: 'JavaScript', extension: 'js', shortTag: 'JS', accentClass: 'text-amber-300 bg-amber-950/70 border-amber-700/60' },
  { id: 'java', label: 'Java', extension: 'java', shortTag: 'JAVA', accentClass: 'text-orange-300 bg-orange-950/70 border-orange-700/60' },
  { id: 'css', label: 'CSS', extension: 'css', shortTag: 'CSS', accentClass: 'text-violet-300 bg-violet-950/70 border-violet-700/60' },
  { id: 'html', label: 'HTML', extension: 'html', shortTag: 'HTML', accentClass: 'text-rose-300 bg-rose-950/70 border-rose-700/60' },
  { id: 'json', label: 'JSON', extension: 'json', shortTag: 'JSON', accentClass: 'text-emerald-300 bg-emerald-950/70 border-emerald-700/60' },
  { id: 'sql', label: 'SQL', extension: 'sql', shortTag: 'SQL', accentClass: 'text-cyan-300 bg-cyan-950/70 border-cyan-700/60' },
  { id: 'python', label: 'Python', extension: 'py', shortTag: 'PY', accentClass: 'text-lime-300 bg-lime-950/70 border-lime-700/60' },
];

export const MAX_ADDON_SOURCE_FILES = 15;
export const MAX_ADDON_FILE_BYTES = 50_000;
export const MAX_ADDON_TOTAL_BYTES = 250_000;

const ALLOWED_LANGUAGES = new Set<AddonCodeLanguage>(ADDON_CODE_LANGUAGES.map((l) => l.id));
const SAFE_PATH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}$/;

export function detectLanguageFromPath(filePath: string): AddonCodeLanguage {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.py')) return 'python';
  return 'typescript';
}

export function sanitizeAddonFilePath(rawPath: string): string | null {
  const normalized = rawPath
    .replace(/\\/g, '/')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('//')) return null;
  if (!SAFE_PATH_RE.test(normalized)) return null;
  return normalized;
}

export function validateAndSanitizeSourceFiles(
  raw: unknown,
): { valid: true; files: AddonSourceFile[] } | { valid: false; errors: string[] } {
  if (raw === undefined || raw === null) {
    return { valid: true, files: [] };
  }
  if (!Array.isArray(raw)) {
    return { valid: false, errors: ['A lista de arquivos de código é inválida.'] };
  }
  if (raw.length > MAX_ADDON_SOURCE_FILES) {
    return { valid: false, errors: [`Limite máximo de ${MAX_ADDON_SOURCE_FILES} arquivos por add-on.`] };
  }

  const errors: string[] = [];
  const seenPaths = new Set<string>();
  const out: AddonSourceFile[] = [];
  let totalBytes = 0;
  const nowIso = new Date().toISOString();

  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`Arquivo na posição ${index + 1} está inválido.`);
      return;
    }
    const item = entry as Record<string, unknown>;
    const rawPath = typeof item.path === 'string' ? item.path : '';
    const cleanPath = sanitizeAddonFilePath(rawPath);
    if (!cleanPath) {
      errors.push(`Caminho de arquivo inválido ("${rawPath || 'vazio'}"). Use apenas letras, números, ".", "-", "_" e "/".`);
      return;
    }
    const lowerPath = cleanPath.toLowerCase();
    if (seenPaths.has(lowerPath)) {
      errors.push(`Arquivo duplicado detectado: "${cleanPath}".`);
      return;
    }
    seenPaths.add(lowerPath);

    const content = typeof item.content === 'string' ? item.content : '';
    const bytes = new TextEncoder().encode(content).length;
    if (bytes > MAX_ADDON_FILE_BYTES) {
      errors.push(`O arquivo "${cleanPath}" excede o limite de 50 KB.`);
      return;
    }
    totalBytes += bytes;

    const rawLang = typeof item.language === 'string' ? item.language : '';
    const language: AddonCodeLanguage = ALLOWED_LANGUAGES.has(rawLang as AddonCodeLanguage)
      ? (rawLang as AddonCodeLanguage)
      : detectLanguageFromPath(cleanPath);

    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 48) : '';
    const safeId = rawId && /^[a-zA-Z0-9_-]+$/.test(rawId) ? rawId : `f_${index + 1}_${cleanPath.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24)}`;

    out.push({
      id: safeId,
      path: cleanPath,
      language,
      content,
      updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
    });
  });

  if (totalBytes > MAX_ADDON_TOTAL_BYTES) {
    errors.push('O tamanho total do pacote de código excede o limite de 250 KB.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, files: out };
}

interface ScanPattern {
  regex: RegExp;
  severity: 'info' | 'warning' | 'high';
  rule: string;
  message: string;
}

const STATIC_SECURITY_PATTERNS: ScanPattern[] = [
  {
    regex: /\beval\s*\(/,
    severity: 'high',
    rule: 'no-eval',
    message: 'Uso de eval() detectado — risco de execução arbitrária de código.',
  },
  {
    regex: /\bnew\s+Function\s*\(/,
    severity: 'high',
    rule: 'no-new-function',
    message: 'Uso de new Function() detectado — revise antes de aprovar.',
  },
  {
    regex: /Runtime\.getRuntime\(\)\.exec|ProcessBuilder\s*\(/,
    severity: 'high',
    rule: 'java-command-exec',
    message: 'Execução de comandos do sistema em Java detectada.',
  },
  {
    regex: /subprocess\.(Popen|run|call)|os\.system\s*\(/,
    severity: 'high',
    rule: 'py-command-exec',
    message: 'Execução de comandos do sistema em Python detectada.',
  },
  {
    regex: /document\.cookie|localStorage|sessionStorage/,
    severity: 'warning',
    rule: 'browser-storage-access',
    message: 'Acesso direto a cookies ou storage do navegador (bloqueado no sandbox).',
  },
  {
    regex: /innerHTML\s*=|outerHTML\s*=|dangerouslySetInnerHTML/,
    severity: 'warning',
    rule: 'unsafe-dom-html',
    message: 'Injeção direta de HTML detectada — prefira textContent/templates seguros.',
  },
  {
    regex: /process\.env\b|System\.getenv\s*\(/,
    severity: 'warning',
    rule: 'env-read',
    message: 'Leitura de variáveis de ambiente — confirme que não expõe segredos.',
  },
  {
    regex: /https?:\/\/(localhost|127\.0\.0\.1|169\.254\.|10\.|192\.168\.)/i,
    severity: 'warning',
    rule: 'private-network-url',
    message: 'Referência a endereço local/rede interna detectada.',
  },
  {
    regex: /\bDROP\s+TABLE\b|\bTRUNCATE\s+TABLE\b/i,
    severity: 'warning',
    rule: 'destructive-sql',
    message: 'Instrução SQL destrutiva (DROP/TRUNCATE) — revise com cuidado.',
  },
  {
    regex: /fetch\s*\(\s*['"]http:\/\//i,
    severity: 'info',
    rule: 'insecure-http',
    message: 'Chamada HTTP sem TLS detectada — prefira sempre HTTPS.',
  },
];

export function scanAddonSourceSecurity(files: readonly AddonSourceFile[]): {
  findings: AddonSecurityFinding[];
  highCount: number;
  warningCount: number;
  jsonErrors: string[];
} {
  const findings: AddonSecurityFinding[] = [];
  const jsonErrors: string[] = [];

  for (const file of files) {
    if (file.language === 'json' && file.content.trim()) {
      try {
        JSON.parse(file.content);
      } catch {
        jsonErrors.push(`JSON inválido em "${file.path}".`);
        findings.push({
          severity: 'warning',
          filePath: file.path,
          line: 1,
          rule: 'invalid-json',
          message: 'Arquivo JSON malformado.',
        });
      }
    }

    const lines = file.content.split(/\r?\n/);
    lines.forEach((lineText, idx) => {
      for (const pattern of STATIC_SECURITY_PATTERNS) {
        if (pattern.regex.test(lineText)) {
          findings.push({
            severity: pattern.severity,
            filePath: file.path,
            line: idx + 1,
            rule: pattern.rule,
            message: pattern.message,
          });
        }
      }
    });
  }

  return {
    findings,
    highCount: findings.filter((f) => f.severity === 'high').length,
    warningCount: findings.filter((f) => f.severity === 'warning').length,
    jsonErrors,
  };
}

export function buildSandboxedWidgetPreviewHtml(files: readonly AddonSourceFile[]): string {
  const htmlFiles = files.filter((f) => f.language === 'html');
  const cssContent = files
    .filter((f) => f.language === 'css')
    .map((f) => `/* ${f.path} */\n${f.content}`)
    .join('\n\n');

  const bodyHtml =
    htmlFiles.length > 0
      ? htmlFiles.map((f) => f.content).join('\n')
      : `<div class="zsp-demo-card">
  <span class="zsp-badge">Prévia CSS / Widget</span>
  <h3>Seu Add-on no ZapSaaSPro</h3>
  <p>Crie um arquivo <code>widget.html</code> para personalizar este markup ou edite <code>styles.css</code> para ver o estilo ao vivo.</p>
  <button class="zsp-btn" type="button">Testar ação visual</button>
</div>`;

  const baseReset = `
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    .zsp-demo-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 20px;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
      max-width: 420px;
    }
    .zsp-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      color: #047857;
      background: #d1fae5;
      padding: 3px 8px;
      border-radius: 6px;
      margin-bottom: 8px;
    }
    .zsp-btn {
      margin-top: 10px;
      background: #009966;
      color: #fff;
      border: 0;
      padding: 8px 14px;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
    }
  `;

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https:;" />
  <style>${baseReset}\n${cssContent}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

export interface AddonCodeTemplate {
  id: string;
  label: string;
  description: string;
  language: AddonCodeLanguage;
  path: string;
  content: string;
}

export const ADDON_CODE_TEMPLATES: AddonCodeTemplate[] = [
  {
    id: 'ts-handler',
    label: 'Handler TypeScript',
    description: 'Função serverless para processar eventos do WhatsApp e CRM',
    language: 'typescript',
    path: 'src/handler.ts',
    content: `export interface AddonEventContext {
  tenantId: string;
  event: 'lead.created' | 'lead.updated' | 'message.received' | 'invoice.paid';
  config: Record<string, string>;
  payload: Record<string, unknown>;
}

export async function handleAddonEvent(ctx: AddonEventContext) {
  const { tenantId, event, config, payload } = ctx;

  if (event === 'message.received') {
    const text = String(payload.text ?? '');
    return {
      ok: true,
      tenantId,
      contextNote: \`Add-on processou mensagem (\${text.length} chars) no modo \${config.ambiente ?? 'producao'}\`,
      tags: ['addon-ativo'],
    };
  }

  return { ok: true, ignored: true, event };
}
`,
  },
  {
    id: 'java-service',
    label: 'Serviço Java (Spring)',
    description: 'Controller REST em Java para integração ERP/Fiscal de alto nível',
    language: 'java',
    path: 'java/AddonWebhookController.java',
    content: `package br.com.zapsaaspro.addon;

import java.util.Map;

public class AddonWebhookController {

    public Map<String, Object> onLeadEvent(String tenantId, Map<String, Object> payload) {
        String leadName = String.valueOf(payload.getOrDefault("name", "Cliente"));
        String phone = String.valueOf(payload.getOrDefault("phone", ""));

        // Integração com ERP / Banco / Nota Fiscal
        boolean synced = !phone.isBlank();

        return Map.of(
            "ok", synced,
            "tenantId", tenantId,
            "lead", leadName,
            "status", synced ? "SINCRONIZADO" : "PENDENTE_TELEFONE"
        );
    }
}
`,
  },
  {
    id: 'css-widget',
    label: 'Estilo CSS (Widget)',
    description: 'Customização visual segura para o widget do add-on no painel',
    language: 'css',
    path: 'ui/styles.css',
    content: `.zsp-demo-card {
  background: linear-gradient(135deg, #064e3b 0%, #0f172a 100%);
  color: #f8fafc;
  border: 1px solid rgba(16, 185, 129, 0.35);
  box-shadow: 0 18px 40px rgba(16, 185, 129, 0.18);
}

.zsp-demo-card p {
  color: #cbd5e1;
  line-height: 1.5;
}

.zsp-badge {
  background: rgba(16, 185, 129, 0.2);
  color: #6ee7b7;
}

.zsp-btn {
  background: #10b981;
  border-radius: 10px;
  padding: 10px 16px;
}
`,
  },
  {
    id: 'html-widget',
    label: 'Markup HTML (Widget)',
    description: 'Interface visual isolada renderizada com prévia ao vivo',
    language: 'html',
    path: 'ui/widget.html',
    content: `<div class="zsp-demo-card">
  <span class="zsp-badge">ERP Ao Vivo</span>
  <h3>Saldo de Estoque Conectado</h3>
  <p>Consulte disponibilidade por SKU, reserva automática e prazo de entrega direto na conversa do WhatsApp.</p>
  <button class="zsp-btn" type="button">Sincronizar agora</button>
</div>
`,
  },
  {
    id: 'sql-schema',
    label: 'Migration SQL',
    description: 'Estrutura de tabela isolada para armazenar registros do add-on',
    language: 'sql',
    path: 'db/001_init.sql',
    content: `CREATE TABLE IF NOT EXISTS addon_sync_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  external_ref TEXT,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_addon_sync_tenant
  ON addon_sync_logs (tenant_id, created_at DESC);
`,
  },
  {
    id: 'py-worker',
    label: 'Worker Python',
    description: 'Script de análise, IA ou enriquecimento de leads em Python',
    language: 'python',
    path: 'worker/enrich.py',
    content: `from typing import Dict, Any


def enrich_lead(payload: Dict[str, Any], config: Dict[str, str]) -> Dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    city = str(payload.get("city", "Brasil")).strip()
    mode = config.get("ambiente", "producao")

    return {
        "ok": True,
        "score": 85 if name else 40,
        "segment": f"B2B-{city}",
        "mode": mode,
    }
`,
  },
];

export function computeSourceFilesFingerprint(files: readonly AddonSourceFile[]): string {
  return files
    .map((f) => `${f.path}:${f.language}:${f.content.length}:${f.content}`)
    .sort()
    .join('\n---\n');
}
