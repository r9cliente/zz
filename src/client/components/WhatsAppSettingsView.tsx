import { useEffect, useState, type FormEvent } from 'react';
import { Check, KeyRound, LogOut, Plus, QrCode, RefreshCw, ShoppingBag, Volume2 } from 'lucide-react';
import {
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_SPEED_PRESETS,
  TTS_VOICE_TONE_SPECS,
  clampTtsSpeed,
  describeTtsSpeed,
  type BotSettings,
  type TtsVoiceName,
  type TtsVoiceTone,
  type WhatsAppSession,
} from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import type {
  TenantKnowledgeBase,
  TenantKnowledgeInput,
} from '../../shared/tenantKnowledge';
import {
  createDefaultWhatsAppBotModeConfig,
  type BotCommandLogEntry,
  type WhatsAppBotModeConfig,
  type WhatsAppBotModeUpdateInput,
} from '../../shared/whatsappBotMode';
import { TenantIntelligencePanel } from './TenantIntelligencePanel';
import { WhatsAppBotModePanel } from './WhatsAppBotModePanel';

interface WhatsAppSettingsViewProps {
  sessions: WhatsAppSession[];
  settings: BotSettings;
  activeTenant?: TenantRecord;
  whatsappBotMode?: WhatsAppBotModeConfig;
  geminiConfigured: boolean;
  onSaveBotMode?: (payload: WhatsAppBotModeUpdateInput) => Promise<WhatsAppBotModeConfig>;
  onTestBotCommanderCommand?: (payload: {
    commanderPhone: string;
    text: string;
  }) => Promise<{ replyText: string; logEntry: BotCommandLogEntry }>;
  onDeleteCommanderInstruction?: (index: number) => Promise<void>;
  onCreateSession: (payload: { name: string; phone: string }) => Promise<void>;
  onUpdateSession: (
    id: string,
    action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
    pairingPhone?: string,
    accountType?: 'business' | 'personal',
  ) => Promise<void>;
  onSaveSettings: (settings: Partial<BotSettings>) => Promise<void>;
  onSaveTenantKnowledge?: (tenantId: string, profile: TenantKnowledgeInput) => Promise<void>;
  onScanTenantKnowledge?: (
    tenantId: string,
    profile?: TenantKnowledgeInput,
  ) => Promise<TenantKnowledgeBase>;
  onPreviewTts: (payload: {
    voice: TtsVoiceName;
    tone: TtsVoiceTone;
    speed: number;
    text?: string;
  }) => Promise<{ audioUrl: string; mimeType: string }>;
  onOpenApiKeys?: () => void;
  onOpenCatalog?: () => void;
}

const STATUS_LABELS: Record<WhatsAppSession['status'], { label: string; tone: string }> = {
  conectado: { label: 'Conectado (Baileys ativo)', tone: 'text-emerald-700' },
  aguardando_qr: { label: 'Aguardando leitura QR / Código', tone: 'text-amber-700' },
  conectando: { label: 'Conectando ao WhatsApp...', tone: 'text-slate-600' },
  desconectado: { label: 'Desconectado', tone: 'text-slate-500' },
};

export function WhatsAppSettingsView({
  sessions,
  settings,
  activeTenant,
  whatsappBotMode,
  geminiConfigured,
  onSaveBotMode,
  onTestBotCommanderCommand,
  onDeleteCommanderInstruction,
  onCreateSession,
  onUpdateSession,
  onSaveSettings,
  onSaveTenantKnowledge,
  onScanTenantKnowledge,
  onPreviewTts,
  onOpenApiKeys,
  onOpenCatalog,
}: WhatsAppSettingsViewProps) {
  const effectiveBotMode =
    whatsappBotMode ?? activeTenant?.whatsappBotMode ?? createDefaultWhatsAppBotModeConfig('own_number');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [pairingInputs, setPairingInputs] = useState<Record<string, string>>({});
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [botNiche, setBotNiche] = useState(settings.botNiche);
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceName>(settings.ttsVoice);
  const [ttsTone, setTtsTone] = useState<TtsVoiceTone>(settings.ttsTone ?? 'consultivo');
  const [ttsSpeed, setTtsSpeed] = useState<number>(clampTtsSpeed(settings.ttsSpeed ?? 1.0));
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [simulateTyping, setSimulateTyping] = useState(settings.simulateTyping);
  const [replyAudioWithAudio, setReplyAudioWithAudio] = useState(settings.replyAudioWithAudio);
  const [ignoreGroups, setIgnoreGroups] = useState(settings.ignoreGroups);
  const [autoFollowUpHours, setAutoFollowUpHours] = useState(settings.autoFollowUpHours);
  const [publicBaseUrl, setPublicBaseUrl] = useState(settings.publicBaseUrl);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    setCompanyName(settings.companyName);
    setBotNiche(settings.botNiche);
    setGeminiModel(settings.geminiModel);
    setTtsVoice(settings.ttsVoice);
    setTtsTone(settings.ttsTone ?? 'consultivo');
    setTtsSpeed(clampTtsSpeed(settings.ttsSpeed ?? 1.0));
    setSystemPrompt(settings.systemPrompt);
    setSimulateTyping(settings.simulateTyping);
    setReplyAudioWithAudio(settings.replyAudioWithAudio);
    setIgnoreGroups(settings.ignoreGroups);
    setAutoFollowUpHours(settings.autoFollowUpHours);
    setPublicBaseUrl(settings.publicBaseUrl);
  }, [settings]);

  const handleSessionAction = async (
    id: string,
    action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
    pairingPhone?: string,
    accountType?: 'business' | 'personal',
  ) => {
    setBusySessionId(id);
    setSessionError(null);
    try {
      await onUpdateSession(id, action, pairingPhone, accountType);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Erro ao atualizar conexão WhatsApp.');
    } finally {
      setBusySessionId(null);
    }
  };

  const handleAddSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setSessionError('Informe o nome da nova sessão WhatsApp.');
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
        companyName,
        botNiche,
        geminiModel,
        ttsVoice,
        ttsTone,
        ttsSpeed: clampTtsSpeed(ttsSpeed),
        systemPrompt,
        simulateTyping,
        replyAudioWithAudio,
        ignoreGroups,
        autoFollowUpHours,
        publicBaseUrl,
      });
      setSettingsSaved(true);
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePreviewVoice = async () => {
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewAudioUrl(null);
    try {
      const result = await onPreviewTts({
        voice: ttsVoice,
        tone: ttsTone,
        speed: clampTtsSpeed(ttsSpeed),
      });
      setPreviewAudioUrl(result.audioUrl);
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o áudio de teste. Verifique se há uma chave do Google Gemini em Chaves de API.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {onSaveBotMode && onTestBotCommanderCommand && onDeleteCommanderInstruction && (
        <WhatsAppBotModePanel
          config={effectiveBotMode}
          onSaveBotMode={onSaveBotMode}
          onTestBotCommanderCommand={onTestBotCommanderCommand}
          onDeleteCommanderInstruction={onDeleteCommanderInstruction}
        />
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {effectiveBotMode.mode === 'dedicated_bot'
                ? 'Login do Número Exclusivo do Bot (Conta Principal · Baileys)'
                : 'Conexão WhatsApp Real (Baileys Multi-Device)'}
            </h2>
            <p className="text-xs text-slate-500">
              {effectiveBotMode.mode === 'dedicated_bot'
                ? 'Escaneie o QR Code com o chip exclusivo do bot para conectá-lo como conta principal. Os até 3 números comandantes cadastrados acima passarão instruções direto pelo WhatsApp.'
                : 'Conecte seu número via QR Code oficial ou Código de Pareamento de 8 dígitos para receber e enviar textos, áudios PTT e imagens em tempo real.'}
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {sessions.filter((s) => s.status === 'conectado').length} de {sessions.length} conectadas
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {sessions.map((session, sessionIdx) => {
            const meta = STATUS_LABELS[session.status];
            const isBusy = busySessionId === session.id;
            const pairingPhone = pairingInputs[session.id] ?? session.phone ?? '';
            const isPrimaryBotSession = effectiveBotMode.mode === 'dedicated_bot' && sessionIdx === 0;
            return (
              <div
                key={session.id}
                className="border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row gap-5 justify-between"
              >
                <div className="space-y-3 flex-1 min-w-0">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{session.name}</h3>
                      {isPrimaryBotSession && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Conta principal do bot
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {session.connectedPhone || session.phone || 'Número aguardando pareamento'} · Motor Baileys
                    </p>
                  </div>

                  <div className="text-xs space-y-1">
                    <p>
                      Status: <span className={`font-semibold ${meta.tone}`}>{meta.label}</span>
                    </p>
                    <p className="text-slate-500 font-mono tabular-nums">
                      Mensagens hoje: {session.messagesToday} · {session.lastSync}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleSessionAction(session.id, 'set_account_type', undefined, 'business')
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          session.accountType === 'business'
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        WhatsApp Business
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleSessionAction(session.id, 'set_account_type', undefined, 'personal')
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          session.accountType !== 'business'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Conta Pessoal
                      </button>
                    </div>

                    {session.accountType === 'business' && onOpenCatalog && (
                      <button
                        type="button"
                        onClick={onOpenCatalog}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Ver Catálogo & Ranking →
                      </button>
                    )}
                  </div>

                  {session.pairingCode && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md">
                      <p className="text-xs text-emerald-800 font-medium">
                        Código de pareamento WhatsApp (Aparelhos conectados → Conectar com número):
                      </p>
                      <p className="mt-1 text-xl font-bold font-mono tracking-widest text-emerald-900">
                        {session.pairingCode}
                      </p>
                    </div>
                  )}

                  {session.lastError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                      {session.lastError}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {session.status === 'desconectado' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSessionAction(session.id, 'connect')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        {isBusy ? 'Iniciando...' : 'Conectar via QR Code'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSessionAction(session.id, 'disconnect')}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Desconectar
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSessionAction(session.id, 'refresh_qr')}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Atualizar QR
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSessionAction(session.id, 'logout')}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-slate-300 rounded-md hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Limpar sessão
                    </button>
                  </div>

                  {session.status !== 'conectado' && (
                    <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                      <label htmlFor={`pair-${session.id}`} className="sr-only">
                        Número com DDI+DDD para código de pareamento
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          id={`pair-${session.id}`}
                          type="text"
                          value={pairingPhone}
                          onChange={(e) =>
                            setPairingInputs((prev) => ({ ...prev, [session.id]: e.target.value }))
                          }
                          placeholder="5511999998888"
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={isBusy || !pairingPhone.trim()}
                          onClick={() =>
                            void handleSessionAction(session.id, 'connect', pairingPhone.trim())
                          }
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Código 8 dígitos
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {session.qrDataUrl && session.status === 'aguardando_qr' && (
                  <div className="flex flex-col items-center justify-center gap-2 shrink-0">
                    <img
                      src={session.qrDataUrl}
                      alt={`QR Code oficial WhatsApp Baileys para ${session.name}`}
                      className="w-44 h-44 rounded-lg border border-slate-200 bg-white p-1"
                    />
                    <span className="text-xs text-slate-500">Escaneie no WhatsApp</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => void handleAddSession(e)}
          className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-5 space-y-1">
            <label htmlFor="sess-name" className="block text-xs font-medium text-slate-700">
              Nova sessão WhatsApp (múltiplos números)
            </label>
            <input
              id="sess-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: Comercial Filial SP"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="sm:col-span-5 space-y-1">
            <label htmlFor="sess-phone" className="block text-xs font-medium text-slate-700">
              Número de referência (opcional)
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
            <h2 className="text-base font-semibold text-slate-900">
              Assistente Multimodal (Texto, Áudio PTT e Visão de Imagens)
            </h2>
            <p className="text-xs text-slate-500">
              Transcrição automática via gemini-3.5-transcribe, entendimento visual via gemini-4-hydrogen e resposta falada via gemini-3.8-flash-lite-tts.
            </p>
          </div>
          <span className={`text-xs font-medium ${geminiConfigured ? 'text-emerald-700' : 'text-slate-500'}`}>
            {geminiConfigured ? 'Provedor de IA pronto' : 'Cadastre sua chave em Chaves de API'}
          </span>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="set-company" className="block text-xs font-medium text-slate-700">
                Nome da empresa (exibido nos cards PNG)
              </label>
              <input
                id="set-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-niche" className="block text-xs font-medium text-slate-700">
                Descrição do nicho ativo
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
                Modelo Gemini (Texto + Visão de imagens)
              </label>
              <select
                id="set-model"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recomendado multimodal)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Alta escala)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-voice" className="block text-xs font-medium text-slate-700">
                Voz para envio de áudios PTT (Gemini TTS)
              </label>
              <select
                id="set-voice"
                value={ttsVoice}
                onChange={(e) => {
                  setTtsVoice(e.target.value as TtsVoiceName);
                  setSettingsSaved(false);
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="Kore">Kore (Feminina clara e consultiva)</option>
                <option value="Puck">Puck (Masculina dinâmica)</option>
                <option value="Zephyr">Zephyr (Neutra suave)</option>
                <option value="Fenrir">Fenrir (Masculina grave)</option>
              </select>
            </div>
          </div>

          {/* Voice Tone & Speed Controls for AI-Generated Audios */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Tom e Velocidade da Voz IA (Áudios PTT)
                </h3>
                <p className="text-xs text-slate-500">
                  Personalize a entonação e o ritmo de fala aplicados nos áudios gerados pela IA no WhatsApp.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                {ttsVoice} · {TTS_VOICE_TONE_SPECS.find((t) => t.id === ttsTone)?.label ?? ttsTone} ·{' '}
                {ttsSpeed.toFixed(2)}x
              </span>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Tom de voz da IA
              </span>
              <div
                role="group"
                aria-label="Selecionar tom de voz da IA"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
              >
                {TTS_VOICE_TONE_SPECS.map((spec) => {
                  const selected = spec.id === ttsTone;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setTtsTone(spec.id);
                        setSettingsSaved(false);
                      }}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-700 ring-1 ring-emerald-700 bg-white'
                          : 'border-slate-200 bg-white/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold ${
                            selected ? 'text-emerald-800' : 'text-slate-900'
                          }`}
                        >
                          {spec.label}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500">
                        {spec.shortDescription}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end pt-1">
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="set-tts-speed" className="text-xs font-medium text-slate-700">
                    Velocidade de fala
                  </label>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-800">
                    {ttsSpeed.toFixed(2)}x · {describeTtsSpeed(ttsSpeed)}
                  </span>
                </div>
                <input
                  id="set-tts-speed"
                  type="range"
                  min={TTS_SPEED_MIN}
                  max={TTS_SPEED_MAX}
                  step={0.05}
                  value={ttsSpeed}
                  onChange={(e) => {
                    setTtsSpeed(clampTtsSpeed(Number(e.target.value)));
                    setSettingsSaved(false);
                  }}
                  className="w-full accent-emerald-700 cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>0.75x Mais pausado</span>
                  <span>1.00x Natural</span>
                  <span>1.50x Rápido</span>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  Atalhos de velocidade
                </span>
                <div
                  role="group"
                  aria-label="Atalhos rápidos de velocidade da voz"
                  className="grid grid-cols-4 gap-2"
                >
                  {TTS_SPEED_PRESETS.map((preset) => {
                    const active = Math.abs(ttsSpeed - preset) < 0.01;
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setTtsSpeed(preset);
                          setSettingsSaved(false);
                        }}
                        className={`px-2 py-2 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {preset.toFixed(2)}x
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={previewLoading}
                  onClick={() => void handlePreviewVoice()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                  {previewLoading ? 'Gerando amostra...' : 'Testar voz configurada'}
                </button>
                <span className="text-[11px] text-slate-500">
                  Gera um áudio real de demonstração com voz, tom e velocidade selecionados.
                </span>
              </div>

              {previewAudioUrl && (
                <audio
                  controls
                  src={previewAudioUrl}
                  aria-label="Prévia de áudio gerada com a voz configurada"
                  className="h-9 max-w-full sm:w-64"
                />
              )}
            </div>

            {previewError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span>{previewError}</span>
                {onOpenApiKeys && (
                  <button
                    type="button"
                    onClick={onOpenApiKeys}
                    className="text-xs font-semibold text-red-800 underline hover:text-red-900 whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    Ir para Chaves de API
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-prompt" className="block text-xs font-medium text-slate-700">
              Instruções do sistema (Prompt do assistente)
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

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={replyAudioWithAudio}
                onChange={(e) => setReplyAudioWithAudio(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Responder automaticamente em áudio (PTT) quando o cliente enviar mensagem de voz
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateTyping}
                onChange={(e) => setSimulateTyping(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Simular status &ldquo;digitando...&rdquo; e &ldquo;gravando áudio...&rdquo; no WhatsApp
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={ignoreGroups}
                onChange={(e) => setIgnoreGroups(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Ignorar mensagens recebidas em grupos do WhatsApp (@g.us)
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

      {activeTenant && onSaveTenantKnowledge && onScanTenantKnowledge && (
        <TenantIntelligencePanel
          tenantId={activeTenant.id}
          companyName={activeTenant.companyName}
          knowledgeBase={activeTenant.knowledgeBase}
          onSaveKnowledge={onSaveTenantKnowledge}
          onScanKnowledge={onScanTenantKnowledge}
        />
      )}
    </div>
  );
}
