import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExtensionDownloadFilename,
  buildExtensionManifestV3,
  buildExtensionSidePanelUrl,
  buildInsertTextBridgeMessage,
  createDefaultBrowserExtensionConfig,
  matchLeadIdByWhatsAppContext,
  parseExtensionBridgeMessage,
  sanitizeExtensionSlug,
  validateBrowserExtensionConfigPatch,
} from './browserExtension.js';

test('sanitizeExtensionSlug normalizes accented names cleanly', () => {
  assert.equal(sanitizeExtensionSlug('Loja São José & Cia!'), 'loja-sao-jose-cia');
  assert.equal(sanitizeExtensionSlug('   '), 'zapsaaspro');
  assert.equal(
    buildExtensionDownloadFilename('Loja Bot Principal'),
    'zapsaaspro-extensao-loja-bot-principal.zip',
  );
});

test('validateBrowserExtensionConfigPatch clamps and rejects invalid widths', () => {
  const base = createDefaultBrowserExtensionConfig();
  const ok = validateBrowserExtensionConfigPatch(
    {
      autoOpenOnWhatsAppWeb: false,
      dockPosition: 'left',
      panelWidthPx: 460,
      defaultSection: 'crm',
    },
    base,
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.config.autoOpenOnWhatsAppWeb, false);
    assert.equal(ok.config.dockPosition, 'left');
    assert.equal(ok.config.panelWidthPx, 460);
    assert.equal(ok.config.defaultSection, 'crm');
  }

  const badWidth = validateBrowserExtensionConfigPatch({ panelWidthPx: 120 }, base);
  assert.equal(badWidth.ok, false);
});

test('buildExtensionManifestV3 emits valid Chrome MV3 manifest targeting web.whatsapp.com', () => {
  const cfg = createDefaultBrowserExtensionConfig();
  const manifest = buildExtensionManifestV3({
    companyName: 'Loja Teste',
    baseUrl: 'https://painel.exemplo.com.br/app',
    config: cfg,
  });

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.host_permissions, [
    'https://web.whatsapp.com/*',
    'https://painel.exemplo.com.br/*',
  ]);
  const contentScripts = manifest.content_scripts as Array<{ matches: string[] }>;
  assert.deepEqual(contentScripts[0].matches, ['https://web.whatsapp.com/*']);
  assert.deepEqual(manifest.side_panel, { default_path: 'sidepanel.html' });
});

test('buildExtensionSidePanelUrl appends mode=extension and section params', () => {
  const url = buildExtensionSidePanelUrl({
    baseUrl: 'https://painel.exemplo.com.br/qualquer',
    tenantSlug: 'Minha Loja',
    defaultSection: 'conversas',
  });
  assert.equal(
    url,
    'https://painel.exemplo.com.br/app?mode=extension&section=conversas&tenant=minha-loja',
  );
});

test('parseExtensionBridgeMessage validates bridge source and rejects spoofed messages', () => {
  assert.equal(parseExtensionBridgeMessage({ type: 'wpp_ext_context', payload: {} }), null);
  assert.equal(
    parseExtensionBridgeMessage({
      source: 'other-source',
      type: 'wpp_ext_insert_text',
      payload: { text: 'oi' },
    }),
    null,
  );

  const insertMsg = buildInsertTextBridgeMessage('Olá, tenho em estoque!', false);
  const parsedInsert = parseExtensionBridgeMessage(insertMsg);
  assert.deepEqual(parsedInsert, insertMsg);

  const parsedCtx = parseExtensionBridgeMessage({
    source: 'zapsaaspro-wpp-extension',
    type: 'wpp_ext_context',
    payload: {
      active: true,
      contactName: 'Larissa Gomes',
      contactPhone: '+55 11 96610-3320',
      lastIncomingMessage: 'Tem o inversor 5kW?',
    },
  });
  assert.equal(parsedCtx?.type, 'wpp_ext_context');
  if (parsedCtx?.type === 'wpp_ext_context') {
    assert.equal(parsedCtx.payload.contactName, 'Larissa Gomes');
  }
});

test('matchLeadIdByWhatsAppContext matches by phone suffix or normalized name', () => {
  const leads = [
    { id: 'l1', name: 'Larissa Gomes', phone: '+55 11 96610-3320' },
    { id: 'l2', name: 'João André', phone: '+55 21 98888-1122' },
  ];

  assert.equal(
    matchLeadIdByWhatsAppContext(leads, {
      active: true,
      contactName: 'Contato salvo diferente',
      contactPhone: '11966103320',
      updatedAt: new Date().toISOString(),
    }),
    'l1',
  );

  assert.equal(
    matchLeadIdByWhatsAppContext(leads, {
      active: true,
      contactName: 'joao andre',
      updatedAt: new Date().toISOString(),
    }),
    'l2',
  );

  assert.equal(
    matchLeadIdByWhatsAppContext(leads, {
      active: false,
      contactName: 'Larissa Gomes',
      updatedAt: new Date().toISOString(),
    }),
    null,
  );
});
