import crypto from 'node:crypto';
import { getNichePreset } from '../shared/niches.js';
import {
  escapePowerShellDoubleQuotesSafe,
  sanitizeSingleLineText,
} from '../shared/securityGuards.js';
import type {
  StandaloneTenantSnapshot,
  TenantInstallerBundleOptions,
} from '../shared/tenantInstaller.js';
import { resolveTenantInstallSerial, type TenantRecord } from '../shared/tenants.js';
import { buildStandalonePanelRendererJs } from './windowsStandalonePanelHtml.js';

/**
 * Generates all files embedded inside the obfuscated Windows `.exe` installer bundle:
 *  1. `package.json` — valid Node.js ESM project with `"start": "node agent.mjs"` + Baileys WhatsApp runtime
 *  2. `tenant-config.json` — pre-configured tenant prompt, mascot brain, catalog, funnel, templates & PIX
 *  3. `agent.mjs` — 100% standalone local WhatsApp engine + AI auto-responder + EMV PIX + CRM + Offline Web Panel
 *  4. `tray.ps1` — native Windows System Tray (`NotifyIcon`) background host with custom mascot `.ico` & menu
 *  5. `ZapSaaSPro-Launcher.vbs` — silent launcher (zero black CMD flash) for Desktop Shortcut & Startup
 *  6. `guiInstaller.ps1` — modern animated Windows Forms GUI installer with Verdinho & Laranjinha mascots
 */

export interface WindowsExeEmbeddedBundle {
  slug: string;
  companyName: string;
  tenantId: string;
  installSerial: string;
  licenseKey: string;
  superAdminUrl: string;
  appPort: number;
  standaloneMode: boolean;
  envContent: string;
  tenantConfigJson: string;
  packageJson: string;
  agentMjs: string;
  trayPs1: string;
  launcherVbs: string;
  iconIcoBase64: string;
  guiInstallerPs1: string;
  uninstallPs1: string;
  bundledNodeVersion?: string;
  bundledNodeSha256?: string;
  bundledPackageCount?: number;
}

function safeSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'tenant';
}

function computeOfflineSeal(tenantId: string, installSerial: string, licenseKey: string): string {
  return crypto
    .createHash('sha256')
    .update(`${tenantId}:${installSerial}:${licenseKey}:zapsaas-standalone-v4`)
    .digest('hex');
}

function sanitizeUrl(raw: string, fallback: string): string {
  const trimmed = sanitizeSingleLineText(raw, 400).replace(/\/+$/, '');
  if (!trimmed || /[\s"'`$\\]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fallback
  }
  return fallback;
}

/**
 * Detects AI Studio ephemeral dev/preview hosts or loopback addresses that must NEVER
 * be exposed as a customer-facing "Abrir Painel" link inside a tenant's desktop app.
 */
function isEphemeralPreviewHost(raw: string): boolean {
  if (!raw) return true;
  try {
    const h = new URL(raw).hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      (h.endsWith('.run.app') && (h.startsWith('ais-dev-') || h.startsWith('ais-pre-')))
    );
  } catch {
    return true;
  }
}

function buildFallbackStandaloneSnapshot(
  tenant: TenantRecord,
  installSerial: string,
  standaloneMode: boolean,
): StandaloneTenantSnapshot {
  const niche = getNichePreset(tenant.nicheId);
  return {
    tenantId: tenant.id,
    slug: safeSlug(tenant.slug),
    companyName: tenant.companyName,
    nicheId: tenant.nicheId,
    nicheName: niche.name,
    planId: tenant.planId,
    installSerial,
    licenseKey: tenant.licenseKey,
    licenseStatus: tenant.licenseStatus,
    standaloneMode,
    generatedAt: new Date().toISOString(),
    agent: {
      assistantName: 'Lumi',
      role: 'Consultor Comercial',
      systemPrompt:
        niche.systemPrompt ||
        `Você é o consultor comercial oficial da ${tenant.companyName}. Atenda com clareza e conduza o cliente para o fechamento.`,
      welcomeMessage:
        niche.quickReplies[0] ||
        `Olá! Seja bem-vindo à ${tenant.companyName}. Como posso ajudar você hoje?`,
      aiProvider: 'local_rules',
      model: 'gemini-2.5-flash',
      responseDelaySec: 3,
      singleMessageMode: true,
      cancelOnNewMessage: true,
      includeContactName: true,
      autoReplyEnabled: true,
    },
    mascot: {
      mascotName: 'Mascote Vendedor',
      roleTitle: 'Fechador Comercial',
      aggressionLevel: 'consultivo',
      conversionGoal: 'fechar_pix_agora',
      closingOfferHook:
        niche.quickReplies[1] ||
        'Posso gerar seu PIX agora mesmo para garantir o atendimento imediato.',
      checkoutOrPixInstruction: 'Informe seu nome para eu gerar sua cobrança PIX na hora.',
      commands: [],
      objections: [],
      knowledgeNotes: [],
    },
    catalogItems: (tenant.catalogItems ?? []).slice(0, 80).map((item) => ({
      id: item.id,
      name: item.name,
      sku: item.retailerId || item.externalProductId || '',
      category: item.category,
      priceBRL: item.priceBRL,
      stock: item.availability === 'in_stock' ? 99 : 0,
      unit: 'un',
      description: item.description,
    })),
    funnelStages: [
      { id: 'novo', name: niche.stageLabels.novo || 'Novo Lead', color: '#0ea5e9' },
      { id: 'qualificado', name: niche.stageLabels.qualificado || 'Qualificado', color: '#8b5cf6' },
      { id: 'simulacao', name: niche.stageLabels.simulacao || 'Orçamento / Simulação', color: '#f59e0b' },
      { id: 'proposta', name: niche.stageLabels.proposta || 'Proposta / PIX Enviado', color: '#10b981' },
      { id: 'fechado', name: niche.stageLabels.fechado || 'Venda Fechada', color: '#047857' },
    ],
    templates: [],
    pix: {
      pixKey: '',
      receiverName: tenant.companyName.slice(0, 25),
      receiverCity: 'SAO PAULO',
    },
    followUp: {
      enabled: false,
      delayMinutes: 120,
      maxAttempts: 2,
      message: `Olá {nome}! Passando para saber se restou alguma dúvida sobre nossa proposta na ${tenant.companyName}.`,
    },
  };
}

function buildTenantDesktopEnvFile(params: {
  tenant: TenantRecord;
  slug: string;
  installSerial: string;
  offlineSeal: string;
  standaloneMode: boolean;
  cloudApiUrl: string;
  portalUrl: string;
  appPort: number;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): string {
  const safeCompany = sanitizeSingleLineText(params.tenant.companyName, 120);
  const safeOwner = sanitizeSingleLineText(params.tenant.ownerName, 100);
  const safeEmail = sanitizeSingleLineText(params.tenant.ownerEmail, 140);
  return [
    `# ZapSaaSPro Desktop — Configuracao do Cliente (${safeCompany})`,
    `# Gerado automaticamente pelo instalador oficial`,
    `NODE_ENV=production`,
    `PORT=${params.appPort}`,
    `STANDALONE_MODE=${params.standaloneMode ? 'true' : 'false'}`,
    ``,
    `TENANT_ID=${params.tenant.id}`,
    `TENANT_SLUG=${params.slug}`,
    `COMPANY_NAME="${safeCompany}"`,
    `OWNER_NAME="${safeOwner}"`,
    `OWNER_EMAIL=${safeEmail}`,
    `NICHE_ID=${params.tenant.nicheId}`,
    `PLAN_ID=${params.tenant.planId}`,
    ``,
    `INSTALL_SERIAL=${params.installSerial}`,
    `LICENSE_KEY=${params.tenant.licenseKey}`,
    `OFFLINE_SEAL=${params.offlineSeal}`,
    `LICENSE_GRACE_HOURS=${Math.max(0, Math.round(params.tenant.graceHours))}`,
    `ZAPSAAS_API_URL=${params.cloudApiUrl}`,
    `ZAPSAAS_PORTAL_URL=${params.portalUrl}`,
    ...(params.supabaseUrl ? [`SUPABASE_URL=${params.supabaseUrl}`] : []),
    ...(params.supabaseAnonKey ? [`SUPABASE_ANON_KEY=${params.supabaseAnonKey}`] : []),
  ].join('\r\n');
}

function buildLocalAgentPackageJson(slug: string, companyName: string): string {
  return JSON.stringify(
    {
      name: `zapsaaspro-agent-${slug}`,
      version: '4.0.0',
      private: true,
      type: 'module',
      description: `Agente local standalone WhatsApp ZapSaaSPro — ${sanitizeSingleLineText(companyName, 100)}`,
      scripts: {
        start: 'node agent.mjs',
      },
      dependencies: {
        '@whiskeysockets/baileys': '^6.7.18',
        pino: '^9.5.0',
        qrcode: '^1.5.4',
      },
    },
    null,
    2,
  );
}

function buildLocalAgentMjs(): string {
  const panelRendererJs = buildStandalonePanelRendererJs();
  return `import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'auth_info_baileys');
const DATA_DIR = path.join(__dirname, 'data');
const WORKSPACE_FILE = path.join(DATA_DIR, 'workspace.json');
const SNAPSHOT_FILE = path.join(__dirname, 'tenant-config.json');
const PORT_FILE = path.join(__dirname, 'runtime-port.txt');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\\r?\\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const cfg = { ...loadEnvFile(), ...process.env };
const TENANT_ID = cfg.TENANT_ID || '';
const COMPANY_NAME = cfg.COMPANY_NAME || 'ZapSaaSPro';
const LICENSE_KEY = cfg.LICENSE_KEY || '';
const INSTALL_SERIAL = cfg.INSTALL_SERIAL || '';
const STANDALONE_MODE = cfg.STANDALONE_MODE !== 'false';
const CLOUD_API_URL = (cfg.ZAPSAAS_API_URL || cfg.CLOUD_API_URL || '').replace(/\\/+$/, '');
const RAW_PORTAL_URL = (cfg.ZAPSAAS_PORTAL_URL || '').replace(/\\/+$/, '');
const PREFERRED_PORT = Math.max(1024, Math.min(65535, Number(cfg.PORT || 3845) || 3845));

function isEphemeralHost(raw) {
  if (!raw) return true;
  try {
    const h = new URL(raw).hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      (h.endsWith('.run.app') && (h.startsWith('ais-dev-') || h.startsWith('ais-pre-')))
    );
  } catch {
    return true;
  }
}

const PUBLIC_PORTAL_URL = !STANDALONE_MODE && !isEphemeralHost(RAW_PORTAL_URL) ? RAW_PORTAL_URL : '';

function loadInitialSnapshot() {
  try {
    if (fs.existsSync(SNAPSHOT_FILE)) {
      return JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8'));
    }
  } catch {
    // ignore malformed snapshot
  }
  return null;
}

function createDefaultWorkspace() {
  const snap = loadInitialSnapshot();
  const agent = (snap && snap.agent) || {};
  const mascot = (snap && snap.mascot) || {};
  const company = (snap && snap.companyName) || COMPANY_NAME;
  return {
    version: 1,
    companyName: company,
    settings: {
      assistantName: agent.assistantName || mascot.mascotName || 'Lumi',
      role: agent.role || mascot.roleTitle || 'Consultor Comercial',
      systemPrompt:
        agent.systemPrompt ||
        \`Você é o consultor comercial oficial da \${company}. Seja direto, simpático e conduza para o fechamento.\`,
      welcomeMessage:
        agent.welcomeMessage ||
        \`Olá! Seja bem-vindo(a) à \${company}. Como posso te ajudar hoje?\`,
      aiProvider: cfg.LOCAL_AI_PROVIDER || agent.aiProvider || 'local_rules',
      model: cfg.LOCAL_AI_MODEL || agent.model || 'gemini-2.5-flash',
      apiKey: cfg.LOCAL_AI_KEY || cfg.GEMINI_API_KEY || cfg.OPENAI_KEY || '',
      ollamaUrl: cfg.OLLAMA_URL || 'http://127.0.0.1:11434',
      responseDelaySec: Number.isFinite(Number(agent.responseDelaySec)) ? Number(agent.responseDelaySec) : 3,
      autoReplyEnabled: agent.autoReplyEnabled !== false,
    },
    mascot: {
      mascotName: mascot.mascotName || agent.assistantName || 'Mascote Vendedor',
      roleTitle: mascot.roleTitle || 'Fechador Comercial',
      aggressionLevel: mascot.aggressionLevel || 'consultivo',
      conversionGoal: mascot.conversionGoal || 'pix_imediato',
      closingOfferHook:
        mascot.closingOfferHook || 'Posso gerar seu PIX agora mesmo para garantir o atendimento.',
      checkoutOrPixInstruction:
        mascot.checkoutOrPixInstruction || 'Informe seu nome ou produto escolhido para enviarmos o PIX.',
      commands: Array.isArray(mascot.commands) ? mascot.commands : [],
      objections: Array.isArray(mascot.objections) ? mascot.objections : [],
      knowledgeNotes: Array.isArray(mascot.knowledgeNotes) ? mascot.knowledgeNotes : [],
    },
    catalogItems: Array.isArray(snap && snap.catalogItems) ? snap.catalogItems : [],
    funnelStages:
      Array.isArray(snap && snap.funnelStages) && snap.funnelStages.length > 0
        ? snap.funnelStages
        : [
            { id: 'novo', name: 'Novo Lead', color: '#0ea5e9' },
            { id: 'qualificado', name: 'Qualificado', color: '#8b5cf6' },
            { id: 'simulacao', name: 'Orçamento', color: '#f59e0b' },
            { id: 'proposta', name: 'PIX / Proposta', color: '#10b981' },
            { id: 'fechado', name: 'Venda Fechada', color: '#047857' },
          ],
    templates: Array.isArray(snap && snap.templates) ? snap.templates : [],
    pix: {
      pixKey: (snap && snap.pix && snap.pix.pixKey) || '',
      receiverName: (snap && snap.pix && snap.pix.receiverName) || company.slice(0, 25),
      receiverCity: (snap && snap.pix && snap.pix.receiverCity) || 'SAO PAULO',
    },
    followUp: {
      enabled: Boolean(snap && snap.followUp && snap.followUp.enabled),
      delayMinutes: Number((snap && snap.followUp && snap.followUp.delayMinutes) || 120),
      maxAttempts: Number((snap && snap.followUp && snap.followUp.maxAttempts) || 2),
      message:
        (snap && snap.followUp && snap.followUp.message) ||
        \`Olá {nome}! Passando para saber se restou alguma dúvida sobre sua proposta na \${company}.\`,
    },
    webhooks: {
      outgoingUrl: '',
      outgoingSecret: '',
      pixWebhookSecret: '',
      confirmWhatsappOnPix: true,
      logs: [],
    },
    whatsappSessions: [
      { id: 'principal', label: 'Sessão Principal' },
    ],
    leads: [],
    conversations: {},
    stats: {
      messagesReceived: 0,
      aiRepliesCount: 0,
      campaignsSent: 0,
      audiosProcessed: 0,
      imagesProcessed: 0,
      pixGenerated: 0,
      pixConfirmed: 0,
      webhooksSent: 0,
    },
  };
}

function loadWorkspace() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(WORKSPACE_FILE)) {
    try {
      const loaded = JSON.parse(fs.readFileSync(WORKSPACE_FILE, 'utf-8'));
      const base = createDefaultWorkspace();
      return {
        ...base,
        ...loaded,
        settings: { ...base.settings, ...(loaded.settings || {}) },
        mascot: { ...base.mascot, ...(loaded.mascot || {}) },
        pix: { ...base.pix, ...(loaded.pix || {}) },
        followUp: { ...base.followUp, ...(loaded.followUp || {}) },
        webhooks: {
          ...base.webhooks,
          ...(loaded.webhooks || {}),
          logs: Array.isArray(loaded.webhooks && loaded.webhooks.logs) ? loaded.webhooks.logs : [],
        },
        whatsappSessions:
          Array.isArray(loaded.whatsappSessions) && loaded.whatsappSessions.length > 0
            ? loaded.whatsappSessions
            : base.whatsappSessions,
        stats: { ...base.stats, ...(loaded.stats || {}) },
        leads: Array.isArray(loaded.leads) ? loaded.leads : [],
        conversations: loaded.conversations && typeof loaded.conversations === 'object' ? loaded.conversations : {},
      };
    } catch {
      // fall through to recreate
    }
  }
  const initial = createDefaultWorkspace();
  saveWorkspace(initial);
  return initial;
}

function saveWorkspace(target) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = WORKSPACE_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(target, null, 2), 'utf-8');
  fs.renameSync(tmpFile, WORKSPACE_FILE);
}

let db = loadWorkspace();

function maskSecret(raw) {
  if (!raw || typeof raw !== 'string') return 'Nenhuma configurada (Motor Offline ativo)';
  if (raw.length <= 8) return '••••';
  return raw.slice(0, 4) + '••••' + raw.slice(-4);
}

function getProviderLabel(p) {
  const map = {
    local_rules: 'Motor Offline',
    gemini: 'Google Gemini',
    openai: 'OpenAI GPT',
    groq: 'Groq Llama',
    openrouter: 'OpenRouter',
    ollama: 'Ollama Local',
  };
  return map[p] || 'Motor Offline';
}

function getPublicWorkspaceState() {
  return {
    companyName: db.companyName || COMPANY_NAME,
    standaloneMode: STANDALONE_MODE,
    settings: {
      ...db.settings,
      apiKey: undefined,
    },
    apiKeyMasked: maskSecret(db.settings.apiKey),
    mascot: db.mascot,
    catalogItems: db.catalogItems,
    funnelStages: db.funnelStages,
    templates: db.templates,
    pix: db.pix,
    followUp: db.followUp,
    webhooks: {
      outgoingUrl: (db.webhooks && db.webhooks.outgoingUrl) || '',
      outgoingSecretMasked: db.webhooks && db.webhooks.outgoingSecret ? maskSecret(db.webhooks.outgoingSecret) : '',
      hasOutgoingSecret: Boolean(db.webhooks && db.webhooks.outgoingSecret),
      pixWebhookSecretMasked: db.webhooks && db.webhooks.pixWebhookSecret ? maskSecret(db.webhooks.pixWebhookSecret) : '',
      hasPixWebhookSecret: Boolean(db.webhooks && db.webhooks.pixWebhookSecret),
      confirmWhatsappOnPix: !db.webhooks || db.webhooks.confirmWhatsappOnPix !== false,
      logs: Array.isArray(db.webhooks && db.webhooks.logs) ? db.webhooks.logs : [],
    },
    whatsappSessions: db.whatsappSessions || [],
    leads: db.leads,
    conversations: db.conversations,
    stats: db.stats,
  };
}

function normalizePhone(raw) {
  return String(raw || '').replace(/\\D/g, '').slice(0, 18);
}

function nowBrTime() {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function appendConversationMessage(phone, role, text, nameHint, sessionId) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return { lead: null, isNew: false };
  let lead = db.leads.find((l) => l.phone === cleanPhone);
  let isNew = false;
  const nowIso = new Date().toISOString();
  if (!lead) {
    isNew = true;
    lead = {
      id: 'lead-' + cleanPhone,
      phone: cleanPhone,
      name: nameHint || cleanPhone,
      stage: (db.funnelStages[0] && db.funnelStages[0].id) || 'novo',
      valueBRL: 0,
      aiPaused: false,
      sessionId: sessionId || 'principal',
      lastMessage: String(text || '').slice(0, 180),
      lastAt: nowIso,
      lastClientAt: role === 'client' ? nowIso : '',
      followUpCount: 0,
    };
    db.leads.unshift(lead);
  } else {
    if (nameHint && (!lead.name || lead.name === cleanPhone)) lead.name = nameHint;
    if (sessionId) lead.sessionId = sessionId;
    lead.lastMessage = String(text || '').slice(0, 180);
    lead.lastAt = nowIso;
    if (role === 'client') {
      lead.lastClientAt = nowIso;
      lead.followUpCount = 0;
    }
  }
  if (!Array.isArray(db.conversations[cleanPhone])) db.conversations[cleanPhone] = [];
  db.conversations[cleanPhone].push({
    id: 'msg-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    role,
    text: String(text || ''),
    at: nowBrTime(),
    isoAt: nowIso,
    sessionId: sessionId || lead.sessionId || 'principal',
  });
  if (db.conversations[cleanPhone].length > 100) {
    db.conversations[cleanPhone] = db.conversations[cleanPhone].slice(-100);
  }
  saveWorkspace(db);
  return { lead, isNew };
}

// --- Native Offline EMV BACEN PIX Generator (CRC-16 CCITT-FALSE) ---
function cleanPixAscii(str, maxLen) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function emvField(id, value) {
  const s = String(value || '');
  return id + String(s.length).padStart(2, '0') + s;
}

function crc16Ccitt(input) {
  const bytes = Buffer.from(input, 'utf-8');
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j += 1) {
      if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff;
      else crc = (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function generateEmvPixPayload(amountValue) {
  const pixKey = String((db.pix && db.pix.pixKey) || '').trim();
  if (!pixKey) {
    throw new Error('Configure sua Chave PIX na aba Catálogo & PIX antes de gerar cobranças.');
  }
  const receiver = cleanPixAscii((db.pix && db.pix.receiverName) || db.companyName || 'LOJA', 25) || 'LOJA';
  const city = (cleanPixAscii((db.pix && db.pix.receiverCity) || 'SAO PAULO', 15) || 'SAO PAULO').toUpperCase();
  const amount = Number(amountValue || 0);
  const merchantAccount = emvField('00', 'br.gov.bcb.pix') + emvField('01', pixKey);
  const additionalData = emvField('05', 'ZAPSAAS' + String(Date.now()).slice(-6));
  const parts = [
    emvField('00', '01'),
    emvField('26', merchantAccount),
    emvField('52', '0000'),
    emvField('53', '986'),
    amount > 0 ? emvField('54', amount.toFixed(2)) : '',
    emvField('58', 'BR'),
    emvField('59', receiver),
    emvField('60', city),
    emvField('62', additionalData),
  ].join('');
  const withCrcPrefix = parts + '6304';
  return withCrcPrefix + crc16Ccitt(withCrcPrefix);
}

// --- Pure-Node PNG Proposal + PIX Card Generator (Zero native/Chromium deps) ---
const PNG_CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function pngCrc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = PNG_CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(pngCrc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

const FONT_5X7 = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01110','10001','10000','10000','10000','10001','01110'],
  D: ['11100','10010','10001','10001','10001','10010','11100'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01110','10001','10000','10111','10001','10001','01110'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['01110','00100','00100','00100','00100','00100','01110'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10001','10011','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','10000','11110','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  ',': ['00000','00000','00000','00000','00110','00100','01000'],
  ':': ['00000','01100','01100','00000','01100','01100','00000'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '$': ['00100','01111','10100','01110','00101','11110','00100'],
  '@': ['01110','10001','10111','10101','10110','10000','01111'],
  '!': ['00100','00100','00100','00100','00100','00000','00100'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000'],
};

function buildPixProposalCardPng(opts) {
  const width = 640;
  const height = 400;
  const rgba = Buffer.alloc(width * height * 4);
  const fillRect = (x0, y0, w, h, r, g, b, a = 255) => {
    const x1 = Math.max(0, Math.floor(x0));
    const y1 = Math.max(0, Math.floor(y0));
    const x2 = Math.min(width, Math.floor(x0 + w));
    const y2 = Math.min(height, Math.floor(y0 + h));
    for (let y = y1; y < y2; y += 1) {
      for (let x = x1; x < x2; x += 1) {
        const idx = (y * width + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = a;
      }
    }
  };
  const drawText = (rawText, x0, y0, scale, r, g, b) => {
    const clean = String(rawText || '')
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toUpperCase();
    let cx = x0;
    for (const ch of clean) {
      const glyph = FONT_5X7[ch] || FONT_5X7[' '];
      for (let gy = 0; gy < 7; gy += 1) {
        const row = glyph[gy];
        for (let gx = 0; gx < 5; gx += 1) {
          if (row[gx] === '1') {
            fillRect(cx + gx * scale, y0 + gy * scale, scale, scale, r, g, b);
          }
        }
      }
      cx += 6 * scale;
      if (cx > width - 20) break;
    }
  };

  // Background + Card + Header
  fillRect(0, 0, width, height, 241, 245, 249);
  fillRect(18, 18, width - 36, height - 36, 255, 255, 255);
  fillRect(18, 18, width - 36, 74, 4, 120, 87);
  fillRect(18, 92, width - 36, 5, 249, 115, 22);
  fillRect(18, 18, width - 36, 2, 203, 213, 225);
  fillRect(18, height - 20, width - 36, 2, 203, 213, 225);

  const company = String(opts.companyName || COMPANY_NAME).slice(0, 26);
  const title = String(opts.title || 'PROPOSTA COMERCIAL PIX').slice(0, 28);
  const amountNum = Number(opts.amount || 0);
  const priceText = amountNum > 0 ? \`R$ \${amountNum.toFixed(2).replace('.', ',')}\` : 'VALOR EM ABERTO';
  const receiver = String((db.pix && db.pix.receiverName) || company).slice(0, 24);
  const pixKeyLabel = String((db.pix && db.pix.pixKey) || '').slice(0, 28);

  drawText(company, 38, 34, 2, 255, 255, 255);
  drawText('PROPOSTA COMERCIAL + PIX', 38, 60, 2, 209, 250, 229);

  drawText('ITEM / OFERTA:', 38, 118, 2, 100, 116, 139);
  drawText(title, 38, 142, 2, 15, 23, 42);

  fillRect(38, 178, 290, 68, 236, 253, 245);
  fillRect(38, 178, 290, 2, 16, 185, 129);
  fillRect(38, 244, 290, 2, 16, 185, 129);
  drawText('TOTAL A PAGAR:', 52, 188, 2, 4, 120, 87);
  drawText(priceText, 52, 212, 3, 6, 78, 59);

  drawText('RECEBEDOR:', 38, 268, 2, 100, 116, 139);
  drawText(receiver, 38, 288, 2, 15, 23, 42);
  if (pixKeyLabel) {
    drawText('PIX: ' + pixKeyLabel, 38, 314, 2, 71, 85, 105);
  }
  drawText('ESCANEIE O QR CODE AO LADO', 38, 350, 2, 4, 120, 87);

  // Render QR Code matrix directly on right side
  const qr = QRCode.create(opts.pixPayload, { errorCorrectionLevel: 'M' });
  const modCount = qr.modules.size;
  const qrBoxSize = 232;
  const cell = Math.max(2, Math.floor((qrBoxSize - 24) / modCount));
  const drawnSize = cell * modCount;
  const qrPanelX = 368;
  const qrPanelY = 114;
  fillRect(qrPanelX - 2, qrPanelY - 2, qrBoxSize + 4, qrBoxSize + 4, 203, 213, 225);
  fillRect(qrPanelX, qrPanelY, qrBoxSize, qrBoxSize, 255, 255, 255);
  const offsetX = qrPanelX + Math.floor((qrBoxSize - drawnSize) / 2);
  const offsetY = qrPanelY + Math.floor((qrBoxSize - drawnSize) / 2);
  for (let r = 0; r < modCount; r += 1) {
    for (let c = 0; c < modCount; c += 1) {
      if (qr.modules.get(r, c)) {
        fillRect(offsetX + c * cell, offsetY + r * cell, cell, cell, 15, 23, 42);
      }
    }
  }
  drawText('BANCO CENTRAL BACEN', 378, 356, 2, 100, 116, 139);

  // Encode valid RGBA PNG using zlib.deflateSync
  const scanlines = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4);
    scanlines[rowStart] = 0;
    rgba.copy(scanlines, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(scanlines, { level: 6 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Local Outgoing Webhooks (HMAC-SHA256) ---
async function dispatchLocalWebhook(event, data) {
  const wh = db.webhooks || {};
  const url = String(wh.outgoingUrl || '').trim();
  if (!url) return null;
  const payloadObj = {
    event,
    tenantId: TENANT_ID,
    installSerial: INSTALL_SERIAL,
    companyName: db.companyName || COMPANY_NAME,
    timestamp: new Date().toISOString(),
    data,
  };
  const bodyStr = JSON.stringify(payloadObj);
  const headers = { 'Content-Type': 'application/json' };
  const secret = String(wh.outgoingSecret || '').trim();
  if (secret) {
    headers['X-ZapSaaS-Signature'] = 'sha256=' + crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
  }
  let ok = false;
  let status = 0;
  let errorMsg = '';
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: bodyStr,
      signal: AbortSignal.timeout(8000),
    });
    ok = resp.ok;
    status = resp.status;
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err);
  }
  if (!db.webhooks) db.webhooks = { outgoingUrl: url, outgoingSecret: secret, pixWebhookSecret: '', confirmWhatsappOnPix: true, logs: [] };
  if (!Array.isArray(db.webhooks.logs)) db.webhooks.logs = [];
  db.webhooks.logs.unshift({
    id: 'wh-' + Date.now(),
    at: nowBrTime(),
    event,
    url,
    ok,
    status,
    error: errorMsg,
  });
  if (db.webhooks.logs.length > 30) db.webhooks.logs.length = 30;
  db.stats.webhooksSent = (db.stats.webhooksSent || 0) + 1;
  saveWorkspace(db);
  return { ok, status, error: errorMsg };
}

// --- Audio Transcription & Image Vision Helpers ---
async function transcribeIncomingAudio(buffer, mimeType) {
  const st = db.settings || {};
  const provider = st.aiProvider || 'local_rules';
  const apiKey = String(st.apiKey || '').trim();
  if (!apiKey) return '';
  const mime = String(mimeType || 'audio/ogg').split(';')[0].trim() || 'audio/ogg';
  try {
    if (provider === 'gemini') {
      const model = st.model || 'gemini-2.5-flash';
      const url = \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent?key=\${encodeURIComponent(apiKey)}\`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: 'Transcreva fielmente este áudio enviado pelo cliente no WhatsApp em português do Brasil. Retorne apenas a transcrição.' },
              { inlineData: { mimeType: mime, data: buffer.toString('base64') } },
            ],
          }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text.trim();
    } else if (provider === 'openai' || provider === 'groq') {
      const endpoint = provider === 'groq'
        ? 'https://api.groq.com/openai/v1/audio/transcriptions'
        : 'https://api.openai.com/v1/audio/transcriptions';
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), mime.includes('mp4') ? 'audio.m4a' : 'audio.ogg');
      form.append('model', provider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1');
      form.append('language', 'pt');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: \`Bearer \${apiKey}\` },
        body: form,
        signal: AbortSignal.timeout(25000),
      });
      const json = await res.json();
      if (json && json.text) return String(json.text).trim();
    }
  } catch (err) {
    state.lastError = 'Falha ao transcrever áudio: ' + (err instanceof Error ? err.message : String(err));
  }
  return '';
}

async function analyzeIncomingImage(buffer, mimeType, caption, contactName) {
  const st = db.settings || {};
  const provider = st.aiProvider || 'local_rules';
  const apiKey = String(st.apiKey || '').trim();
  if (!apiKey) return '';
  const mime = String(mimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg';
  const b64 = buffer.toString('base64');
  const instruction = \`Descreva objetivamente o conteúdo desta imagem enviada pelo cliente (\${contactName || 'WhatsApp'}). Se for um comprovante PIX/pagamento ou foto de produto/pedido, destaque valores, recebedor, data ou nome do item.\${caption ? ' Legenda: ' + caption : ''}\`;
  try {
    if (provider === 'gemini') {
      const model = st.model || 'gemini-2.5-flash';
      const url = \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent?key=\${encodeURIComponent(apiKey)}\`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: instruction },
              { inlineData: { mimeType: mime, data: b64 } },
            ],
          }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text.trim();
    } else if (provider === 'openai' || provider === 'openrouter' || provider === 'groq') {
      const endpoints = {
        openai: 'https://api.openai.com/v1/chat/completions',
        openrouter: 'https://openrouter.ai/api/v1/chat/completions',
        groq: 'https://api.groq.com/openai/v1/chat/completions',
      };
      const defaultVisionModels = {
        openai: 'gpt-4o-mini',
        openrouter: 'openai/gpt-4o-mini',
        groq: 'llama-3.2-11b-vision-preview',
      };
      const res = await fetch(endpoints[provider], {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${apiKey}\`,
        },
        body: JSON.stringify({
          model: st.model || defaultVisionModels[provider],
          max_tokens: 300,
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: instruction },
              { type: 'image_url', image_url: { url: \`data:\${mime};base64,\${b64}\` } },
            ],
          }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (text) return text.trim();
    }
  } catch (err) {
    state.lastError = 'Falha na visão da imagem: ' + (err instanceof Error ? err.message : String(err));
  }
  return '';
}

// --- Multi-Provider Local AI + Smart Offline Rule Engine ---
function buildSystemContextPrompt() {
  const st = db.settings || {};
  const m = db.mascot || {};
  const lines = [
    \`Empresa: \${db.companyName || COMPANY_NAME}\`,
    \`Assistente: \${st.assistantName || 'Consultor'} (\${st.role || 'Vendas'})\`,
    \`Instruções principais: \${st.systemPrompt || ''}\`,
    \`Objetivo de conversão: \${m.conversionGoal || 'fechamento'} | Postura: \${m.aggressionLevel || 'consultivo'}\`,
  ];
  if (m.closingOfferHook) lines.push(\`Gancho de fechamento: \${m.closingOfferHook}\`);
  if (m.checkoutOrPixInstruction) lines.push(\`Pagamento/PIX: \${m.checkoutOrPixInstruction}\`);
  if (db.pix && db.pix.pixKey) {
    lines.push(\`Chave PIX oficial da empresa: \${db.pix.pixKey} (Favorecido: \${db.pix.receiverName})\`);
  }
  const activeCmds = (m.commands || []).filter((c) => c.active !== false).slice(0, 10);
  if (activeCmds.length) {
    lines.push('Ordens prioritárias do dono:');
    for (const c of activeCmds) lines.push(\`- [\${c.priority || 'normal'}] \${c.commandText}\`);
  }
  const activeObjs = (m.objections || []).filter((o) => o.enabled !== false).slice(0, 10);
  if (activeObjs.length) {
    lines.push('Quebra de objeções:');
    for (const o of activeObjs) lines.push(\`- Se disser "\${o.triggerPhrase}": \${o.winningResponse} \${o.closingQuestion || ''}\`);
  }
  if ((db.catalogItems || []).length) {
    lines.push('Catálogo de produtos/serviços disponíveis:');
    for (const item of db.catalogItems.slice(0, 18)) {
      lines.push(\`- \${item.name}: R$ \${Number(item.priceBRL || 0).toFixed(2)} (Estoque: \${item.stock ?? 0}) — \${item.description || ''}\`);
    }
  }
  if ((m.knowledgeNotes || []).length) {
    lines.push('Base de conhecimento:');
    for (const kb of m.knowledgeNotes.slice(0, 8)) {
      lines.push(\`[\${kb.title}]: \${String(kb.content || kb.summary || '').slice(0, 500)}\`);
    }
  }
  lines.push('Responda em português do Brasil de forma humana, objetiva e focada em ajudar e converter no WhatsApp.');
  return lines.join('\\n');
}

function generateOfflineRuleReply(userMessage, contactName) {
  const msg = String(userMessage || '').toLowerCase();
  const greetingName = contactName && !/^\\d+$/.test(contactName) ? \`\${contactName}, \` : '';
  const m = db.mascot || {};

  // 1. Check objection playbooks
  for (const obj of (m.objections || []).filter((o) => o.enabled !== false)) {
    const keys = [obj.triggerPhrase, ...(Array.isArray(obj.triggerKeywords) ? obj.triggerKeywords : [])]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    if (keys.some((k) => msg.includes(k))) {
      return [obj.winningResponse, obj.closingQuestion].filter(Boolean).join('\\n\\n');
    }
  }

  // 2. Check PIX / Payment questions
  if (/pix|pagar|pagamento|chave|comprar|fechar|boleto|cartao/.test(msg)) {
    const pixInfo = db.pix && db.pix.pixKey
      ? \`Nossa chave PIX oficial é: *\${db.pix.pixKey}* (\${db.pix.receiverName || db.companyName}).\`
      : (m.checkoutOrPixInstruction || 'Aceitamos PIX com confirmação imediata!');
    const topItem = (db.catalogItems || [])[0];
    const extra = topItem
      ? \` Posso fechar o pedido do *\${topItem.name}* (R$ \${Number(topItem.priceBRL || 0).toFixed(2)}) para você agora?\`
      : \` \${m.closingOfferHook || 'Qual item você gostaria de garantir?'}\`;
    return \`Perfeito, \${greetingName}\${pixInfo}\${extra}\`.trim();
  }

  // 3. Check Catalog match or price inquiry
  const matchedItems = (db.catalogItems || []).filter((item) => {
    const words = String(item.name || '').toLowerCase().split(/\\s+/).filter((w) => w.length >= 3);
    return words.some((w) => msg.includes(w));
  });
  if (matchedItems.length > 0 || /preco|valor|quanto|catalogo|produto|servico|plano|tabela|cardapio/.test(msg)) {
    const list = (matchedItems.length ? matchedItems : (db.catalogItems || [])).slice(0, 4);
    if (list.length > 0) {
      const lines = list.map(
        (it) => \`• *\${it.name}* — R$ \${Number(it.priceBRL || 0).toFixed(2)}\${it.description ? \` (\${it.description})\` : ''}\`,
      );
      return [
        \`Oi \${greetingName}olha só as opções disponíveis na *\${db.companyName}*:\`,
        ...lines,
        m.closingOfferHook || 'Qual dessas opções faz mais sentido para você hoje?',
      ].join('\\n\\n');
    }
  }

  // 4. Check Knowledge Notes
  const words = msg.split(/[^a-zA-Z0-9\\u00c0-\\u024f]+/).filter((w) => w.length >= 4);
  for (const kb of m.knowledgeNotes || []) {
    const hay = \`\${kb.title} \${kb.content || kb.summary}\`.toLowerCase();
    if (words.some((w) => hay.includes(w))) {
      return \`\${String(kb.content || kb.summary).slice(0, 450)}\\n\\n\${m.closingOfferHook || 'Posso te ajudar a finalizar por aqui?'}\`;
    }
  }

  // 5. Fallback personalized welcome + mascot command hook
  const topCmd = (m.commands || []).find((c) => c.active !== false);
  const hook = m.closingOfferHook || (topCmd ? topCmd.commandText : 'Me diga o que você procura que te passo os detalhes e valores!');
  return \`\${db.settings.welcomeMessage || \`Olá! Aqui é da \${db.companyName}.\`}\\n\\n\${hook}\`;
}

async function generateAiReply(userMessage, contactName, history) {
  const st = db.settings || {};
  const provider = st.aiProvider || 'local_rules';
  const apiKey = String(st.apiKey || '').trim();
  const sysPrompt = buildSystemContextPrompt();
  const msgs = (Array.isArray(history) ? history : []).slice(-8).map((m) => ({
    role: m.role === 'client' ? 'user' : 'assistant',
    content: m.text,
  }));
  if (!msgs.length || msgs[msgs.length - 1].content !== userMessage) {
    msgs.push({ role: 'user', content: \`Cliente (\${contactName || 'WhatsApp'}): \${userMessage}\` });
  }

  if (provider === 'local_rules' || (provider !== 'ollama' && !apiKey)) {
    return {
      provider: provider === 'local_rules' ? 'Motor Inteligente Offline' : 'Motor Offline (sem API Key)',
      reply: generateOfflineRuleReply(userMessage, contactName),
    };
  }

  try {
    if (provider === 'gemini') {
      const model = st.model || 'gemini-2.5-flash';
      const url = \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent?key=\${encodeURIComponent(apiKey)}\`;
      const contents = msgs.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents,
          generationConfig: { temperature: 0.6, maxOutputTokens: 500 },
        }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { provider: \`Google Gemini (\${model})\`, reply: text.trim() };
    } else if (provider === 'openai' || provider === 'groq' || provider === 'openrouter') {
      const endpoints = {
        openai: 'https://api.openai.com/v1/chat/completions',
        groq: 'https://api.groq.com/openai/v1/chat/completions',
        openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      };
      const defaultModels = {
        openai: 'gpt-4o-mini',
        groq: 'llama-3.3-70b-versatile',
        openrouter: 'openai/gpt-4o-mini',
      };
      const model = st.model || defaultModels[provider];
      const res = await fetch(endpoints[provider], {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${apiKey}\`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: sysPrompt }, ...msgs],
          temperature: 0.6,
          max_tokens: 500,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (text) return { provider: \`\${getProviderLabel(provider)} (\${model})\`, reply: text.trim() };
    } else if (provider === 'ollama') {
      const base = (st.ollamaUrl || 'http://127.0.0.1:11434').replace(/\\/+$/, '');
      const model = st.model || 'llama3.1';
      const res = await fetch(\`\${base}/api/chat\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'system', content: sysPrompt }, ...msgs],
        }),
        signal: AbortSignal.timeout(25000),
      });
      const json = await res.json();
      const text = json?.message?.content;
      if (text) return { provider: \`Ollama Local (\${model})\`, reply: text.trim() };
    }
  } catch (err) {
    state.lastError = 'Fallback offline IA: ' + (err instanceof Error ? err.message : String(err));
  }

  return {
    provider: 'Motor Offline (Fallback)',
    reply: generateOfflineRuleReply(userMessage, contactName),
  };
}

const startedAt = Date.now();
let activePort = PREFERRED_PORT;
let stopping = false;
const pendingReplies = new Map();
const sessions = new Map();

const state = {
  status: 'iniciando',
  connected: false,
  phone: '',
  pushName: '',
  qrDataUrl: '',
  lastError: '',
  messagesReceived: db.stats.messagesReceived || 0,
  recentMessages: [],
  lastHeartbeatOk: false,
  lastHeartbeatAt: '',
};

function sanitizeSessionId(raw) {
  return String(raw || '').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'principal';
}

function getSessionAuthDir(sessionId) {
  if (sessionId === 'principal' && fs.existsSync(path.join(AUTH_DIR, 'creds.json'))) {
    return AUTH_DIR;
  }
  return path.join(AUTH_DIR, sessionId);
}

function ensureSessionEntry(id, label) {
  const safeId = sanitizeSessionId(id);
  if (!sessions.has(safeId)) {
    sessions.set(safeId, {
      id: safeId,
      label: label || (safeId === 'principal' ? 'Sessão Principal' : safeId),
      sock: null,
      reconnectTimer: null,
      status: 'iniciando',
      connected: false,
      phone: '',
      pushName: '',
      qrDataUrl: '',
      lastError: '',
      messagesReceived: 0,
    });
  } else if (label) {
    sessions.get(safeId).label = label;
  }
  return sessions.get(safeId);
}

function listPublicSessions() {
  return [...sessions.values()].map((s) => ({
    id: s.id,
    label: s.label,
    status: s.status,
    connected: s.connected,
    phone: s.phone,
    pushName: s.pushName,
    qrDataUrl: s.qrDataUrl,
    lastError: s.lastError,
    messagesReceived: s.messagesReceived,
  }));
}

function syncPrimarySessionToState() {
  const primary = sessions.get('principal') || [...sessions.values()][0];
  if (!primary) return;
  const anyConnected = [...sessions.values()].find((s) => s.connected);
  const view = primary.connected || !anyConnected ? primary : anyConnected;
  state.status = view.status;
  state.connected = view.connected;
  state.phone = view.phone;
  state.pushName = view.pushName;
  state.qrDataUrl = view.qrDataUrl;
  state.lastError = view.lastError;
}

function resolveActiveSocket(preferredSessionId) {
  if (preferredSessionId) {
    const reqSess = sessions.get(sanitizeSessionId(preferredSessionId));
    if (reqSess && reqSess.sock && reqSess.connected) return reqSess;
  }
  const primary = sessions.get('principal');
  if (primary && primary.sock && primary.connected) return primary;
  for (const s of sessions.values()) {
    if (s.sock && s.connected) return s;
  }
  return null;
}

async function sendHeartbeat() {
  if (STANDALONE_MODE || !CLOUD_API_URL || !LICENSE_KEY || isEphemeralHost(CLOUD_API_URL)) return;
  const connectedCount = [...sessions.values()].filter((s) => s.connected).length;
  try {
    const res = await fetch(\`\${CLOUD_API_URL}/api/telemetry/heartbeat\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantId: TENANT_ID,
        licenseKey: LICENSE_KEY,
        installSerial: INSTALL_SERIAL,
        activeSessions: connectedCount,
        agentVersion: '4.0.0-standalone',
      }),
      signal: AbortSignal.timeout(8000),
    });
    state.lastHeartbeatOk = res.ok;
    state.lastHeartbeatAt = new Date().toISOString();
  } catch {
    state.lastHeartbeatOk = false;
  }
}

function scheduleAutoReply(jid, cleanPhone, nameHint, sessionId) {
  if (!db.settings.autoReplyEnabled) return;
  const lead = db.leads.find((l) => l.phone === cleanPhone);
  if (lead && lead.aiPaused) return;

  if (pendingReplies.has(cleanPhone)) {
    clearTimeout(pendingReplies.get(cleanPhone));
  }
  const delayMs = Math.max(0, Math.min(30, Number(db.settings.responseDelaySec || 3))) * 1000;
  const timer = setTimeout(async () => {
    pendingReplies.delete(cleanPhone);
    const activeSess = resolveActiveSocket(sessionId);
    if (!activeSess || !activeSess.sock || !activeSess.connected) return;
    const conv = db.conversations[cleanPhone] || [];
    const lastClient = [...conv].reverse().find((m) => m.role === 'client');
    if (!lastClient) return;
    try {
      try { await activeSess.sock.sendPresenceUpdate('composing', jid); } catch {}
      const { reply } = await generateAiReply(lastClient.text, nameHint, conv);
      if (!reply) return;
      await activeSess.sock.sendMessage(jid, { text: reply });
      appendConversationMessage(cleanPhone, 'ai', reply, nameHint, activeSess.id);
      db.stats.aiRepliesCount = (db.stats.aiRepliesCount || 0) + 1;
      saveWorkspace(db);
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : 'Falha ao responder cliente.';
    }
  }, delayMs);
  pendingReplies.set(cleanPhone, timer);
}

async function runFollowUpCycle() {
  const activeSess = resolveActiveSocket();
  if (!activeSess || !db.followUp || !db.followUp.enabled) return;
  const delayMs = Math.max(5, Number(db.followUp.delayMinutes || 120)) * 60000;
  const maxAttempts = Math.max(1, Number(db.followUp.maxAttempts || 2));
  const now = Date.now();
  for (const lead of db.leads) {
    if (lead.aiPaused || lead.stage === 'fechado') continue;
    if ((lead.followUpCount || 0) >= maxAttempts) continue;
    if (!lead.lastClientAt) continue;
    const lastAtMs = Date.parse(lead.lastAt || lead.lastClientAt);
    if (!Number.isFinite(lastAtMs) || now - lastAtMs < delayMs) continue;
    const msgText = String(db.followUp.message || '').replace(/\\{nome\\}/gi, lead.name || 'cliente');
    if (!msgText) continue;
    try {
      const targetSess = resolveActiveSocket(lead.sessionId) || activeSess;
      await targetSess.sock.sendMessage(\`\${lead.phone}@s.whatsapp.net\`, { text: msgText });
      lead.followUpCount = (lead.followUpCount || 0) + 1;
      appendConversationMessage(lead.phone, 'ai', msgText, lead.name, targetSess.id);
      saveWorkspace(db);
    } catch {
      // retry next cycle
    }
  }
}

async function startWhatsAppSession(sessionId = 'principal', label) {
  if (stopping) return;
  const sess = ensureSessionEntry(sessionId, label);
  if (sess.reconnectTimer) {
    clearTimeout(sess.reconnectTimer);
    sess.reconnectTimer = null;
  }
  if (sess.sock) {
    try {
      sess.sock.ev.removeAllListeners();
      sess.sock.end(undefined);
    } catch {
      // ignore
    }
    sess.sock = null;
  }

  sess.status = 'conectando';
  sess.connected = false;
  sess.lastError = '';
  syncPrimarySessionToState();

  try {
    const authDir = getSessionAuthDir(sess.id);
    fs.mkdirSync(authDir, { recursive: true });
    const { state: authState, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      auth: authState,
      ...(version ? { version } : {}),
      logger: pino({ level: 'silent' }),
      browser: Browsers.windows(\`ZapSaaSPro (\${sess.label})\`),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    sess.sock = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          sess.qrDataUrl = await QRCode.toDataURL(qr, { width: 290, margin: 2 });
          sess.status = 'aguardando_qr';
          sess.connected = false;
        } catch (err) {
          sess.lastError = err instanceof Error ? err.message : 'Falha ao gerar QR Code.';
        }
        syncPrimarySessionToState();
      }

      if (connection === 'open') {
        sess.connected = true;
        sess.status = 'conectado';
        sess.qrDataUrl = '';
        sess.lastError = '';
        const rawId = sock?.user?.id || '';
        sess.phone = rawId.split(':')[0].split('@')[0] || '';
        sess.pushName = sock?.user?.name || COMPANY_NAME;
        syncPrimarySessionToState();
        void sendHeartbeat();
      }

      if (connection === 'close') {
        sess.connected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        if (loggedOut) {
          sess.status = 'desconectado';
          sess.qrDataUrl = '';
          sess.phone = '';
          sess.lastError = 'Sessão desconectada no celular. Clique em Novo QR para reconectar.';
          try {
            fs.rmSync(authDir, { recursive: true, force: true });
          } catch {
            // ignore
          }
        } else if (!stopping && sessions.has(sess.id)) {
          sess.status = 'reconectando';
          sess.reconnectTimer = setTimeout(() => void startWhatsAppSession(sess.id, sess.label), 3500);
        }
        syncPrimarySessionToState();
        void sendHeartbeat();
      }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const msg of messages || []) {
        const jid = msg.key?.remoteJid || '';
        if (!msg.key?.fromMe && msg.message && jid && !jid.endsWith('@g.us') && jid !== 'status@broadcast') {
          state.messagesReceived += 1;
          sess.messagesReceived += 1;
          db.stats.messagesReceived = state.messagesReceived;
          const cleanPhone = normalizePhone(jid.split('@')[0]);
          const nameHint = msg.pushName || cleanPhone || 'Contato';

          let cleanText = '';
          if (msg.message.audioMessage) {
            db.stats.audiosProcessed = (db.stats.audiosProcessed || 0) + 1;
            let transcript = '';
            try {
              const audioBuf = await downloadMediaMessage(msg, 'buffer', {});
              if (Buffer.isBuffer(audioBuf) && audioBuf.length > 0) {
                transcript = await transcribeIncomingAudio(audioBuf, msg.message.audioMessage.mimetype);
              }
            } catch {}
            cleanText = transcript
              ? \`[Áudio transcrito]: \${transcript}\`
              : '[Áudio recebido — configure chave Gemini/OpenAI/Groq para transcrição automática]';
          } else if (msg.message.imageMessage) {
            db.stats.imagesProcessed = (db.stats.imagesProcessed || 0) + 1;
            const caption = msg.message.imageMessage.caption || '';
            let analysis = '';
            try {
              const imgBuf = await downloadMediaMessage(msg, 'buffer', {});
              if (Buffer.isBuffer(imgBuf) && imgBuf.length > 0) {
                analysis = await analyzeIncomingImage(imgBuf, msg.message.imageMessage.mimetype, caption, nameHint);
              }
            } catch {}
            cleanText = analysis
              ? \`[Imagem analisada]: \${analysis}\${caption ? ' (Legenda: ' + caption + ')' : ''}\`
              : (caption ? \`[Imagem enviada]: \${caption}\` : '[Imagem / Comprovante recebido]');
          } else {
            cleanText =
              msg.message.conversation ||
              msg.message.extendedTextMessage?.text ||
              msg.message.videoMessage?.caption ||
              msg.message.documentMessage?.caption ||
              '[Mídia recebida]';
          }

          cleanText = String(cleanText).slice(0, 1400);
          state.recentMessages.unshift({
            sender: cleanPhone,
            name: nameHint,
            sessionId: sess.id,
            text: cleanText.slice(0, 180),
            at: nowBrTime(),
          });
          if (state.recentMessages.length > 30) state.recentMessages.length = 30;
          const { lead, isNew } = appendConversationMessage(cleanPhone, 'client', cleanText, nameHint, sess.id);
          if (isNew && lead) {
            void dispatchLocalWebhook('lead.created', { phone: lead.phone, name: lead.name, stage: lead.stage, sessionId: sess.id });
          }
          void dispatchLocalWebhook('message.received', { phone: cleanPhone, name: nameHint, text: cleanText, sessionId: sess.id });
          scheduleAutoReply(jid, cleanPhone, nameHint, sess.id);
        }
      }
    });
  } catch (err) {
    sess.status = 'erro';
    sess.lastError = err instanceof Error ? err.message : 'Erro ao iniciar motor WhatsApp.';
    syncPrimarySessionToState();
    if (!stopping && sessions.has(sess.id)) {
      sess.reconnectTimer = setTimeout(() => void startWhatsAppSession(sess.id, sess.label), 6000);
    }
  }
}

async function startAllWhatsAppSessions() {
  const configured = Array.isArray(db.whatsappSessions) && db.whatsappSessions.length > 0
    ? db.whatsappSessions
    : [{ id: 'principal', label: 'Sessão Principal' }];
  for (const s of configured) {
    void startWhatsAppSession(s.id, s.label);
  }
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

${panelRendererJs}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 6 * 1024 * 1024) {
        reject(new Error('Payload muito grande.'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function jsonResponse(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  res.setHeader('Cache-Control', 'no-store');

  try {
    if (url === '/api/status' && req.method === 'GET') {
      const hasExternalKey = Boolean(String(db.settings.apiKey || '').trim());
      const aiReady = db.settings.aiProvider === 'ollama' || (db.settings.aiProvider !== 'local_rules' && hasExternalKey);
      return jsonResponse(res, 200, {
        ...state,
        sessions: listPublicSessions(),
        companyName: db.companyName || COMPANY_NAME,
        installSerial: INSTALL_SERIAL,
        licenseKey: LICENSE_KEY,
        standaloneMode: STANDALONE_MODE,
        aiReady,
        aiProviderLabel: getProviderLabel(db.settings.aiProvider),
        port: activePort,
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
        agentVersion: '4.0.0-standalone',
      });
    }

    if (url === '/api/local/sessions' && req.method === 'GET') {
      return jsonResponse(res, 200, { sessions: listPublicSessions() });
    }

    if (url === '/api/local/sessions' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const rawLabel = String(body.label || body.id || '').trim() || \`Sessão \${sessions.size + 1}\`;
      const id = sanitizeSessionId(body.id || rawLabel);
      if (!Array.isArray(db.whatsappSessions)) db.whatsappSessions = [];
      if (!db.whatsappSessions.some((s) => s.id === id)) {
        db.whatsappSessions.push({ id, label: rawLabel.slice(0, 60) });
        saveWorkspace(db);
      }
      await startWhatsAppSession(id, rawLabel.slice(0, 60));
      return jsonResponse(res, 200, { session: listPublicSessions().find((s) => s.id === id), sessions: listPublicSessions() });
    }

    if (url === '/api/local/sessions' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      const id = sanitizeSessionId(body.id);
      if (id === 'principal') return jsonResponse(res, 400, { error: 'A sessão principal não pode ser removida.' });
      const sess = sessions.get(id);
      if (sess) {
        if (sess.reconnectTimer) clearTimeout(sess.reconnectTimer);
        try { if (sess.sock) await sess.sock.logout(); } catch {}
        try { if (sess.sock) sess.sock.end(undefined); } catch {}
        sessions.delete(id);
      }
      try { fs.rmSync(path.join(AUTH_DIR, id), { recursive: true, force: true }); } catch {}
      db.whatsappSessions = (db.whatsappSessions || []).filter((s) => s.id !== id);
      saveWorkspace(db);
      syncPrimarySessionToState();
      return jsonResponse(res, 200, { sessions: listPublicSessions() });
    }

    if (url === '/api/pairing-code' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const digits = normalizePhone(body.phone);
      const sessId = sanitizeSessionId(body.sessionId || 'principal');
      const sess = sessions.get(sessId) || sessions.get('principal');
      if (digits.length < 10) return jsonResponse(res, 400, { error: 'Informe um número completo com DDI+DDD.' });
      if (!sess || !sess.sock) return jsonResponse(res, 400, { error: 'Motor WhatsApp ainda inicializando.' });
      if (sess.connected) return jsonResponse(res, 400, { error: 'Esta sessão WhatsApp já está conectada.' });
      const code = await sess.sock.requestPairingCode(digits);
      return jsonResponse(res, 200, { code, sessionId: sess.id });
    }

    if (url === '/api/reconnect' && req.method === 'POST') {
      let sessId = 'principal';
      try {
        const body = await readJsonBody(req);
        if (body && body.sessionId) sessId = sanitizeSessionId(body.sessionId);
      } catch {}
      const sess = sessions.get(sessId);
      void startWhatsAppSession(sessId, sess ? sess.label : undefined);
      return jsonResponse(res, 200, { ok: true, sessionId: sessId });
    }

    if (url === '/api/logout' && req.method === 'POST') {
      let sessId = 'principal';
      try {
        const body = await readJsonBody(req);
        if (body && body.sessionId) sessId = sanitizeSessionId(body.sessionId);
      } catch {}
      const sess = sessions.get(sessId);
      try { if (sess && sess.sock) await sess.sock.logout(); } catch {}
      try { fs.rmSync(getSessionAuthDir(sessId), { recursive: true, force: true }); } catch {}
      if (sess) {
        sess.connected = false;
        sess.phone = '';
        sess.qrDataUrl = '';
      }
      syncPrimarySessionToState();
      void startWhatsAppSession(sessId, sess ? sess.label : undefined);
      return jsonResponse(res, 200, { ok: true, sessionId: sessId });
    }

    if (url === '/api/shutdown' && req.method === 'POST') {
      stopping = true;
      jsonResponse(res, 200, { ok: true });
      setTimeout(() => process.exit(0), 250);
      return;
    }

    // --- Local Standalone Workspace APIs ---
    if (url === '/api/local/state' && req.method === 'GET') {
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/settings' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (typeof body.assistantName === 'string') db.settings.assistantName = body.assistantName.slice(0, 80);
      if (typeof body.role === 'string') db.settings.role = body.role.slice(0, 120);
      if (typeof body.systemPrompt === 'string') db.settings.systemPrompt = body.systemPrompt.slice(0, 6000);
      if (typeof body.welcomeMessage === 'string') db.settings.welcomeMessage = body.welcomeMessage.slice(0, 1500);
      if (typeof body.aiProvider === 'string') db.settings.aiProvider = body.aiProvider;
      if (typeof body.model === 'string') db.settings.model = body.model.slice(0, 100);
      if (typeof body.apiKey === 'string' && body.apiKey.trim()) db.settings.apiKey = body.apiKey.trim();
      if (typeof body.ollamaUrl === 'string') db.settings.ollamaUrl = body.ollamaUrl.slice(0, 200);
      if (body.responseDelaySec !== undefined) db.settings.responseDelaySec = Math.max(0, Math.min(60, Number(body.responseDelaySec) || 0));
      if (typeof body.autoReplyEnabled === 'boolean') db.settings.autoReplyEnabled = body.autoReplyEnabled;
      if (body.pix && typeof body.pix === 'object') {
        if (typeof body.pix.pixKey === 'string') db.pix.pixKey = body.pix.pixKey.trim().slice(0, 120);
        if (typeof body.pix.receiverName === 'string') db.pix.receiverName = body.pix.receiverName.trim().slice(0, 25);
        if (typeof body.pix.receiverCity === 'string') db.pix.receiverCity = body.pix.receiverCity.trim().slice(0, 15);
      }
      if (body.followUp && typeof body.followUp === 'object') {
        if (typeof body.followUp.enabled === 'boolean') db.followUp.enabled = body.followUp.enabled;
        if (body.followUp.delayMinutes !== undefined) db.followUp.delayMinutes = Math.max(5, Number(body.followUp.delayMinutes) || 120);
        if (body.followUp.maxAttempts !== undefined) db.followUp.maxAttempts = Math.max(1, Math.min(5, Number(body.followUp.maxAttempts) || 2));
        if (typeof body.followUp.message === 'string') db.followUp.message = body.followUp.message.slice(0, 1500);
      }
      if (body.webhooks && typeof body.webhooks === 'object') {
        if (!db.webhooks) db.webhooks = { outgoingUrl: '', outgoingSecret: '', pixWebhookSecret: '', confirmWhatsappOnPix: true, logs: [] };
        if (typeof body.webhooks.outgoingUrl === 'string') db.webhooks.outgoingUrl = body.webhooks.outgoingUrl.trim().slice(0, 400);
        if (typeof body.webhooks.outgoingSecret === 'string' && body.webhooks.outgoingSecret.trim()) db.webhooks.outgoingSecret = body.webhooks.outgoingSecret.trim().slice(0, 120);
        if (typeof body.webhooks.pixWebhookSecret === 'string' && body.webhooks.pixWebhookSecret.trim()) db.webhooks.pixWebhookSecret = body.webhooks.pixWebhookSecret.trim().slice(0, 120);
        if (typeof body.webhooks.confirmWhatsappOnPix === 'boolean') db.webhooks.confirmWhatsappOnPix = body.webhooks.confirmWhatsappOnPix;
      }
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/command' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const commandText = String(body.commandText || '').trim();
      if (!commandText) return jsonResponse(res, 400, { error: 'Texto da ordem vazio.' });
      db.mascot.commands.unshift({
        id: 'cmd-' + Date.now(),
        commandText: commandText.slice(0, 500),
        priority: String(body.priority || 'alta'),
        category: 'vendas',
        active: true,
      });
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/command' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      db.mascot.commands = (db.mascot.commands || []).filter((c) => c.id !== body.id);
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/objection' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const triggerPhrase = String(body.triggerPhrase || '').trim();
      const winningResponse = String(body.winningResponse || '').trim();
      if (!triggerPhrase || !winningResponse) return jsonResponse(res, 400, { error: 'Preencha gatilho e resposta.' });
      db.mascot.objections.unshift({
        id: 'obj-' + Date.now(),
        triggerPhrase,
        triggerKeywords: triggerPhrase.toLowerCase().split(/[,;\\s]+/).filter((w) => w.length >= 2),
        winningResponse,
        closingQuestion: '',
        enabled: true,
      });
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/objection' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      db.mascot.objections = (db.mascot.objections || []).filter((o) => o.id !== body.id);
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/knowledge' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const content = String(body.content || '').trim();
      if (!title || !content) return jsonResponse(res, 400, { error: 'Informe título e conteúdo.' });
      db.mascot.knowledgeNotes.unshift({
        id: 'kb-' + Date.now(),
        title: title.slice(0, 140),
        summary: content.slice(0, 240),
        content: content.slice(0, 8000),
      });
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/mascot/knowledge' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      db.mascot.knowledgeNotes = (db.mascot.knowledgeNotes || []).filter((k) => k.id !== body.id);
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/catalog' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return jsonResponse(res, 400, { error: 'Nome do produto é obrigatório.' });
      db.catalogItems.unshift({
        id: 'cat-' + Date.now(),
        name: name.slice(0, 120),
        sku: String(body.sku || '').slice(0, 40),
        category: 'geral',
        priceBRL: Number(body.priceBRL || 0),
        stock: Number(body.stock || 0),
        unit: 'un',
        description: String(body.description || '').slice(0, 500),
      });
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/catalog' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      db.catalogItems = (db.catalogItems || []).filter((c) => c.id !== body.id);
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/leads' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      if (phone.length < 8) return jsonResponse(res, 400, { error: 'Telefone inválido.' });
      const { lead } = appendConversationMessage(phone, 'human', 'Lead adicionado manualmente no CRM local.', String(body.name || '').trim() || phone);
      if (lead) {
        lead.valueBRL = Number(body.valueBRL || 0);
        if (body.stage) lead.stage = String(body.stage);
        saveWorkspace(db);
        void dispatchLocalWebhook('lead.created', { phone: lead.phone, name: lead.name, stage: lead.stage, valueBRL: lead.valueBRL });
      }
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/leads' && req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      const lead = db.leads.find((l) => l.phone === phone);
      if (!lead) return jsonResponse(res, 404, { error: 'Lead não encontrado.' });
      const prevStage = lead.stage;
      if (typeof body.stage === 'string') lead.stage = body.stage;
      if (typeof body.aiPaused === 'boolean') lead.aiPaused = body.aiPaused;
      if (typeof body.name === 'string' && body.name.trim()) lead.name = body.name.trim().slice(0, 100);
      if (body.valueBRL !== undefined) lead.valueBRL = Number(body.valueBRL || 0);
      saveWorkspace(db);
      if (prevStage !== lead.stage) {
        void dispatchLocalWebhook('lead.stage_changed', { phone: lead.phone, name: lead.name, previousStage: prevStage, stage: lead.stage, valueBRL: lead.valueBRL });
      }
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/messages/send' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      const text = String(body.text || '').trim();
      if (!phone || !text) return jsonResponse(res, 400, { error: 'Telefone e texto são obrigatórios.' });
      const targetSess = resolveActiveSocket(body.sessionId);
      if (targetSess) {
        await targetSess.sock.sendMessage(\`\${phone}@s.whatsapp.net\`, { text });
      }
      appendConversationMessage(phone, 'human', text, undefined, targetSess ? targetSess.id : undefined);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    if (url === '/api/local/audio/send' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      if (!phone) return jsonResponse(res, 400, { error: 'Selecione um contato antes de enviar áudio.' });
      const targetSess = resolveActiveSocket(body.sessionId);
      if (!targetSess) return jsonResponse(res, 400, { error: 'Conecte o WhatsApp primeiro para enviar nota de voz (PTT).' });

      let audioBuffer = null;
      let mimetype = String(body.mimetype || 'audio/ogg; codecs=opus');
      let labelText = '[Áudio PTT enviado]';
      if (typeof body.audioBase64 === 'string' && body.audioBase64.trim()) {
        const b64 = body.audioBase64.includes(',') ? body.audioBase64.split(',')[1] : body.audioBase64;
        audioBuffer = Buffer.from(b64, 'base64');
      } else if (typeof body.text === 'string' && body.text.trim()) {
        const st = db.settings || {};
        const key = String(st.apiKey || '').trim();
        if (st.aiProvider !== 'openai' || !key) {
          return jsonResponse(res, 400, { error: 'TTS automático requer provedor OpenAI configurado ou envio de arquivo de áudio OGG.' });
        }
        const ttsRes = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${key}\` },
          body: JSON.stringify({
            model: 'tts-1',
            voice: 'nova',
            input: body.text.trim().slice(0, 1200),
            response_format: 'opus',
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!ttsRes.ok) {
          return jsonResponse(res, 400, { error: 'Falha ao sintetizar voz na OpenAI (' + ttsRes.status + ').' });
        }
        audioBuffer = Buffer.from(await ttsRes.arrayBuffer());
        mimetype = 'audio/ogg; codecs=opus';
        labelText = \`[Áudio PTT enviado]: \${body.text.trim().slice(0, 200)}\`;
      } else {
        return jsonResponse(res, 400, { error: 'Informe um texto para voz ou um arquivo de áudio.' });
      }
      await targetSess.sock.sendMessage(\`\${phone}@s.whatsapp.net\`, { audio: audioBuffer, ptt: true, mimetype });
      appendConversationMessage(phone, 'human', labelText, undefined, targetSess.id);
      return jsonResponse(res, 200, { ok: true, state: getPublicWorkspaceState() });
    }

    if (url === '/api/local/ai/test' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const message = String(body.message || '').trim();
      if (!message) return jsonResponse(res, 400, { error: 'Digite uma mensagem para testar.' });
      const result = await generateAiReply(message, 'Cliente Simulação', []);
      return jsonResponse(res, 200, result);
    }

    if (url === '/api/local/pix/generate' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const payload = generateEmvPixPayload(body.amount);
      const qrDataUrl = await QRCode.toDataURL(payload, { width: 280, margin: 1 });
      db.stats.pixGenerated = (db.stats.pixGenerated || 0) + 1;
      saveWorkspace(db);
      void dispatchLocalWebhook('pix.generated', { amount: Number(body.amount || 0), phone: normalizePhone(body.phone), payload });
      if (body.sendToWhatsapp && body.phone) {
        const phone = normalizePhone(body.phone);
        const amountLabel = Number(body.amount || 0) > 0 ? \` no valor de *R$ \${Number(body.amount).toFixed(2)}*\` : '';
        const waMsg = \`Segue seu *PIX Copia e Cola*\${amountLabel}:\\n\\n\${payload}\`;
        const targetSess = resolveActiveSocket(body.sessionId);
        if (targetSess) {
          await targetSess.sock.sendMessage(\`\${phone}@s.whatsapp.net\`, { text: waMsg });
        }
        appendConversationMessage(phone, 'human', waMsg, undefined, targetSess ? targetSess.id : undefined);
      }
      return jsonResponse(res, 200, { payload, qrDataUrl, state: getPublicWorkspaceState() });
    }

    if (url === '/api/local/pix/card' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const amountNum = Number(body.amount || 0);
      const title = String(body.title || (db.catalogItems[0] && db.catalogItems[0].name) || 'Proposta Comercial').trim();
      const payload = generateEmvPixPayload(amountNum);
      const pngBuffer = buildPixProposalCardPng({
        companyName: db.companyName || COMPANY_NAME,
        title,
        amount: amountNum,
        pixPayload: payload,
      });
      const pngBase64 = pngBuffer.toString('base64');
      const dataUrl = 'data:image/png;base64,' + pngBase64;
      db.stats.pixGenerated = (db.stats.pixGenerated || 0) + 1;
      saveWorkspace(db);
      void dispatchLocalWebhook('pix.generated', { amount: amountNum, title, phone: normalizePhone(body.phone), cardPng: true });
      if (body.sendToWhatsapp && body.phone) {
        const phone = normalizePhone(body.phone);
        const caption = \`*\${title}*\${amountNum > 0 ? \` — R$ \${amountNum.toFixed(2)}\` : ''}\\n\\nPIX Copia e Cola:\\n\${payload}\`;
        const targetSess = resolveActiveSocket(body.sessionId);
        if (targetSess) {
          await targetSess.sock.sendMessage(\`\${phone}@s.whatsapp.net\`, { image: pngBuffer, caption });
        }
        appendConversationMessage(phone, 'human', \`[Card PNG Proposta + PIX enviado] \${title} (R$ \${amountNum.toFixed(2)})\`, undefined, targetSess ? targetSess.id : undefined);
      }
      return jsonResponse(res, 200, { payload, pngBase64, dataUrl, state: getPublicWorkspaceState() });
    }

    if (url === '/api/local/pix/webhook' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const configuredSecret = String((db.webhooks && db.webhooks.pixWebhookSecret) || '').trim();
      const providedSecret = String(body.secret || req.headers['x-webhook-secret'] || '').trim();
      if (configuredSecret && configuredSecret !== providedSecret) {
        return jsonResponse(res, 401, { error: 'Segredo de webhook PIX inválido.' });
      }
      const phone = normalizePhone(body.phone || body.payerPhone || '');
      const amount = Number(body.amount || body.valor || 0);
      let lead = phone ? db.leads.find((l) => l.phone === phone) : null;
      if (!lead && amount > 0) {
        lead = db.leads.find((l) => l.stage !== 'fechado' && Math.abs(Number(l.valueBRL || 0) - amount) < 0.02);
      }
      if (!lead && phone.length >= 8) {
        lead = appendConversationMessage(phone, 'client', 'Pagamento PIX confirmado via webhook.', String(body.payerName || '').trim() || phone).lead;
      }
      if (!lead) return jsonResponse(res, 404, { error: 'Informe o telefone do cliente pagador ou um lead correspondente.' });

      lead.stage = 'fechado';
      if (amount > 0) lead.valueBRL = amount;
      db.stats.pixConfirmed = (db.stats.pixConfirmed || 0) + 1;
      const confirmText = String(body.message || \`Pagamento PIX confirmado\${amount > 0 ? \` no valor de *R$ \${amount.toFixed(2)}*\` : ''}! Muito obrigado pela compra na *\${db.companyName || COMPANY_NAME}*.\`);
      if (!db.webhooks || db.webhooks.confirmWhatsappOnPix !== false) {
        const targetSess = resolveActiveSocket(body.sessionId || lead.sessionId);
        if (targetSess) {
          try { await targetSess.sock.sendMessage(\`\${lead.phone}@s.whatsapp.net\`, { text: confirmText }); } catch {}
        }
      }
      appendConversationMessage(lead.phone, 'human', \`[PIX Confirmado -> Venda Fechada] \${confirmText}\`, lead.name, lead.sessionId);
      await dispatchLocalWebhook('pix.confirmed', {
        phone: lead.phone,
        name: lead.name,
        amount: lead.valueBRL,
        txid: String(body.txid || ''),
        stage: lead.stage,
      });
      return jsonResponse(res, 200, { ok: true, confirmedLead: lead, state: getPublicWorkspaceState() });
    }

    if (url === '/api/local/webhooks/test' && req.method === 'POST') {
      const result = await dispatchLocalWebhook('webhook.test', { message: 'Evento de teste disparado pelo painel desktop ZapSaaSPro' });
      if (!result) {
        return jsonResponse(res, 400, { error: 'Configure a URL de Webhook de saída antes de testar.' });
      }
      return jsonResponse(res, 200, { result, state: getPublicWorkspaceState() });
    }

    if (url === '/api/local/update/check' && req.method === 'GET') {
      const localVersion = '4.0.0';
      if (!STANDALONE_MODE && CLOUD_API_URL && !isEphemeralHost(CLOUD_API_URL)) {
        try {
          const r = await fetch(\`\${CLOUD_API_URL}/api/agent/version\`, { signal: AbortSignal.timeout(4000) });
          if (r.ok) {
            const remote = await r.json();
            return jsonResponse(res, 200, { currentVersion: localVersion, latestVersion: remote.version || localVersion, updateAvailable: Boolean(remote.version && remote.version !== localVersion), source: 'cloud' });
          }
        } catch {}
      }
      return jsonResponse(res, 200, { currentVersion: localVersion, latestVersion: localVersion, updateAvailable: false, source: 'standalone' });
    }

    if (url === '/api/local/campaigns/send' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const stage = String(body.stage || 'all');
      const template = String(body.message || '').trim();
      if (!template) return jsonResponse(res, 400, { error: 'Escreva a mensagem do disparo.' });
      const activeSess = resolveActiveSocket(body.sessionId);
      if (!activeSess) {
        return jsonResponse(res, 400, { error: 'Conecte seu WhatsApp primeiro para enviar disparos.' });
      }
      const targets = db.leads.filter((l) => stage === 'all' || l.stage === stage);
      let sent = 0;
      for (const lead of targets) {
        const text = template.replace(/\\{nome\\}/gi, lead.name || 'cliente');
        try {
          await activeSess.sock.sendMessage(\`\${lead.phone}@s.whatsapp.net\`, { text });
          appendConversationMessage(lead.phone, 'human', text, lead.name, activeSess.id);
          sent += 1;
          await new Promise((r) => setTimeout(r, 650));
        } catch {
          // skip failed recipient
        }
      }
      db.stats.campaignsSent = (db.stats.campaignsSent || 0) + sent;
      saveWorkspace(db);
      return jsonResponse(res, 200, { sent });
    }

    if (url === '/api/local/backup' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="backup-zapsaaspro-local.json"');
      res.end(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), workspace: db }, null, 2));
      return;
    }

    if (url === '/api/local/restore' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const incoming = body && body.workspace && typeof body.workspace === 'object' ? body.workspace : body;
      if (!incoming || typeof incoming !== 'object') return jsonResponse(res, 400, { error: 'Arquivo de backup inválido.' });
      const base = createDefaultWorkspace();
      db = {
        ...base,
        ...incoming,
        settings: { ...base.settings, ...(incoming.settings || {}) },
        mascot: { ...base.mascot, ...(incoming.mascot || {}) },
        pix: { ...base.pix, ...(incoming.pix || {}) },
        followUp: { ...base.followUp, ...(incoming.followUp || {}) },
        webhooks: { ...base.webhooks, ...(incoming.webhooks || {}) },
        whatsappSessions: Array.isArray(incoming.whatsappSessions) && incoming.whatsappSessions.length ? incoming.whatsappSessions : base.whatsappSessions,
        leads: Array.isArray(incoming.leads) ? incoming.leads : base.leads,
        catalogItems: Array.isArray(incoming.catalogItems) ? incoming.catalogItems : base.catalogItems,
        conversations: incoming.conversations && typeof incoming.conversations === 'object' ? incoming.conversations : {},
      };
      saveWorkspace(db);
      return jsonResponse(res, 200, getPublicWorkspaceState());
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(renderLocalUiHtml(url === '/painel' ? 'painel' : 'qr'));
  } catch (err) {
    return jsonResponse(res, 500, { error: err instanceof Error ? err.message : 'Erro interno no agente local.' });
  }
});

function listenWithFallback(portToTry, attemptsLeft) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && attemptsLeft > 0) {
      listenWithFallback(portToTry + 1, attemptsLeft - 1);
      return;
    }
    process.exit(1);
  });
  server.listen(portToTry, '127.0.0.1', () => {
    activePort = portToTry;
    try {
      fs.writeFileSync(PORT_FILE, String(activePort), 'utf-8');
    } catch {
      // ignore
    }
    void sendHeartbeat();
    setInterval(() => void sendHeartbeat(), 60000);
    setInterval(() => void runFollowUpCycle(), 60000);
    void startAllWhatsAppSessions();
  });
}

listenWithFallback(PREFERRED_PORT, 15);
`;
}

function buildWindowsTrayPs1(params: {
  slug: string;
  companyName: string;
  portalUrl: string;
  standaloneMode: boolean;
  appPort: number;
}): string {
  const safeCompany = escapePowerShellDoubleQuotesSafe(params.companyName, 120);
  const safePortalUrl = escapePowerShellDoubleQuotesSafe(params.portalUrl, 300);
  const safeSlugStr = safeSlug(params.slug);
  const runRegName = `ZapSaaSPro-${safeSlugStr}`;

  return [
    `#Requires -Version 5.1`,
    `$ErrorActionPreference = "SilentlyContinue"`,
    `Add-Type -AssemblyName System.Windows.Forms`,
    `Add-Type -AssemblyName System.Drawing`,
    `[System.Windows.Forms.Application]::EnableVisualStyles()`,
    ``,
    `Add-Type -TypeDefinition @"`,
    `using System;`,
    `using System.Runtime.InteropServices;`,
    `public static class ZspTrayNative {`,
    `  [DllImport("user32.dll", CharSet = CharSet.Auto)]`,
    `  public static extern bool DestroyIcon(IntPtr handle);`,
    `}`,
    `"@ -ErrorAction SilentlyContinue`,
    ``,
    `$InstallDir = Split-Path -Parent $MyInvocation.MyCommand.Path`,
    `$DataDir = Join-Path $InstallDir "data"`,
    `$CompanyName = "${safeCompany}"`,
    `$StandaloneMode = "${params.standaloneMode ? 'true' : 'false'}"`,
    `$PortalUrl = "${safePortalUrl}"`,
    `$DefaultPort = ${params.appPort}`,
    `$PortFile = Join-Path $InstallDir "runtime-port.txt"`,
    `$IconFile = Join-Path $InstallDir "zapsaaspro.ico"`,
    `$RunKeyPath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"`,
    `$RunValueName = "${runRegName}"`,
    `$LauncherVbs = Join-Path $InstallDir "ZapSaaSPro-Launcher.vbs"`,
    ``,
    `function Get-AgentPort {`,
    `  if (Test-Path $PortFile) {`,
    `    $txt = (Get-Content -Raw $PortFile).Trim()`,
    `    if ($txt -match '^\\d+$') {`,
    `      $pNum = [int]$txt`,
    `      if ($pNum -ge 1024 -and $pNum -le 65535) { return $pNum }`,
    `    }`,
    `  }`,
    `  return $DefaultPort`,
    `}`,
    ``,
    `function Open-PanelUrl([string]$SubPath) {`,
    `  if ($SubPath -eq "/painel" -and $StandaloneMode -ne "true" -and $PortalUrl) {`,
    `    Start-Process ($PortalUrl + "/app")`,
    `    return`,
    `  }`,
    `  Start-Process ("http://127.0.0.1:" + (Get-AgentPort) + $SubPath)`,
    `}`,
    ``,
    `# Single-instance guard: if already running in tray, just open local panel`,
    `$createdNew = $false`,
    `$mutex = New-Object System.Threading.Mutex($true, "Global\\ZapSaaSProTray_${safeSlugStr}", [ref]$createdNew)`,
    `if (-not $createdNew) {`,
    `  Open-PanelUrl "/painel"`,
    `  exit 0`,
    `}`,
    ``,
    `# Refresh PATH and prioritize bundled portable Node.js runtime (zero UAC required)`,
    `$LocalRuntimeDir = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\runtime"`,
    `$env:Path = (Join-Path $InstallDir "runtime") + ";" + $LocalRuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    ``,
    `$script:NodeProc = $null`,
    `$script:LastHIcon = [IntPtr]::Zero`,
    `$script:BaseIconBmp = $null`,
    `$script:LastMode = "starting"`,
    `if (Test-Path $IconFile) {`,
    `  try {`,
    `    $icoBase = New-Object System.Drawing.Icon($IconFile, 32, 32)`,
    `    $script:BaseIconBmp = $icoBase.ToBitmap()`,
    `    $icoBase.Dispose()`,
    `  } catch {}`,
    `}`,
    ``,
    `function New-BadgedTrayIcon([string]$Mode) {`,
    `  if ($null -eq $script:BaseIconBmp) { return [System.Drawing.SystemIcons]::Application }`,
    `  $bmp = New-Object System.Drawing.Bitmap(32, 32)`,
    `  $g = [System.Drawing.Graphics]::FromImage($bmp)`,
    `  try {`,
    `    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias`,
    `    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic`,
    `    $g.DrawImage($script:BaseIconBmp, 0, 0, 32, 32)`,
    `    $dotColor = if ($Mode -eq "online") {`,
    `      [System.Drawing.Color]::FromArgb(16, 185, 129)`,
    `    } elseif ($Mode -eq "qr") {`,
    `      [System.Drawing.Color]::FromArgb(245, 158, 11)`,
    `    } else {`,
    `      [System.Drawing.Color]::FromArgb(100, 116, 139)`,
    `    }`,
    `    $ringBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)`,
    `    $dotBrush = New-Object System.Drawing.SolidBrush($dotColor)`,
    `    $g.FillEllipse($ringBrush, 19, 19, 12, 12)`,
    `    $g.FillEllipse($dotBrush, 21, 21, 8, 8)`,
    `    $ringBrush.Dispose()`,
    `    $dotBrush.Dispose()`,
    `  } finally { $g.Dispose() }`,
    `  $hIcon = $bmp.GetHicon()`,
    `  $ico = [System.Drawing.Icon]::FromHandle($hIcon)`,
    `  $oldH = $script:LastHIcon`,
    `  $script:LastHIcon = $hIcon`,
    `  $bmp.Dispose()`,
    `  if ($oldH -ne [IntPtr]::Zero) { try { [void][ZspTrayNative]::DestroyIcon($oldH) } catch {} }`,
    `  return $ico`,
    `}`,
    ``,
    `function Resolve-TrayNodeExe {`,
    `  $candidates = @(`,
    `    (Join-Path $InstallDir "runtime\\node.exe"),`,
    `    (Join-Path $LocalRuntimeDir "node.exe"),`,
    `    "C:\\Program Files\\nodejs\\node.exe"`,
    `  )`,
    `  foreach ($c in $candidates) {`,
    `    if ($c -and (Test-Path $c)) { return $c }`,
    `  }`,
    `  $cmd = Get-Command node -ErrorAction SilentlyContinue`,
    `  if ($cmd) { return $cmd.Source }`,
    `  return $null`,
    `}`,
    `function Start-NodeAgent {`,
    `  if ($script:NodeProc -and -not $script:NodeProc.HasExited) { return }`,
    `  $nodeExe = Resolve-TrayNodeExe`,
    `  if (-not $nodeExe) { return }`,
    `  $psi = New-Object System.Diagnostics.ProcessStartInfo`,
    `  $psi.FileName = $nodeExe`,
    `  $psi.Arguments = "agent.mjs"`,
    `  $psi.WorkingDirectory = $InstallDir`,
    `  $psi.UseShellExecute = $false`,
    `  $psi.CreateNoWindow = $true`,
    `  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden`,
    `  $script:NodeProc = [System.Diagnostics.Process]::Start($psi)`,
    `}`,
    ``,
    `Start-NodeAgent`,
    ``,
    `# Configure Windows System Tray (NotifyIcon)`,
    `$notify = New-Object System.Windows.Forms.NotifyIcon`,
    `$notify.Icon = New-BadgedTrayIcon "starting"`,
    `$baseTip = "ZapSaaSPro - " + $CompanyName`,
    `$notify.Text = $baseTip.Substring(0, [Math]::Min(63, $baseTip.Length))`,
    `$notify.Visible = $true`,
    ``,
    `# Styled Native Context Menu (Right-click)`,
    `$menu = New-Object System.Windows.Forms.ContextMenuStrip`,
    `$itemStatus = $menu.Items.Add("● Preparando aplicativo...")`,
    `$itemStatus.Enabled = $false`,
    `[void]$menu.Items.Add("-")`,
    `$itemPanel = $menu.Items.Add("Abrir Painel Completo")`,
    `$itemPanel.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)`,
    `$itemChat = $menu.Items.Add("Abrir Chat ao Vivo")`,
    `$itemQr = $menu.Items.Add("Conectar WhatsApp (QR Code)")`,
    `$itemPix = $menu.Items.Add("Gerar Cobrança PIX")`,
    `$itemReconnect = $menu.Items.Add("Reiniciar Conexão WhatsApp")`,
    `$itemData = $menu.Items.Add("Abrir Pasta de Dados")`,
    `[void]$menu.Items.Add("-")`,
    `$itemAutoStart = New-Object System.Windows.Forms.ToolStripMenuItem("Iniciar junto com o Windows")`,
    `$itemAutoStart.CheckOnClick = $true`,
    `$existingRun = Get-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue`,
    `$itemAutoStart.Checked = [bool]$existingRun`,
    `[void]$menu.Items.Add($itemAutoStart)`,
    `[void]$menu.Items.Add("-")`,
    `$itemExit = $menu.Items.Add("Encerrar Aplicativo")`,
    ``,
    `function Set-AutoStart([bool]$enable) {`,
    `  if ($enable) {`,
    `    Set-ItemProperty -Path $RunKeyPath -Name $RunValueName -Value ("wscript.exe //B //Nologo \`"" + $LauncherVbs + "\`"")`,
    `  } else {`,
    `    Remove-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue`,
    `  }`,
    `}`,
    ``,
    `function Open-DataFolder {`,
    `  if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Force -Path $DataDir | Out-Null }`,
    `  Start-Process "explorer.exe" $DataDir`,
    `}`,
    ``,
    `function Invoke-Reconnect {`,
    `  try { Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/reconnect") -Method Post -TimeoutSec 3 | Out-Null } catch { Start-NodeAgent }`,
    `}`,
    ``,
    `# Sleek Floating Quick-Access Popup (Left-click on tray icon)`,
    `$QuickPanel = New-Object System.Windows.Forms.Form`,
    `$QuickPanel.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None`,
    `$QuickPanel.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual`,
    `$QuickPanel.ClientSize = [System.Drawing.Size]::new(318, 322)`,
    `$QuickPanel.ShowInTaskbar = $false`,
    `$QuickPanel.TopMost = $true`,
    `$QuickPanel.BackColor = [System.Drawing.Color]::White`,
    `$QuickPanel.Font = New-Object System.Drawing.Font("Segoe UI", 9)`,
    ``,
    `$Frame = New-Object System.Windows.Forms.Panel`,
    `$Frame.Location = [System.Drawing.Point]::new(0, 0)`,
    `$Frame.Size = [System.Drawing.Size]::new(318, 322)`,
    `$Frame.BackColor = [System.Drawing.Color]::White`,
    `$Frame.Add_Paint({`,
    `  param($s, $e)`,
    `  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(203, 213, 225), 1)`,
    `  $e.Graphics.DrawRectangle($pen, 0, 0, ($s.Width - 1), ($s.Height - 1))`,
    `  $pen.Dispose()`,
    `})`,
    `$QuickPanel.Controls.Add($Frame)`,
    ``,
    `$QHeader = New-Object System.Windows.Forms.Panel`,
    `$QHeader.Location = [System.Drawing.Point]::new(1, 1)`,
    `$QHeader.Size = [System.Drawing.Size]::new(316, 68)`,
    `$QHeader.Add_Paint({`,
    `  param($s, $e)`,
    `  $rect = [System.Drawing.Rectangle]::new(0, 0, $s.Width, $s.Height)`,
    `  $br = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, [System.Drawing.Color]::FromArgb(4, 120, 87), [System.Drawing.Color]::FromArgb(16, 185, 129), 20)`,
    `  $e.Graphics.FillRectangle($br, $rect)`,
    `  $br.Dispose()`,
    `})`,
    `$Frame.Controls.Add($QHeader)`,
    ``,
    `if ($null -ne $script:BaseIconBmp) {`,
    `  $QPic = New-Object System.Windows.Forms.PictureBox`,
    `  $QPic.Location = [System.Drawing.Point]::new(14, 16)`,
    `  $QPic.Size = [System.Drawing.Size]::new(36, 36)`,
    `  $QPic.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom`,
    `  $QPic.BackColor = [System.Drawing.Color]::Transparent`,
    `  $QPic.Image = $script:BaseIconBmp`,
    `  $QHeader.Controls.Add($QPic)`,
    `}`,
    ``,
    `$QTitle = New-Object System.Windows.Forms.Label`,
    `$QTitle.Text = $CompanyName`,
    `$QTitle.ForeColor = [System.Drawing.Color]::White`,
    `$QTitle.BackColor = [System.Drawing.Color]::Transparent`,
    `$QTitle.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 11)`,
    `$QTitle.Location = [System.Drawing.Point]::new(58, 13)`,
    `$QTitle.Size = [System.Drawing.Size]::new(244, 22)`,
    `$QTitle.AutoEllipsis = $true`,
    `$QHeader.Controls.Add($QTitle)`,
    ``,
    `$QStatus = New-Object System.Windows.Forms.Label`,
    `$QStatus.Text = "● Preparando WhatsApp..."`,
    `$QStatus.ForeColor = [System.Drawing.Color]::FromArgb(236, 253, 245)`,
    `$QStatus.BackColor = [System.Drawing.Color]::Transparent`,
    `$QStatus.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)`,
    `$QStatus.Location = [System.Drawing.Point]::new(58, 37)`,
    `$QStatus.Size = [System.Drawing.Size]::new(244, 18)`,
    `$QHeader.Controls.Add($QStatus)`,
    ``,
    `$BtnOpen = New-Object System.Windows.Forms.Button`,
    `$BtnOpen.Text = "Abrir Painel Completo"`,
    `$BtnOpen.Location = [System.Drawing.Point]::new(14, 84)`,
    `$BtnOpen.Size = [System.Drawing.Size]::new(290, 40)`,
    `$BtnOpen.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `$BtnOpen.FlatAppearance.BorderSize = 0`,
    `$BtnOpen.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$BtnOpen.ForeColor = [System.Drawing.Color]::White`,
    `$BtnOpen.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 9.6)`,
    `$BtnOpen.Cursor = [System.Windows.Forms.Cursors]::Hand`,
    `$BtnOpen.Add_Click({ $QuickPanel.Hide(); Open-PanelUrl "/painel" })`,
    `$Frame.Controls.Add($BtnOpen)`,
    ``,
    `function New-QuickTile([string]$Text, [int]$X, [int]$Y) {`,
    `  $b = New-Object System.Windows.Forms.Button`,
    `  $b.Text = $Text`,
    `  $b.Location = [System.Drawing.Point]::new($X, $Y)`,
    `  $b.Size = [System.Drawing.Size]::new(140, 40)`,
    `  $b.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `  $b.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `  $b.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)`,
    `  $b.ForeColor = [System.Drawing.Color]::FromArgb(30, 41, 59)`,
    `  $b.Font = New-Object System.Drawing.Font("Segoe UI", 8.6)`,
    `  $b.Cursor = [System.Windows.Forms.Cursors]::Hand`,
    `  return $b`,
    `}`,
    ``,
    `$TileChat = New-QuickTile "Chat ao Vivo" 14 134`,
    `$TileChat.Add_Click({ $QuickPanel.Hide(); Open-PanelUrl "/painel#chat" })`,
    `$Frame.Controls.Add($TileChat)`,
    ``,
    `$TileQr = New-QuickTile "QR Code WhatsApp" 164 134`,
    `$TileQr.Add_Click({ $QuickPanel.Hide(); Open-PanelUrl "/" })`,
    `$Frame.Controls.Add($TileQr)`,
    ``,
    `$TilePix = New-QuickTile "Cobrança PIX" 14 182`,
    `$TilePix.Add_Click({ $QuickPanel.Hide(); Open-PanelUrl "/painel#catalogo" })`,
    `$Frame.Controls.Add($TilePix)`,
    ``,
    `$TileRestart = New-QuickTile "Reiniciar Conexão" 164 182`,
    `$TileRestart.Add_Click({ $QuickPanel.Hide(); Invoke-Reconnect })`,
    `$Frame.Controls.Add($TileRestart)`,
    ``,
    `$ChkQAuto = New-Object System.Windows.Forms.CheckBox`,
    `$ChkQAuto.Text = "Iniciar junto com o Windows"`,
    `$ChkQAuto.Checked = $itemAutoStart.Checked`,
    `$ChkQAuto.Location = [System.Drawing.Point]::new(16, 236)`,
    `$ChkQAuto.Size = [System.Drawing.Size]::new(280, 22)`,
    `$ChkQAuto.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)`,
    `$ChkQAuto.Font = New-Object System.Drawing.Font("Segoe UI", 8.6)`,
    `$ChkQAuto.Add_CheckedChanged({`,
    `  $itemAutoStart.Checked = $ChkQAuto.Checked`,
    `  Set-AutoStart $ChkQAuto.Checked`,
    `})`,
    `$Frame.Controls.Add($ChkQAuto)`,
    ``,
    `$QLine = New-Object System.Windows.Forms.Panel`,
    `$QLine.Location = [System.Drawing.Point]::new(14, 268)`,
    `$QLine.Size = [System.Drawing.Size]::new(290, 1)`,
    `$QLine.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `$Frame.Controls.Add($QLine)`,
    ``,
    `$LinkData = New-Object System.Windows.Forms.LinkLabel`,
    `$LinkData.Text = "Abrir pasta de dados"`,
    `$LinkData.LinkColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$LinkData.Location = [System.Drawing.Point]::new(14, 282)`,
    `$LinkData.Size = [System.Drawing.Size]::new(160, 22)`,
    `$LinkData.Font = New-Object System.Drawing.Font("Segoe UI", 8.4)`,
    `$LinkData.Add_LinkClicked({ $QuickPanel.Hide(); Open-DataFolder })`,
    `$Frame.Controls.Add($LinkData)`,
    ``,
    `$BtnQuit = New-Object System.Windows.Forms.Button`,
    `$BtnQuit.Text = "Encerrar"`,
    `$BtnQuit.Location = [System.Drawing.Point]::new(220, 277)`,
    `$BtnQuit.Size = [System.Drawing.Size]::new(84, 30)`,
    `$BtnQuit.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `$BtnQuit.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(254, 202, 202)`,
    `$BtnQuit.BackColor = [System.Drawing.Color]::FromArgb(254, 242, 242)`,
    `$BtnQuit.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)`,
    `$BtnQuit.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.2)`,
    `$BtnQuit.Cursor = [System.Windows.Forms.Cursors]::Hand`,
    `$Frame.Controls.Add($BtnQuit)`,
    ``,
    `$QuickPanel.Add_Deactivate({ $QuickPanel.Hide() })`,
    ``,
    `function Show-QuickAccessCard {`,
    `  $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea`,
    `  $posX = $wa.Right - $QuickPanel.Width - 12`,
    `  $posY = $wa.Bottom - $QuickPanel.Height - 12`,
    `  $QuickPanel.Location = [System.Drawing.Point]::new($posX, $posY)`,
    `  $ChkQAuto.Checked = $itemAutoStart.Checked`,
    `  $QuickPanel.Show()`,
    `  $QuickPanel.Activate()`,
    `}`,
    ``,
    `function Exit-TrayClean {`,
    `  $QuickPanel.Hide()`,
    `  try { Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/shutdown") -Method Post -TimeoutSec 2 | Out-Null } catch {}`,
    `  if ($script:NodeProc -and -not $script:NodeProc.HasExited) { try { $script:NodeProc.Kill() } catch {} }`,
    `  $notify.Visible = $false`,
    `  $notify.Dispose()`,
    `  if ($script:LastHIcon -ne [IntPtr]::Zero) { try { [void][ZspTrayNative]::DestroyIcon($script:LastHIcon) } catch {} }`,
    `  if ($null -ne $script:BaseIconBmp) { try { $script:BaseIconBmp.Dispose() } catch {} }`,
    `  [System.Windows.Forms.Application]::Exit()`,
    `}`,
    ``,
    `$itemQr.Add_Click({ Open-PanelUrl "/" })`,
    `$itemChat.Add_Click({ Open-PanelUrl "/painel#chat" })`,
    `$itemPix.Add_Click({ Open-PanelUrl "/painel#catalogo" })`,
    `$itemPanel.Add_Click({ Open-PanelUrl "/painel" })`,
    `$itemReconnect.Add_Click({ Invoke-Reconnect })`,
    `$itemData.Add_Click({ Open-DataFolder })`,
    `$itemAutoStart.Add_Click({ $ChkQAuto.Checked = $itemAutoStart.Checked; Set-AutoStart $itemAutoStart.Checked })`,
    `$itemExit.Add_Click({ Exit-TrayClean })`,
    `$BtnQuit.Add_Click({ Exit-TrayClean })`,
    ``,
    `$notify.ContextMenuStrip = $menu`,
    `$notify.Add_MouseClick({`,
    `  param($s, $e)`,
    `  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) {`,
    `    if ($QuickPanel.Visible) { $QuickPanel.Hide() } else { Show-QuickAccessCard }`,
    `  }`,
    `})`,
    `$notify.Add_DoubleClick({ $QuickPanel.Hide(); Open-PanelUrl "/painel" })`,
    `$notify.Add_BalloonTipClicked({ Open-PanelUrl "/painel" })`,
    `$notify.ShowBalloonTip(4000, "ZapSaaSPro ativo ao lado do relógio!", "Clique no ícone para abrir o menu rápido, Chat, QR Code ou PIX.", [System.Windows.Forms.ToolTipIcon]::Info)`,
    ``,
    `# Keep agent alive & update tray status + dot every 5 seconds`,
    `$pollTimer = New-Object System.Windows.Forms.Timer`,
    `$pollTimer.Interval = 5000`,
    `$pollTimer.Add_Tick({`,
    `  Start-NodeAgent`,
    `  try {`,
    `    $st = Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/status") -TimeoutSec 2`,
    `    if ($st.connected) {`,
    `      $mode = "online"`,
    `      $itemStatus.Text = "● WhatsApp Conectado (" + $st.phone + ")"`,
    `      $QStatus.Text = "● Conectado: +" + $st.phone`,
    `      $tip = "ZapSaaSPro - Conectado (" + $st.phone + ")"`,
    `    } elseif ($st.qrDataUrl) {`,
    `      $mode = "qr"`,
    `      $itemStatus.Text = "● Aguardando leitura do QR Code"`,
    `      $QStatus.Text = "● Aguardando leitura do QR Code"`,
    `      $tip = "ZapSaaSPro - Clique para escanear QR"`,
    `    } else {`,
    `      $mode = "starting"`,
    `      $itemStatus.Text = "● Conectando WhatsApp..."`,
    `      $QStatus.Text = "● Conectando WhatsApp..."`,
    `      $tip = "ZapSaaSPro - Conectando..."`,
    `    }`,
    `    if ($mode -ne $script:LastMode) {`,
    `      $script:LastMode = $mode`,
    `      $notify.Icon = New-BadgedTrayIcon $mode`,
    `    }`,
    `    $notify.Text = $tip.Substring(0, [Math]::Min(63, $tip.Length))`,
    `  } catch {`,
    `    $itemStatus.Text = "● Preparando aplicativo..."`,
    `    $QStatus.Text = "● Preparando aplicativo..."`,
    `  }`,
    `})`,
    `$pollTimer.Start()`,
    ``,
    `[System.Windows.Forms.Application]::Run()`,
    `try { $mutex.ReleaseMutex() } catch {}`,
  ].join('\r\n');
}

function buildSilentLauncherVbs(): string {
  return [
    `Dim fso, dir, ps1, shell`,
    `Set fso = CreateObject("Scripting.FileSystemObject")`,
    `dir = fso.GetParentFolderName(WScript.ScriptFullName)`,
    `ps1 = dir & "\\tray.ps1"`,
    `Set shell = CreateObject("WScript.Shell")`,
    `shell.Run "powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """", 0, False`,
  ].join('\r\n');
}

function buildWindowsUninstallPs1(params: {
  slug: string;
  companyName: string;
  appPort: number;
}): string {
  const safeCompany = escapePowerShellDoubleQuotesSafe(params.companyName, 120);
  const safeSlugStr = safeSlug(params.slug);
  const regKeyName = `ZapSaaSPro-${safeSlugStr}`;

  return [
    `#Requires -Version 5.1`,
    `param([switch]$Silent)`,
    `$ErrorActionPreference = "SilentlyContinue"`,
    `Add-Type -AssemblyName System.Windows.Forms`,
    ``,
    `$InstallDir = Split-Path -Parent $MyInvocation.MyCommand.Path`,
    `$CompanyName = "${safeCompany}"`,
    `$RegName = "${regKeyName}"`,
    `$DefaultPort = ${params.appPort}`,
    `$PortFile = Join-Path $InstallDir "runtime-port.txt"`,
    ``,
    `if (-not $Silent) {`,
    `  $confirm = [System.Windows.Forms.MessageBox]::Show("Deseja realmente desinstalar o ZapSaaSPro Desktop (" + $CompanyName + ") deste computador?", "Desinstalar ZapSaaSPro", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question)`,
    `  if ($confirm -ne [System.Windows.Forms.DialogResult]::Yes) { exit 0 }`,
    `}`,
    ``,
    `# 1. Stop local HTTP agent cleanly`,
    `$port = $DefaultPort`,
    `if (Test-Path $PortFile) {`,
    `  $pTxt = (Get-Content -Raw $PortFile).Trim()`,
    `  if ($pTxt -match '^\\d+$') { $port = [int]$pTxt }`,
    `}`,
    `try { Invoke-RestMethod -Uri ("http://127.0.0.1:" + $port + "/api/shutdown") -Method Post -TimeoutSec 2 | Out-Null } catch {}`,
    `Start-Sleep -Milliseconds 350`,
    ``,
    `# 2. Terminate any remaining tray or node process tied to this InstallDir`,
    `try {`,
    `  $procs = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like ("*" + $InstallDir + "*") }`,
    `  foreach ($p in $procs) {`,
    `    if ($p.ProcessId -ne $PID) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }`,
    `  }`,
    `} catch {}`,
    ``,
    `# 3. Remove Desktop shortcut + Startup Run + Windows Apps & Features Uninstall entry`,
    `$Desktop = [Environment]::GetFolderPath("Desktop")`,
    `$ShortcutPath = Join-Path $Desktop ("ZapSaaSPro - " + $CompanyName + ".lnk")`,
    `if (Test-Path $ShortcutPath) { Remove-Item -Force $ShortcutPath -ErrorAction SilentlyContinue }`,
    ``,
    `$RunKey = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"`,
    `Remove-ItemProperty -Path $RunKey -Name $RegName -ErrorAction SilentlyContinue`,
    ``,
    `$UninstallKey = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" + $RegName`,
    `if (Test-Path $UninstallKey) { Remove-Item -Path $UninstallKey -Recurse -Force -ErrorAction SilentlyContinue }`,
    ``,
    `# 4. Schedule silent directory removal outside InstallDir so locked handles release cleanly (zero CMD)`,
    `$psCleanup = "Start-Sleep -Seconds 3; Remove-Item -LiteralPath '" + ($InstallDir -replace "'", "''") + "' -Recurse -Force -ErrorAction SilentlyContinue"`,
    `$psEncoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($psCleanup))`,
    `Start-Process -FilePath "powershell.exe" -ArgumentList ("-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand " + $psEncoded) -WindowStyle Hidden`,
    ``,
    `if (-not $Silent) {`,
    `  [System.Windows.Forms.MessageBox]::Show("ZapSaaSPro (" + $CompanyName + ") foi removido com sucesso.", "Desinstalacao concluida", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null`,
    `}`,
  ].join('\r\n');
}

/**
 * Builds the modern, animated Windows Forms GUI Installer script featuring Verdinho & Laranjinha
 * mascots working live, playful Portuguese sayings, background Runspace installation,
 * custom `.ico` desktop shortcut, Windows System Tray launch, and direct local Panel / QR button!
 */
function buildAnimatedWindowsGuiInstallerPs1(params: {
  slug: string;
  companyName: string;
  nicheName: string;
  tenantId: string;
  installSerial: string;
  licenseKey: string;
  offlineSeal: string;
  standaloneMode: boolean;
  cloudApiUrl: string;
  appPort: number;
  graceHours: number;
  bundledNodeVersion?: string;
  bundledNodeSha256?: string;
  bundledPackageCount?: number;
}): string {
  const safeCompany = escapePowerShellDoubleQuotesSafe(params.companyName, 120);
  const safeNiche = escapePowerShellDoubleQuotesSafe(params.nicheName, 80);
  const safeTenantId = escapePowerShellDoubleQuotesSafe(params.tenantId, 80);
  const safeSerial = escapePowerShellDoubleQuotesSafe(params.installSerial, 80);
  const safeLicense = escapePowerShellDoubleQuotesSafe(params.licenseKey, 120);
  const safeSeal = escapePowerShellDoubleQuotesSafe(params.offlineSeal, 120);
  const safeUrl = escapePowerShellDoubleQuotesSafe(params.cloudApiUrl, 300);
  const safeSlugStr = safeSlug(params.slug);

  // Expects `$Bundle` object in scope (provided by Layer-2 in-memory unpacker from ZSPB!)
  return [
    `$ErrorActionPreference = "Stop"`,
    `Add-Type -AssemblyName System.Windows.Forms`,
    `Add-Type -AssemblyName System.Drawing`,
    `[System.Windows.Forms.Application]::EnableVisualStyles()`,
    ``,
    `$TenantId       = "${safeTenantId}"`,
    `$CompanyName    = "${safeCompany}"`,
    `$NicheName      = "${safeNiche}"`,
    `$InstallSerial  = "${safeSerial}"`,
    `$LicenseKey     = "${safeLicense}"`,
    `$OfflineSeal    = "${safeSeal}"`,
    `$StandaloneMode = "${params.standaloneMode ? 'true' : 'false'}"`,
    `$CloudApiUrl    = "${safeUrl}"`,
    `$AppPort        = ${params.appPort}`,
    `$GraceHours     = ${Math.max(0, Math.round(params.graceHours))}`,
    `$Slug           = "${safeSlugStr}"`,
    `$InstallDir     = Join-Path $env:LOCALAPPDATA ("ZapSaaSPro\\" + $Slug)`,
    ``,
    `# Shared thread-safe state between background installer runspace and animated UI thread`,
    `$Sync = [Hashtable]::Synchronized(@{`,
    `  TargetPercent = 8`,
    `  Phase = "Validando acesso"`,
    `  Headline = "Opa! Verdinho e Laranjinha vestiram o capacete..."`,
    `  Subline = "Conferindo autenticidade da Serial e Licenca embarcadas"`,
    `  Done = $false`,
    `  Failed = $false`,
    `  ErrorMsg = ""`,
    `  LaunchUrl = "http://127.0.0.1:$AppPort/painel"`,
    `  AutoStart = $true`,
    `  Logs = [System.Collections.ArrayList]::Synchronized((New-Object System.Collections.ArrayList))`,
    `})`,
    ``,
    `# Decode mascot icon in memory for the installer window itself`,
    `$IconBytes = [Convert]::FromBase64String($Bundle.iconIcoBase64)`,
    `$IconStream = New-Object System.IO.MemoryStream(,$IconBytes)`,
    `$WindowIcon = New-Object System.Drawing.Icon($IconStream)`,
    ``,
    `# Build sleek modern Windows Installer Window`,
    `$Form = New-Object System.Windows.Forms.Form`,
    `$Form.Text = "Instalador ZapSaaSPro - " + $CompanyName`,
    `$Form.ClientSize = [System.Drawing.Size]::new(640, 520)`,
    `$Form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen`,
    `$Form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog`,
    `$Form.MaximizeBox = $false`,
    `$Form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)`,
    `$Form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)`,
    `$Form.Icon = $WindowIcon`,
    ``,
    `# Top Emerald-to-Teal Gradient Brand Header with Mascot Icon`,
    `$Header = New-Object System.Windows.Forms.Panel`,
    `$Header.Location = [System.Drawing.Point]::new(0, 0)`,
    `$Header.Size = [System.Drawing.Size]::new(640, 82)`,
    `$Header.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($Header, $true, $null)`,
    `$Header.Add_Paint({`,
    `  param($s, $e)`,
    `  $rect = [System.Drawing.Rectangle]::new(0, 0, $s.Width, $s.Height)`,
    `  $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, [System.Drawing.Color]::FromArgb(4, 120, 87), [System.Drawing.Color]::FromArgb(13, 148, 136), 12)`,
    `  $e.Graphics.FillRectangle($grad, $rect)`,
    `  $grad.Dispose()`,
    `})`,
    `$Form.Controls.Add($Header)`,
    ``,
    `$PicMascot = New-Object System.Windows.Forms.PictureBox`,
    `$PicMascot.Location = [System.Drawing.Point]::new(20, 17)`,
    `$PicMascot.Size = [System.Drawing.Size]::new(48, 48)`,
    `$PicMascot.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::StretchImage`,
    `$PicMascot.BackColor = [System.Drawing.Color]::Transparent`,
    `$PicMascot.Image = $WindowIcon.ToBitmap()`,
    `$Header.Controls.Add($PicMascot)`,
    ``,
    `$LblBrand = New-Object System.Windows.Forms.Label`,
    `$LblBrand.Text = "ZapSaaSPro Desktop · " + $CompanyName`,
    `$LblBrand.ForeColor = [System.Drawing.Color]::White`,
    `$LblBrand.BackColor = [System.Drawing.Color]::Transparent`,
    `$LblBrand.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 13.5)`,
    `$LblBrand.Location = [System.Drawing.Point]::new(78, 17)`,
    `$LblBrand.Size = [System.Drawing.Size]::new(540, 29)`,
    `$Header.Controls.Add($LblBrand)`,
    ``,
    `$LblMeta = New-Object System.Windows.Forms.Label`,
    `$LblMeta.Text = "Serial: " + $InstallSerial + "   |   Licenca: " + $LicenseKey`,
    `$LblMeta.ForeColor = [System.Drawing.Color]::FromArgb(209, 250, 229)`,
    `$LblMeta.BackColor = [System.Drawing.Color]::Transparent`,
    `$LblMeta.Font = New-Object System.Drawing.Font("Consolas", 8.5)`,
    `$LblMeta.Location = [System.Drawing.Point]::new(79, 46)`,
    `$LblMeta.Size = [System.Drawing.Size]::new(538, 18)`,
    `$Header.Controls.Add($LblMeta)`,
    ``,
    `# Reassuring Trust Strip (Zero black terminal message)`,
    `$TrustStrip = New-Object System.Windows.Forms.Panel`,
    `$TrustStrip.Location = [System.Drawing.Point]::new(0, 82)`,
    `$TrustStrip.Size = [System.Drawing.Size]::new(640, 30)`,
    `$TrustStrip.BackColor = [System.Drawing.Color]::FromArgb(236, 253, 245)`,
    `$Form.Controls.Add($TrustStrip)`,
    ``,
    `$LblTrust = New-Object System.Windows.Forms.Label`,
    `$LblTrust.Text = "Instalacao 100% visual  ·  Sem tela preta de comando  ·  Atalho pronto na bandeja do Windows"`,
    `$LblTrust.ForeColor = [System.Drawing.Color]::FromArgb(6, 95, 70)`,
    `$LblTrust.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.5)`,
    `$LblTrust.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft`,
    `$LblTrust.Location = [System.Drawing.Point]::new(22, 0)`,
    `$LblTrust.Size = [System.Drawing.Size]::new(596, 30)`,
    `$TrustStrip.Controls.Add($LblTrust)`,
    ``,
    `# 3-Step Visual Progress Tracker`,
    `$StepTitles = @("1. Validar Licenca", "2. Preparar Motor", "3. Ativar na Bandeja")`,
    `$StepLabels = @()`,
    `for ($si = 0; $si -lt 3; $si++) {`,
    `  $lblStep = New-Object System.Windows.Forms.Label`,
    `  $lblStep.Text = $StepTitles[$si]`,
    `  $lblStep.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.5)`,
    `  $lblStep.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter`,
    `  $lblStep.Location = [System.Drawing.Point]::new((22 + ($si * 202)), 122)`,
    `  $lblStep.Size = [System.Drawing.Size]::new(192, 26)`,
    `  if ($si -eq 0) {`,
    `    $lblStep.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `    $lblStep.ForeColor = [System.Drawing.Color]::White`,
    `  } else {`,
    `    $lblStep.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `    $lblStep.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)`,
    `  }`,
    `  $Form.Controls.Add($lblStep)`,
    `  $StepLabels += $lblStep`,
    `}`,
    ``,
    `# Animated Mascot Workshop Stage (Double-Buffered GDI+ Canvas)`,
    `$Stage = New-Object System.Windows.Forms.Panel`,
    `$Stage.Location = [System.Drawing.Point]::new(22, 160)`,
    `$Stage.Size = [System.Drawing.Size]::new(596, 176)`,
    `$Stage.BackColor = [System.Drawing.Color]::White`,
    `$Stage.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($Stage, $true, $null)`,
    `$Form.Controls.Add($Stage)`,
    ``,
    `# Playful Headline + Subline`,
    `$LblHeadline = New-Object System.Windows.Forms.Label`,
    `$LblHeadline.Text = $Sync.Headline`,
    `$LblHeadline.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 11.5)`,
    `$LblHeadline.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)`,
    `$LblHeadline.Location = [System.Drawing.Point]::new(22, 344)`,
    `$LblHeadline.Size = [System.Drawing.Size]::new(596, 24)`,
    `$Form.Controls.Add($LblHeadline)`,
    ``,
    `$LblSubline = New-Object System.Windows.Forms.Label`,
    `$LblSubline.Text = $Sync.Subline`,
    `$LblSubline.Font = New-Object System.Drawing.Font("Segoe UI", 9)`,
    `$LblSubline.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)`,
    `$LblSubline.Location = [System.Drawing.Point]::new(22, 370)`,
    `$LblSubline.Size = [System.Drawing.Size]::new(500, 20)`,
    `$Form.Controls.Add($LblSubline)`,
    ``,
    `$LblPct = New-Object System.Windows.Forms.Label`,
    `$LblPct.Text = "8%"`,
    `$LblPct.Font = New-Object System.Drawing.Font("Consolas", 10.5, [System.Drawing.FontStyle]::Bold)`,
    `$LblPct.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$LblPct.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight`,
    `$LblPct.Location = [System.Drawing.Point]::new(530, 368)`,
    `$LblPct.Size = [System.Drawing.Size]::new(88, 22)`,
    `$Form.Controls.Add($LblPct)`,
    ``,
    `# Custom Smooth Progress Bar`,
    `$BarPanel = New-Object System.Windows.Forms.Panel`,
    `$BarPanel.Location = [System.Drawing.Point]::new(22, 396)`,
    `$BarPanel.Size = [System.Drawing.Size]::new(596, 18)`,
    `$BarPanel.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `$BarPanel.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($BarPanel, $true, $null)`,
    `$Form.Controls.Add($BarPanel)`,
    ``,
    `# Startup Checkbox + Details Toggle`,
    `$ChkAutoStart = New-Object System.Windows.Forms.CheckBox`,
    `$ChkAutoStart.Text = "Iniciar com o Windows e manter ativo na bandeja (recomendado)"`,
    `$ChkAutoStart.Checked = $true`,
    `$ChkAutoStart.Location = [System.Drawing.Point]::new(22, 424)`,
    `$ChkAutoStart.Size = [System.Drawing.Size]::new(455, 22)`,
    `$ChkAutoStart.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)`,
    `$ChkAutoStart.Add_CheckedChanged({ $Sync.AutoStart = $ChkAutoStart.Checked })`,
    `$Form.Controls.Add($ChkAutoStart)`,
    ``,
    `$BtnToggleLog = New-Object System.Windows.Forms.LinkLabel`,
    `$BtnToggleLog.Text = "Ver detalhes tecnicos"`,
    `$BtnToggleLog.LinkColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$BtnToggleLog.Location = [System.Drawing.Point]::new(476, 426)`,
    `$BtnToggleLog.Size = [System.Drawing.Size]::new(142, 22)`,
    `$BtnToggleLog.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight`,
    `$Form.Controls.Add($BtnToggleLog)`,
    ``,
    `# Expandable Technical Log (collapsed by default so users never see a black terminal)`,
    `$TxtLog = New-Object System.Windows.Forms.TextBox`,
    `$TxtLog.Multiline = $true`,
    `$TxtLog.ReadOnly = $true`,
    `$TxtLog.ScrollBars = "Vertical"`,
    `$TxtLog.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)`,
    `$TxtLog.ForeColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `$TxtLog.Font = New-Object System.Drawing.Font("Consolas", 8.5)`,
    `$TxtLog.Location = [System.Drawing.Point]::new(22, 520)`,
    `$TxtLog.Size = [System.Drawing.Size]::new(596, 110)`,
    `$TxtLog.Visible = $false`,
    `$Form.Controls.Add($TxtLog)`,
    ``,
    `$BtnToggleLog.Add_LinkClicked({`,
    `  if ($TxtLog.Visible) {`,
    `    $TxtLog.Visible = $false`,
    `    $Form.ClientSize = [System.Drawing.Size]::new(640, 520)`,
    `    $BtnToggleLog.Text = "Ver detalhes tecnicos"`,
    `  } else {`,
    `    $TxtLog.Visible = $true`,
    `    $Form.ClientSize = [System.Drawing.Size]::new(640, 646)`,
    `    $BtnToggleLog.Text = "Ocultar detalhes"`,
    `  }`,
    `})`,
    ``,
    `# Footer Action Buttons`,
    `$BtnConnect = New-Object System.Windows.Forms.Button`,
    `$BtnConnect.Text = "Abrir Painel & Conectar WhatsApp"`,
    `$BtnConnect.Enabled = $false`,
    `$BtnConnect.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$BtnConnect.ForeColor = [System.Drawing.Color]::White`,
    `$BtnConnect.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `$BtnConnect.FlatAppearance.BorderSize = 0`,
    `$BtnConnect.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 9.5)`,
    `$BtnConnect.Location = [System.Drawing.Point]::new(22, 460)`,
    `$BtnConnect.Size = [System.Drawing.Size]::new(280, 40)`,
    `$BtnConnect.Cursor = [System.Windows.Forms.Cursors]::Hand`,
    `$BtnConnect.Add_Click({ Start-Process $Sync.LaunchUrl; $Form.Close() })`,
    `$Form.Controls.Add($BtnConnect)`,
    ``,
    `$BtnClose = New-Object System.Windows.Forms.Button`,
    `$BtnClose.Text = "Aguarde os mascotes..."`,
    `$BtnClose.Enabled = $false`,
    `$BtnClose.BackColor = [System.Drawing.Color]::White`,
    `$BtnClose.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)`,
    `$BtnClose.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `$BtnClose.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(203, 213, 225)`,
    `$BtnClose.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)`,
    `$BtnClose.Location = [System.Drawing.Point]::new(310, 460)`,
    `$BtnClose.Size = [System.Drawing.Size]::new(308, 40)`,
    `$BtnClose.Add_Click({ $Form.Close() })`,
    `$Form.Controls.Add($BtnClose)`,
    ``,
    `# Animation state variables`,
    `$script:Tick = 0`,
    `$script:DisplayPct = 4.0`,
    `$script:PlayfulLines = @(`,
    `  "Verdinho esta encaixando os cabos do WhatsApp com cuidado...",`,
    `  "Laranjinha esta polindo o icone da bandeja pra ficar lindao...",`,
    `  "Quase la! So falta ligar mais algumas pecinhas do motor...",`,
    `  "Conferindo se tudo vai rodar lisinho em segundo plano...",`,
    `  "Calma que os mascotes estao trabalhando a todo vapor!"`,
    `)`,
    ``,
    `# Custom GDI+ Painted Animated Mascot Stage (Verdinho & Laranjinha Working!)`,
    `$Stage.Add_Paint({`,
    `  param($sender, $e)`,
    `  try {`,
    `  $g = $e.Graphics`,
    `  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias`,
    `  $g.Clear([System.Drawing.Color]::White)`,
    ``,
    `  # Soft border around stage`,
    `  $penBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(226, 232, 240), 1)`,
    `  $g.DrawRectangle($penBorder, 0, 0, $sender.Width - 1, $sender.Height - 1)`,
    ``,
    `  # Subtle workshop floor line`,
    `  $penFloor = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(226, 232, 240), 2)`,
    `  $g.DrawLine($penFloor, 28, 146, 568, 146)`,
    ``,
    `  $t = $script:Tick * 0.18`,
    `  $bounce1 = [int]([Math]::Round([Math]::Abs([Math]::Sin($t)) * -10))`,
    `  $bounce2 = [int]([Math]::Round([Math]::Abs([Math]::Sin($t + 1.4)) * -11))`,
    `  $blink = (($script:Tick % 55) -eq 0 -or ($script:Tick % 55) -eq 1)`,
    ``,
    `  # Ground shadows`,
    `  $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, 15, 23, 42))`,
    `  $g.FillEllipse($shadowBrush, 92, 138, 72, 12)`,
    `  $g.FillEllipse($shadowBrush, 240, 138, 66, 12)`,
    `  $g.FillEllipse($shadowBrush, 434, 136, 92, 14)`,
    ``,
    `  # Animated data/cable sparks travelling from mascots to WhatsApp Engine box`,
    `  $cablePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(167, 243, 208), 3)`,
    `  $cablePen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash`,
    `  $g.DrawLine($cablePen, 175, 102, 438, 102)`,
    `  for ($k = 0; $k -lt 4; $k++) {`,
    `    $sparkX = 185 + ((($script:Tick * 6) + ($k * 65)) % 250)`,
    `    $sparkY = 98 + [int]([Math]::Sin(($sparkX * 0.05) + $t) * 6)`,
    `    $sparkColor = if ($k % 2 -eq 0) { [System.Drawing.Color]::FromArgb(16, 185, 129) } else { [System.Drawing.Color]::FromArgb(249, 115, 22) }`,
    `    $sparkBrush = New-Object System.Drawing.SolidBrush($sparkColor)`,
    `    $g.FillEllipse($sparkBrush, $sparkX, $sparkY, 9, 9)`,
    `    $sparkBrush.Dispose()`,
    `  }`,
    ``,
    `  # --- VERDINHO (Emerald Mascot with Headset + Wrench) ---`,
    `  $vx = 94; $vy = 60 + $bounce1`,
    `  $footGreen = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(6, 95, 70))`,
    `  $footShift = [int]([Math]::Sin($t * 2) * 3)`,
    `  $g.FillEllipse($footGreen, $vx + 12, $vy + 68 + $footShift, 18, 10)`,
    `  $g.FillEllipse($footGreen, $vx + 40, $vy + 68 - $footShift, 18, 10)`,
    `  $bandPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(6, 78, 59), 5)`,
    `  $g.DrawArc($bandPen, $vx - 4, $vy - 8, 78, 62, 180, 180)`,
    `  $bodyGreen = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(52, 211, 153))`,
    `  $borderGreen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(5, 150, 105), 3)`,
    `  $g.FillEllipse($bodyGreen, $vx, $vy, 70, 70)`,
    `  $g.DrawEllipse($borderGreen, $vx, $vy, 70, 70)`,
    `  # Eyes`,
    `  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)`,
    `  $darkBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(15, 23, 42))`,
    `  if ($blink) {`,
    `    $eyePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(15, 23, 42), 2.5)`,
    `    $g.DrawLine($eyePen, $vx + 16, $vy + 31, $vx + 28, $vy + 31)`,
    `    $g.DrawLine($eyePen, $vx + 42, $vy + 31, $vx + 54, $vy + 31)`,
    `    $eyePen.Dispose()`,
    `  } else {`,
    `    $g.FillEllipse($whiteBrush, $vx + 15, $vy + 22, 16, 16)`,
    `    $g.FillEllipse($whiteBrush, $vx + 39, $vy + 22, 16, 16)`,
    `    $g.FillEllipse($darkBrush, $vx + 20, $vy + 26, 8, 8)`,
    `    $g.FillEllipse($darkBrush, $vx + 44, $vy + 26, 8, 8)`,
    `  }`,
    `  # Happy smile`,
    `  $smilePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(6, 78, 59), 3)`,
    `  $g.DrawArc($smilePen, $vx + 21, $vy + 36, 28, 18, 15, 150)`,
    `  # Tiny animated wrench bobbing`,
    `  $wrenchPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(71, 85, 105), 4)`,
    `  $wOff = [int]([Math]::Sin($t * 2.5) * 6)`,
    `  $g.DrawLine($wrenchPen, $vx + 68, $vy + 46, $vx + 86, $vy + 32 + $wOff)`,
    ``,
    `  # --- LARANJINHA (Orange Crown Mascot Helping!) ---`,
    `  $ox = 242; $oy = 66 + $bounce2`,
    `  $footOrange = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(194, 65, 12))`,
    `  $g.FillEllipse($footOrange, $ox + 10, $oy + 62 - $footShift, 16, 9)`,
    `  $g.FillEllipse($footOrange, $ox + 36, $oy + 62 + $footShift, 16, 9)`,
    `  # Cute golden crown (use ::new so PowerShell comma operator never binds before + / -)`,
    `  $crownBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(250, 204, 21))`,
    `  $crownPts = [System.Drawing.Point[]]@(`,
    `    [System.Drawing.Point]::new(($ox + 18), ($oy + 4)),`,
    `    [System.Drawing.Point]::new(($ox + 22), ($oy - 10)),`,
    `    [System.Drawing.Point]::new(($ox + 31), ($oy - 2)),`,
    `    [System.Drawing.Point]::new(($ox + 40), ($oy - 10)),`,
    `    [System.Drawing.Point]::new(($ox + 44), ($oy + 4))`,
    `  )`,
    `  $g.FillPolygon($crownBrush, $crownPts)`,
    `  $bodyOrange = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(251, 146, 60))`,
    `  $borderOrange = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(234, 88, 12), 3)`,
    `  $g.FillEllipse($bodyOrange, $ox, $oy, 62, 62)`,
    `  $g.DrawEllipse($borderOrange, $ox, $oy, 62, 62)`,
    `  # Expressive cyclops/big eye`,
    `  $g.FillEllipse($whiteBrush, $ox + 21, $oy + 17, 20, 20)`,
    `  $g.FillEllipse($darkBrush, $ox + 27, $oy + 22, 9, 9)`,
    `  $g.DrawArc($smilePen, $ox + 19, $oy + 35, 24, 14, 15, 150)`,
    ``,
    `  # --- TARGET DESKTOP + WHATSAPP ENGINE CARD ---`,
    `  $boxBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(236, 253, 245))`,
    `  $boxPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(16, 185, 129), 2.5)`,
    `  $g.FillRectangle($boxBrush, 436, 52, 114, 84)`,
    `  $g.DrawRectangle($boxPen, 436, 52, 114, 84)`,
    `  $lblFont = New-Object System.Drawing.Font("Segoe UI Semibold", 8.5)`,
    `  $txtBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(6, 95, 70))`,
    `  $statusLabel = if ($Sync.Done -and -not $Sync.Failed) { "ONLINE!" } elseif ($Sync.Failed) { "ATENCAO" } else { "LIGANDO..." }`,
    `  $g.DrawString("WhatsApp PC", $lblFont, $txtBrush, 454, 68)`,
    `  $g.DrawString("Bandeja Win", $lblFont, $txtBrush, 456, 86)`,
    `  $badgeColor = if ($Sync.Done -and -not $Sync.Failed) { [System.Drawing.Color]::FromArgb(16, 185, 129) } elseif ($Sync.Failed) { [System.Drawing.Color]::FromArgb(220, 38, 38) } else { [System.Drawing.Color]::FromArgb(245, 158, 11) }`,
    `  $badgeBrush = New-Object System.Drawing.SolidBrush($badgeColor)`,
    `  $g.FillRectangle($badgeBrush, 454, 108, 78, 18)`,
    `  $smFont = New-Object System.Drawing.Font("Consolas", 7.5, [System.Drawing.FontStyle]::Bold)`,
    `  $g.DrawString($statusLabel, $smFont, $whiteBrush, 464, 111)`,
    ``,
    `  # Tiny floating speech bubble above mascots`,
    `  $bubbleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(241, 245, 249))`,
    `  $g.FillRectangle($bubbleBrush, 72, 14, 300, 26)`,
    `  $g.DrawRectangle($penBorder, 72, 14, 300, 26)`,
    `  $bubbleFont = New-Object System.Drawing.Font("Segoe UI", 8.2)`,
    `  $bubbleTxt = if ($Sync.Done -and -not $Sync.Failed) { "Prontinho! Ja estamos na bandeja do Windows!" } elseif ($Sync.Failed) { "Ops! Tivemos um imprevisto — veja abaixo." } else { $script:PlayfulLines[([int]($script:Tick / 32)) % $script:PlayfulLines.Length] }`,
    `  $g.DrawString($bubbleTxt, $bubbleFont, $darkBrush, 82, 20)`,
    ``,
    `  # Clean up GDI objects`,
    `  foreach ($obj in @($penBorder,$penFloor,$shadowBrush,$cablePen,$footGreen,$bandPen,$bodyGreen,$borderGreen,$whiteBrush,$darkBrush,$smilePen,$wrenchPen,$footOrange,$crownBrush,$bodyOrange,$borderOrange,$boxBrush,$boxPen,$lblFont,$txtBrush,$badgeBrush,$smFont,$bubbleBrush,$bubbleFont)) { try { $obj.Dispose() } catch {} }`,
    `  } catch {}`,
    `})`,
    ``,
    `# Custom Smooth Progress Bar Painting`,
    `$BarPanel.Add_Paint({`,
    `  param($sender, $e)`,
    `  $g = $e.Graphics`,
    `  $g.Clear([System.Drawing.Color]::FromArgb(226, 232, 240))`,
    `  $fillW = [int](($sender.Width * [Math]::Min(100, [Math]::Max(0, $script:DisplayPct))) / 100.0)`,
    `  if ($fillW -gt 0) {`,
    `    $barColor = if ($Sync.Failed) { [System.Drawing.Color]::FromArgb(220, 38, 38) } else { [System.Drawing.Color]::FromArgb(16, 185, 129) }`,
    `    $b = New-Object System.Drawing.SolidBrush($barColor)`,
    `    $g.FillRectangle($b, 0, 0, $fillW, $sender.Height)`,
    `    $b.Dispose()`,
    `  }`,
    `})`,
    ``,
    `# Background Installation Worker Runspace (keeps GUI silky smooth at 20 FPS)`,
    `$WorkerScript = {`,
    `  param($Sync, $Bundle, $ZspKeyB64, $TenantId, $CompanyName, $InstallSerial, $LicenseKey, $OfflineSeal, $StandaloneMode, $CloudApiUrl, $AppPort, $GraceHours, $Slug, $InstallDir)`,
    `  function Log($msg) { [void]$Sync.Logs.Add(("[" + (Get-Date -Format "HH:mm:ss") + "] " + $msg)) }`,
    `  function Resolve-LocalNodeExe($appDir) {`,
    `    $runtimeExe = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\runtime\\node.exe"`,
    `    $candidates = @(`,
    `      (Join-Path $appDir "runtime\\node.exe"),`,
    `      $runtimeExe,`,
    `      "C:\\Program Files\\nodejs\\node.exe",`,
    `      "C:\\Program Files (x86)\\nodejs\\node.exe"`,
    `    )`,
    `    $cmd = Get-Command node -ErrorAction SilentlyContinue`,
    `    if ($cmd -and $cmd.Source) { $candidates += $cmd.Source }`,
    `    foreach ($cand in $candidates) {`,
    `      if (-not $cand -or -not (Test-Path $cand)) { continue }`,
    `      try {`,
    `        $vOut = (& $cand -p "parseInt(process.versions.node.split('.')[0], 10) >= 18" 2>$null)`,
    `        if ($LASTEXITCODE -eq 0 -and "$vOut".Trim() -eq "true") { return $cand }`,
    `      } catch {}`,
    `    }`,
    `    return $null`,
    `  }`,
    `  try {`,
    `    $Sync.TargetPercent = 16`,
    `    $Sync.Headline = "Opa! Verdinho e Laranjinha estao conferindo sua licenca..."`,
    `    $Sync.Subline = "Verificando Serial " + $InstallSerial + " localmente"`,
    `    Log ("Validando licenca " + $LicenseKey + " + serial " + $InstallSerial + " (Modo Autonomo: " + $StandaloneMode + ")")`,
    `    $isLocalOnly = ($StandaloneMode -eq "true") -or (-not $CloudApiUrl) -or ($CloudApiUrl -match 'localhost|127\\.0\\.0\\.1|ais-dev-|ais-pre-')`,
    `    if ($isLocalOnly) {`,
    `      $sha = [System.Security.Cryptography.SHA256]::Create()`,
    `      $sealInput = [System.Text.Encoding]::UTF8.GetBytes(($TenantId + ":" + $InstallSerial + ":" + $LicenseKey + ":zapsaas-standalone-v4"))`,
    `      $computedSeal = ([BitConverter]::ToString($sha.ComputeHash($sealInput)) -replace '-', '').ToLowerInvariant()`,
    `      $sha.Dispose()`,
    `      if ($computedSeal -ne $OfflineSeal) {`,
    `        throw "Selo criptografico offline invalido. Gere um novo instalador."`,
    `      }`,
    `      Log "Selo criptografico validado 100% offline (zero dependencia de servidor externo)."`,
    `    } else {`,
    `      try {`,
    `        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `        $body = @{ licenseKey = $LicenseKey; installSerial = $InstallSerial } | ConvertTo-Json`,
    `        $resp = Invoke-RestMethod -Uri ($CloudApiUrl + "/api/licenses/validate") -Method Post -ContentType "application/json" -Headers @{ Accept = "application/json" } -Body $body -TimeoutSec 12`,
    `        $isValidJson = ($resp -is [PSCustomObject]) -and ($null -ne $resp.PSObject.Properties['found']) -and ($null -ne $resp.validation)`,
    `        if ($isValidJson) {`,
    `          if (-not $resp.found -or -not $resp.validation.allowed) {`,
    `            $denyReason = if ($resp.validation.reason) { $resp.validation.reason } else { "Serial ou licenca revogada no servidor." }`,
    `            throw ("Licenca ou serial nao autorizada: " + $denyReason)`,
    `          }`,
    `          Log ("Licenca aprovada -> " + $resp.validation.effectiveStatus + " (" + $resp.validation.daysRemaining + "d restantes)")`,
    `        } else {`,
    `          Log ("Servidor retornou resposta nao-JSON. Modo autonomo/carencia (" + $GraceHours + "h) ativado.")`,
    `        }`,
    `      } catch {`,
    `        if ($_.Exception.Message -like "*Licenca ou serial nao autorizada*") { throw }`,
    `        Log ("Servidor indisponivel agora. Operando em modo autonomo com licenca embarcada.")`,
    `      }`,
    `    }`,
    ``,
    `$Sync.TargetPercent = 34`,
    `$Sync.Headline = "Show! Preparando o motor Node.js na sua maquina..."`,
    `$Sync.Subline = "Priorizando runtime Node.js embarcado no .exe (100% offline, sem janela UAC)"`,
    `$RuntimeDir = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\runtime"`,
    `$env:Path = $RuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    ``,
    `# Compila helper nativo C# em memoria para localizacao/extracao ultra-rapida de ZSPR/ZSPN (< 300ms)`,
    `$FastExtractReady = $false`,
    `try {`,
    `  if (-not ([System.Management.Automation.PSTypeName]'ZspFastExtract').Type) {`,
    `    $csSrc = @'`,
    `using System;`,
    `using System.IO;`,
    `using System.IO.Compression;`,
    `public static class ZspFastExtract {`,
    `  public static long FindMarker(string filePath, byte[] magic, long startOffset) {`,
    `    byte[] buf = new byte[1024 * 1024];`,
    `    using (FileStream fs = File.OpenRead(filePath)) {`,
    `      if (startOffset > 0) fs.Seek(startOffset, SeekOrigin.Begin);`,
    `      long pos = fs.Position;`,
    `      int carry = 0;`,
    `      while (true) {`,
    `        int read = fs.Read(buf, carry, buf.Length - carry);`,
    `        if (read <= 0) return -1;`,
    `        int total = carry + read;`,
    `        int limit = total - magic.Length;`,
    `        for (int i = 0; i <= limit; i++) {`,
    `          if (buf[i] == magic[0] && buf[i+1] == magic[1] && buf[i+2] == magic[2] && buf[i+3] == magic[3]) {`,
    `            return pos - carry + i;`,
    `          }`,
    `        }`,
    `        carry = total < (magic.Length - 1) ? total : (magic.Length - 1);`,
    `        if (carry > 0) Array.Copy(buf, total - carry, buf, 0, carry);`,
    `        pos += read;`,
    `      }`,
    `    }`,
    `  }`,
    `  public static long FindChainedBlock(string filePath, byte[] targetMagic) {`,
    `    byte[] zspb = new byte[] { 90, 83, 80, 66 };`,
    `    long cur = FindMarker(filePath, zspb, 2048);`,
    `    if (cur < 2048) return FindMarker(filePath, targetMagic, 1536);`,
    `    using (FileStream fs = File.OpenRead(filePath)) {`,
    `      byte[] hdr = new byte[8];`,
    `      for (int hop = 0; hop < 4 && cur >= 0 && cur + 8 <= fs.Length; hop++) {`,
    `        fs.Seek(cur, SeekOrigin.Begin);`,
    `        if (fs.Read(hdr, 0, 8) != 8) break;`,
    `        if (hdr[0] == targetMagic[0] && hdr[1] == targetMagic[1] && hdr[2] == targetMagic[2] && hdr[3] == targetMagic[3]) return cur;`,
    `        if (hdr[0] == 90 && hdr[1] == 83 && hdr[2] == 80 && hdr[3] == 88) break;`,
    `        int len = BitConverter.ToInt32(hdr, 4);`,
    `        if (len <= 0) break;`,
    `        long next = cur + 8 + len;`,
    `        long rem = next & 15;`,
    `        cur = rem == 0 ? next : (next + (16 - rem));`,
    `      }`,
    `    }`,
    `    return FindMarker(filePath, targetMagic, 1536);`,
    `  }`,
    `  private sealed class XorStream : Stream {`,
    `    private readonly FileStream _fs;`,
    `    private readonly byte[] _key;`,
    `    private long _remaining;`,
    `    private long _idx;`,
    `    public XorStream(FileStream fs, byte[] key, long length) { _fs = fs; _key = key; _remaining = length; }`,
    `    public override bool CanRead { get { return true; } }`,
    `    public override bool CanSeek { get { return false; } }`,
    `    public override bool CanWrite { get { return false; } }`,
    `    public override long Length { get { return _remaining; } }`,
    `    public override long Position { get { return _idx; } set { throw new NotSupportedException(); } }`,
    `    public override void Flush() {}`,
    `    public override long Seek(long o, SeekOrigin s) { throw new NotSupportedException(); }`,
    `    public override void SetLength(long v) { throw new NotSupportedException(); }`,
    `    public override void Write(byte[] b, int o, int c) { throw new NotSupportedException(); }`,
    `    public override int Read(byte[] buffer, int offset, int count) {`,
    `      if (_remaining <= 0) return 0;`,
    `      int toRead = count < _remaining ? count : (int)_remaining;`,
    `      int n = _fs.Read(buffer, offset, toRead);`,
    `      if (n <= 0) return 0;`,
    `      int klen = _key.Length;`,
    `      for (int i = 0; i < n; i++) {`,
    `        buffer[offset + i] = (byte)(buffer[offset + i] ^ _key[_idx % klen] ^ (_idx & 255));`,
    `        _idx++;`,
    `      }`,
    `      _remaining -= n;`,
    `      return n;`,
    `    }`,
    `  }`,
    `  public static int ReadBlockLength(string filePath, long markerOffset) {`,
    `    using (FileStream fs = File.OpenRead(filePath)) {`,
    `      fs.Seek(markerOffset + 4, SeekOrigin.Begin);`,
    `      byte[] b = new byte[4];`,
    `      if (fs.Read(b, 0, 4) != 4) return -1;`,
    `      return BitConverter.ToInt32(b, 0);`,
    `    }`,
    `  }`,
    `  public static void ExtractXorToFile(string filePath, long dataOffset, int length, byte[] key, string outPath) {`,
    `    using (FileStream fs = File.OpenRead(filePath)) {`,
    `      fs.Seek(dataOffset, SeekOrigin.Begin);`,
    `      using (XorStream xs = new XorStream(fs, key, length))`,
    `      using (FileStream outFs = File.Create(outPath)) {`,
    `        xs.CopyTo(outFs, 262144);`,
    `      }`,
    `    }`,
    `  }`,
    `  public static void ExtractXorDeflateToFile(string filePath, long dataOffset, int length, byte[] key, string outPath) {`,
    `    using (FileStream fs = File.OpenRead(filePath)) {`,
    `      fs.Seek(dataOffset, SeekOrigin.Begin);`,
    `      using (XorStream xs = new XorStream(fs, key, length))`,
    `      using (DeflateStream ds = new DeflateStream(xs, CompressionMode.Decompress))`,
    `      using (FileStream outFs = File.Create(outPath)) {`,
    `        ds.CopyTo(outFs, 262144);`,
    `      }`,
    `    }`,
    `  }`,
    `}`,
    `'@`,
    `    Add-Type -TypeDefinition $csSrc -Language CSharp | Out-Null`,
    `  }`,
    `  $FastExtractReady = $true`,
    `} catch {`,
    `  Log ("Aviso ao compilar extrator rapido C#: " + $_.Exception.Message)`,
    `}`,
    ``,
    `$nodeExePath = Resolve-LocalNodeExe $InstallDir`,
    `$expectedNodeSha = "" + $Bundle.bundledNodeSha256`,
    `$portableNode = Join-Path $RuntimeDir "node.exe"`,
    `if ($expectedNodeSha -and (Test-Path $portableNode)) {`,
    `  try {`,
    `    $curSha = (Get-FileHash -Algorithm SHA256 -Path $portableNode).Hash.ToLower()`,
    `    if ($curSha -eq $expectedNodeSha.ToLower()) { $nodeExePath = $portableNode }`,
    `  } catch {}`,
    `}`,
    `if ((-not $nodeExePath -or ($expectedNodeSha -and $nodeExePath -ne $portableNode)) -and $env:ZSP_BIN -and (Test-Path $env:ZSP_BIN) -and $ZspKeyB64 -and $FastExtractReady) {`,
    `  try {`,
    `    $rMagic = [byte[]](90, 83, 80, 82) # ZSPR`,
    `    $rPos = [ZspFastExtract]::FindChainedBlock($env:ZSP_BIN, $rMagic)`,
    `    if ($rPos -ge 1536) {`,
    `      $rLen = [ZspFastExtract]::ReadBlockLength($env:ZSP_BIN, $rPos)`,
    `      if ($rLen -gt 1024) {`,
    `        $Sync.Subline = "Extraindo Node.js " + $Bundle.bundledNodeVersion + " embarcado no .exe (100% offline)..."`,
    `        Log ("Extraindo Node.js " + $Bundle.bundledNodeVersion + " embarcado diretamente do .exe...")`,
    `        New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null`,
    `        $portableTmp = $portableNode + ".tmp"`,
    `        $rKey = [Convert]::FromBase64String($ZspKeyB64)`,
    `        [ZspFastExtract]::ExtractXorDeflateToFile($env:ZSP_BIN, $rPos + 8, $rLen, $rKey, $portableTmp)`,
    `        $gotSha = (Get-FileHash -Algorithm SHA256 -Path $portableTmp).Hash.ToLower()`,
    `        if (-not $expectedNodeSha -or $gotSha -eq $expectedNodeSha.ToLower()) {`,
    `          Move-Item -Force $portableTmp $portableNode`,
    `          $env:Path = $RuntimeDir + ";" + $env:Path`,
    `          $nodeExePath = $portableNode`,
    `          Log ("Node.js " + $Bundle.bundledNodeVersion + " extraido e verificado via SHA-256 (100% offline)!")`,
    `        } else {`,
    `          Remove-Item -Force $portableTmp -ErrorAction SilentlyContinue`,
    `          Log "Aviso: SHA-256 do Node.js embarcado divergiu; acionando fallback."`,
    `        }`,
    `      }`,
    `    }`,
    `  } catch {`,
    `    Log ("Aviso ao extrair Node.js embarcado: " + $_.Exception.Message)`,
    `  }`,
    `}`,
    `if (-not $nodeExePath) {`,
    `  Log "Node.js 18+ nao encontrado. Instalando runtime portatil oficial (Node v20.18.3)..."`,
    `  $Sync.Subline = "Baixando runtime Node.js v20 portatil oficial (sem janela UAC)..."`,
    `  try {`,
    `    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `    New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null`,
    `    $portableTmp = $portableNode + ".tmp"`,
    `    (New-Object System.Net.WebClient).DownloadFile("https://nodejs.org/dist/v20.18.3/win-x64/node.exe", $portableTmp)`,
    `    Move-Item -Force $portableTmp $portableNode`,
    `    $nodeExePath = Resolve-LocalNodeExe $InstallDir`,
    `  } catch {`,
    `    Log ("Download portatil falhou: " + $_.Exception.Message)`,
    `  }`,
    `}`,
    `if (-not $nodeExePath) {`,
    `  Log "Tentando instalar Node.js LTS via WinGet..."`,
    `  $Sync.Subline = "Instalando Node.js LTS via WinGet..."`,
    `  try {`,
    `    Start-Process -FilePath "winget" -ArgumentList "install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements" -Wait -PassThru -WindowStyle Hidden | Out-Null`,
    `  } catch {}`,
    `  $env:Path = $RuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    `  $nodeExePath = Resolve-LocalNodeExe $InstallDir`,
    `}`,
    `if (-not $nodeExePath) {`,
    `  Log "Tentando instalador oficial Node.js v20 LTS (.msi)..."`,
    `  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `  $msiPath = Join-Path $env:TEMP "zsp-node-v20-lts.msi"`,
    `  (New-Object System.Net.WebClient).DownloadFile("https://nodejs.org/dist/v20.18.3/node-v20.18.3-x64.msi", $msiPath)`,
    `  $pMsi = Start-Process -FilePath "msiexec.exe" -ArgumentList ('/i "' + $msiPath + '" /qn /norestart') -Wait -PassThru -WindowStyle Hidden`,
    `  try { Remove-Item -Force $msiPath -ErrorAction SilentlyContinue } catch {}`,
    `  $env:Path = $RuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    `  $nodeExePath = Resolve-LocalNodeExe $InstallDir`,
    `}`,
    `if (-not $nodeExePath) {`,
    `  throw "Nao foi possivel preparar o Node.js 20+. Verifique sua conexao ou instale em https://nodejs.org e execute novamente."`,
    `}`,
    `Log ("Node.js pronto em: " + $nodeExePath)`,
    ``,
    `$Sync.TargetPercent = 54`,
    `$Sync.Headline = "Quase la! Gravando banco local, catalogo e agente IA..."`,
    `$Sync.Subline = "Instalando arquivos do painel local, mascote e motor WhatsApp no seu PC"`,
    `New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null`,
    `New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir "data") | Out-Null`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir ".env"), $Bundle.envContent, (New-Object System.Text.UTF8Encoding($false)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "tenant-config.json"), $Bundle.tenantConfigJson, (New-Object System.Text.UTF8Encoding($false)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "package.json"), $Bundle.packageJson, (New-Object System.Text.UTF8Encoding($false)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "agent.mjs"), $Bundle.agentMjs, (New-Object System.Text.UTF8Encoding($false)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "tray.ps1"), $Bundle.trayPs1, (New-Object System.Text.UTF8Encoding($true)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "ZapSaaSPro-Launcher.vbs"), $Bundle.launcherVbs, (New-Object System.Text.UTF8Encoding($false)))`,
    `[IO.File]::WriteAllText((Join-Path $InstallDir "uninstall.ps1"), $Bundle.uninstallPs1, (New-Object System.Text.UTF8Encoding($true)))`,
    `[IO.File]::WriteAllBytes((Join-Path $InstallDir "zapsaaspro.ico"), [Convert]::FromBase64String($Bundle.iconIcoBase64))`,
    `Log ("Arquivos, desinstalador e snapshot do tenant gravados em " + $InstallDir)`,
    ``,
    `$Sync.TargetPercent = 76`,
    `$Sync.Headline = "Extraindo todas as dependencias embarcadas no .exe..."`,
    `$Sync.Subline = "Instalando Baileys, QR Code e Pino diretamente do pacote (zero internet / zero npm install)"`,
    `$nmDir = Join-Path $InstallDir "node_modules"`,
    `$extractedOffline = $false`,
    `if ($env:ZSP_BIN -and (Test-Path $env:ZSP_BIN) -and $ZspKeyB64) {`,
    `  try {`,
    `    $zipTmp = Join-Path $InstallDir "node-modules-bundle.zip"`,
    `    $zKey = [Convert]::FromBase64String($ZspKeyB64)`,
    `    $zFound = $false`,
    `    if ($FastExtractReady) {`,
    `      $zMagic = [byte[]](90, 83, 80, 78) # ZSPN`,
    `      $zPos = [ZspFastExtract]::FindChainedBlock($env:ZSP_BIN, $zMagic)`,
    `      if ($zPos -ge 1536) {`,
    `        $zLen = [ZspFastExtract]::ReadBlockLength($env:ZSP_BIN, $zPos)`,
    `        if ($zLen -gt 1024) {`,
    `          [ZspFastExtract]::ExtractXorToFile($env:ZSP_BIN, $zPos + 8, $zLen, $zKey, $zipTmp)`,
    `          $zFound = $true`,
    `        }`,
    `      }`,
    `    } else {`,
    `      $rawExe = [IO.File]::ReadAllBytes($env:ZSP_BIN)`,
    `      $zPos = -1`,
    `      for ($zi = $rawExe.Length - 12; $zi -ge 1536; $zi--) {`,
    `        if ($rawExe[$zi] -eq 90 -and $rawExe[$zi+1] -eq 83 -and $rawExe[$zi+2] -eq 80 -and $rawExe[$zi+3] -eq 78) { $zPos = $zi; break }`,
    `      }`,
    `      if ($zPos -ge 1536) {`,
    `        $zLen = [BitConverter]::ToInt32($rawExe, $zPos + 4)`,
    `        $zBytes = New-Object byte[] $zLen`,
    `        [Array]::Copy($rawExe, $zPos + 8, $zBytes, 0, $zLen)`,
    `        for ($zi = 0; $zi -lt $zBytes.Length; $zi++) {`,
    `          $zBytes[$zi] = $zBytes[$zi] -bxor $zKey[$zi % $zKey.Length] -bxor ($zi -band 255)`,
    `        }`,
    `        [IO.File]::WriteAllBytes($zipTmp, $zBytes)`,
    `        $zFound = $true`,
    `      }`,
    `    }`,
    `    if ($zFound) {`,
    `      if (Test-Path $nmDir) { Remove-Item -Recurse -Force $nmDir -ErrorAction SilentlyContinue }`,
    `      New-Item -ItemType Directory -Force -Path $nmDir | Out-Null`,
    `      Add-Type -AssemblyName System.IO.Compression.FileSystem`,
    `      [System.IO.Compression.ZipFile]::ExtractToDirectory($zipTmp, $nmDir)`,
    `      Remove-Item -Force $zipTmp -ErrorAction SilentlyContinue`,
    `      $extractedOffline = (Test-Path (Join-Path $nmDir "@whiskeysockets\\baileys\\package.json")) -and (Test-Path (Join-Path $nmDir "qrcode\\package.json")) -and (Test-Path (Join-Path $nmDir "pino\\package.json"))`,
    `      if ($extractedOffline) { Log "Todas as dependencias WhatsApp/QR/Pino instaladas offline diretamente do .exe!" }`,
    `    }`,
    `  } catch {`,
    `    Log ("Aviso na extracao embarcada: " + $_.Exception.Message)`,
    `  }`,
    `}`,
    `if (-not $extractedOffline) {`,
    `  Log "Executando fallback npm install para concluir pacotes..."`,
    `  $npmLogFile = Join-Path $InstallDir "install-npm.log"`,
    `  $psiNpm = New-Object System.Diagnostics.ProcessStartInfo`,
    `  $psiNpm.FileName = "cmd.exe"`,
    `  $psiNpm.Arguments = "/c npm install --omit=dev --no-audit --no-fund > install-npm.log 2>&1"`,
    `  $psiNpm.WorkingDirectory = $InstallDir`,
    `  $psiNpm.UseShellExecute = $false`,
    `  $psiNpm.CreateNoWindow = $true`,
    `  $pNpm = [System.Diagnostics.Process]::Start($psiNpm)`,
    `  $pNpm.WaitForExit()`,
    `  if ($pNpm.ExitCode -ne 0) {`,
    `    $tailErr = if (Test-Path $npmLogFile) { ((Get-Content $npmLogFile -Tail 8) -join " | ") } else { "" }`,
    `    if ($tailErr) { Log ("Erro npm: " + $tailErr) }`,
    `    throw ("Falha ao instalar dependencias do WhatsApp local (codigo " + $pNpm.ExitCode + ").")`,
    `  }`,
    `}`,
    `if (-not (Test-Path (Join-Path $nmDir "@whiskeysockets\\baileys\\package.json"))) {`,
    `  throw "Pacote WhatsApp (@whiskeysockets/baileys) nao encontrado apos extracao."`,
    `}`,
    `Log "Dependencias WhatsApp prontas!"`,
    ``,
    `    $Sync.TargetPercent = 91`,
    `    $Sync.Headline = "Apertando os ultimos parafusos e colocando o icone na bandeja!"`,
    `    $Sync.Subline = "Criando atalho bonitao com o mascote e ligando o painel local em segundo plano"`,
    `    $IconPath = Join-Path $InstallDir "zapsaaspro.ico"`,
    `    $LauncherPath = Join-Path $InstallDir "ZapSaaSPro-Launcher.vbs"`,
    `    $Desktop = [Environment]::GetFolderPath("Desktop")`,
    `    $ShortcutPath = Join-Path $Desktop ("ZapSaaSPro - " + $CompanyName + ".lnk")`,
    `    $WshShell = New-Object -ComObject WScript.Shell`,
    `    $Shortcut = $WshShell.CreateShortcut($ShortcutPath)`,
    `    $Shortcut.TargetPath = "wscript.exe"`,
    `    $Shortcut.Arguments = "//B //Nologo \`"" + $LauncherPath + "\`""`,
    `    $Shortcut.WorkingDirectory = $InstallDir`,
    `    $Shortcut.IconLocation = $IconPath + ",0"`,
    `    $Shortcut.Description = "Painel & WhatsApp ZapSaaSPro (" + $CompanyName + ")"`,
    `    $Shortcut.Save()`,
    `    Log ("Atalho com icone mascote criado em " + $ShortcutPath)`,
    ``,
    `    if ($Sync.AutoStart) {`,
    `      $RunKey = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"`,
    `      Set-ItemProperty -Path $RunKey -Name ("ZapSaaSPro-" + $Slug) -Value ("wscript.exe //B //Nologo \`"" + $LauncherPath + "\`"")`,
    `      Log "Inicio automatico com o Windows configurado."`,
    `    }`,
    ``,
    `    $UninstallKeyPath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ZapSaaSPro-" + $Slug`,
    `    New-Item -Path $UninstallKeyPath -Force | Out-Null`,
    `    $UninstallPs1Path = Join-Path $InstallDir "uninstall.ps1"`,
    `    $UninstallCmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $UninstallPs1Path + '"'`,
    `    $QuietUninstallCmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $UninstallPs1Path + '" -Silent'`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "DisplayName" -Value ("ZapSaaSPro Desktop - " + $CompanyName)`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "Publisher" -Value "ZapSaaSPro"`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "DisplayVersion" -Value "4.0.0"`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "DisplayIcon" -Value $IconPath`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "InstallLocation" -Value $InstallDir`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "UninstallString" -Value $UninstallCmd`,
    `    Set-ItemProperty -Path $UninstallKeyPath -Name "QuietUninstallString" -Value $QuietUninstallCmd`,
    `    New-ItemProperty -Path $UninstallKeyPath -Name "NoModify" -Value 1 -PropertyType DWord -Force | Out-Null`,
    `    New-ItemProperty -Path $UninstallKeyPath -Name "NoRepair" -Value 1 -PropertyType DWord -Force | Out-Null`,
    `    New-ItemProperty -Path $UninstallKeyPath -Name "EstimatedSize" -Value 18500 -PropertyType DWord -Force | Out-Null`,
    `    Log "Registro oficial em Aplicativos Instalados do Windows concluido."`,
    ``,
    `    if (-not $isLocalOnly) {`,
    `      try {`,
    `        $hb = @{ tenantId = $TenantId; licenseKey = $LicenseKey; installSerial = $InstallSerial; agentVersion = "4.0.0-win-tray" } | ConvertTo-Json`,
    `        Invoke-RestMethod -Uri ($CloudApiUrl + "/api/telemetry/heartbeat") -Method Post -ContentType "application/json" -Body $hb -TimeoutSec 8 | Out-Null`,
    `        Log "Ativacao confirmada no servidor ZapSaaSPro."`,
    `      } catch {}`,
    `    }`,
    ``,
    `    # Launch background Tray app immediately (zero console window!) and wait for local HTTP panel`,
    `    Start-Process -FilePath "wscript.exe" -ArgumentList ("//B //Nologo \`"" + $LauncherPath + "\`"") -WorkingDirectory $InstallDir`,
    `    $PortFile = Join-Path $InstallDir "runtime-port.txt"`,
    `    $resolvedPort = $AppPort`,
    `    for ($waitIdx = 0; $waitIdx -lt 24; $waitIdx++) {`,
    `      Start-Sleep -Milliseconds 500`,
    `      if (Test-Path $PortFile) {`,
    `        $pTxt = (Get-Content -Raw $PortFile).Trim()`,
    `        if ($pTxt -match '^\\d+$') { $resolvedPort = [int]$pTxt }`,
    `      }`,
    `      try {`,
    `        $stProbe = Invoke-RestMethod -Uri ("http://127.0.0.1:" + $resolvedPort + "/api/status") -TimeoutSec 2`,
    `        if ($stProbe) { break }`,
    `      } catch {}`,
    `    }`,
    `    $Sync.LaunchUrl = "http://127.0.0.1:" + $resolvedPort + "/painel"`,
    ``,
    `    $Sync.TargetPercent = 100`,
    `    $Sync.Headline = "Tudo prontinho! Seu sistema autonomo esta rodando!"`,
    `    $Sync.Subline = "Clique abaixo para abrir o Painel CRM/IA e conectar seu WhatsApp"`,
    `    $Sync.Done = $true`,
    `    Log ("Painel local respondendo em " + $Sync.LaunchUrl)`,
    `  } catch {`,
    `    $Sync.Failed = $true`,
    `    $Sync.Done = $true`,
    `    $Sync.ErrorMsg = $_.Exception.Message`,
    `    $Sync.Headline = "Ops! Os mascotes encontraram um obstaculo"`,
    `    $Sync.Subline = $_.Exception.Message`,
    `    Log ("ERRO: " + $_.Exception.Message)`,
    `  }`,
    `}`,
    ``,
    `$SafeZspKeyB64 = if ($ZspBundleKeyB64) { $ZspBundleKeyB64 } else { "" }`,
    `$PsWorker = [PowerShell]::Create()`,
    `[void]$PsWorker.AddScript($WorkerScript)`,
    `[void]$PsWorker.AddArgument($Sync)`,
    `[void]$PsWorker.AddArgument($Bundle)`,
    `[void]$PsWorker.AddArgument($SafeZspKeyB64)`,
    `[void]$PsWorker.AddArgument($TenantId)`,
    `[void]$PsWorker.AddArgument($CompanyName)`,
    `[void]$PsWorker.AddArgument($InstallSerial)`,
    `[void]$PsWorker.AddArgument($LicenseKey)`,
    `[void]$PsWorker.AddArgument($OfflineSeal)`,
    `[void]$PsWorker.AddArgument($StandaloneMode)`,
    `[void]$PsWorker.AddArgument($CloudApiUrl)`,
    `[void]$PsWorker.AddArgument($AppPort)`,
    `[void]$PsWorker.AddArgument($GraceHours)`,
    `[void]$PsWorker.AddArgument($Slug)`,
    `[void]$PsWorker.AddArgument($InstallDir)`,
    `$WorkerHandle = $PsWorker.BeginInvoke()`,
    ``,
    `# Smooth 55ms Animation & State Sync Timer`,
    `$AnimTimer = New-Object System.Windows.Forms.Timer`,
    `$AnimTimer.Interval = 55`,
    `$script:LastLogCount = 0`,
    `$AnimTimer.Add_Tick({`,
    `  $script:Tick++`,
    `  $target = [double]$Sync.TargetPercent`,
    `  if ($script:DisplayPct -lt $target) {`,
    `    $script:DisplayPct = [Math]::Min($target, $script:DisplayPct + [Math]::Max(0.45, ($target - $script:DisplayPct) * 0.14))`,
    `  }`,
    `  $LblHeadline.Text = $Sync.Headline`,
    `  $LblSubline.Text = $Sync.Subline`,
    `  $LblPct.Text = ([int][Math]::Round($script:DisplayPct)).ToString() + "%"`,
    `  $stepNum = if ($Sync.Done -and -not $Sync.Failed) { 4 } elseif ($script:DisplayPct -ge 82) { 3 } elseif ($script:DisplayPct -ge 30) { 2 } else { 1 }`,
    `  for ($si = 0; $si -lt 3; $si++) {`,
    `    if ($stepNum -gt ($si + 1)) {`,
    `      $StepLabels[$si].BackColor = [System.Drawing.Color]::FromArgb(209, 250, 229)`,
    `      $StepLabels[$si].ForeColor = [System.Drawing.Color]::FromArgb(6, 95, 70)`,
    `    } elseif ($stepNum -eq ($si + 1) -and -not $Sync.Failed) {`,
    `      $StepLabels[$si].BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `      $StepLabels[$si].ForeColor = [System.Drawing.Color]::White`,
    `    }`,
    `  }`,
    `  if ($Sync.Logs.Count -ne $script:LastLogCount) {`,
    `    $script:LastLogCount = $Sync.Logs.Count`,
    `    $TxtLog.Text = ($Sync.Logs -join "\`r\`n")`,
    `    $TxtLog.SelectionStart = $TxtLog.Text.Length`,
    `    $TxtLog.ScrollToCaret()`,
    `  }`,
    `  $Stage.Invalidate()`,
    `  $BarPanel.Invalidate()`,
    `  if ($Sync.Done -and -not $BtnClose.Enabled) {`,
    `    $BtnClose.Enabled = $true`,
    `    if ($Sync.Failed) {`,
    `      $BtnClose.Text = "Fechar"`,
    `      $BtnConnect.Visible = $false`,
    `      if (-not $TxtLog.Visible) {`,
    `        $TxtLog.Visible = $true`,
    `        $Form.ClientSize = [System.Drawing.Size]::new(640, 646)`,
    `        $BtnToggleLog.Text = "Ocultar detalhes"`,
    `      }`,
    `    } else {`,
    `      $BtnConnect.Enabled = $true`,
    `      $BtnClose.Text = "Fechar (continuar na bandeja)"`,
    `    }`,
    `  }`,
    `})`,
    `$AnimTimer.Start()`,
    ``,
    `$Form.Add_FormClosed({`,
    `  $AnimTimer.Stop()`,
    `  try { $PsWorker.Dispose() } catch {}`,
    `  try { $WindowIcon.Dispose() } catch {}`,
    `})`,
    ``,
    `[void]$Form.ShowDialog()`,
  ].join('\r\n');
}

export function buildWindowsExeEmbeddedBundle(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
  iconIcoBuffer: Buffer,
  embeddedMeta?: {
    bundledNodeVersion?: string;
    bundledNodeSha256?: string;
    bundledPackageCount?: number;
  },
): WindowsExeEmbeddedBundle {
  const slug = safeSlug(tenant.slug);
  const niche = getNichePreset(tenant.nicheId);
  const standaloneMode = options.standaloneMode !== false;
  const cloudApiUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const portalUrl = standaloneMode || isEphemeralPreviewHost(cloudApiUrl) ? '' : cloudApiUrl;
  const appPort = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3845)));
  const installSerial = resolveTenantInstallSerial(tenant);
  const offlineSeal = computeOfflineSeal(tenant.id, installSerial, tenant.licenseKey);

  const snapshot =
    options.standaloneSnapshot ?? buildFallbackStandaloneSnapshot(tenant, installSerial, standaloneMode);
  const tenantConfigJson = JSON.stringify(snapshot, null, 2);

  const envContent = buildTenantDesktopEnvFile({
    tenant,
    slug,
    installSerial,
    offlineSeal,
    standaloneMode,
    cloudApiUrl,
    portalUrl,
    appPort,
    supabaseUrl: options.supabaseUrl,
    supabaseAnonKey: options.supabaseAnonKey,
  });

  return {
    slug,
    companyName: tenant.companyName,
    tenantId: tenant.id,
    installSerial,
    licenseKey: tenant.licenseKey,
    superAdminUrl: cloudApiUrl,
    appPort,
    standaloneMode,
    envContent,
    tenantConfigJson,
    packageJson: buildLocalAgentPackageJson(slug, tenant.companyName),
    agentMjs: buildLocalAgentMjs(),
    trayPs1: buildWindowsTrayPs1({
      slug,
      companyName: tenant.companyName,
      portalUrl,
      standaloneMode,
      appPort,
    }),
    launcherVbs: buildSilentLauncherVbs(),
    iconIcoBase64: iconIcoBuffer.toString('base64'),
    bundledNodeVersion: embeddedMeta?.bundledNodeVersion,
    bundledNodeSha256: embeddedMeta?.bundledNodeSha256,
    bundledPackageCount: embeddedMeta?.bundledPackageCount,
    guiInstallerPs1: buildAnimatedWindowsGuiInstallerPs1({
      slug,
      companyName: tenant.companyName,
      nicheName: niche.name,
      tenantId: tenant.id,
      installSerial,
      licenseKey: tenant.licenseKey,
      offlineSeal,
      standaloneMode,
      cloudApiUrl,
      appPort,
      graceHours: tenant.graceHours,
      bundledNodeVersion: embeddedMeta?.bundledNodeVersion,
      bundledNodeSha256: embeddedMeta?.bundledNodeSha256,
      bundledPackageCount: embeddedMeta?.bundledPackageCount,
    }),
    uninstallPs1: buildWindowsUninstallPs1({
      slug,
      companyName: tenant.companyName,
      appPort,
    }),
  };
}
