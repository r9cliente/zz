import type { TenantRecord } from '../shared/tenants.js';
import {
  EXTENSION_BRIDGE_SOURCE,
  buildExtensionDownloadFilename,
  buildExtensionManifestV3,
  buildExtensionSidePanelUrl,
  createDefaultBrowserExtensionConfig,
  normalizeBaseOrigin,
  type BrowserExtensionConfig,
} from '../shared/browserExtension.js';
import { renderTenantAppIconPng } from './tenantApkBundle.js';
import { buildZipBuffer, type ZipEntryInput } from './zipBuilder.js';
import { MAX_BRAND_NAME_LENGTH, sanitizeBrandText } from '../shared/tenantBrand.js';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBackgroundJs(config: BrowserExtensionConfig, sidePanelUrl: string): string {
  return `// Service Worker Manifest V3 — ZapSaaSPro WhatsApp Web Extension
const CONFIG = ${JSON.stringify(
    {
      autoOpenOnWhatsAppWeb: config.autoOpenOnWhatsAppWeb,
      autoSyncActiveContact: config.autoSyncActiveContact,
      dockPosition: config.dockPosition,
      panelWidthPx: config.panelWidthPx,
      defaultSection: config.defaultSection,
      sidePanelUrl,
    },
    null,
    2,
  )};

let lastWhatsAppContext = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ zspConfig: CONFIG });
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: false })
      .catch(() => {});
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (!tab.url || !tab.url.startsWith('https://web.whatsapp.com')) return;
  if (info.status === 'complete' && chrome.sidePanel) {
    try {
      await chrome.sidePanel.setOptions({
        tabId,
        path: 'sidepanel.html',
        enabled: true,
      });
    } catch {}
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-zapsaaspro-panel') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  if (tab.url && tab.url.startsWith('https://web.whatsapp.com')) {
    chrome.tabs.sendMessage(tab.id, { type: 'zsp_toggle_overlay' }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'zsp_context_update') {
    lastWhatsAppContext = message.payload || null;
    chrome.storage.local.set({ zspLastContext: lastWhatsAppContext });
    chrome.runtime.sendMessage({ type: 'zsp_context_broadcast', payload: lastWhatsAppContext }).catch(() => {});
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === 'zsp_get_last_context') {
    sendResponse({ ok: true, payload: lastWhatsAppContext });
    return true;
  }

  if (message.type === 'zsp_open_sidepanel') {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab && tab.id && chrome.sidePanel && chrome.sidePanel.open) {
        chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
      }
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'zsp_insert_text_active_tab') {
    chrome.tabs.query({ url: 'https://web.whatsapp.com/*' }).then((tabs) => {
      const target = tabs.find((t) => t.active) || tabs[0];
      if (target && target.id) {
        chrome.tabs
          .sendMessage(target.id, {
            type: 'zsp_insert_text',
            text: message.text || '',
            autoSend: Boolean(message.autoSend),
          })
          .catch(() => {});
      }
      sendResponse({ ok: Boolean(target) });
    });
    return true;
  }

  return false;
});
`;
}

function buildContentCss(config: BrowserExtensionConfig): string {
  const sideProp = config.dockPosition === 'left' ? 'left' : 'right';
  const oppositeBorder = config.dockPosition === 'left' ? 'border-right' : 'border-left';
  return `/* ZapSaaSPro WhatsApp Web Extension — Isolated styles */
.zsp-ext-launcher {
  position: fixed;
  ${sideProp}: 14px;
  bottom: 84px;
  z-index: 999998;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 9999px;
  border: 1px solid rgba(0, 168, 132, 0.35);
  background: #008069;
  color: #ffffff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
  transition: transform 0.16s ease, background 0.16s ease;
}

.zsp-ext-launcher:hover {
  background: #006b58;
  transform: translateY(-1px);
}

.zsp-ext-launcher-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: #34d399;
  flex-shrink: 0;
}

.zsp-ext-drawer {
  position: fixed;
  top: 0;
  ${sideProp}: 0;
  width: min(${config.panelWidthPx}px, 94vw);
  height: 100vh;
  z-index: 999999;
  background: #ffffff;
  ${oppositeBorder}: 1px solid #cbd5e1;
  box-shadow: 0 12px 40px rgba(15, 23, 42, 0.28);
  display: flex;
  flex-direction: column;
  transform: translateX(${config.dockPosition === 'left' ? '-102%' : '102%'});
  transition: transform 0.22s ease;
}

.zsp-ext-drawer.zsp-ext-open {
  transform: translateX(0);
}

.zsp-ext-drawer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: #008069;
  color: #ffffff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.zsp-ext-drawer-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.zsp-ext-drawer-btn {
  border: 0;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.zsp-ext-drawer-btn:hover {
  background: rgba(255, 255, 255, 0.28);
}

.zsp-ext-iframe {
  width: 100%;
  flex: 1;
  border: 0;
  background: #f8fafc;
}
`;
}

function buildContentJs(params: {
  companyName: string;
  baseOrigin: string;
  sidePanelUrl: string;
  config: BrowserExtensionConfig;
}): string {
  const { companyName, baseOrigin, sidePanelUrl, config } = params;
  return `// Content Script — ZapSaaSPro on https://web.whatsapp.com/*
(() => {
  if (window.__ZAPSAASPRO_EXT_LOADED__) return;
  window.__ZAPSAASPRO_EXT_LOADED__ = true;

  const PANEL_URL = ${JSON.stringify(sidePanelUrl)};
  const ALLOWED_ORIGIN = ${JSON.stringify(baseOrigin)};
  const BRIDGE_SOURCE = ${JSON.stringify(EXTENSION_BRIDGE_SOURCE)};
  const COMPANY = ${JSON.stringify(companyName)};
  const AUTO_OPEN = ${JSON.stringify(config.autoOpenOnWhatsAppWeb)};
  const AUTO_SYNC = ${JSON.stringify(config.autoSyncActiveContact)};

  let isOpen = false;
  let lastSentKey = '';
  let drawer = null;
  let iframe = null;

  function ensureUI() {
    if (drawer) return;

    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'zsp-ext-launcher';
    launcher.title = 'Abrir ' + COMPANY + ' (Alt+Shift+Z)';
    const launcherDot = document.createElement('span');
    launcherDot.className = 'zsp-ext-launcher-dot';
    const launcherLabel = document.createElement('span');
    launcherLabel.textContent = COMPANY.slice(0, 18);
    launcher.appendChild(launcherDot);
    launcher.appendChild(launcherLabel);
    launcher.addEventListener('click', () => setOpen(!isOpen));
    document.body.appendChild(launcher);

    drawer = document.createElement('div');
    drawer.className = 'zsp-ext-drawer';

    const bar = document.createElement('div');
    bar.className = 'zsp-ext-drawer-bar';
    const title = document.createElement('span');
    title.textContent = COMPANY + ' · Painel IA & Estoque';
    bar.appendChild(title);

    const actions = document.createElement('div');
    actions.className = 'zsp-ext-drawer-actions';

    const dockBtn = document.createElement('button');
    dockBtn.type = 'button';
    dockBtn.className = 'zsp-ext-drawer-btn';
    dockBtn.textContent = 'Side Panel';
    dockBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'zsp_open_sidepanel' }).catch(() => {});
      setOpen(false);
    });
    actions.appendChild(dockBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'zsp-ext-drawer-btn';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Fechar painel');
    closeBtn.addEventListener('click', () => setOpen(false));
    actions.appendChild(closeBtn);

    bar.appendChild(actions);
    drawer.appendChild(bar);

    iframe = document.createElement('iframe');
    iframe.className = 'zsp-ext-iframe';
    iframe.src = PANEL_URL;
    iframe.allow = 'clipboard-write; microphone';
    drawer.appendChild(iframe);

    document.body.appendChild(drawer);

    if (AUTO_OPEN) {
      setTimeout(() => setOpen(true), 1200);
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    if (!drawer) return;
    drawer.classList.toggle('zsp-ext-open', isOpen);
    if (isOpen) pushContextToBridge(true);
  }

  function extractWhatsAppContext() {
    const headerTitle =
      document.querySelector('#main header [dir="auto"][title]')?.getAttribute('title') ||
      document.querySelector('#main header span[dir="auto"]')?.textContent ||
      '';
    const cleanName = String(headerTitle || '').trim();
    if (!cleanName) {
      return {
        active: false,
        contactName: '',
        updatedAt: new Date().toISOString(),
      };
    }

    const phoneMatch = cleanName.replace(/[\\s()-]/g, '').match(/^\\+?\\d{10,15}$/);
    const incomingNodes = Array.from(
      document.querySelectorAll('#main div.message-in span.selectable-text'),
    );
    const lastIncoming =
      incomingNodes.length > 0
        ? String(incomingNodes[incomingNodes.length - 1].textContent || '').trim().slice(0, 500)
        : '';

    return {
      active: true,
      contactName: cleanName.slice(0, 120),
      contactPhone: phoneMatch ? phoneMatch[0] : undefined,
      lastIncomingMessage: lastIncoming || undefined,
      updatedAt: new Date().toISOString(),
    };
  }

  function pushContextToBridge(force) {
    if (!AUTO_SYNC && !force) return;
    const ctx = extractWhatsAppContext();
    const key = [ctx.active, ctx.contactName, ctx.lastIncomingMessage || ''].join('|');
    if (!force && key === lastSentKey) return;
    lastSentKey = key;

    chrome.runtime.sendMessage({ type: 'zsp_context_update', payload: ctx }).catch(() => {});

    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(
        {
          source: BRIDGE_SOURCE,
          type: 'wpp_ext_context',
          payload: ctx,
        },
        ALLOWED_ORIGIN,
      );
    }
  }

  function insertTextIntoWhatsAppComposer(text, autoSend) {
    const clean = String(text || '');
    if (!clean) return false;
    const composer =
      document.querySelector('#main footer div[contenteditable="true"][data-tab="10"]') ||
      document.querySelector('#main footer div[contenteditable="true"]') ||
      document.querySelector('footer div[contenteditable="true"]');
    if (!composer) return false;

    composer.focus();
    const inserted = document.execCommand && document.execCommand('insertText', false, clean);
    if (!inserted) {
      composer.textContent = clean;
      composer.dispatchEvent(new InputEvent('input', { bubbles: true, data: clean, inputType: 'insertText' }));
    }

    if (autoSend) {
      setTimeout(() => {
        const sendBtn =
          document.querySelector('#main footer button[aria-label*="Enviar"]') ||
          document.querySelector('#main footer button[aria-label*="Send"]') ||
          document.querySelector('#main footer span[data-icon="send"]')?.closest('button');
        if (sendBtn) sendBtn.click();
      }, 150);
    }
    return true;
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== ALLOWED_ORIGIN) return;
    const data = event.data;
    if (!data || data.source !== BRIDGE_SOURCE) return;
    if (data.type === 'wpp_ext_insert_text' && data.payload && data.payload.text) {
      insertTextIntoWhatsAppComposer(data.payload.text, Boolean(data.payload.autoSend));
    } else if (data.type === 'wpp_ext_ready') {
      pushContextToBridge(true);
    } else if (data.type === 'wpp_ext_toggle_panel') {
      setOpen(typeof data.payload?.open === 'boolean' ? data.payload.open : !isOpen);
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message) return;
    if (message.type === 'zsp_toggle_overlay') {
      ensureUI();
      setOpen(!isOpen);
    } else if (message.type === 'zsp_insert_text' && message.text) {
      insertTextIntoWhatsAppComposer(message.text, Boolean(message.autoSend));
    }
  });

  const observer = new MutationObserver(() => {
    ensureUI();
    pushContextToBridge(false);
  });

  const start = () => {
    ensureUI();
    observer.observe(document.body, { childList: true, subtree: true });
    pushContextToBridge(true);
  };

  if (document.body) {
    start();
  } else {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }
})();
`;
}

function buildSidePanelHtml(companyName: string, sidePanelUrl: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(companyName)} — Extensão WhatsApp Web</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
      }
    </style>
  </head>
  <body>
    <iframe id="zsp-frame" src="${escapeHtml(sidePanelUrl)}" allow="clipboard-write; microphone"></iframe>
    <script src="sidepanel.js"></script>
  </body>
</html>
`;
}

function buildSidePanelJs(baseOrigin: string): string {
  return `const ALLOWED_ORIGIN = ${JSON.stringify(baseOrigin)};
const BRIDGE_SOURCE = ${JSON.stringify(EXTENSION_BRIDGE_SOURCE)};
const frame = document.getElementById('zsp-frame');

function sendContextToFrame(ctx) {
  if (!frame || !frame.contentWindow || !ctx) return;
  frame.contentWindow.postMessage(
    {
      source: BRIDGE_SOURCE,
      type: 'wpp_ext_context',
      payload: ctx,
    },
    ALLOWED_ORIGIN,
  );
}

chrome.runtime.sendMessage({ type: 'zsp_get_last_context' }, (resp) => {
  if (resp && resp.payload) sendContextToFrame(resp.payload);
});

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'zsp_context_broadcast') {
    sendContextToFrame(message.payload);
  }
});

window.addEventListener('message', (event) => {
  if (event.origin !== ALLOWED_ORIGIN) return;
  const data = event.data;
  if (!data || data.source !== BRIDGE_SOURCE) return;
  if (data.type === 'wpp_ext_insert_text' && data.payload && data.payload.text) {
    chrome.runtime.sendMessage({
      type: 'zsp_insert_text_active_tab',
      text: data.payload.text,
      autoSend: Boolean(data.payload.autoSend),
    });
  } else if (data.type === 'wpp_ext_ready') {
    chrome.runtime.sendMessage({ type: 'zsp_get_last_context' }, (resp) => {
      if (resp && resp.payload) sendContextToFrame(resp.payload);
    });
  }
});
`;
}

function buildPopupHtml(companyName: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(companyName)}</title>
    <style>
      body {
        width: 280px;
        margin: 0;
        padding: 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #ffffff;
        color: #0f172a;
      }
      h1 {
        font-size: 14px;
        margin: 0 0 4px;
      }
      p {
        font-size: 12px;
        color: #475569;
        margin: 0 0 12px;
        line-height: 1.4;
      }
      button {
        width: 100%;
        padding: 9px 12px;
        border-radius: 8px;
        border: 0;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        margin-bottom: 8px;
      }
      .primary {
        background: #008069;
        color: #ffffff;
      }
      .secondary {
        background: #f1f5f9;
        color: #0f172a;
      }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(companyName)}</h1>
    <p>Painel IA, CRM, Estoque em tempo real e Cotação automática integrado ao WhatsApp Web.</p>
    <button id="btn-sidepanel" class="primary">Abrir no Side Panel</button>
    <button id="btn-overlay" class="secondary">Abrir sobre o WhatsApp Web</button>
    <script src="popup.js"></script>
  </body>
</html>
`;
}

function buildPopupJs(): string {
  return `document.getElementById('btn-sidepanel').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'zsp_open_sidepanel' }, () => window.close());
});

document.getElementById('btn-overlay').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url && tab.url.startsWith('https://web.whatsapp.com')) {
    chrome.tabs.sendMessage(tab.id, { type: 'zsp_toggle_overlay' }).catch(() => {});
  } else {
    chrome.tabs.create({ url: 'https://web.whatsapp.com' });
  }
  window.close();
});
`;
}

function buildReadmeMd(params: {
  companyName: string;
  sidePanelUrl: string;
  config: BrowserExtensionConfig;
}): string {
  return `# Extensão WhatsApp Web — ${params.companyName}

Esta extensão Manifest V3 integra toda a interface do **${params.companyName}** diretamente ao **WhatsApp Web** (\`https://web.whatsapp.com\`), funcionando como **barra lateral fixa (Side Panel)** ou **painel deslizante sobreposto**.

## Como instalar no Chrome, Edge, Brave ou Opera

1. Extraia este arquivo \`.zip\` em uma pasta permanente no computador.
2. Abra \`chrome://extensions\` (ou \`edge://extensions\`).
3. Ative **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** e selecione a pasta extraída.
5. Abra **https://web.whatsapp.com** — o painel será ativado automaticamente (ou pressione **${params.config.shortcut}**).

## Recursos incluídos

- **Side Panel nativo + Overlay flutuante** na aba do WhatsApp Web
- **Sincronização automática** do contato aberto e da última mensagem recebida
- **Inserção em 1 clique** de respostas da IA, similares e status de cotação direto no campo do WhatsApp
- **Acesso completo** a Chat, Estoque & Cotação Auto, Dashboard IA, CRM, Follow-up e Catálogo

Endereço do painel configurado: \`${params.sidePanelUrl}\`
Versão: \`${params.config.version}\`
`;
}

export async function buildTenantBrowserExtensionZip(
  tenant: TenantRecord,
  baseUrl: string,
): Promise<{ filename: string; buffer: Buffer; sidePanelUrl: string; config: BrowserExtensionConfig }> {
  const config = tenant.browserExtensionConfig ?? createDefaultBrowserExtensionConfig();
  const origin = normalizeBaseOrigin(baseUrl);
  const sidePanelUrl = buildExtensionSidePanelUrl({
    baseUrl: origin,
    tenantSlug: tenant.slug,
    defaultSection: config.defaultSection,
  });
  const displayBrandName =
    sanitizeBrandText(tenant.brandName, MAX_BRAND_NAME_LENGTH) || tenant.companyName;
  const themeColor = tenant.androidAppConfig?.themeColor || '#008069';
  const manifest = buildExtensionManifestV3({
    companyName: displayBrandName,
    baseUrl: origin,
    config,
  });

  const [icon16, icon32, icon48, icon128] = await Promise.all([
    renderTenantAppIconPng({ companyName: displayBrandName, themeColor, size: 16 }),
    renderTenantAppIconPng({ companyName: displayBrandName, themeColor, size: 32 }),
    renderTenantAppIconPng({ companyName: displayBrandName, themeColor, size: 48 }),
    renderTenantAppIconPng({ companyName: displayBrandName, themeColor, size: 128 }),
  ]);

  const entries: ZipEntryInput[] = [
    { name: 'manifest.json', content: JSON.stringify(manifest, null, 2), compress: true },
    { name: 'background.js', content: buildBackgroundJs(config, sidePanelUrl), compress: true },
    { name: 'content-whatsapp.css', content: buildContentCss(config), compress: true },
    {
      name: 'content-whatsapp.js',
      content: buildContentJs({
        companyName: displayBrandName,
        baseOrigin: origin,
        sidePanelUrl,
        config,
      }),
      compress: true,
    },
    { name: 'sidepanel.html', content: buildSidePanelHtml(displayBrandName, sidePanelUrl), compress: true },
    { name: 'sidepanel.js', content: buildSidePanelJs(origin), compress: true },
    { name: 'popup.html', content: buildPopupHtml(displayBrandName), compress: true },
    { name: 'popup.js', content: buildPopupJs(), compress: true },
    { name: 'icons/icon-16.png', content: icon16 },
    { name: 'icons/icon-32.png', content: icon32 },
    { name: 'icons/icon-48.png', content: icon48 },
    { name: 'icons/icon-128.png', content: icon128 },
    {
      name: 'LEIA-ME.md',
      content: buildReadmeMd({ companyName: displayBrandName, sidePanelUrl, config }),
      compress: true,
    },
  ];

  return {
    filename: buildExtensionDownloadFilename(tenant.slug),
    buffer: buildZipBuffer(entries),
    sidePanelUrl,
    config,
  };
}
