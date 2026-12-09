import { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  FileText,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import {
  createInvoice,
  createLead,
  createSession,
  deleteLead,
  fetchAppState,
  fetchInvoiceById,
  saveSettings,
  sendLeadMessage,
  updateInvoiceStatus,
  updateLead,
  updateSession,
  type AppStateResponse,
} from './api';
import { formatBRL, type Invoice, type LeadStage } from '../shared/consortium';
import { LeadsView } from './components/LeadsView';
import { ConversationsView } from './components/ConversationsView';
import { SimulatorView } from './components/SimulatorView';
import { InvoicesView } from './components/InvoicesView';
import { WhatsAppSettingsView } from './components/WhatsAppSettingsView';
import { NewLeadModal } from './components/NewLeadModal';
import { QrMatrix } from './components/QrMatrix';

type SectionKey = 'crm' | 'conversas' | 'simulador' | 'faturas' | 'configuracoes';

const NAV_ITEMS: Array<{ key: SectionKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'crm', label: 'Painel CRM', icon: LayoutDashboard },
  { key: 'conversas', label: 'Conversas IA', icon: MessageSquare },
  { key: 'simulador', label: 'Simulador', icon: Calculator },
  { key: 'faturas', label: 'Faturas e PIX', icon: FileText },
  { key: 'configuracoes', label: 'WhatsApp e IA', icon: Settings },
];

function PublicInvoicePage({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchInvoiceById(invoiceId)
      .then(setInvoice)
      .catch((err) => setError(err instanceof Error ? err.message : 'Fatura não encontrada.'));
  }, [invoiceId]);

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Fatura indisponível</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <a
            href="/"
            className="inline-block px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
          >
            Voltar ao painel
          </a>
        </div>
      </main>
    );
  }

  if (!invoice) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">Carregando fatura...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs text-slate-500">ConsorcioBot Pro · Cobrança oficial</p>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">Fatura {invoice.id}</h1>
          </div>
          <span
            className={`text-sm font-semibold ${
              invoice.status === 'pago' ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {invoice.status === 'pago' ? 'Pago' : 'Aguardando pagamento'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <QrMatrix value={invoice.pixCode} size={160} label={`QR Code PIX ${invoice.id}`} />
          <div className="space-y-2 flex-1 w-full">
            <p className="text-sm font-medium text-slate-900">{invoice.customerName}</p>
            <p className="text-xs text-slate-600">{invoice.description}</p>
            <p className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatBRL(invoice.amount)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">Vencimento: {invoice.dueDate}</p>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="public-pix" className="block text-xs font-medium text-slate-700">
            Código PIX Copia e Cola
          </label>
          <div className="flex gap-2">
            <input
              id="public-pix"
              type="text"
              readOnly
              value={invoice.pixCode}
              className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md"
            />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(invoice.pixCode);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar PIX'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Boleto: {invoice.boletoLine}</span>
          <a href="/" className="text-emerald-700 font-medium hover:underline whitespace-nowrap ml-4">
            Ir ao painel
          </a>
        </div>
      </div>
    </main>
  );
}

export function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const invoiceMatch = pathname.match(/^\/fatura\/([^/]+)/);
  if (invoiceMatch) {
    return <PublicInvoicePage invoiceId={decodeURIComponent(invoiceMatch[1])} />;
  }

  const [state, setState] = useState<AppStateResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [section, setSection] = useState<SectionKey>('crm');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const reloadState = async () => {
    try {
      const data = await fetchAppState();
      setState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Falha ao conectar ao servidor.');
    }
  };

  useEffect(() => {
    void reloadState();
  }, []);

  const currentNav = NAV_ITEMS.find((item) => item.key === section) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setSection('crm');
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            ConsorcioBot Pro
          </a>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">Operação WhatsApp IA</p>
          <p className="font-mono tabular-nums">
            {state
              ? `${state.sessions.filter((s) => s.status === 'conectado').length} sessão ativa · ${state.leads.length} leads`
              : 'Sincronizando...'}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">ConsorcioBot Pro</span>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Navegação mobile" className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSection(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menu de navegação"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">ConsorcioBot Pro</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{currentNav.label}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setNewLeadOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Novo Lead
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loadError ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 space-y-3">
              <p className="text-sm font-medium text-red-700">Erro ao carregar dados do servidor</p>
              <p className="text-xs text-slate-600">{loadError}</p>
              <button
                type="button"
                onClick={() => void reloadState()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : !state ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Carregando painel">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="bg-white border border-slate-200 rounded-lg p-5 h-28 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {section === 'crm' && (
                <LeadsView
                  leads={state.leads}
                  invoices={state.invoices}
                  onOpenNewLeadModal={() => setNewLeadOpen(true)}
                  onSelectConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    setSection('conversas');
                  }}
                  onStageChange={async (leadId, stage: LeadStage) => {
                    const updated = await updateLead(leadId, { stage });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onToggleAi={async (leadId, paused) => {
                    const updated = await updateLead(leadId, { aiPaused: paused });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onDeleteLead={async (leadId) => {
                    await deleteLead(leadId);
                    setState((prev) =>
                      prev ? { ...prev, leads: prev.leads.filter((l) => l.id !== leadId) } : prev,
                    );
                  }}
                />
              )}

              {section === 'conversas' && (
                <ConversationsView
                  leads={state.leads}
                  selectedLeadId={selectedLeadId}
                  geminiConfigured={state.geminiConfigured}
                  onSelectLead={setSelectedLeadId}
                  onToggleAi={async (leadId, paused) => {
                    const updated = await updateLead(leadId, { aiPaused: paused });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onSendMessage={async (leadId, payload) => {
                    const { lead: updated, aiError } = await sendLeadMessage(leadId, payload);
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                    return aiError;
                  }}
                />
              )}

              {section === 'simulador' && (
                <SimulatorView
                  leads={state.leads}
                  onAttachProposal={async (leadId, creditAmount, termMonths, summary) => {
                    const updated = await updateLead(leadId, {
                      creditAmount,
                      termMonths,
                      stage: 'simulacao',
                      proposalNote: summary,
                    });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                />
              )}

              {section === 'faturas' && (
                <InvoicesView
                  invoices={state.invoices}
                  leads={state.leads}
                  onCreateInvoice={async (payload) => {
                    const created = await createInvoice(payload);
                    setState((prev) =>
                      prev ? { ...prev, invoices: [created, ...prev.invoices] } : prev,
                    );
                  }}
                  onUpdateStatus={async (id, status) => {
                    const updated = await updateInvoiceStatus(id, status);
                    setState((prev) =>
                      prev
                        ? { ...prev, invoices: prev.invoices.map((inv) => (inv.id === id ? updated : inv)) }
                        : prev,
                    );
                  }}
                />
              )}

              {section === 'configuracoes' && (
                <WhatsAppSettingsView
                  sessions={state.sessions}
                  settings={state.settings}
                  geminiConfigured={state.geminiConfigured}
                  onCreateSession={async (payload) => {
                    const created = await createSession(payload);
                    setState((prev) =>
                      prev ? { ...prev, sessions: [...prev.sessions, created] } : prev,
                    );
                  }}
                  onUpdateSession={async (id, action) => {
                    const updated = await updateSession(id, action);
                    setState((prev) =>
                      prev
                        ? { ...prev, sessions: prev.sessions.map((s) => (s.id === id ? updated : s)) }
                        : prev,
                    );
                  }}
                  onSaveSettings={async (patch) => {
                    const updated = await saveSettings(patch);
                    setState((prev) => (prev ? { ...prev, settings: updated } : prev));
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <NewLeadModal
        open={newLeadOpen}
        onClose={() => setNewLeadOpen(false)}
        onCreate={async (payload) => {
          const created = await createLead(payload);
          setState((prev) => (prev ? { ...prev, leads: [created, ...prev.leads] } : prev));
          setSection('crm');
        }}
      />
    </div>
  );
}
