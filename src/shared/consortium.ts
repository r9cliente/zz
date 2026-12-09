export type ConsortiumCategory = 'imovel' | 'automovel' | 'pesados' | 'servicos';

export type LeadStage = 'novo' | 'qualificado' | 'simulacao' | 'proposta' | 'fechado';

export type InvoiceStatus = 'pendente' | 'pago' | 'vencido';

export interface ChatMessage {
  id: string;
  sender: 'cliente' | 'ia' | 'corretor';
  text: string;
  timestamp: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  category: ConsortiumCategory;
  creditAmount: number;
  termMonths: number;
  stage: LeadStage;
  aiPaused: boolean;
  lastInteraction: string;
  notes: string;
  messages: ChatMessage[];
}

export interface Invoice {
  id: string;
  leadId: string;
  customerName: string;
  description: string;
  amount: number;
  dueDate: string;
  status: InvoiceStatus;
  pixCode: string;
  boletoLine: string;
  paidAt?: string;
}

export interface WhatsAppSession {
  id: string;
  name: string;
  phone: string;
  status: 'conectado' | 'aguardando_qr' | 'desconectado';
  lastSync: string;
  qrPayload: string;
  messagesToday: number;
}

export interface BotSettings {
  botNiche: string;
  aiProvider: 'GEMINI' | 'OPENAI';
  geminiModel: string;
  systemPrompt: string;
  simulateTyping: boolean;
  autoFollowUpHours: number;
  publicBaseUrl: string;
}

export interface SimulationInput {
  category: ConsortiumCategory;
  creditAmount: number;
  termMonths: number;
  adminFeePercent: number;
  reserveFundPercent: number;
  bidPercent: number;
  embeddedBidPercent: number;
}

export interface SimulationResult {
  creditAmount: number;
  termMonths: number;
  totalRatePercent: number;
  totalPayable: number;
  fullInstallment: number;
  halfInstallment: number;
  totalBidValue: number;
  embeddedBidValue: number;
  ownResourceBidValue: number;
  netCreditLetter: number;
  postBidInstallment: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateConsortiumSimulation(input: SimulationInput): SimulationResult {
  const creditAmount = Math.max(10000, Number.isFinite(input.creditAmount) ? input.creditAmount : 10000);
  const termMonths = Math.max(12, Math.round(Number.isFinite(input.termMonths) ? input.termMonths : 60));
  const adminFeePercent = Math.max(0, Math.min(40, Number.isFinite(input.adminFeePercent) ? input.adminFeePercent : 16));
  const reserveFundPercent = Math.max(0, Math.min(10, Number.isFinite(input.reserveFundPercent) ? input.reserveFundPercent : 2));
  const bidPercent = Math.max(0, Math.min(80, Number.isFinite(input.bidPercent) ? input.bidPercent : 0));
  const embeddedBidPercent = Math.max(
    0,
    Math.min(bidPercent, Math.min(30, Number.isFinite(input.embeddedBidPercent) ? input.embeddedBidPercent : 0)),
  );

  const totalRatePercent = roundCurrency(adminFeePercent + reserveFundPercent);
  const totalPayable = roundCurrency(creditAmount * (1 + totalRatePercent / 100));
  const fullInstallment = roundCurrency(totalPayable / termMonths);
  const halfInstallment = roundCurrency(fullInstallment * 0.5);

  const totalBidValue = roundCurrency(creditAmount * (bidPercent / 100));
  const embeddedBidValue = roundCurrency(creditAmount * (embeddedBidPercent / 100));
  const ownResourceBidValue = roundCurrency(Math.max(0, totalBidValue - embeddedBidValue));
  const netCreditLetter = roundCurrency(Math.max(0, creditAmount - embeddedBidValue));

  const remainingBalance = Math.max(0, totalPayable - totalBidValue);
  const remainingTerm = Math.max(1, termMonths - 1);
  const postBidInstallment = roundCurrency(remainingBalance / remainingTerm);

  return {
    creditAmount,
    termMonths,
    totalRatePercent,
    totalPayable,
    fullInstallment,
    halfInstallment,
    totalBidValue,
    embeddedBidValue,
    ownResourceBidValue,
    netCreditLetter,
    postBidInstallment,
  };
}

export function buildPixCopyPaste(invoiceId: string, customerName: string, amount: number): string {
  const normalizedName = customerName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .slice(0, 22)
    .toUpperCase() || 'CONSORCIOBOT';
  const amountText = roundCurrency(Math.max(0.01, amount)).toFixed(2);
  const txId = invoiceId.replace(/[^A-Za-z0-9]/g, '').slice(0, 16).toUpperCase() || 'FATURA01';
  return `00020126580014BR.GOV.BCB.PIX0136consorciobot-pix-${txId}520400005303986540${amountText.length}${amountText}5802BR5916${normalizedName}6009SAO PAULO62070503***6304A1B2`;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function filterLeads(
  leads: Lead[],
  search: string,
  stage: LeadStage | 'todos',
  category: ConsortiumCategory | 'todas',
): Lead[] {
  const q = search.trim().toLowerCase();
  return leads.filter((lead) => {
    if (stage !== 'todos' && lead.stage !== stage) return false;
    if (category !== 'todas' && lead.category !== category) return false;
    if (!q) return true;
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.phone.toLowerCase().includes(q) ||
      lead.notes.toLowerCase().includes(q)
    );
  });
}

export interface PipelineMetrics {
  totalLeads: number;
  activeAiCount: number;
  pipelineCreditVolume: number;
  closedCreditVolume: number;
  pendingInvoicesAmount: number;
  paidInvoicesAmount: number;
}

export function computePipelineMetrics(leads: Lead[], invoices: Invoice[]): PipelineMetrics {
  const totalLeads = leads.length;
  const activeAiCount = leads.filter((l) => !l.aiPaused).length;
  const pipelineCreditVolume = roundCurrency(
    leads.reduce((sum, l) => sum + (l.stage === 'fechado' ? 0 : l.creditAmount), 0),
  );
  const closedCreditVolume = roundCurrency(
    leads.reduce((sum, l) => sum + (l.stage === 'fechado' ? l.creditAmount : 0), 0),
  );
  const pendingInvoicesAmount = roundCurrency(
    invoices.reduce((sum, inv) => sum + (inv.status === 'pago' ? 0 : inv.amount), 0),
  );
  const paidInvoicesAmount = roundCurrency(
    invoices.reduce((sum, inv) => sum + (inv.status === 'pago' ? inv.amount : 0), 0),
  );

  return {
    totalLeads,
    activeAiCount,
    pipelineCreditVolume,
    closedCreditVolume,
    pendingInvoicesAmount,
    paidInvoicesAmount,
  };
}
