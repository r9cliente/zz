import type {
  BotSettings,
  ConsortiumCategory,
  Invoice,
  InvoiceStatus,
  Lead,
  LeadStage,
  WhatsAppSession,
} from '../shared/consortium';

export interface AppStateResponse {
  leads: Lead[];
  invoices: Invoice[];
  sessions: WhatsAppSession[];
  settings: BotSettings;
  geminiConfigured: boolean;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export async function fetchAppState(): Promise<AppStateResponse> {
  const res = await fetch('/api/state');
  return parseJson<AppStateResponse>(res);
}

export async function fetchInvoiceById(id: string): Promise<Invoice> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`);
  return parseJson<Invoice>(res);
}

export async function createLead(payload: {
  name: string;
  phone: string;
  category: ConsortiumCategory;
  creditAmount: number;
  termMonths: number;
  notes: string;
}): Promise<Lead> {
  const res = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<Lead>(res);
}

export async function updateLead(
  id: string,
  patch: Partial<{
    stage: LeadStage;
    aiPaused: boolean;
    notes: string;
    creditAmount: number;
    termMonths: number;
    proposalNote: string;
  }>,
): Promise<Lead> {
  const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<Lead>(res);
}

export async function deleteLead(id: string): Promise<void> {
  const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ deleted: boolean }>(res);
}

export async function sendLeadMessage(
  id: string,
  payload: { text: string; sender: 'cliente' | 'corretor'; triggerAi: boolean },
): Promise<{ lead: Lead; aiError: string | null }> {
  const res = await fetch(`/api/leads/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ lead: Lead; aiError: string | null }>(res);
}

export async function createInvoice(payload: {
  leadId?: string;
  customerName: string;
  description: string;
  amount: number;
  dueDate: string;
}): Promise<Invoice> {
  const res = await fetch('/api/invoices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<Invoice>(res);
}

export async function updateInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseJson<Invoice>(res);
}

export async function createSession(payload: {
  name: string;
  phone: string;
}): Promise<WhatsAppSession> {
  const res = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<WhatsAppSession>(res);
}

export async function updateSession(
  id: string,
  action: 'connect' | 'disconnect' | 'refresh_qr',
): Promise<WhatsAppSession> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  return parseJson<WhatsAppSession>(res);
}

export async function saveSettings(settings: Partial<BotSettings>): Promise<BotSettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return parseJson<BotSettings>(res);
}
