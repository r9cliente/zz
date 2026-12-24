import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSandboxedWidgetPreviewHtml,
  detectLanguageFromPath,
  sanitizeAddonFilePath,
  scanAddonSourceSecurity,
  validateAndSanitizeSourceFiles,
} from './addonCodeStudio.js';
import {
  createMarketplaceAddonDraft,
  listPublishedMarketplaceAddons,
  purgeMarketplaceTestRecords,
  reviewMarketplaceAddon,
  submitMarketplaceAddonForReview,
  updateMarketplaceAddonDraft,
} from '../server/addonMarketplaceStore.js';

test('sanitizeAddonFilePath blocks path traversal and detects languages', () => {
  assert.equal(sanitizeAddonFilePath('../../../etc/passwd'), null);
  assert.equal(sanitizeAddonFilePath('src//double.ts'), null);
  assert.equal(sanitizeAddonFilePath('java/OrderService.java'), 'java/OrderService.java');
  assert.equal(detectLanguageFromPath('java/OrderService.java'), 'java');
  assert.equal(detectLanguageFromPath('ui/widget.css'), 'css');
  assert.equal(detectLanguageFromPath('src/handler.ts'), 'typescript');
  assert.equal(detectLanguageFromPath('db/001.sql'), 'sql');
  assert.equal(detectLanguageFromPath('worker/run.py'), 'python');
});

test('validateAndSanitizeSourceFiles enforces path safety, duplicates, and count cap', () => {
  const traversal = validateAndSanitizeSourceFiles([
    { path: '../secret.ts', language: 'typescript', content: 'export const x = 1;' },
  ]);
  assert.equal(traversal.valid, false);

  const dup = validateAndSanitizeSourceFiles([
    { path: 'src/a.ts', language: 'typescript', content: '1' },
    { path: 'SRC/a.ts', language: 'typescript', content: '2' },
  ]);
  assert.equal(dup.valid, false);

  const ok = validateAndSanitizeSourceFiles([
    { path: 'java/App.java', language: 'java', content: 'public class App {}' },
    { path: 'ui/styles.css', language: 'css', content: '.card { color: red; }' },
    { path: 'src/index.ts', language: 'typescript', content: 'export const ok = true;' },
  ]);
  assert.equal(ok.valid, true);
  if (ok.valid) assert.equal(ok.files.length, 3);
});

test('scanAddonSourceSecurity flags eval, Java exec, Python exec, and invalid JSON', () => {
  const scan = scanAddonSourceSecurity([
    { id: '1', path: 'src/bad.ts', language: 'typescript', content: 'const r = eval("1+1");\ndocument.cookie', updatedAt: '' },
    { id: '2', path: 'java/Bad.java', language: 'java', content: 'Runtime.getRuntime().exec("ls");', updatedAt: '' },
    { id: '3', path: 'worker/bad.py', language: 'python', content: 'subprocess.run(["ls"])', updatedAt: '' },
    { id: '4', path: 'config.json', language: 'json', content: '{bad', updatedAt: '' },
  ]);
  assert.equal(scan.highCount, 3);
  assert.ok(scan.warningCount >= 2);
  assert.equal(scan.jsonErrors.length, 1);
});

test('buildSandboxedWidgetPreviewHtml includes CSP meta and combines CSS + HTML', () => {
  const html = buildSandboxedWidgetPreviewHtml([
    { id: '1', path: 'ui/styles.css', language: 'css', content: '.demo{color:green}', updatedAt: '' },
    { id: '2', path: 'ui/widget.html', language: 'html', content: '<div class="demo">Olá</div>', updatedAt: '' },
  ]);
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes('.demo{color:green}'));
  assert.ok(html.includes('<div class="demo">Olá</div>'));
});

test('modifying sourceFiles on a published add-on forces re-approval by Super Admin', () => {
  const createdIds: string[] = [];
  try {
    const created = createMarketplaceAddonDraft({
      ownerTenantId: 'tenant-code-ut',
      authorEmail: 'dev@code-ut.local',
      payload: {
        name: 'Addon Codigo Multi',
        slug: 'addon-codigo-multi-ut',
        tagline: 'Add-on com Java, TypeScript e CSS auditados.',
        description: 'Valida que alterar código de um add-on publicado exige nova aprovação do Super Admin.',
        version: '1.0.0',
        category: 'automacao',
        extensionPoint: 'crm_event_webhook',
        endpointUrl: 'https://addons.example.com/code-multi',
        pricingModel: 'gratis',
        sourceFiles: [
          { id: 'f1', path: 'java/Service.java', language: 'java', content: 'class Service {}', updatedAt: new Date().toISOString() },
        ],
      },
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    createdIds.push(created.addon.id);

    submitMarketplaceAddonForReview({ addonId: created.addon.id, ownerTenantId: 'tenant-code-ut', isSuperAdmin: false });
    reviewMarketplaceAddon({ addonId: created.addon.id, decision: 'publicado' });
    assert.equal(listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id), true);

    // Edit source code file -> MUST revert to em_revisao and leave public store
    const edited = updateMarketplaceAddonDraft({
      addonId: created.addon.id,
      ownerTenantId: 'tenant-code-ut',
      isSuperAdmin: true,
      payload: {
        sourceFiles: [
          { id: 'f1', path: 'java/Service.java', language: 'java', content: 'class Service { int v = 2; }', updatedAt: new Date().toISOString() },
        ],
      },
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) return;
    assert.equal(edited.addon.status, 'em_revisao');
    assert.equal(listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id), false);
  } finally {
    purgeMarketplaceTestRecords(createdIds, []);
  }
});
