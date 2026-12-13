import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BOT_COMMANDER_NUMBERS,
  buildCommanderInstructionsPromptBlock,
  createDefaultWhatsAppBotModeConfig,
  matchAuthorizedCommander,
  parseBotCommanderMessage,
  validateCommanderNumbersInput,
} from './whatsappBotMode.js';

test('validateCommanderNumbersInput enforces max 3 numbers, deduplicates, and formats BR phones', () => {
  const validRes = validateCommanderNumbersInput(
    [
      { label: 'Dono', phone: '(11) 99812-4410', role: 'admin' },
      { label: 'Gerente', phone: '5511988001122', role: 'gestor' },
      { label: 'Operação', phone: '21 97700-3344', role: 'operacao' },
    ],
    '2026-12-13T10:00:00.000Z',
  );

  assert.equal(validRes.valid, true);
  assert.equal(validRes.commanders?.length, MAX_BOT_COMMANDER_NUMBERS);
  assert.equal(validRes.commanders?.[0].normalizedDigits, '5511998124410');
  assert.equal(validRes.commanders?.[0].phone, '+55 (11) 99812-4410');
  assert.equal(validRes.commanders?.[2].normalizedDigits, '5521977003344');

  // Rejects 4th number
  const tooMany = validateCommanderNumbersInput([
    { phone: '11998124410' },
    { phone: '11988001122' },
    { phone: '21977003344' },
    { phone: '31966005566' },
  ]);
  assert.equal(tooMany.valid, false);
  assert.match(tooMany.error ?? '', /máximo 3/i);

  // Rejects duplicate normalized numbers
  const dup = validateCommanderNumbersInput([
    { phone: '11 99812-4410' },
    { phone: '+55 (11) 99812-4410' },
  ]);
  assert.equal(dup.valid, false);
  assert.match(dup.error ?? '', /duplicado/i);

  // Rejects too-short phone
  const invalidPhone = validateCommanderNumbersInput([{ phone: '11999' }]);
  assert.equal(invalidPhone.valid, false);
});

test('matchAuthorizedCommander matches only in dedicated_bot mode with BR 9th-digit tolerance', () => {
  const validated = validateCommanderNumbersInput([
    { label: 'Diretor', phone: '11998124410', role: 'admin' },
  ]);
  const dedicatedCfg = {
    ...createDefaultWhatsAppBotModeConfig('dedicated_bot'),
    commanderNumbers: validated.commanders ?? [],
  };

  // Exact JID match
  assert.equal(
    matchAuthorizedCommander('5511998124410@s.whatsapp.net', dedicatedCfg)?.label,
    'Diretor',
  );
  // Multi-device JID + BR 8-digit variant
  assert.equal(
    matchAuthorizedCommander('551198124410:14@s.whatsapp.net', dedicatedCfg)?.label,
    'Diretor',
  );
  // Unauthorized stranger
  assert.equal(matchAuthorizedCommander('5511911112222@s.whatsapp.net', dedicatedCfg), null);

  // Disabled when in own_number mode
  const ownCfg = {
    ...dedicatedCfg,
    mode: 'own_number' as const,
    isPrimaryAccount: false,
  };
  assert.equal(matchAuthorizedCommander('5511998124410@s.whatsapp.net', ownCfg), null);
});

test('parseBotCommanderMessage interprets explicit prefixes, status, clear, and direct natural instructions', () => {
  const instr = parseBotCommanderMessage('Instrução: Hoje o frete grátis vale acima de R$ 250.');
  assert.equal(instr.type, 'instrucao');
  assert.equal(instr.content, 'Hoje o frete grátis vale acima de R$ 250.');

  const info = parseBotCommanderMessage('/info Produto X voltou ao estoque com 15 unidades');
  assert.equal(info.type, 'informacao');
  assert.equal(info.content, 'Produto X voltou ao estoque com 15 unidades');

  assert.equal(parseBotCommanderMessage('/status').type, 'status');
  assert.equal(parseBotCommanderMessage('/limpar_instrucoes').type, 'limpar_instrucoes');
  assert.equal(parseBotCommanderMessage('/pausar').type, 'pausar_ia');
  assert.equal(parseBotCommanderMessage('/retomar').type, 'retomar_ia');

  const direct = parseBotCommanderMessage('Avisa os clientes que fechamos às 19h hoje.');
  assert.equal(direct.type, 'instrucao');
  assert.equal(direct.content, 'Avisa os clientes que fechamos às 19h hoje.');
});

test('buildCommanderInstructionsPromptBlock injects live instructions only in dedicated_bot mode', () => {
  const cfg = {
    ...createDefaultWhatsAppBotModeConfig('dedicated_bot'),
    commanderInstructions: ['Frete grátis acima de R$ 250', 'Desconto 10% no PIX hoje'],
  };

  const block = buildCommanderInstructionsPromptBlock(cfg);
  assert.match(block, /NÚMEROS COMANDANTES/);
  assert.match(block, /Frete grátis acima de R\$ 250/);
  assert.match(block, /Desconto 10% no PIX hoje/);

  assert.equal(
    buildCommanderInstructionsPromptBlock({ ...cfg, mode: 'own_number', isPrimaryAccount: false }),
    '',
  );
});
