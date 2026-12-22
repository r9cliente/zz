import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDmChannelId,
  computeChannelUnreadCount,
  extractMentionsFromText,
  filterTeamChatMessages,
  normalizeChannelSlug,
  resolveChannelDisplayName,
  sortTeamChannels,
  validateAddTeamMemberInput,
  validateCreateTeamChannelInput,
  validateMemberStatusInput,
  validateSendTeamMessageInput,
  type TeamChatChannel,
  type TeamChatMember,
  type TeamChatMessage,
} from './teamChat.js';

const members: TeamChatMember[] = [
  {
    id: 'm-1',
    tenantId: 't-a',
    name: 'Eduardo Nogueira',
    role: 'Gestor',
    isOwner: true,
    status: 'online',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'm-2',
    tenantId: 't-a',
    name: 'Carla Souza',
    role: 'Vendas',
    status: 'online',
    createdAt: '2026-12-01T10:05:00.000Z',
  },
];

test('normalizeChannelSlug creates clean URL-safe slugs', () => {
  assert.equal(normalizeChannelSlug('Pós-Venda Rápido!!'), 'pos-venda-rapido');
  assert.equal(normalizeChannelSlug('  Comercial  VIP '), 'comercial-vip');
});

test('buildDmChannelId is deterministic regardless of argument order', () => {
  assert.equal(
    buildDmChannelId('tenant-a', 'm-2', 'm-1'),
    buildDmChannelId('tenant-a', 'm-1', 'm-2'),
  );
  assert.notEqual(
    buildDmChannelId('tenant-a', 'm-1', 'm-2'),
    buildDmChannelId('tenant-b', 'm-1', 'm-2'),
  );
});

test('validateCreateTeamChannelInput handles channels and DMs', () => {
  assert.equal(validateCreateTeamChannelInput({ name: 'a' }).ok, false);
  const okChannel = validateCreateTeamChannelInput({
    kind: 'canal',
    name: 'Fechamento PIX',
    topic: 'Acompanhar comprovantes',
  });
  assert.equal(okChannel.ok, true);
  if (okChannel.ok) {
    assert.equal(okChannel.value.name, 'fechamento-pix');
    assert.equal(okChannel.value.topic, 'Acompanhar comprovantes');
  }

  assert.equal(validateCreateTeamChannelInput({ kind: 'dm', targetMemberId: '' }).ok, false);
  assert.equal(validateCreateTeamChannelInput({ kind: 'dm', targetMemberId: 'm-2' }).ok, true);
});

test('validateSendTeamMessageInput trims control chars and blocks empty/oversized', () => {
  assert.equal(validateSendTeamMessageInput({ text: '   ' }).ok, false);
  assert.equal(validateSendTeamMessageInput({ text: 'x'.repeat(2500) }).ok, false);
  const res = validateSendTeamMessageInput({
    text: 'Olá\u0000 @Carla pode ver esse lead?',
    authorId: 'm-1',
    authorName: 'Eduardo',
    authorRole: 'Gestor',
    linkedLeadId: 'lead-1',
    clientMessageId: 'cid-123',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.text, 'Olá @Carla pode ver esse lead?');
    assert.equal(res.value.linkedLeadId, 'lead-1');
    assert.equal(res.value.clientMessageId, 'cid-123');
  }
});

test('validateAddTeamMemberInput checks name and optional email', () => {
  assert.equal(validateAddTeamMemberInput({ name: 'A' }).ok, false);
  assert.equal(validateAddTeamMemberInput({ name: 'Ana', email: 'email-invalido' }).ok, false);
  const ok = validateAddTeamMemberInput({
    name: 'Ana Paula',
    role: 'Suporte',
    email: 'ANA@Empresa.com.br',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.email, 'ana@empresa.com.br');
    assert.equal(ok.value.role, 'Suporte');
  }
});

test('extractMentionsFromText matches first name and full name', () => {
  assert.deepEqual(extractMentionsFromText('Oi @Carla e @Eduardo Nogueira!', members), [
    'Eduardo Nogueira',
    'Carla Souza',
  ]);
  assert.deepEqual(extractMentionsFromText('Mensagem sem menção', members), []);
});

test('sortTeamChannels, resolveChannelDisplayName, unread count and search work accurately', () => {
  const channels: TeamChatChannel[] = [
    {
      id: 'dm-1',
      tenantId: 't-a',
      kind: 'dm',
      name: 'DM',
      topic: '',
      memberIds: ['m-1', 'm-2'],
      createdBy: 'm-1',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'c-1',
      tenantId: 't-a',
      kind: 'canal',
      name: 'comercial',
      topic: 'Vendas',
      memberIds: ['m-1', 'm-2'],
      createdBy: 'm-1',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'g-1',
      tenantId: 't-a',
      kind: 'geral',
      name: 'geral',
      topic: 'Equipe',
      memberIds: ['m-1', 'm-2'],
      createdBy: 'm-1',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];
  assert.deepEqual(
    sortTeamChannels(channels).map((c) => c.id),
    ['g-1', 'c-1', 'dm-1'],
  );
  assert.equal(resolveChannelDisplayName(channels[0], members, 'm-1'), 'Carla Souza');

  const msgs: TeamChatMessage[] = [
    {
      id: 'msg-1',
      tenantId: 't-a',
      channelId: 'g-1',
      authorId: 'm-2',
      authorName: 'Carla Souza',
      authorRole: 'Vendas',
      text: 'Bom dia equipe!',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'msg-2',
      tenantId: 't-a',
      channelId: 'g-1',
      authorId: 'm-1',
      authorName: 'Eduardo Nogueira',
      authorRole: 'Gestor',
      text: 'Fechamos a Larissa Gomes',
      linkedLeadName: 'Larissa Gomes',
      createdAt: '2026-12-01T10:05:00.000Z',
    },
    {
      id: 'msg-3',
      tenantId: 't-a',
      channelId: 'g-1',
      authorId: 'm-2',
      authorName: 'Carla Souza',
      authorRole: 'Vendas',
      text: 'Top! Vou gerar a nota',
      createdAt: '2026-12-01T10:10:00.000Z',
    },
  ];

  assert.equal(
    computeChannelUnreadCount(msgs, 'g-1', '2026-12-01T10:02:00.000Z', 'm-1'),
    1,
  );
  assert.equal(filterTeamChatMessages(msgs, 'g-1', 'larissa').length, 1);
});

test('validateMemberStatusInput validates MSN presence statuses and sanitizes statusText', () => {
  assert.equal(validateMemberStatusInput({ status: 'invalido' }).ok, false);
  assert.equal(validateMemberStatusInput({ status: 'online', statusText: 'Atendendo PIX' }).ok, true);
  assert.equal(validateMemberStatusInput({ status: 'ausente' }).ok, true);
  assert.equal(validateMemberStatusInput({ status: 'ocupado' }).ok, true);
  assert.equal(validateMemberStatusInput({ status: 'offline' }).ok, true);

  const sanitized = validateMemberStatusInput({
    status: 'ocupado',
    statusText: '  Em reunião\u0000 ' + 'a'.repeat(120),
  });
  assert.equal(sanitized.ok, true);
  if (sanitized.ok) {
    assert.equal(sanitized.value.status, 'ocupado');
    assert.equal(sanitized.value.statusText.includes('\u0000'), false);
    assert.equal(sanitized.value.statusText.length, 80);
  }
});
