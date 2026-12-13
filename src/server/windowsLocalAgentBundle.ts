import { getNichePreset } from '../shared/niches.js';
import {
  escapePowerShellDoubleQuotesSafe,
  sanitizeSingleLineText,
} from '../shared/securityGuards.js';
import type { TenantInstallerBundleOptions } from '../shared/tenantInstaller.js';
import { resolveTenantInstallSerial, type TenantRecord } from '../shared/tenants.js';

/**
 * Generates all files embedded inside the obfuscated Windows `.exe` installer bundle:
 *  1. `package.json` — valid Node.js ESM project with `"start": "node agent.mjs"` + Baileys WhatsApp runtime
 *  2. `agent.mjs` — real local WhatsApp Multi-Device background service + crisp local QR Web UI + heartbeat
 *  3. `tray.ps1` — native Windows System Tray (`NotifyIcon`) background host with custom mascot `.ico` & menu
 *  4. `ZapSaaSPro-Launcher.vbs` — silent launcher (zero black CMD flash) for Desktop Shortcut & Startup
 *  5. `guiInstaller.ps1` — modern animated Windows Forms GUI installer with Verdinho & Laranjinha mascots
 *     working live, playful Portuguese progress messages, background install worker, and instant Tray launch
 */

export interface WindowsExeEmbeddedBundle {
  slug: string;
  companyName: string;
  tenantId: string;
  installSerial: string;
  licenseKey: string;
  superAdminUrl: string;
  appPort: number;
  envContent: string;
  packageJson: string;
  agentMjs: string;
  trayPs1: string;
  launcherVbs: string;
  iconIcoBase64: string;
  guiInstallerPs1: string;
}

function safeSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'tenant';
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

function buildTenantDesktopEnvFile(params: {
  tenant: TenantRecord;
  slug: string;
  installSerial: string;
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
      version: '3.0.0',
      private: true,
      type: 'module',
      description: `Agente local WhatsApp ZapSaaSPro — ${sanitizeSingleLineText(companyName, 100)}`,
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
  return `import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'auth_info_baileys');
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

const PUBLIC_PORTAL_URL = isEphemeralHost(RAW_PORTAL_URL) ? '' : RAW_PORTAL_URL;

const startedAt = Date.now();
let sock = null;
let reconnectTimer = null;
let activePort = PREFERRED_PORT;
let stopping = false;

const state = {
  status: 'iniciando',
  connected: false,
  phone: '',
  pushName: '',
  qrDataUrl: '',
  lastError: '',
  messagesReceived: 0,
  recentMessages: [],
  lastHeartbeatOk: false,
  lastHeartbeatAt: '',
};

async function sendHeartbeat() {
  if (!CLOUD_API_URL || !LICENSE_KEY || isEphemeralHost(CLOUD_API_URL)) return;
  try {
    const res = await fetch(\`\${CLOUD_API_URL}/api/telemetry/heartbeat\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantId: TENANT_ID,
        licenseKey: LICENSE_KEY,
        installSerial: INSTALL_SERIAL,
        activeSessions: state.connected ? 1 : 0,
        agentVersion: '3.1.0-win-tray',
      }),
      signal: AbortSignal.timeout(8000),
    });
    state.lastHeartbeatOk = res.ok;
    state.lastHeartbeatAt = new Date().toISOString();
  } catch {
    state.lastHeartbeatOk = false;
  }
}

async function startWhatsApp() {
  if (stopping) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try {
      sock.ev.removeAllListeners();
      sock.end(undefined);
    } catch {
      // ignore
    }
    sock = null;
  }

  state.status = 'conectando';
  state.connected = false;
  state.lastError = '';

  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    const { state: authState, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    sock = makeWASocket({
      auth: authState,
      ...(version ? { version } : {}),
      logger: pino({ level: 'silent' }),
      browser: Browsers.windows('ZapSaaSPro Desktop'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrDataUrl = await QRCode.toDataURL(qr, { width: 290, margin: 2 });
          state.status = 'aguardando_qr';
          state.connected = false;
        } catch (err) {
          state.lastError = err instanceof Error ? err.message : 'Falha ao gerar QR Code.';
        }
      }

      if (connection === 'open') {
        state.connected = true;
        state.status = 'conectado';
        state.qrDataUrl = '';
        state.lastError = '';
        const rawId = sock?.user?.id || '';
        state.phone = rawId.split(':')[0].split('@')[0] || '';
        state.pushName = sock?.user?.name || COMPANY_NAME;
        void sendHeartbeat();
      }

      if (connection === 'close') {
        state.connected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        if (loggedOut) {
          state.status = 'desconectado';
          state.qrDataUrl = '';
          state.phone = '';
          state.lastError = 'Sessao desconectada no celular. Clique em Gerar Novo QR para reconectar.';
          try {
            fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          } catch {
            // ignore
          }
        } else if (!stopping) {
          state.status = 'reconectando';
          reconnectTimer = setTimeout(() => void startWhatsApp(), 3500);
        }
        void sendHeartbeat();
      }
    });

    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const msg of messages || []) {
        if (!msg.key?.fromMe && msg.message) {
          state.messagesReceived += 1;
          const jid = msg.key?.remoteJid || '';
          const sender = jid.split('@')[0] || 'Contato';
          const text =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message.imageMessage?.caption ||
            msg.message.videoMessage?.caption ||
            '[Midia / Audio recebido]';
          state.recentMessages.unshift({
            sender,
            name: msg.pushName || sender,
            text: String(text).slice(0, 180),
            at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          });
          if (state.recentMessages.length > 30) state.recentMessages.length = 30;
        }
      }
    });
  } catch (err) {
    state.status = 'erro';
    state.lastError = err instanceof Error ? err.message : 'Erro ao iniciar motor WhatsApp.';
    if (!stopping) {
      reconnectTimer = setTimeout(() => void startWhatsApp(), 6000);
    }
  }
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLocalUiHtml(view) {
  const safeCompany = escapeHtml(COMPANY_NAME);
  const safeSerial = escapeHtml(INSTALL_SERIAL);
  const safeLicense = escapeHtml(LICENSE_KEY);
  const safeExternalPortal = PUBLIC_PORTAL_URL ? escapeHtml(\`\${PUBLIC_PORTAL_URL}/app\`) : '';
  const isPanel = view === 'painel';
  const primaryNavBtn = isPanel
    ? '<a class="btn btn-outline" href="/">Tela de Conexao / QR</a>'
    : '<a class="btn btn-primary" href="/painel">Abrir Painel Local</a>';
  const externalBtn = safeExternalPortal
    ? \`<a class="btn btn-outline" href="\${safeExternalPortal}" target="_blank" rel="noreferrer">Portal Web</a>\`
    : '';

  return \`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>ZapSaaSPro — \${safeCompany}</title>
<style>
  *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
  body{margin:0;min-height:100vh;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;padding:24px}
  .card{width:100%;max-width:\${isPanel ? '760px' : '560px'};background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(15,23,42,.08)}
  .hero{background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
  .hero h1{margin:0;font-size:18px;font-weight:700}
  .hero p{margin:4px 0 0;font-size:12px;opacity:.92}
  .mascots{display:flex;align-items:center;gap:6px;flex-shrink:0}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
  .m1{animation:bob 1.8s ease-in-out infinite}
  .m2{animation:bob 1.8s ease-in-out .35s infinite}
  .body{padding:24px;display:grid;gap:18px}
  .status-box{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;font-size:13px}
  .dot{width:10px;height:10px;border-radius:999px;display:inline-block;margin-right:8px}
  .dot.ok{background:#10b981}.dot.wait{background:#f59e0b}.dot.err{background:#ef4444}
  .qr-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px;padding:18px;border:1px dashed #cbd5e1;border-radius:12px;background:#fcfdfd;text-align:center}
  .qr-wrap img{width:240px;height:240px;border-radius:10px;border:1px solid #e2e8f0;background:#fff;padding:8px}
  .kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px}
  .kpi span{display:block;font-size:11px;color:#64748b}
  .kpi strong{display:block;margin-top:4px;font-size:18px;color:#0f172a;font-variant-numeric:tabular-nums}
  .feed{border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#fff}
  .feed-head{padding:10px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;color:#334155;display:flex;justify-content:space-between}
  .feed-list{max-height:240px;overflow-y:auto;divide-y:1px solid #f1f5f9}
  .msg-row{padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:12px}
  .msg-row:last-child{border-bottom:0}
  .msg-meta{display:flex;justify-content:space-between;color:#64748b;font-size:11px;margin-bottom:3px}
  .msg-meta b{color:#0f172a}
  .creds{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12px}
  .cred{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px}
  .cred span{display:block;font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}
  .cred strong{display:block;margin-top:3px;font-family:ui-monospace,Consolas,monospace;color:#0f172a}
  .actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center}
  button,a.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 16px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none;border:1px solid transparent}
  .btn-primary{background:#047857;color:#fff}.btn-primary:hover{background:#065f46}
  .btn-outline{background:#fff;color:#334155;border-color:#cbd5e1}.btn-outline:hover{background:#f1f5f9}
  .btn-danger{background:#fff;color:#b91c1c;border-color:#fecaca}.btn-danger:hover{background:#fef2f2}
  .hint{font-size:11px;color:#64748b;text-align:center;margin:0}
</style>
</head>
<body>
<div class="card">
  <div class="hero">
    <div>
      <h1>\${safeCompany}</h1>
      <p>\${isPanel ? 'Painel Local do Agente WhatsApp · Monitoramento em Tempo Real' : 'Agente WhatsApp em segundo plano · Rodando na bandeja do Windows'}</p>
    </div>
    <div class="mascots" aria-hidden="true">
      <svg class="m1" width="44" height="44" viewBox="0 0 64 64"><circle cx="32" cy="34" r="22" fill="#34d399" stroke="#fff" stroke-width="3"/><circle cx="24" cy="30" r="5" fill="#fff"/><circle cx="40" cy="30" r="5" fill="#fff"/><circle cx="25" cy="30" r="2.6" fill="#0f172a"/><circle cx="41" cy="30" r="2.6" fill="#0f172a"/><path d="M24 41 Q32 48 40 41" fill="none" stroke="#064e3b" stroke-width="3" stroke-linecap="round"/></svg>
      <svg class="m2" width="38" height="38" viewBox="0 0 64 64"><circle cx="32" cy="34" r="20" fill="#fb923c" stroke="#fff" stroke-width="3"/><circle cx="32" cy="30" r="6" fill="#fff"/><circle cx="33" cy="30" r="3" fill="#0f172a"/><path d="M25 42 Q32 47 39 42" fill="none" stroke="#7c2d12" stroke-width="3" stroke-linecap="round"/></svg>
    </div>
  </div>
  <div class="body">
    <div class="status-box">
      <div><span id="dot" class="dot wait"></span><strong id="statusText">Iniciando motor WhatsApp...</strong></div>
      <span id="uptime" style="font-family:monospace;color:#64748b;font-size:12px">0s</span>
    </div>
    \${isPanel ? \`
    <div class="kpis">
      <div class="kpi"><span>Numero Conectado</span><strong id="kpiPhone">-</strong></div>
      <div class="kpi"><span>Mensagens Recebidas</span><strong id="kpiMsgs">0</strong></div>
      <div class="kpi"><span>Porta Local Ativa</span><strong id="kpiPort">-</strong></div>
    </div>
    <div class="feed">
      <div class="feed-head"><span>Mensagens Recebidas ao Vivo</span><span id="feedCount">0 registros</span></div>
      <div class="feed-list" id="feedList"><div class="msg-row" style="color:#64748b;text-align:center">Aguardando novas mensagens no WhatsApp...</div></div>
    </div>
    \` : \`
    <div class="qr-wrap" id="qrArea">
      <p style="margin:0;font-size:13px;color:#475569">Verdinho e Laranjinha estao preparando seu QR Code...</p>
    </div>
    \`}
    <div class="creds">
      <div class="cred"><span>Serial de Instalacao</span><strong>\${safeSerial}</strong></div>
      <div class="cred"><span>Licenca Vinculada</span><strong>\${safeLicense}</strong></div>
    </div>
    <div class="actions">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-outline" onclick="reconnectWa()">Novo QR / Reconectar</button>
        <button class="btn-danger" onclick="logoutWa()">Desconectar</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        \${externalBtn}
        \${primaryNavBtn}
      </div>
    </div>
    <p class="hint">Voce pode fechar esta aba: o agente continua ativo na bandeja do Windows (icone perto do relogio).</p>
  </div>
</div>
<script>
const IS_PANEL = \${isPanel ? 'true' : 'false'};
function esc(v){return String(v||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
async function poll() {
  try {
    const r = await fetch('/api/status');
    const s = await r.json();
    const dot = document.getElementById('dot');
    const st = document.getElementById('statusText');
    const up = document.getElementById('uptime');
    up.textContent = s.uptimeSec + 's online';
    if (s.connected) {
      dot.className = 'dot ok';
      st.textContent = 'WhatsApp Conectado (' + (s.phone || 'Ativo') + ')';
    } else if (s.qrDataUrl) {
      dot.className = 'dot wait';
      st.textContent = 'Escaneie o QR Code no WhatsApp';
    } else {
      dot.className = s.status === 'erro' ? 'dot err' : 'dot wait';
      st.textContent = s.status === 'reconectando' ? 'Reconectando ao WhatsApp...' : (s.lastError || 'Preparando conexao WhatsApp...');
    }
    if (IS_PANEL) {
      document.getElementById('kpiPhone').textContent = s.connected ? (s.phone || 'Online') : 'Offline';
      document.getElementById('kpiMsgs').textContent = String(s.messagesReceived || 0);
      document.getElementById('kpiPort').textContent = '127.0.0.1:' + s.port;
      const list = Array.isArray(s.recentMessages) ? s.recentMessages : [];
      document.getElementById('feedCount').textContent = list.length + ' recentes';
      const el = document.getElementById('feedList');
      if (list.length === 0) {
        el.innerHTML = '<div class="msg-row" style="color:#64748b;text-align:center">Nenhuma mensagem recebida ainda nesta sessao.</div>';
      } else {
        el.innerHTML = list.map((m) => '<div class="msg-row"><div class="msg-meta"><b>' + esc(m.name) + ' (' + esc(m.sender) + ')</b><span>' + esc(m.at) + '</span></div><div>' + esc(m.text) + '</div></div>').join('');
      }
    } else {
      const qr = document.getElementById('qrArea');
      if (s.connected) {
        qr.innerHTML = '<div style="font-size:40px">&#9989;</div><strong style="font-size:16px;color:#047857">Tudo conectado e rodando em segundo plano!</strong><p style="margin:0;font-size:13px;color:#475569">Numero: <b>' + esc(s.phone || '-') + '</b> · ' + esc(s.pushName || '') + '<br/>Mensagens recebidas nesta sessao: <b>' + Number(s.messagesReceived || 0) + '</b></p>';
      } else if (s.qrDataUrl) {
        qr.innerHTML = '<img src="' + s.qrDataUrl + '" alt="QR Code WhatsApp" /><p style="margin:0;font-size:12px;color:#475569">Abra o WhatsApp no celular → <b>Dispositivos conectados</b> → <b>Conectar dispositivo</b></p>';
      } else {
        qr.innerHTML = '<p style="margin:0;font-size:13px;color:#475569">' + esc(s.lastError || 'Verdinho e Laranjinha estao ligando os cabos do WhatsApp...') + '</p>';
      }
    }
  } catch {}
}
async function reconnectWa(){ await fetch('/api/reconnect',{method:'POST'}); poll(); }
async function logoutWa(){ await fetch('/api/logout',{method:'POST'}); poll(); }
poll();
setInterval(poll, 2500);
</script>
</body>
</html>\`;
}

const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  res.setHeader('Cache-Control', 'no-store');

  if (url === '/api/status' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      ...state,
      companyName: COMPANY_NAME,
      installSerial: INSTALL_SERIAL,
      licenseKey: LICENSE_KEY,
      port: activePort,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    }));
    return;
  }

  if (url === '/api/reconnect' && req.method === 'POST') {
    void startWhatsApp();
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (url === '/api/logout' && req.method === 'POST') {
    try {
      if (sock) await sock.logout();
    } catch {
      // ignore
    }
    try {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {
      // ignore
    }
    state.connected = false;
    state.phone = '';
    state.qrDataUrl = '';
    void startWhatsApp();
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (url === '/api/shutdown' && req.method === 'POST') {
    stopping = true;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
    setTimeout(() => process.exit(0), 250);
    return;
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(renderLocalUiHtml(url === '/painel' ? 'painel' : 'qr'));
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
    void startWhatsApp();
  });
}

listenWithFallback(PREFERRED_PORT, 15);
`;
}

function buildWindowsTrayPs1(params: {
  slug: string;
  companyName: string;
  portalUrl: string;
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
    ``,
    `$InstallDir = Split-Path -Parent $MyInvocation.MyCommand.Path`,
    `$CompanyName = "${safeCompany}"`,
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
    `    if ($txt -match '^\\d+$') { return [int]$txt }`,
    `  }`,
    `  return $DefaultPort`,
    `}`,
    ``,
    `# Single-instance guard: if already running in tray, just open WhatsApp QR window`,
    `$createdNew = $false`,
    `$mutex = New-Object System.Threading.Mutex($true, "Global\\ZapSaaSProTray_${safeSlugStr}", [ref]$createdNew)`,
    `if (-not $createdNew) {`,
    `  $p = Get-AgentPort`,
    `  Start-Process "http://127.0.0.1:$p"`,
    `  exit 0`,
    `}`,
    ``,
    `# Refresh PATH so node.exe is found even right after WinGet installation`,
    `$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`,
    ``,
    `$script:NodeProc = $null`,
    `function Start-NodeAgent {`,
    `  if ($script:NodeProc -and -not $script:NodeProc.HasExited) { return }`,
    `  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue`,
    `  if (-not $nodeCmd) { return }`,
    `  $psi = New-Object System.Diagnostics.ProcessStartInfo`,
    `  $psi.FileName = $nodeCmd.Source`,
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
    `if (Test-Path $IconFile) {`,
    `  $notify.Icon = New-Object System.Drawing.Icon($IconFile)`,
    `} else {`,
    `  $notify.Icon = [System.Drawing.SystemIcons]::Application`,
    `}`,
    `$notify.Text = ("ZapSaaSPro - " + $CompanyName).Substring(0, [Math]::Min(63, ("ZapSaaSPro - " + $CompanyName).Length))`,
    `$notify.Visible = $true`,
    ``,
    `$menu = New-Object System.Windows.Forms.ContextMenuStrip`,
    `$itemStatus = $menu.Items.Add("Status: Iniciando motor WhatsApp...")`,
    `$itemStatus.Enabled = $false`,
    `[void]$menu.Items.Add("-")`,
    `$itemQr = $menu.Items.Add("Conectar WhatsApp (QR Code)")`,
    `$itemPanel = $menu.Items.Add("Abrir Painel Local")`,
    `$itemReconnect = $menu.Items.Add("Reiniciar Conexao WhatsApp")`,
    `[void]$menu.Items.Add("-")`,
    `$itemAutoStart = New-Object System.Windows.Forms.ToolStripMenuItem("Iniciar com o Windows")`,
    `$itemAutoStart.CheckOnClick = $true`,
    `$existingRun = Get-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue`,
    `$itemAutoStart.Checked = [bool]$existingRun`,
    `[void]$menu.Items.Add($itemAutoStart)`,
    `[void]$menu.Items.Add("-")`,
    `$itemExit = $menu.Items.Add("Encerrar Agente ZapSaaSPro")`,
    ``,
    `$itemQr.Add_Click({ Start-Process ("http://127.0.0.1:" + (Get-AgentPort)) })`,
    `$itemPanel.Add_Click({`,
    `  if ($PortalUrl) { Start-Process ($PortalUrl + "/app") } else { Start-Process ("http://127.0.0.1:" + (Get-AgentPort) + "/painel") }`,
    `})`,
    `$itemReconnect.Add_Click({`,
    `  try { Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/reconnect") -Method Post -TimeoutSec 3 | Out-Null } catch { Start-NodeAgent }`,
    `})`,
    `$itemAutoStart.Add_Click({`,
    `  if ($itemAutoStart.Checked) {`,
    `    Set-ItemProperty -Path $RunKeyPath -Name $RunValueName -Value ("wscript.exe //B //Nologo \`"" + $LauncherVbs + "\`"")`,
    `  } else {`,
    `    Remove-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue`,
    `  }`,
    `})`,
    `$itemExit.Add_Click({`,
    `  try { Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/shutdown") -Method Post -TimeoutSec 2 | Out-Null } catch {}`,
    `  if ($script:NodeProc -and -not $script:NodeProc.HasExited) { try { $script:NodeProc.Kill() } catch {} }`,
    `  $notify.Visible = $false`,
    `  $notify.Dispose()`,
    `  [System.Windows.Forms.Application]::Exit()`,
    `})`,
    ``,
    `$notify.ContextMenuStrip = $menu`,
    `$notify.Add_DoubleClick({ Start-Process ("http://127.0.0.1:" + (Get-AgentPort)) })`,
    `$notify.Add_BalloonTipClicked({ Start-Process ("http://127.0.0.1:" + (Get-AgentPort)) })`,
    `$notify.ShowBalloonTip(4500, "ZapSaaSPro ativo na bandeja!", "Verdinho e Laranjinha estao rodando em segundo plano. Clique aqui para conectar o WhatsApp.", [System.Windows.Forms.ToolTipIcon]::Info)`,
    ``,
    `# Keep agent alive & update tray status every 5 seconds`,
    `$pollTimer = New-Object System.Windows.Forms.Timer`,
    `$pollTimer.Interval = 5000`,
    `$pollTimer.Add_Tick({`,
    `  Start-NodeAgent`,
    `  try {`,
    `    $st = Invoke-RestMethod -Uri ("http://127.0.0.1:" + (Get-AgentPort) + "/api/status") -TimeoutSec 2`,
    `    if ($st.connected) {`,
    `      $itemStatus.Text = "WhatsApp Conectado (" + $st.phone + ")"`,
    `      $tip = "ZapSaaSPro - Conectado (" + $st.phone + ")"`,
    `    } elseif ($st.qrDataUrl) {`,
    `      $itemStatus.Text = "Aguardando leitura do QR Code"`,
    `      $tip = "ZapSaaSPro - Clique para escanear QR"`,
    `    } else {`,
    `      $itemStatus.Text = "Motor WhatsApp: " + $st.status`,
    `      $tip = "ZapSaaSPro - Conectando..."`,
    `    }`,
    `    $notify.Text = $tip.Substring(0, [Math]::Min(63, $tip.Length))`,
    `  } catch {`,
    `    $itemStatus.Text = "Inicializando motor local..."`,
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

/**
 * Builds the modern, animated Windows Forms GUI Installer script featuring Verdinho & Laranjinha
 * mascots working live, playful Portuguese sayings, background Runspace installation,
 * custom `.ico` desktop shortcut, Windows System Tray launch, and direct WhatsApp QR button!
 */
function buildAnimatedWindowsGuiInstallerPs1(params: {
  slug: string;
  companyName: string;
  nicheName: string;
  tenantId: string;
  installSerial: string;
  licenseKey: string;
  cloudApiUrl: string;
  appPort: number;
  graceHours: number;
}): string {
  const safeCompany = escapePowerShellDoubleQuotesSafe(params.companyName, 120);
  const safeNiche = escapePowerShellDoubleQuotesSafe(params.nicheName, 80);
  const safeTenantId = escapePowerShellDoubleQuotesSafe(params.tenantId, 80);
  const safeSerial = escapePowerShellDoubleQuotesSafe(params.installSerial, 80);
  const safeLicense = escapePowerShellDoubleQuotesSafe(params.licenseKey, 120);
  const safeUrl = escapePowerShellDoubleQuotesSafe(params.cloudApiUrl, 300);
  const safeSlugStr = safeSlug(params.slug);

  // Expects `$Bundle` object in scope (provided by Layer-2 in-memory unpacker from ZSPB!)
  return [
    `$ErrorActionPreference = "Stop"`,
    `Add-Type -AssemblyName System.Windows.Forms`,
    `Add-Type -AssemblyName System.Drawing`,
    `[System.Windows.Forms.Application]::EnableVisualStyles()`,
    ``,
    `$TenantId      = "${safeTenantId}"`,
    `$CompanyName   = "${safeCompany}"`,
    `$NicheName     = "${safeNiche}"`,
    `$InstallSerial = "${safeSerial}"`,
    `$LicenseKey    = "${safeLicense}"`,
    `$CloudApiUrl   = "${safeUrl}"`,
    `$AppPort       = ${params.appPort}`,
    `$GraceHours    = ${Math.max(0, Math.round(params.graceHours))}`,
    `$Slug          = "${safeSlugStr}"`,
    `$InstallDir    = Join-Path $env:LOCALAPPDATA ("ZapSaaSPro\\" + $Slug)`,
    ``,
    `# Shared thread-safe state between background installer runspace and animated UI thread`,
    `$Sync = [Hashtable]::Synchronized(@{`,
    `  TargetPercent = 8`,
    `  Phase = "Validando acesso"`,
    `  Headline = "Opa! Verdinho e Laranjinha vestiram o capacete..."`,
    `  Subline = "Conferindo sua Serial e Licenca no QG do ZapSaaSPro"`,
    `  Done = $false`,
    `  Failed = $false`,
    `  ErrorMsg = ""`,
    `  LaunchUrl = "http://127.0.0.1:$AppPort"`,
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
    `$Form.Text = "Instalador ZapSaaSPro — " + $CompanyName`,
    `$Form.ClientSize = New-Object System.Drawing.Size(640, 470)`,
    `$Form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen`,
    `$Form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog`,
    `$Form.MaximizeBox = $false`,
    `$Form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)`,
    `$Form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)`,
    `$Form.Icon = $WindowIcon`,
    ``,
    `# Top Emerald Brand Header`,
    `$Header = New-Object System.Windows.Forms.Panel`,
    `$Header.Location = New-Object System.Drawing.Point(0, 0)`,
    `$Header.Size = New-Object System.Drawing.Size(640, 74)`,
    `$Header.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$Form.Controls.Add($Header)`,
    ``,
    `$LblBrand = New-Object System.Windows.Forms.Label`,
    `$LblBrand.Text = "ZapSaaSPro Desktop · " + $CompanyName`,
    `$LblBrand.ForeColor = [System.Drawing.Color]::White`,
    `$LblBrand.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 13.5)`,
    `$LblBrand.Location = New-Object System.Drawing.Point(22, 14)`,
    `$LblBrand.Size = New-Object System.Drawing.Size(596, 30)`,
    `$Header.Controls.Add($LblBrand)`,
    ``,
    `$LblMeta = New-Object System.Windows.Forms.Label`,
    `$LblMeta.Text = "Serial: " + $InstallSerial + "   |   Licenca: " + $LicenseKey`,
    `$LblMeta.ForeColor = [System.Drawing.Color]::FromArgb(209, 250, 229)`,
    `$LblMeta.Font = New-Object System.Drawing.Font("Consolas", 8.5)`,
    `$LblMeta.Location = New-Object System.Drawing.Point(23, 44)`,
    `$LblMeta.Size = New-Object System.Drawing.Size(580, 18)`,
    `$Header.Controls.Add($LblMeta)`,
    ``,
    `# Animated Mascot Workshop Stage (Double-Buffered GDI+ Canvas)`,
    `$Stage = New-Object System.Windows.Forms.Panel`,
    `$Stage.Location = New-Object System.Drawing.Point(22, 90)`,
    `$Stage.Size = New-Object System.Drawing.Size(596, 178)`,
    `$Stage.BackColor = [System.Drawing.Color]::White`,
    `$Stage.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($Stage, $true, $null)`,
    `$Form.Controls.Add($Stage)`,
    ``,
    `# Playful Headline + Subline`,
    `$LblHeadline = New-Object System.Windows.Forms.Label`,
    `$LblHeadline.Text = $Sync.Headline`,
    `$LblHeadline.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 11.5)`,
    `$LblHeadline.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)`,
    `$LblHeadline.Location = New-Object System.Drawing.Point(22, 280)`,
    `$LblHeadline.Size = New-Object System.Drawing.Size(596, 26)`,
    `$Form.Controls.Add($LblHeadline)`,
    ``,
    `$LblSubline = New-Object System.Windows.Forms.Label`,
    `$LblSubline.Text = $Sync.Subline`,
    `$LblSubline.Font = New-Object System.Drawing.Font("Segoe UI", 9)`,
    `$LblSubline.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)`,
    `$LblSubline.Location = New-Object System.Drawing.Point(22, 306)`,
    `$LblSubline.Size = New-Object System.Drawing.Size(500, 20)`,
    `$Form.Controls.Add($LblSubline)`,
    ``,
    `$LblPct = New-Object System.Windows.Forms.Label`,
    `$LblPct.Text = "8%"`,
    `$LblPct.Font = New-Object System.Drawing.Font("Consolas", 10.5, [System.Drawing.FontStyle]::Bold)`,
    `$LblPct.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$LblPct.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight`,
    `$LblPct.Location = New-Object System.Drawing.Point(530, 304)`,
    `$LblPct.Size = New-Object System.Drawing.Size(88, 22)`,
    `$Form.Controls.Add($LblPct)`,
    ``,
    `# Custom Smooth Progress Bar`,
    `$BarPanel = New-Object System.Windows.Forms.Panel`,
    `$BarPanel.Location = New-Object System.Drawing.Point(22, 334)`,
    `$BarPanel.Size = New-Object System.Drawing.Size(596, 18)`,
    `$BarPanel.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `$BarPanel.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($BarPanel, $true, $null)`,
    `$Form.Controls.Add($BarPanel)`,
    ``,
    `# Startup Checkbox + Details Toggle`,
    `$ChkAutoStart = New-Object System.Windows.Forms.CheckBox`,
    `$ChkAutoStart.Text = "Iniciar com o Windows e manter ativo na bandeja (recomendado)"`,
    `$ChkAutoStart.Checked = $true`,
    `$ChkAutoStart.Location = New-Object System.Drawing.Point(22, 366)`,
    `$ChkAutoStart.Size = New-Object System.Drawing.Size(455, 22)`,
    `$ChkAutoStart.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)`,
    `$ChkAutoStart.Add_CheckedChanged({ $Sync.AutoStart = $ChkAutoStart.Checked })`,
    `$Form.Controls.Add($ChkAutoStart)`,
    ``,
    `$BtnToggleLog = New-Object System.Windows.Forms.LinkLabel`,
    `$BtnToggleLog.Text = "Ver detalhes"`,
    `$BtnToggleLog.LinkColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$BtnToggleLog.Location = New-Object System.Drawing.Point(488, 368)`,
    `$BtnToggleLog.Size = New-Object System.Drawing.Size(130, 22)`,
    `$BtnToggleLog.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight`,
    `$Form.Controls.Add($BtnToggleLog)`,
    ``,
    `# Expandable Technical Log`,
    `$TxtLog = New-Object System.Windows.Forms.TextBox`,
    `$TxtLog.Multiline = $true`,
    `$TxtLog.ReadOnly = $true`,
    `$TxtLog.ScrollBars = "Vertical"`,
    `$TxtLog.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)`,
    `$TxtLog.ForeColor = [System.Drawing.Color]::FromArgb(226, 232, 240)`,
    `$TxtLog.Font = New-Object System.Drawing.Font("Consolas", 8.5)`,
    `$TxtLog.Location = New-Object System.Drawing.Point(22, 466)`,
    `$TxtLog.Size = New-Object System.Drawing.Size(596, 110)`,
    `$TxtLog.Visible = $false`,
    `$Form.Controls.Add($TxtLog)`,
    ``,
    `$BtnToggleLog.Add_LinkClicked({`,
    `  if ($TxtLog.Visible) {`,
    `    $TxtLog.Visible = $false`,
    `    $Form.ClientSize = New-Object System.Drawing.Size(640, 470)`,
    `    $BtnToggleLog.Text = "Ver detalhes"`,
    `  } else {`,
    `    $TxtLog.Visible = $true`,
    `    $Form.ClientSize = New-Object System.Drawing.Size(640, 592)`,
    `    $BtnToggleLog.Text = "Ocultar detalhes"`,
    `  }`,
    `})`,
    ``,
    `# Footer Action Buttons`,
    `$BtnConnect = New-Object System.Windows.Forms.Button`,
    `$BtnConnect.Text = "Conectar WhatsApp Agora (QR Code)"`,
    `$BtnConnect.Enabled = $false`,
    `$BtnConnect.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)`,
    `$BtnConnect.ForeColor = [System.Drawing.Color]::White`,
    `$BtnConnect.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat`,
    `$BtnConnect.FlatAppearance.BorderSize = 0`,
    `$BtnConnect.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 9.5)`,
    `$BtnConnect.Location = New-Object System.Drawing.Point(22, 404)`,
    `$BtnConnect.Size = New-Object System.Drawing.Size(270, 38)`,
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
    `$BtnClose.Location = New-Object System.Drawing.Point(306, 404)`,
    `$BtnClose.Size = New-Object System.Drawing.Size(312, 38)`,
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
    `  param($Sync, $Bundle, $TenantId, $CompanyName, $InstallSerial, $LicenseKey, $CloudApiUrl, $AppPort, $GraceHours, $Slug, $InstallDir)`,
    `  function Log($msg) { [void]$Sync.Logs.Add(("[" + (Get-Date -Format "HH:mm:ss") + "] " + $msg)) }`,
    `  try {`,
    `    $Sync.TargetPercent = 16`,
    `    $Sync.Headline = "Opa! Verdinho e Laranjinha estao conferindo sua licenca..."`,
    `    $Sync.Subline = "Validando Serial " + $InstallSerial + " no servidor ZapSaaSPro"`,
    `    Log ("Validando licenca " + $LicenseKey + " + serial " + $InstallSerial)`,
    `    try {`,
    `      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `      $body = @{ licenseKey = $LicenseKey; installSerial = $InstallSerial } | ConvertTo-Json`,
    `      $resp = Invoke-RestMethod -Uri ($CloudApiUrl + "/api/licenses/validate") -Method Post -ContentType "application/json" -Headers @{ Accept = "application/json" } -Body $body -TimeoutSec 12`,
    `      $isValidJson = ($resp -is [PSCustomObject]) -and ($null -ne $resp.PSObject.Properties['found']) -and ($null -ne $resp.validation)`,
    `      if ($isValidJson) {`,
    `        if (-not $resp.found -or -not $resp.validation.allowed) {`,
    `          $denyReason = if ($resp.validation.reason) { $resp.validation.reason } else { "Serial ou licenca revogada no servidor." }`,
    `          throw ("Licenca ou serial nao autorizada: " + $denyReason)`,
    `        }`,
    `        Log ("Licenca aprovada -> " + $resp.validation.effectiveStatus + " (" + $resp.validation.daysRemaining + "d restantes)")`,
    `      } else {`,
    `        Log ("Servidor de licencas retornou resposta protegida/nao-JSON. Modo carencia (" + $GraceHours + "h) ativado com Serial e Licenca embarcadas.")`,
    `      }`,
    `    } catch {`,
    `      if ($_.Exception.Message -like "*Licenca ou serial nao autorizada*") { throw }`,
    `      Log ("Servidor de licencas offline agora. Modo carencia (" + $GraceHours + "h) ativado.")`,
    `    }`,
    ``,
    `    $Sync.TargetPercent = 34`,
    `    $Sync.Headline = "Show! Conferindo se o Node.js ta tinindo na sua maquina..."`,
    `    $Sync.Subline = "Verificando ambiente de execucao para o motor WhatsApp local"`,
    `    $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`,
    `    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue`,
    `    if (-not $nodeCmd) {`,
    `      Log "Node.js nao encontrado. Instalando Node.js LTS automaticamente via WinGet..."`,
    `      $Sync.Subline = "Instalando Node.js LTS rapidinho pra voce (pode levar 1 minutinho)..."`,
    `      $pWinget = Start-Process -FilePath "winget" -ArgumentList "install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements" -Wait -PassThru -WindowStyle Hidden`,
    `      $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`,
    `      $nodeCmd = Get-Command node -ErrorAction SilentlyContinue`,
    `      if (-not $nodeCmd) {`,
    `        throw "Node.js 20+ e necessario para rodar o WhatsApp local. Instale em https://nodejs.org e execute novamente."`,
    `      }`,
    `    }`,
    `    Log ("Node.js encontrado em: " + $nodeCmd.Source)`,
    ``,
    `    $Sync.TargetPercent = 54`,
    `    $Sync.Headline = "Quase la! Ligando os cabos e montando a pasta do agente..."`,
    `    $Sync.Subline = "Gravando configuracao, icone mascote e motor WhatsApp em segundo plano"`,
    `    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null`,
    `    [IO.File]::WriteAllText((Join-Path $InstallDir ".env"), $Bundle.envContent, (New-Object System.Text.UTF8Encoding($false)))`,
    `    [IO.File]::WriteAllText((Join-Path $InstallDir "package.json"), $Bundle.packageJson, (New-Object System.Text.UTF8Encoding($false)))`,
    `    [IO.File]::WriteAllText((Join-Path $InstallDir "agent.mjs"), $Bundle.agentMjs, (New-Object System.Text.UTF8Encoding($false)))`,
    `    [IO.File]::WriteAllText((Join-Path $InstallDir "tray.ps1"), $Bundle.trayPs1, (New-Object System.Text.UTF8Encoding($false)))`,
    `    [IO.File]::WriteAllText((Join-Path $InstallDir "ZapSaaSPro-Launcher.vbs"), $Bundle.launcherVbs, (New-Object System.Text.UTF8Encoding($false)))`,
    `    [IO.File]::WriteAllBytes((Join-Path $InstallDir "zapsaaspro.ico"), [Convert]::FromBase64String($Bundle.iconIcoBase64))`,
    `    Log ("Arquivos do agente instalados em " + $InstallDir)`,
    ``,
    `    $Sync.TargetPercent = 76`,
    `    $Sync.Headline = "So falta encaixar as pecas do WhatsApp Multi-Device..."`,
    `    $Sync.Subline = "Baixando motor WhatsApp (Baileys + QR Code) — aguarde so mais um pouquinho"`,
    `    $npmLogFile = Join-Path $InstallDir "install-npm.log"`,
    `    $psiNpm = New-Object System.Diagnostics.ProcessStartInfo`,
    `    $psiNpm.FileName = "cmd.exe"`,
    `    $psiNpm.Arguments = "/c npm install --omit=dev --no-audit --no-fund > install-npm.log 2>&1"`,
    `    $psiNpm.WorkingDirectory = $InstallDir`,
    `    $psiNpm.UseShellExecute = $false`,
    `    $psiNpm.CreateNoWindow = $true`,
    `    $pNpm = [System.Diagnostics.Process]::Start($psiNpm)`,
    `    $pNpm.WaitForExit()`,
    `    if ($pNpm.ExitCode -ne 0) {`,
    `      $tailErr = if (Test-Path $npmLogFile) { ((Get-Content $npmLogFile -Tail 8) -join " | ") } else { "" }`,
    `      if ($tailErr) { Log ("Erro npm: " + $tailErr) }`,
    `      throw ("Falha ao instalar dependencias do WhatsApp local (codigo " + $pNpm.ExitCode + ").")`,
    `    }`,
    `    Log "Dependencias WhatsApp instaladas com sucesso!"`,
    ``,
    `    $Sync.TargetPercent = 91`,
    `    $Sync.Headline = "Apertando os ultimos parafusos e colocando o icone na bandeja!"`,
    `    $Sync.Subline = "Criando atalho bonitao com o mascote e ligando o agente em segundo plano"`,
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
    `    $Shortcut.Description = "Agente WhatsApp ZapSaaSPro (" + $CompanyName + ")"`,
    `    $Shortcut.Save()`,
    `    Log ("Atalho com icone mascote criado em " + $ShortcutPath)`,
    ``,
    `    if ($Sync.AutoStart) {`,
    `      $RunKey = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"`,
    `      Set-ItemProperty -Path $RunKey -Name ("ZapSaaSPro-" + $Slug) -Value ("wscript.exe //B //Nologo \`"" + $LauncherPath + "\`"")`,
    `      Log "Inicio automatico com o Windows configurado."`,
    `    }`,
    ``,
    `    try {`,
    `      $hb = @{ tenantId = $TenantId; licenseKey = $LicenseKey; installSerial = $InstallSerial; agentVersion = "3.1.0-win-tray" } | ConvertTo-Json`,
    `      Invoke-RestMethod -Uri ($CloudApiUrl + "/api/telemetry/heartbeat") -Method Post -ContentType "application/json" -Body $hb -TimeoutSec 8 | Out-Null`,
    `      Log "Ativacao confirmada no servidor ZapSaaSPro."`,
    `    } catch {}`,
    ``,
    `    # Launch background Tray app immediately (zero console window!)`,
    `    Start-Process -FilePath "wscript.exe" -ArgumentList ("//B //Nologo \`"" + $LauncherPath + "\`"") -WorkingDirectory $InstallDir`,
    `    Start-Sleep -Milliseconds 1600`,
    `    $PortFile = Join-Path $InstallDir "runtime-port.txt"`,
    `    if (Test-Path $PortFile) {`,
    `      $pTxt = (Get-Content -Raw $PortFile).Trim()`,
    `      if ($pTxt -match '^\\d+$') { $Sync.LaunchUrl = "http://127.0.0.1:" + $pTxt }`,
    `    }`,
    ``,
    `    $Sync.TargetPercent = 100`,
    `    $Sync.Headline = "Tudo prontinho! Os mascotes ja estao na bandeja do Windows!"`,
    `    $Sync.Subline = "Clique abaixo para escanear o QR Code e conectar seu WhatsApp agora mesmo"`,
    `    $Sync.Done = $true`,
    `    Log "Instalacao concluida com sucesso!"`,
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
    `$PsWorker = [PowerShell]::Create()`,
    `[void]$PsWorker.AddScript($WorkerScript)`,
    `[void]$PsWorker.AddArgument($Sync)`,
    `[void]$PsWorker.AddArgument($Bundle)`,
    `[void]$PsWorker.AddArgument($TenantId)`,
    `[void]$PsWorker.AddArgument($CompanyName)`,
    `[void]$PsWorker.AddArgument($InstallSerial)`,
    `[void]$PsWorker.AddArgument($LicenseKey)`,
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
    `        $Form.ClientSize = New-Object System.Drawing.Size(640, 592)`,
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
): WindowsExeEmbeddedBundle {
  const slug = safeSlug(tenant.slug);
  const niche = getNichePreset(tenant.nicheId);
  const cloudApiUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const portalUrl = isEphemeralPreviewHost(cloudApiUrl) ? '' : cloudApiUrl;
  const appPort = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3845)));
  const installSerial = resolveTenantInstallSerial(tenant);

  const envContent = buildTenantDesktopEnvFile({
    tenant,
    slug,
    installSerial,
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
    envContent,
    packageJson: buildLocalAgentPackageJson(slug, tenant.companyName),
    agentMjs: buildLocalAgentMjs(),
    trayPs1: buildWindowsTrayPs1({
      slug,
      companyName: tenant.companyName,
      portalUrl,
      appPort,
    }),
    launcherVbs: buildSilentLauncherVbs(),
    iconIcoBase64: iconIcoBuffer.toString('base64'),
    guiInstallerPs1: buildAnimatedWindowsGuiInstallerPs1({
      slug,
      companyName: tenant.companyName,
      nicheName: niche.name,
      tenantId: tenant.id,
      installSerial,
      licenseKey: tenant.licenseKey,
      cloudApiUrl,
      appPort,
      graceHours: tenant.graceHours,
    }),
  };
}
