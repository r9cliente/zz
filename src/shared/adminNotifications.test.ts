import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNewTenantNotification,
  countUnreadNotifications,
  markNotificationsRead,
  resolveNicheIdFromCreatorPreset,
  deriveCompanyNameForAgentSales,
  truncatePromptPreview,
} from './adminNotifications';

test('buildNewTenantNotification creates unread notification with full tenant & agent profile', () => {
  const notif = buildNewTenantNotification({
    tenantId: 'tenant-pizzaria-1234',
    companyName: 'Pizzaria Bella Napoli',
    ownerName: 'Lucas Andrade',
    ownerEmail: 'lucas@bellanapoli.com.br',
    ownerPhone: '11999998888',
    nicheId: 'ecommerce',
    nicheName: 'E-commerce & Varejo',
    planId: 'trial',
    licenseKey: 'ZAP-PRO-2026-ABCD',
    installSerial: 'SER-9988-7766',
    agentCreator: {
      agentName: 'Sofia Atendente',
      agentRole: 'Pedidos e Delivery',
      promptText: 'Quero um agente para pizzaria com cardápio P 30, M 50 e G 70 e pagamento via PIX.',
      websiteUrl: 'https://bellanapoli.com.br',
      instagramHandle: '@bellanapoli',
      detectedTools: ['Sistema de Catálogo', 'PIX', 'PIX'],
      mascotId: 'mint',
      sourceChannel: 'agent_sales_page',
      authMethod: 'google',
      ownerPhotoUrl: 'https://lh3.googleusercontent.com/avatar.png',
    },
  });

  assert.equal(notif.read, false);
  assert.equal(notif.sourceChannel, 'agent_sales_page');
  assert.equal(notif.tenantProfile.authMethod, 'google');
  assert.equal(notif.tenantProfile.agentName, 'Sofia Atendente');
  assert.deepEqual(notif.tenantProfile.detectedTools, ['Sistema de Catálogo', 'PIX']);
  assert.equal(notif.tenantProfile.ownerPhotoUrl, 'https://lh3.googleusercontent.com/avatar.png');
  assert.match(notif.summary, /via Google/);
  assert.match(notif.summary, /Sofia Atendente/);
});

test('countUnreadNotifications and markNotificationsRead handle single and bulk updates', () => {
  const n1 = buildNewTenantNotification({
    tenantId: 't1',
    companyName: 'Empresa Um',
    ownerName: 'Ana',
    ownerEmail: 'ana@um.com',
    ownerPhone: '11911112222',
    nicheId: 'advogado',
    nicheName: 'Advocacia',
    planId: 'trial',
    licenseKey: 'KEY-1',
  });
  const n2 = buildNewTenantNotification({
    tenantId: 't2',
    companyName: 'Empresa Dois',
    ownerName: 'Pedro',
    ownerEmail: 'pedro@dois.com',
    ownerPhone: '11933334444',
    nicheId: 'imobiliaria',
    nicheName: 'Imobiliária',
    planId: 'trial',
    licenseKey: 'KEY-2',
  });

  const list = [n1, n2];
  assert.equal(countUnreadNotifications(list), 2);

  const afterSingle = markNotificationsRead(list, n1.id);
  assert.equal(countUnreadNotifications(afterSingle), 1);
  assert.equal(afterSingle[0].read, true);
  assert.equal(afterSingle[1].read, false);

  const afterAll = markNotificationsRead(afterSingle);
  assert.equal(countUnreadNotifications(afterAll), 0);
});

test('deriveCompanyNameForAgentSales and resolveNicheIdFromCreatorPreset infer clean defaults', () => {
  assert.equal(
    deriveCompanyNameForAgentSales({ explicitCompanyName: 'Clínica Vida' }),
    'Clínica Vida',
  );
  assert.equal(
    deriveCompanyNameForAgentSales({ instagramHandle: '@bella_massa' }),
    'Bella Massa',
  );
  assert.equal(
    deriveCompanyNameForAgentSales({ websiteUrl: 'https://www.studio-prime.com.br' }),
    'Studio Prime',
  );
  assert.equal(
    deriveCompanyNameForAgentSales({ ownerName: 'Mariana Costa' }),
    'Mariana Workspace',
  );

  assert.equal(resolveNicheIdFromCreatorPreset('advocacia'), 'advocacia');
  assert.equal(resolveNicheIdFromCreatorPreset('restaurante'), 'delivery');
  assert.equal(resolveNicheIdFromCreatorPreset('imobiliaria'), 'imobiliaria');
  assert.equal(resolveNicheIdFromCreatorPreset('unknown', 'clinica'), 'clinica');
  assert.equal(truncatePromptPreview('   '), undefined);
});
