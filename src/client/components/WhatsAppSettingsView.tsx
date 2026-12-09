import { useState, type FormEvent } from 'react';
import { Check, Plus, RefreshCw } from 'lucide-react';
import type { BotSettings, WhatsAppSession } from '../../shared/consortium';
import { QrMatrix } from './QrMatrix';

interface WhatsAppSettingsViewProps {
  sessions: WhatsAppSession[];
  settings: BotSettings;
  geminiConfigured: boolean;
  onCreateSession: (payload: { name: string; phone: string }) => Promise<void>;
  onUpdateSession: (id: string, action: 'connect' | 'disconnect' | 'refresh_qr') => Promise<void>;
  onSaveSettings: (settings: Partial<BotSettings>) => Promise<void>;
}

export function WhatsAppSettingsView({
  sessions,
  settings,
  geminiConfigured,
  onCreateSession,
  onUpdateSession,
  onSaveSettings,
}: WhatsAppSettingsViewProps) {
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [botNiche, setBotNiche] = useState(settings.botNiche);
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [simulateTyping, setSimulateTyping] = useState(settings.simulateTyping);
  const [autoFollowUpHours, setAutoFollowUpHours] = useState(settings.autoFollowUpHours);
  const [publicBaseUrl, setPublicBaseUrl] = useState(settings.publicBaseUrl);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const handleAddSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      setSessionError('Informe o nome da operação e o número de WhatsApp.');
      return;
    }
    setSessionError(null);
    await onCreateSession({ name: newName.trim(), phone: newPhone.trim() });
    setNewName('');
    setNewPhone('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await onSaveSettings({
        botNiche,
        geminiModel,
        systemPrompt,
        simulateTyping,
        autoFollowUpHours,
        publicBaseUrl,
      });
      setSettingsSaved(true);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Conexões WhatsApp (Múltiplas contas)</h2>
            <p className="text-xs text-slate-500">
              Gerencie sessões comerciais, pareamento via QR Code e reconexão de números.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {sessions.filter((s) => s.status === 'conectado').length} de {sessions.length} conectadas
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row gap-4 justify-between"
            >
              <div className="space-y-2 flex-1">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{session.name}</h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">{session.phone}</p>
                </div>
                <div className="text-xs space-y-1">
                  <p>
                    Status:{' '}
                    <span
                      className={
                        session.status === 'conectado'
                          ? 'text-emerald-700 font-medium'
                          : session.status === 'aguardando_qr'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-600 font-medium'
                      }
                    >
                      {session.status === 'conectado'
                        ? 'Conectado'
                        : session.status === 'aguardando_qr'
                          ? 'Aguardando leitura QR'
                          : 'Desconectado'}
                    </span>
                  </p>
                  <p className="text-slate-500 font-mono tabular-nums">
                    Mensagens hoje: {session.messagesToday} · {session.lastSync}
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap gap-2">
                  {session.status !== 'conectado' ? (
                    <button
                      type="button"
                      onClick={() => void onUpdateSession(session.id, 'connect')}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                    >
                      Confirmar pareamento
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onUpdateSession(session.id, 'disconnect')}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      Desconectar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onUpdateSession(session.id, 'refresh_qr')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Novo QR
                  </button>
                </div>
              </div>

              {session.status === 'aguardando_qr' && (
                <div className="flex flex-col items-center justify-center">
                  <QrMatrix
                    value={session.qrPayload}
                    size={112}
                    label={`QR Code WhatsApp para ${session.name}`}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={(e) => void handleAddSession(e)} className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5 space-y-1">
            <label htmlFor="sess-name" className="block text-xs font-medium text-slate-700">
              Nova sessão comercial
            </label>
            <input
              id="sess-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: Equipe Automóveis"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="sm:col-span-5 space-y-1">
            <label htmlFor="sess-phone" className="block text-xs font-medium text-slate-700">
              Número WhatsApp
            </label>
            <input
              id="sess-phone"
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="+55 11 99999-0000"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </div>
        </form>
        {sessionError && <p className="text-xs text-red-700">{sessionError}</p>}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Configurações do Assistente IA</h2>
            <p className="text-xs text-slate-500">
              Defina o nicho, prompt consultivo, modelo Gemini e regras de atendimento humanizado.
            </p>
          </div>
          <span className={`text-xs font-medium ${geminiConfigured ? 'text-emerald-700' : 'text-slate-500'}`}>
            {geminiConfigured ? 'Integração Gemini pronta no servidor' : 'Chave gerenciada em Settings > Secrets'}
          </span>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="set-niche" className="block text-xs font-medium text-slate-700">
                Nicho de atuação
              </label>
              <input
                id="set-niche"
                type="text"
                value={botNiche}
                onChange={(e) => setBotNiche(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-model" className="block text-xs font-medium text-slate-700">
                Modelo Gemini
              </label>
              <select
                id="set-model"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Rápido para atendimento)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Alta escala)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-prompt" className="block text-xs font-medium text-slate-700">
              Instruções do sistema (Prompt do consultor)
            </label>
            <textarea
              id="set-prompt"
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="space-y-1.5">
              <label htmlFor="set-url" className="block text-xs font-medium text-slate-700">
                URL pública do servidor (faturas e webhooks)
              </label>
              <input
                id="set-url"
                type="url"
                value={publicBaseUrl}
                onChange={(e) => setPublicBaseUrl(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-followup" className="block text-xs font-medium text-slate-700">
                Follow-up automático (horas sem resposta)
              </label>
              <input
                id="set-followup"
                type="number"
                min={1}
                max={168}
                value={autoFollowUpHours}
                onChange={(e) => setAutoFollowUpHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              id="set-typing"
              type="checkbox"
              checked={simulateTyping}
              onChange={(e) => setSimulateTyping(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <label htmlFor="set-typing" className="text-sm text-slate-700">
              Simular digitação humanizada antes de enviar respostas no WhatsApp
            </label>
          </div>

          <div className="pt-2 flex items-center gap-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {savingSettings ? 'Salvando...' : 'Salvar configurações'}
            </button>
            {settingsSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-4 h-4" />
                Configurações atualizadas
              </span>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
