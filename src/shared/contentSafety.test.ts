import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateAffiliateAntiFraud,
  evaluateShiftApplicationAntiFraud,
  inspectTextContentSafety,
  isLoopbackIp,
  sanitizeNonceToken,
} from './contentSafety.js';

test('inspectTextContentSafety allows normal business copy without false positives', () => {
  const report = inspectTextContentSafety(
    'Preciso de 2 garçons para atendimento sexta e sábado em https://meu-restaurante.com.br/vagas. Pagamento R$ 180 por plantão.',
  );
  assert.equal(report.safe, true);
  assert.equal(report.blocked, false);
  assert.equal(report.riskScore, 0);
});

test('inspectTextContentSafety blocks dangerous links, raw IP URLs, scam phrases, valid CPFs, and Luhn cards', () => {
  assert.equal(inspectTextContentSafety('Clique javascript:alert(1)').blocked, true);
  assert.equal(inspectTextContentSafety('Acesse http://185.220.101.4/login').blocked, true);
  assert.equal(
    inspectTextContentSafety('Me envie seu codigo de verificacao do WhatsApp de 6 digitos').blocked,
    true,
  );
  assert.equal(inspectTextContentSafety('Participar do urubu do pix agora').blocked, true);

  // Known mathematically valid CPF test vector: 52998224725
  const cpfRes = inspectTextContentSafety('Meu documento é 529.982.247-25');
  assert.equal(cpfRes.blocked, true);
  assert.ok(cpfRes.findings.some((f) => f.code === 'sensitive_cpf'));

  // Standard Luhn-valid test card: 4242 4242 4242 4242
  const cardRes = inspectTextContentSafety('Cartao 4242 4242 4242 4242');
  assert.equal(cardRes.blocked, true);
  assert.ok(cardRes.findings.some((f) => f.code === 'sensitive_card'));

  // Non-Luhn 16-digit order ID should NOT trigger card block
  assert.equal(inspectTextContentSafety('Pedido 4242424242424241 confirmado').blocked, false);

  // Shortened URL is warned (medium), not silently ignored
  const shortRes = inspectTextContentSafety('Veja em https://bit.ly/abc123');
  assert.equal(shortRes.safe, false);
  assert.equal(shortRes.blocked, false);
  assert.ok(shortRes.findings.some((f) => f.code === 'shortened_url'));
});

test('evaluateAffiliateAntiFraud blocks duplicate email, phone, PIX key, and IP burst', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const existing = [
    {
      email: 'alice@exemplo.com',
      whatsapp: '+55 (11) 98888-7777',
      pixKey: 'alice@pix.com',
      registeredIp: '203.0.113.10',
      createdAt: '2026-12-25T10:00:00Z',
    },
    {
      email: 'bob@exemplo.com',
      whatsapp: '+55 11 97777-6666',
      pixKey: 'bob@pix.com',
      registeredIp: '203.0.113.10',
      createdAt: '2026-12-25T11:00:00Z',
    },
  ];

  assert.equal(
    evaluateAffiliateAntiFraud(
      { email: 'nova@exemplo.com', whatsapp: '11988887777', pixKey: 'outra@pix.com' },
      existing,
      now,
    ).code,
    'duplicate_phone',
  );

  assert.equal(
    evaluateAffiliateAntiFraud(
      { email: 'nova@exemplo.com', whatsapp: '11911112222', pixKey: 'ALICE@PIX.COM' },
      existing,
      now,
    ).code,
    'duplicate_pix',
  );

  assert.equal(
    evaluateAffiliateAntiFraud(
      { email: 'terceira@exemplo.com', whatsapp: '11911112222', pixKey: 'nova@pix.com', clientIp: '203.0.113.10' },
      existing,
      now,
    ).code,
    'ip_velocity',
  );

  assert.equal(
    evaluateAffiliateAntiFraud(
      { email: 'ok@exemplo.com', whatsapp: '11911112222', pixKey: 'ok@pix.com', clientIp: '198.51.100.5' },
      existing,
      now,
    ).allowed,
    true,
  );
});

test('evaluateShiftApplicationAntiFraud blocks self-contracting and risky text', () => {
  const selfRes = evaluateShiftApplicationAntiFraud({
    ownerTenantId: 'tenant-1',
    applicantTenantId: 'tenant-1',
    workerName: 'João Silva',
    experienceNote: 'Tenho 5 anos de experiência como garçom.',
  });
  assert.equal(selfRes.allowed, false);

  const scamRes = evaluateShiftApplicationAntiFraud({
    ownerTenantId: 'tenant-1',
    applicantTenantId: 'tenant-2',
    workerName: 'João Silva',
    experienceNote: 'Me passe o código de verificação SMS para confirmar a vaga.',
  });
  assert.equal(scamRes.allowed, false);

  const okRes = evaluateShiftApplicationAntiFraud({
    ownerTenantId: 'tenant-1',
    applicantTenantId: 'tenant-2',
    workerName: 'Maria Souza',
    experienceNote: 'Experiência de 3 anos em atendimento de salão e eventos.',
  });
  assert.equal(okRes.allowed, true);
});

test('sanitizeNonceToken and isLoopbackIp validate inputs strictly', () => {
  assert.equal(sanitizeNonceToken('abc_123-XYZ9'), 'abc_123-XYZ9');
  assert.equal(sanitizeNonceToken('short'), undefined);
  assert.equal(sanitizeNonceToken('bad space!!'), undefined);
  assert.equal(isLoopbackIp('127.0.0.1'), true);
  assert.equal(isLoopbackIp('::ffff:127.0.0.1'), true);
  assert.equal(isLoopbackIp('203.0.113.5'), false);
});
