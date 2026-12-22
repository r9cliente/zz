import type { Invoice } from './consortium.js';

export type PixWebhookProviderId =
  | 'efi'
  | 'mercadopago'
  | 'asaas'
  | 'openpix'
  | 'inter'
  | 'pagbank'
  | 'bacen_custom';

export interface PixWebhookProviderSpec {
  id: PixWebhookProviderId;
  name: string;
  shortLabel: string;
  authHeader: string;
  signatureHeader: string;
  docsHint: string;
}

export const PIX_WEBHOOK_PROVIDERS: PixWebhookProviderSpec[] = [
  {
    id: 'efi',
    name: 'Efí Bank (Gerencianet) · API PIX BACEN',
    shortLabel: 'Efí Bank',
    authHeader: 'X-Pix-Token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Configure a URL de webhook no painel Efí (API PIX > Webhooks) com o padrão array pix[].',
  },
  {
    id: 'mercadopago',
    name: 'Mercado Pago · PIX Instantâneo',
    shortLabel: 'Mercado Pago',
    authHeader: 'X-Pix-Token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Em Suas Integrações > Webhooks, aponte o evento "payment" com external_reference igual ao ID da fatura.',
  },
  {
    id: 'asaas',
    name: 'Asaas · Cobrança PIX',
    shortLabel: 'Asaas',
    authHeader: 'asaas-access-token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Em Integrações > Webhooks no Asaas, marque PAYMENT_RECEIVED e informe o token no campo Token de autenticação.',
  },
  {
    id: 'openpix',
    name: 'OpenPix / Woovi',
    shortLabel: 'OpenPix / Woovi',
    authHeader: 'Authorization',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Crie um Webhook para o evento OPENPIX:CHARGE_COMPLETED usando o ID da fatura como correlationID.',
  },
  {
    id: 'inter',
    name: 'Banco Inter · API PIX',
    shortLabel: 'Banco Inter',
    authHeader: 'X-Pix-Token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Registre o endpoint no portal PJ do Banco Inter (API PIX v2) para notificações instantâneas por txid.',
  },
  {
    id: 'pagbank',
    name: 'PagBank (PagSeguro) · PIX',
    shortLabel: 'PagBank',
    authHeader: 'X-Pix-Token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Cadastre a URL de notificação de pedidos pagos usando reference_id igual ao número da fatura.',
  },
  {
    id: 'bacen_custom',
    name: 'Outro Banco / ERP (Padrão BACEN ou JSON)',
    shortLabel: 'Custom / BACEN',
    authHeader: 'X-Pix-Token',
    signatureHeader: 'X-Pix-Signature',
    docsHint: 'Envie POST JSON com invoiceId ou txid, endToEndId, amount e cabeçalho X-Pix-Signature (HMAC-SHA256) ou X-Pix-Token.',
  },
];

export interface PixWebhookConfig {
  enabled: boolean;
  provider: PixWebhookProviderId;
  maskedSecret: string;
  secretConfigured: boolean;
  autoMarkInvoicePaid: boolean;
  autoMoveLeadToClosed: boolean;
  autoSendWhatsAppReceipt: boolean;
  strictAmountCheck: boolean;
  updatedAt: string;
}

export type PixWebhookEventStatus =
  | 'confirmed'
  | 'idempotent'
  | 'amount_mismatch'
  | 'not_found'
  | 'rejected_signature'
  | 'ignored';

export interface PixWebhookLogRecord {
  id: string;
  receivedAt: string;
  provider: PixWebhookProviderId;
  status: PixWebhookEventStatus;
  invoiceId?: string;
  txid?: string;
  endToEndId?: string;
  amountBRL?: number;
  payerName?: string;
  simulated?: boolean;
  whatsappReceiptSent?: boolean;
  message: string;
}

export interface NormalizedPixPaymentEvent {
  provider: PixWebhookProviderId;
  eventType: string;
  isPaidEvent: boolean;
  invoiceRef?: string;
  txid?: string;
  endToEndId: string;
  amountBRL?: number;
  payerName?: string;
  paidAt: string;
}

export interface PixWebhookSummary {
  totalEvents: number;
  confirmedCount: number;
  confirmedVolumeBRL: number;
  idempotentCount: number;
  rejectedCount: number;
  lastConfirmedAt?: string;
}

export function isValidPixWebhookProvider(value: unknown): value is PixWebhookProviderId {
  return (
    typeof value === 'string' &&
    PIX_WEBHOOK_PROVIDERS.some((provider) => provider.id === value)
  );
}

export function maskPixWebhookSecret(rawSecret: string): string {
  const clean = rawSecret.trim();
  if (!clean) return 'não configurado';
  if (clean.length <= 10) return `${clean.slice(0, 3)}••••${clean.slice(-2)}`;
  return `${clean.slice(0, 8)}••••••••${clean.slice(-4)}`;
}

export function createDefaultPixWebhookConfig(maskedSecret = ''): PixWebhookConfig {
  return {
    enabled: true,
    provider: 'efi',
    maskedSecret: maskedSecret || 'pixwh_••••••••••••',
    secretConfigured: Boolean(maskedSecret),
    autoMarkInvoicePaid: true,
    autoMoveLeadToClosed: true,
    autoSendWhatsAppReceipt: true,
    strictAmountCheck: true,
    updatedAt: new Date().toISOString(),
  };
}

function toCleanString(value: unknown, maxLen = 120): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function parsePositiveAmount(value: unknown, centsMode = false): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const raw =
    typeof value === 'string'
      ? Number(value.trim().replace(',', '.'))
      : Number(value);
  if (!Number.isFinite(raw) || raw <= 0) return undefined;
  const normalized = centsMode ? raw / 100 : raw;
  return Math.round(normalized * 100) / 100;
}

export function normalizeInvoiceLookupKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Normalizes inbound PIX confirmation webhooks from multiple Brazilian PSPs
 * (Efí/BACEN array `pix[]`, Asaas, Mercado Pago, OpenPix/Woovi, PagBank, Inter, or Custom JSON).
 */
export function normalizeInboundPixPayload(
  payload: unknown,
  fallbackProvider: PixWebhookProviderId = 'bacen_custom',
): NormalizedPixPaymentEvent | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const nowIso = new Date().toISOString();

  // 1) BACEN / Efí Bank / Banco Inter standard `{ pix: [ { endToEndId, txid, valor, horario, pagador } ] }`
  if (Array.isArray(root.pix) && root.pix.length > 0 && root.pix[0] && typeof root.pix[0] === 'object') {
    const entry = root.pix[0] as Record<string, unknown>;
    const pagador =
      entry.pagador && typeof entry.pagador === 'object'
        ? (entry.pagador as Record<string, unknown>)
        : undefined;
    const endToEndId =
      toCleanString(entry.endToEndId ?? entry.e2eId, 64) ?? `E2E-${Date.now()}`;
    const txid = toCleanString(entry.txid, 64);
    const invoiceRef = toCleanString(entry.invoiceId ?? entry.reference ?? txid, 64);
    const amountBRL = parsePositiveAmount(entry.valor ?? entry.amount);
    const payerName = toCleanString(
      pagador?.nome ?? entry.payerName ?? entry.infoPagador,
      100,
    );
    const paidAt = toCleanString(entry.horario ?? entry.paidAt, 40) ?? nowIso;

    return {
      provider: fallbackProvider === 'inter' ? 'inter' : 'efi',
      eventType: 'pix.received',
      isPaidEvent: true,
      invoiceRef,
      txid,
      endToEndId,
      amountBRL,
      payerName,
      paidAt,
    };
  }

  // 2) Asaas `{ event: 'PAYMENT_RECEIVED' | 'PAYMENT_CONFIRMED', payment: { id, externalReference, value, ... } }`
  if (root.payment && typeof root.payment === 'object') {
    const payment = root.payment as Record<string, unknown>;
    const eventName = toCleanString(root.event, 64) ?? 'PAYMENT_RECEIVED';
    const upperEvent = eventName.toUpperCase();
    const isPaidEvent =
      upperEvent === 'PAYMENT_RECEIVED' ||
      upperEvent === 'PAYMENT_CONFIRMED' ||
      toCleanString(payment.status, 32)?.toUpperCase() === 'RECEIVED';
    const endToEndId =
      toCleanString(payment.endToEndId ?? payment.pixTransaction ?? payment.id, 64) ??
      `ASAAS-${Date.now()}`;
    const invoiceRef = toCleanString(
      payment.externalReference ?? payment.invoiceNumber ?? payment.description,
      64,
    );
    const txid = toCleanString(payment.txid ?? payment.externalReference ?? payment.id, 64);
    const amountBRL = parsePositiveAmount(payment.value ?? payment.netValue);
    const payerName = toCleanString(payment.customerName, 100);
    const paidAt = toCleanString(payment.paymentDate ?? payment.confirmedDate, 40) ?? nowIso;

    return {
      provider: 'asaas',
      eventType: eventName,
      isPaidEvent,
      invoiceRef,
      txid,
      endToEndId,
      amountBRL,
      payerName,
      paidAt,
    };
  }

  // 3) OpenPix / Woovi `{ event: 'OPENPIX:CHARGE_COMPLETED', charge: { correlationID, value (cents), transactionID }, pix: { endToEndId } }`
  if (root.charge && typeof root.charge === 'object') {
    const charge = root.charge as Record<string, unknown>;
    const pixObj =
      root.pix && typeof root.pix === 'object' && !Array.isArray(root.pix)
        ? (root.pix as Record<string, unknown>)
        : undefined;
    const customer =
      charge.customer && typeof charge.customer === 'object'
        ? (charge.customer as Record<string, unknown>)
        : undefined;
    const eventName = toCleanString(root.event, 64) ?? 'OPENPIX:CHARGE_COMPLETED';
    const statusStr = toCleanString(charge.status, 32)?.toUpperCase() ?? '';
    const isPaidEvent =
      eventName.toUpperCase().includes('COMPLETED') ||
      statusStr === 'COMPLETED' ||
      statusStr === 'PAID';
    const endToEndId =
      toCleanString(pixObj?.endToEndId ?? charge.endToEndId ?? charge.transactionID, 64) ??
      `OPENPIX-${Date.now()}`;
    const invoiceRef = toCleanString(charge.correlationID ?? charge.identifier, 64);
    const txid = toCleanString(charge.transactionID ?? charge.correlationID, 64);
    // OpenPix sends charge.value in integer cents (e.g. 149000 = R$ 1.490,00)
    const rawVal = charge.value;
    const amountBRL =
      typeof rawVal === 'number' && Number.isInteger(rawVal) && rawVal >= 100
        ? parsePositiveAmount(rawVal, true)
        : parsePositiveAmount(rawVal, false);
    const payerName = toCleanString(customer?.name, 100);
    const paidAt = toCleanString(charge.paidAt ?? pixObj?.time, 40) ?? nowIso;

    return {
      provider: 'openpix',
      eventType: eventName,
      isPaidEvent,
      invoiceRef,
      txid,
      endToEndId,
      amountBRL,
      payerName,
      paidAt,
    };
  }

  // 4) Mercado Pago `{ type: 'payment', action: 'payment.updated', data: { id, external_reference, transaction_amount, status } }`
  if (root.data && typeof root.data === 'object') {
    const data = root.data as Record<string, unknown>;
    const eventName = toCleanString(root.action ?? root.type, 64) ?? 'payment.updated';
    const statusStr = toCleanString(data.status ?? root.status, 32)?.toLowerCase() ?? 'approved';
    const isPaidEvent =
      statusStr === 'approved' ||
      statusStr === 'paid' ||
      statusStr === 'confirmed';
    const endToEndId =
      toCleanString(
        data.endToEndId ?? data.e2e_id ?? data.id ?? root.id,
        64,
      ) ?? `MP-${Date.now()}`;
    const invoiceRef = toCleanString(
      data.external_reference ?? data.invoiceId ?? root.external_reference,
      64,
    );
    const txid = toCleanString(data.txid ?? data.external_reference ?? String(data.id ?? ''), 64);
    const amountBRL = parsePositiveAmount(
      data.transaction_amount ?? data.amount ?? root.transaction_amount,
    );
    const payer =
      data.payer && typeof data.payer === 'object'
        ? (data.payer as Record<string, unknown>)
        : undefined;
    const payerName = toCleanString(payer?.name ?? payer?.first_name ?? data.payerName, 100);
    const paidAt = toCleanString(data.date_approved ?? root.date_created, 40) ?? nowIso;

    return {
      provider: 'mercadopago',
      eventType: eventName,
      isPaidEvent,
      invoiceRef,
      txid,
      endToEndId,
      amountBRL,
      payerName,
      paidAt,
    };
  }

  // 5) PagBank / Generic JSON `{ invoiceId, txid, endToEndId, amount, status, payerName, paidAt }`
  const invoiceRef = toCleanString(
    root.invoiceId ?? root.reference_id ?? root.externalReference ?? root.txid,
    64,
  );
  const txid = toCleanString(root.txid ?? root.reference_id ?? root.invoiceId, 64);
  const endToEndId = toCleanString(
    root.endToEndId ?? root.e2eId ?? root.transactionId ?? root.id,
    64,
  );
  if (!invoiceRef && !txid && !endToEndId) return null;

  const statusRaw = toCleanString(root.status ?? root.event, 40)?.toLowerCase() ?? 'paid';
  const isPaidEvent =
    !statusRaw ||
    statusRaw.includes('paid') ||
    statusRaw.includes('pago') ||
    statusRaw.includes('approved') ||
    statusRaw.includes('confirmed') ||
    statusRaw.includes('received') ||
    statusRaw.includes('completed') ||
    statusRaw === 'pix.confirmed';

  const providerHint = isValidPixWebhookProvider(root.provider)
    ? root.provider
    : root.reference_id
      ? 'pagbank'
      : fallbackProvider;

  return {
    provider: providerHint,
    eventType: toCleanString(root.event, 64) ?? 'pix.confirmed',
    isPaidEvent,
    invoiceRef,
    txid,
    endToEndId: endToEndId ?? `PIX-${Date.now()}`,
    amountBRL: parsePositiveAmount(root.amount ?? root.valor ?? root.amountBRL),
    payerName: toCleanString(root.payerName ?? root.pagador, 100),
    paidAt: toCleanString(root.paidAt ?? root.horario, 40) ?? nowIso,
  };
}

/**
 * Matches an incoming PIX webhook event to an existing Invoice by exact ID,
 * alphanumeric normalized ID (matches BACEN `txid` stripped of hyphens), or embedded txid inside `pixCode`.
 */
export function matchInvoiceForPixPayment(
  invoices: Invoice[],
  event: Pick<NormalizedPixPaymentEvent, 'invoiceRef' | 'txid'>,
): Invoice | null {
  const candidates = [event.invoiceRef, event.txid].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );
  if (candidates.length === 0) return null;

  // Pass 1: exact invoice id match (case-insensitive)
  for (const candidate of candidates) {
    const exact = invoices.find((inv) => inv.id.toLowerCase() === candidate.trim().toLowerCase());
    if (exact) return exact;
  }

  // Pass 2: normalized alphanumeric match (e.g. txid `FAT2026085` matches `FAT-2026-085`)
  const normalizedCandidates = candidates
    .map((c) => normalizeInvoiceLookupKey(c))
    .filter((c) => c.length >= 4);

  for (const norm of normalizedCandidates) {
    const found = invoices.find((inv) => {
      const normId = normalizeInvoiceLookupKey(inv.id);
      return normId === norm || norm.includes(normId) || inv.pixCode.toUpperCase().includes(norm);
    });
    if (found) return found;
  }

  return null;
}

export interface PixReconciliationOutcome {
  status: PixWebhookEventStatus;
  invoice?: Invoice;
  reason: string;
}

export function evaluatePixReconciliation(params: {
  invoices: Invoice[];
  event: NormalizedPixPaymentEvent;
  processedEndToEndIds: Set<string>;
  strictAmountCheck: boolean;
}): PixReconciliationOutcome {
  const { invoices, event, processedEndToEndIds, strictAmountCheck } = params;

  if (!event.isPaidEvent) {
    return {
      status: 'ignored',
      reason: `Evento "${event.eventType}" ignorado por não indicar liquidação PIX confirmada.`,
    };
  }

  const matched = matchInvoiceForPixPayment(invoices, event);

  if (processedEndToEndIds.has(event.endToEndId)) {
    return {
      status: 'idempotent',
      invoice: matched ?? undefined,
      reason: `PIX ${event.endToEndId} já foi processado anteriormente (idempotente).`,
    };
  }

  if (!matched) {
    return {
      status: 'not_found',
      reason: `Nenhuma fatura encontrada para referência "${event.invoiceRef ?? event.txid ?? 'sem referência'}".`,
    };
  }

  if (matched.status === 'pago') {
    return {
      status: 'idempotent',
      invoice: matched,
      reason: `Fatura ${matched.id} já consta como paga (confirmação duplicada ignorada).`,
    };
  }

  if (
    strictAmountCheck &&
    event.amountBRL !== undefined &&
    event.amountBRL + 0.01 < matched.amount
  ) {
    return {
      status: 'amount_mismatch',
      invoice: matched,
      reason: `Valor recebido (R$ ${event.amountBRL.toFixed(2)}) menor que o valor da fatura ${matched.id} (R$ ${matched.amount.toFixed(2)}).`,
    };
  }

  return {
    status: 'confirmed',
    invoice: matched,
    reason: `PIX confirmado instantaneamente para ${matched.id} (${matched.customerName}).`,
  };
}

export function buildSamplePixWebhookPayload(
  provider: PixWebhookProviderId,
  invoice: { id: string; customerName: string; amount: number },
  endToEndId = `E18236120202612101500s${String(Date.now()).slice(-10)}`,
): Record<string, unknown> {
  const txid = normalizeInvoiceLookupKey(invoice.id);
  const nowIso = new Date().toISOString();

  if (provider === 'efi' || provider === 'inter') {
    return {
      pix: [
        {
          endToEndId,
          txid,
          valor: invoice.amount.toFixed(2),
          horario: nowIso,
          pagador: {
            nome: invoice.customerName,
          },
        },
      ],
    };
  }

  if (provider === 'asaas') {
    return {
      event: 'PAYMENT_RECEIVED',
      payment: {
        id: `pay_${txid.toLowerCase()}`,
        externalReference: invoice.id,
        endToEndId,
        value: invoice.amount,
        customerName: invoice.customerName,
        status: 'RECEIVED',
        paymentDate: nowIso,
      },
    };
  }

  if (provider === 'openpix') {
    return {
      event: 'OPENPIX:CHARGE_COMPLETED',
      charge: {
        correlationID: invoice.id,
        transactionID: txid,
        value: Math.round(invoice.amount * 100),
        status: 'COMPLETED',
        paidAt: nowIso,
        customer: { name: invoice.customerName },
      },
      pix: { endToEndId, time: nowIso },
    };
  }

  if (provider === 'mercadopago') {
    return {
      type: 'payment',
      action: 'payment.updated',
      data: {
        id: endToEndId,
        external_reference: invoice.id,
        transaction_amount: invoice.amount,
        status: 'approved',
        date_approved: nowIso,
        payer: { name: invoice.customerName },
      },
    };
  }

  return {
    event: 'pix.confirmed',
    provider,
    invoiceId: invoice.id,
    txid,
    endToEndId,
    amount: invoice.amount,
    payerName: invoice.customerName,
    paidAt: nowIso,
  };
}

export function computePixWebhookSummary(logs: PixWebhookLogRecord[]): PixWebhookSummary {
  let confirmedCount = 0;
  let confirmedVolumeBRL = 0;
  let idempotentCount = 0;
  let rejectedCount = 0;
  let lastConfirmedAt: string | undefined;

  for (const log of logs) {
    if (log.status === 'confirmed') {
      confirmedCount += 1;
      confirmedVolumeBRL += log.amountBRL ?? 0;
      if (!lastConfirmedAt) {
        lastConfirmedAt = log.receivedAt;
      }
    } else if (log.status === 'idempotent') {
      idempotentCount += 1;
    } else if (log.status === 'rejected_signature' || log.status === 'amount_mismatch') {
      rejectedCount += 1;
    }
  }

  return {
    totalEvents: logs.length,
    confirmedCount,
    confirmedVolumeBRL: Math.round(confirmedVolumeBRL * 100) / 100,
    idempotentCount,
    rejectedCount,
    lastConfirmedAt,
  };
}

export type PixLogStatusFilter = 'todos' | 'confirmados' | 'idempotentes' | 'alertas';

export function filterPixWebhookLogs(
  logs: readonly PixWebhookLogRecord[],
  options: { search?: string; statusFilter?: PixLogStatusFilter } = {},
): PixWebhookLogRecord[] {
  const q = (options.search ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const statusFilter = options.statusFilter ?? 'todos';

  return logs.filter((log) => {
    if (statusFilter === 'confirmados' && log.status !== 'confirmed') return false;
    if (statusFilter === 'idempotentes' && log.status !== 'idempotent') return false;
    if (
      statusFilter === 'alertas' &&
      log.status !== 'rejected_signature' &&
      log.status !== 'amount_mismatch' &&
      log.status !== 'not_found'
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      log.invoiceId ?? '',
      log.txid ?? '',
      log.endToEndId ?? '',
      log.payerName ?? '',
      log.provider,
      log.message,
    ]
      .join(' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function escapePixCsvCell(raw: unknown): string {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPixWebhookLogsCsv(logs: readonly PixWebhookLogRecord[]): string {
  const headers = [
    'ID',
    'RecebidoEm',
    'Provedor',
    'Status',
    'Fatura',
    'TXID',
    'EndToEndId',
    'ValorBRL',
    'Pagador',
    'Simulado',
    'ReciboWhatsApp',
    'Mensagem',
  ];
  const rows = logs.map((log) =>
    [
      log.id,
      log.receivedAt,
      log.provider,
      log.status,
      log.invoiceId ?? '',
      log.txid ?? '',
      log.endToEndId ?? '',
      log.amountBRL !== undefined ? log.amountBRL.toFixed(2) : '',
      log.payerName ?? '',
      log.simulated ? 'Sim' : 'Nao',
      log.whatsappReceiptSent === undefined ? '' : log.whatsappReceiptSent ? 'Sim' : 'Nao',
      log.message,
    ]
      .map(escapePixCsvCell)
      .join(','),
  );
  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

