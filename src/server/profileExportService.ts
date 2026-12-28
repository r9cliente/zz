import {
  PLAN_SPECS,
  evaluateLicenseStatus,
  resolveTenantInstallSerial,
  type TenantRecord,
} from '../shared/tenants.js';
import {
  computeGraceBlockDeadlineIso,
  formatDateTimePtBr,
} from '../shared/androidAndLicenseHelpers.js';
import {
  countPendingProfileQuickNotes,
  parseProfileQuickNotes,
  type ProfileQuickNote,
} from '../shared/profileQuickNotes.js';
import type { Invoice, Lead } from '../shared/consortium.js';
import type { SuperCrmResponse } from '../shared/superCrm.js';
import type { IntentAudienceRecord } from '../shared/intentAudiences.js';
import {
  getActiveNiche,
  getActiveTenant,
  getSuperCrmIntentDiscovery,
  listSuperCrmLeads,
  store,
} from './store.js';
import { buildXlsxBuffer, type XlsxSheetInput } from './xlsxBuilder.js';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ProfileConsolidatedExportInput {
  isSuperAdmin: boolean;
  ownerDisplayName?: string;
  ownerEmail?: string;
  whatsappConnected: boolean;
  activeTenant: TenantRecord;
  activeNicheName: string;
  leads: Lead[];
  invoices: Invoice[];
  quickNotes: ProfileQuickNote[];
  allTenants?: TenantRecord[];
  superCrm?: SuperCrmResponse | null;
  intentAudiences?: IntentAudienceRecord[];
  exportedAt?: Date;
}

export interface ProfileConsolidatedExportResult {
  filename: string;
  contentType: string;
  buffer: Buffer;
  sheetNames: string[];
}

function sanitizeFilenameSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'workspace'
  );
}

function formatDateSafe(iso?: string): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return formatDateTimePtBr(iso);
}

function formatYesNo(flag: boolean): string {
  return flag ? 'Sim' : 'Não';
}

export function buildProfileConsolidatedWorkbook(
  input: ProfileConsolidatedExportInput,
): ProfileConsolidatedExportResult {
  const exportedAt = input.exportedAt ?? new Date();
  const stamp = exportedAt.toISOString().slice(0, 10);
  const tenant = input.activeTenant;
  const plan = PLAN_SPECS[tenant.planId];
  const validation = evaluateLicenseStatus(tenant);
  const serial = resolveTenantInstallSerial(tenant);
  const graceDeadline = computeGraceBlockDeadlineIso(tenant.expiresAt, tenant.graceHours);
  const activeLeadsValue = input.leads.reduce(
    (sum, lead) => sum + (Number.isFinite(lead.creditAmount) ? lead.creditAmount : 0),
    0,
  );
  const openInvoices = input.invoices.filter((inv) => inv.status !== 'pago');
  const openInvoicesValue = openInvoices.reduce(
    (sum, inv) => sum + (Number.isFinite(inv.amount) ? inv.amount : 0),
    0,
  );
  const paidInvoicesValue = input.invoices
    .filter((inv) => inv.status === 'pago')
    .reduce((sum, inv) => sum + (Number.isFinite(inv.amount) ? inv.amount : 0), 0);
  const pendingNotes = countPendingProfileQuickNotes(input.quickNotes);

  const summaryRows: Array<Array<string | number | { value: string | number; style: 'currency' | 'integer' | 'label' | 'date' | 'default' }>> = [
    [{ value: 'Exportado em', style: 'label' }, { value: formatDateSafe(exportedAt.toISOString()), style: 'date' }],
    [{ value: 'Perfil de acesso', style: 'label' }, input.isSuperAdmin ? 'Super Admin (Acesso Global)' : 'Dono / Administrador'],
    [{ value: 'Responsável', style: 'label' }, input.ownerDisplayName || tenant.ownerName || '—'],
    [{ value: 'E-mail', style: 'label' }, input.ownerEmail || tenant.ownerEmail || '—'],
    [{ value: 'WhatsApp / Telefone', style: 'label' }, tenant.ownerPhone || '—'],
    [{ value: 'Empresa / Workspace', style: 'label' }, tenant.companyName],
    [{ value: 'Identificador (slug)', style: 'label' }, tenant.slug],
    [{ value: 'Nicho', style: 'label' }, input.activeNicheName || tenant.nicheId],
    [{ value: 'Status WhatsApp', style: 'label' }, input.whatsappConnected ? 'Conectado' : 'Aguardando conexão'],
    [{ value: 'Plano', style: 'label' }, plan.name],
    [{ value: 'Mensalidade do plano', style: 'label' }, { value: plan.monthlyPriceBRL, style: 'currency' }],
    [{ value: 'Status da licença', style: 'label' }, input.isSuperAdmin ? `${validation.effectiveStatus} (Super Admin sem bloqueio)` : validation.effectiveStatus],
    [{ value: 'Criado em', style: 'label' }, { value: formatDateSafe(tenant.createdAt), style: 'date' }],
    [{ value: 'Validade da licença', style: 'label' }, { value: formatDateSafe(tenant.expiresAt), style: 'date' }],
    [{ value: 'Carência (horas)', style: 'label' }, { value: tenant.graceHours, style: 'integer' }],
    [{ value: 'Bloqueio previsto após carência', style: 'label' }, { value: graceDeadline ? formatDateSafe(graceDeadline) : '—', style: 'date' }],
    [{ value: 'Serial de instalação', style: 'label' }, serial],
    [{ value: 'Chave da licença', style: 'label' }, tenant.licenseKey],
    [{ value: 'Sessões WhatsApp ativas', style: 'label' }, { value: tenant.telemetry.activeSessions, style: 'integer' }],
    [{ value: 'Limite sessões WhatsApp', style: 'label' }, { value: plan.maxSessions, style: 'integer' }],
    [{ value: 'Limite mensagens IA / mês', style: 'label' }, { value: plan.monthlyMessagesLimit, style: 'integer' }],
    [{ value: 'Leads ativos (workspace)', style: 'label' }, { value: input.leads.length, style: 'integer' }],
    [{ value: 'Valor total em pipeline (workspace)', style: 'label' }, { value: activeLeadsValue, style: 'currency' }],
    [{ value: 'Faturas em aberto / vencidas (qtd)', style: 'label' }, { value: openInvoices.length, style: 'integer' }],
    [{ value: 'Valor faturas em aberto / vencidas', style: 'label' }, { value: openInvoicesValue, style: 'currency' }],
    [{ value: 'Valor faturas pagas', style: 'label' }, { value: paidInvoicesValue, style: 'currency' }],
    [{ value: 'Anotações rápidas pendentes', style: 'label' }, { value: pendingNotes, style: 'integer' }],
    [{ value: 'Anotações rápidas totais', style: 'label' }, { value: input.quickNotes.length, style: 'integer' }],
  ];

  if (input.isSuperAdmin) {
    const allTenants = input.allTenants ?? [];
    const superCrmLeads = input.superCrm?.leads ?? [];
    const superCrmTotalValue = superCrmLeads.reduce(
      (sum, item) => sum + (Number.isFinite(item.lead.creditAmount) ? item.lead.creditAmount : 0),
      0,
    );
    summaryRows.push(
      [{ value: 'Total de tenants (plataforma)', style: 'label' }, { value: allTenants.length, style: 'integer' }],
      [{ value: 'Total de leads Super CRM', style: 'label' }, { value: superCrmLeads.length, style: 'integer' }],
      [{ value: 'Pipeline consolidado Super CRM', style: 'label' }, { value: superCrmTotalValue, style: 'currency' }],
      [{ value: 'Públicos e nichos salvos', style: 'label' }, { value: input.intentAudiences?.length ?? 0, style: 'integer' }],
    );
  }

  const sheets: XlsxSheetInput[] = [
    {
      name: 'Resumo',
      columns: ['Indicador', 'Valor Consolidado'],
      rows: summaryRows,
      columnWidths: [38, 44],
      autoFilter: false,
    },
    {
      name: 'Leads Workspace',
      columns: [
        'ID',
        'Nome',
        'Telefone',
        'Categoria',
        'Etapa',
        'Valor (R$)',
        'Prazo (meses)',
        'IA Pausada',
        'Responsável',
        'Tags',
        'Última Interação',
        'Notas',
      ],
      columnStyles: [
        'default',
        'default',
        'default',
        'default',
        'default',
        'currency',
        'integer',
        'default',
        'default',
        'wrap',
        'date',
        'wrap',
      ],
      rows: input.leads.map((lead) => [
        lead.id,
        lead.name,
        lead.phone,
        lead.category || '—',
        lead.stage,
        Number.isFinite(lead.creditAmount) ? lead.creditAmount : 0,
        Number.isFinite(lead.termMonths) ? lead.termMonths : 0,
        formatYesNo(lead.aiPaused),
        lead.assignee || '—',
        (lead.tags ?? []).join(', '),
        lead.lastInteraction || '—',
        lead.notes || '',
      ]),
    },
    {
      name: 'Faturas Workspace',
      columns: [
        'ID',
        'Cliente',
        'Descrição',
        'Valor (R$)',
        'Vencimento',
        'Status',
        'Pago em',
        'Origem Pagamento',
      ],
      columnStyles: [
        'default',
        'default',
        'wrap',
        'currency',
        'date',
        'default',
        'date',
        'default',
      ],
      rows: input.invoices.map((inv) => [
        inv.id,
        inv.customerName,
        inv.description,
        Number.isFinite(inv.amount) ? inv.amount : 0,
        inv.dueDate || '—',
        inv.status,
        inv.paidAt ? formatDateSafe(inv.paidAt) : '—',
        inv.paidVia ?? '—',
      ]),
    },
  ];

  // Cross-tenant sheets are strictly gated by server-verified Super Admin role
  if (input.isSuperAdmin) {
    const allTenants = input.allTenants ?? [];
    sheets.push({
      name: 'Todos os Tenants',
      columns: [
        'ID',
        'Empresa',
        'Slug',
        'Responsável',
        'E-mail',
        'Telefone',
        'Nicho',
        'Plano',
        'Mensalidade (R$)',
        'Status Licença',
        'Validade',
        'Carência (h)',
        'Serial Instalação',
        'Chave Licença',
        'Sessões WA',
        'Criado em',
      ],
      columnStyles: [
        'default',
        'default',
        'default',
        'default',
        'default',
        'default',
        'default',
        'default',
        'currency',
        'default',
        'date',
        'integer',
        'default',
        'default',
        'integer',
        'date',
      ],
      rows: allTenants.map((item) => {
        const itemPlan = PLAN_SPECS[item.planId];
        return [
          item.id,
          item.companyName,
          item.slug,
          item.ownerName,
          item.ownerEmail,
          item.ownerPhone,
          item.nicheId,
          itemPlan.name,
          itemPlan.monthlyPriceBRL,
          evaluateLicenseStatus(item).effectiveStatus,
          formatDateSafe(item.expiresAt),
          item.graceHours,
          resolveTenantInstallSerial(item),
          item.licenseKey,
          item.telemetry.activeSessions,
          formatDateSafe(item.createdAt),
        ];
      }),
    });

    const superCrmLeads = input.superCrm?.leads ?? [];
    sheets.push({
      name: 'Super CRM',
      columns: [
        'Tenant',
        'Nicho',
        'Plano',
        'Licença',
        'Lead',
        'Telefone',
        'Etapa',
        'Valor (R$)',
        'Prazo (meses)',
        'IA Pausada',
        'Aguardando Resposta',
        'Responsável',
        'Tags',
        'Última Mensagem',
        'Notas',
      ],
      columnStyles: [
        'default',
        'default',
        'default',
        'default',
        'default',
        'default',
        'default',
        'currency',
        'integer',
        'default',
        'default',
        'default',
        'wrap',
        'wrap',
        'wrap',
      ],
      rows: superCrmLeads.map((entry) => [
        entry.tenantName,
        entry.nicheName,
        PLAN_SPECS[entry.tenantPlanId]?.name ?? entry.tenantPlanId,
        entry.tenantLicenseStatus,
        entry.lead.name,
        entry.lead.phone,
        entry.lead.stage,
        Number.isFinite(entry.lead.creditAmount) ? entry.lead.creditAmount : 0,
        Number.isFinite(entry.lead.termMonths) ? entry.lead.termMonths : 0,
        formatYesNo(entry.lead.aiPaused),
        formatYesNo(entry.isWaitingReply),
        entry.lead.assignee || '—',
        (entry.lead.tags ?? []).join(', '),
        entry.lastMessagePreview || '',
        entry.lead.notes || '',
      ]),
    });

    const audiences = input.intentAudiences ?? [];
    if (audiences.length > 0) {
      sheets.push({
        name: 'Públicos e Nichos',
        columns: [
          'Nome',
          'Nicho Alvo',
          'Leads',
          'Tenants Distintos',
          'Quentes',
          'Mornos',
          'Valor Total (R$)',
          'Score Médio',
          'Oferta Recomendada',
          'Criado em',
        ],
        columnStyles: [
          'default',
          'default',
          'integer',
          'integer',
          'integer',
          'integer',
          'currency',
          'integer',
          'wrap',
          'date',
        ],
        rows: audiences.map((aud) => [
          aud.name,
          aud.targetNicheName,
          aud.metrics.leadCount,
          aud.metrics.distinctTenantsCount,
          aud.metrics.hotCount,
          aud.metrics.warmCount,
          aud.metrics.totalValueBRL,
          Math.round(aud.metrics.avgScore),
          aud.recommendedOffer || '',
          formatDateSafe(aud.createdAt),
        ]),
      });
    }
  }

  sheets.push({
    name: 'Anotações Rápidas',
    columns: ['Status', 'Fixada', 'Lembrete', 'Criada em'],
    columnStyles: ['default', 'default', 'wrap', 'date'],
    columnWidths: [14, 10, 56, 22],
    rows: input.quickNotes.map((note) => [
      note.done ? 'Concluída' : 'Pendente',
      formatYesNo(Boolean(note.pinned)),
      note.text,
      formatDateSafe(note.createdAt),
    ]),
  });

  const buffer = buildXlsxBuffer({
    title: `Dados Consolidados — ${tenant.companyName}`,
    creator: input.ownerDisplayName || tenant.ownerName || 'ZapSaaSPro',
    createdAt: exportedAt,
    sheets,
  });

  const slug = sanitizeFilenameSlug(tenant.slug || tenant.companyName);
  const scope = input.isSuperAdmin ? 'consolidado-global' : 'dados-consolidados';
  return {
    filename: `zapsaas-${scope}-${slug}-${stamp}.xlsx`,
    contentType: XLSX_MIME_TYPE,
    buffer,
    sheetNames: sheets.map((s) => s.name),
  };
}

export function buildProfileConsolidatedExportFromStore(options: {
  isSuperAdmin: boolean;
  ownerDisplayName?: string;
  ownerEmail?: string;
  whatsappConnected: boolean;
  rawQuickNotes?: unknown;
}): ProfileConsolidatedExportResult {
  const activeTenant = getActiveTenant();
  const activeNiche = getActiveNiche();
  const quickNotes = parseProfileQuickNotes(
    Array.isArray(options.rawQuickNotes) ? JSON.stringify(options.rawQuickNotes) : null,
  );
  const isSuperAdmin = Boolean(options.isSuperAdmin);
  const superCrm = isSuperAdmin ? listSuperCrmLeads() : null;
  const intentAudiences = isSuperAdmin ? getSuperCrmIntentDiscovery().savedAudiences : [];

  return buildProfileConsolidatedWorkbook({
    isSuperAdmin,
    ownerDisplayName: options.ownerDisplayName,
    ownerEmail: options.ownerEmail,
    whatsappConnected: options.whatsappConnected,
    activeTenant,
    activeNicheName: activeNiche.name,
    leads: store.leads,
    invoices: store.invoices,
    quickNotes,
    allTenants: isSuperAdmin ? store.tenants : undefined,
    superCrm,
    intentAudiences,
  });
}
