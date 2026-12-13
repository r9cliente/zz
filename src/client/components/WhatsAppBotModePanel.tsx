import { useEffect, useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  Plus,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOT_COMMANDER_ROLE_LABELS,
  MAX_BOT_COMMANDER_NUMBERS,
  validateCommanderNumbersInput,
  type BotCommandLogEntry,
  type BotCommanderNumberInput,
  type BotCommanderRole,
  type WhatsAppBotModeConfig,
  type WhatsAppBotModeUpdateInput,
  type WhatsAppConnectionMode,
} from '../../shared/whatsappBotMode';

interface DraftCommanderRow {
  id: string;
  label: string;
  phone: string;
  role: BotCommanderRole;
}

interface WhatsAppBotModePanelProps {
  config: WhatsAppBotModeConfig;
  onSaveBotMode: (payload: WhatsAppBotModeUpdateInput) => Promise<WhatsAppBotModeConfig>;
  onTestBotCommanderCommand: (payload: {
    commanderPhone: string;
    text: string;
  }) => Promise<{ replyText: string; logEntry: BotCommandLogEntry }>;
  onDeleteCommanderInstruction: (index: number) => Promise<void>;
}

const COMMAND_TYPE_LABELS: Record<BotCommandLogEntry['commandType'], string> = {
  instrucao: 'Instrução',
  informacao: 'Informação',
  pausar_ia: 'Pausar IA',
  retomar_ia: 'Retomar IA',
  status: 'Status',
  limpar_instrucoes: 'Limpar regras',
};

function toDraftRows(config: WhatsAppBotModeConfig): DraftCommanderRow[] {
  if (config.commanderNumbers.length === 0) {
    return [
      {
        id: 'draft-1',
        label: 'Dono / Diretor',
        phone: '',
        role: 'admin',
      },
    ];
  }
  return config.commanderNumbers.map((c) => ({
    id: c.id,
    label: c.label,
    phone: c.phone,
    role: c.role,
  }));
}

export function WhatsAppBotModePanel({
  config,
  onSaveBotMode,
  onTestBotCommanderCommand,
  onDeleteCommanderInstruction,
}: WhatsAppBotModePanelProps) {
  const [draftMode, setDraftMode] = useState<WhatsAppConnectionMode>(config.mode);
  const [rows, setRows] = useState<DraftCommanderRow[]>(() => toDraftRows(config));
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [selectedCommanderPhone, setSelectedCommanderPhone] = useState<string>(
    config.commanderNumbers[0]?.normalizedDigits ?? '',
  );
  const [commandText, setCommandText] = useState('');
  const [sendingCommand, setSendingCommand] = useState(false);
  const [commandReply, setCommandReply] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);

  useEffect(() => {
    setDraftMode(config.mode);
    setRows(toDraftRows(config));
    setSelectedCommanderPhone((prev) => {
      if (prev && config.commanderNumbers.some((c) => c.normalizedDigits === prev)) {
        return prev;
      }
      return config.commanderNumbers[0]?.normalizedDigits ?? '';
    });
  }, [config]);

  const addRow = () => {
    if (rows.length >= MAX_BOT_COMMANDER_NUMBERS) return;
    setRows((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${prev.length + 1}`,
        label: prev.length === 1 ? 'Gerente Comercial' : 'Operação / Supervisor',
        phone: '',
        role: prev.length === 1 ? 'gestor' : 'operacao',
      },
    ]);
    setSaveError(null);
    setSaveMessage(null);
  };

  const updateRow = (id: string, patch: Partial<DraftCommanderRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setSaveError(null);
    setSaveMessage(null);
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    setSaveError(null);
    setSaveMessage(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    const commanderPayload: BotCommanderNumberInput[] =
      draftMode === 'dedicated_bot'
        ? rows
            .filter((r) => r.phone.trim().length > 0)
            .map((r) => ({
              id: r.id,
              label: r.label.trim() || 'Comandante',
              phone: r.phone.trim(),
              role: r.role,
            }))
        : [];

    if (draftMode === 'dedicated_bot' && commanderPayload.length > 0) {
      const check = validateCommanderNumbersInput(commanderPayload);
      if (!check.valid) {
        setSaveError(check.error || 'Revise os números comandantes informados.');
        return;
      }
    }

    setSaving(true);
    try {
      const saved = await onSaveBotMode({
        mode: draftMode,
        commanderNumbers: commanderPayload,
      });
      setSaveMessage(
        saved.mode === 'dedicated_bot'
          ? `Modo Bot Exclusivo salvo (${saved.commanderNumbers.length}/${MAX_BOT_COMMANDER_NUMBERS} comandante(s) autorizado(s)).`
          : 'Modo Próprio Número salvo com sucesso.',
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar modo de operação.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestCommand = async (e: FormEvent) => {
    e.preventDefault();
    setCommandError(null);
    setCommandReply(null);

    if (!selectedCommanderPhone) {
      setCommandError('Cadastre e salve pelo menos 1 número comandante acima antes de testar.');
      return;
    }
    if (!commandText.trim()) {
      setCommandError('Digite uma instrução, informação ou comando (ex.: /status).');
      return;
    }

    setSendingCommand(true);
    try {
      const res = await onTestBotCommanderCommand({
        commanderPhone: selectedCommanderPhone,
        text: commandText.trim(),
      });
      setCommandReply(res.replyText);
      setCommandText('');
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Erro ao enviar comando ao bot.');
    } finally {
      setSendingCommand(false);
    }
  };

  const filledCount = rows.filter((r) => r.phone.trim().length > 0).length;

  return (
    <section
      data-testid="whatsapp-bot-mode-panel"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Modo de Operação do WhatsApp &amp; Números Comandantes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Defina se o sistema opera conectado no seu próprio número ou em um número exclusivo do bot como conta principal comandada por até {MAX_BOT_COMMANDER_NUMBERS} números autorizados.
          </p>
        </div>
        <span
          data-testid="bot-mode-status-summary"
          className="text-xs font-mono tabular-nums text-emerald-700 font-semibold whitespace-nowrap"
        >
          {config.mode === 'dedicated_bot'
            ? `Conta Principal do Bot · ${config.commanderNumbers.length}/${MAX_BOT_COMMANDER_NUMBERS} comandantes`
            : 'Modo Próprio Número'}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="radiogroup" aria-label="Modo de conexão WhatsApp">
          <button
            type="button"
            role="radio"
            aria-checked={draftMode === 'own_number'}
            data-testid="settings-mode-own-number"
            onClick={() => {
              setDraftMode('own_number');
              setSaveError(null);
              setSaveMessage(null);
            }}
            className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              draftMode === 'own_number'
                ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  draftMode === 'own_number'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Conectar no próprio número</p>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Opera no WhatsApp que você já usa no dia a dia. Ideal para atendimento híbrido entre equipe humana e IA no mesmo número.
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={draftMode === 'dedicated_bot'}
            data-testid="settings-mode-dedicated-bot"
            onClick={() => {
              setDraftMode('dedicated_bot');
              setSaveError(null);
              setSaveMessage(null);
            }}
            className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              draftMode === 'dedicated_bot'
                ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  draftMode === 'dedicated_bot'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    Número exclusivo do bot
                  </p>
                  <span className="text-[11px] font-medium text-emerald-700">
                    Conta principal
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  O chip do bot faz login no sistema como conta principal e recebe comandos, avisos e instruções em tempo real de até {MAX_BOT_COMMANDER_NUMBERS} números autorizados.
                </p>
              </div>
            </div>
          </button>
        </div>

        {draftMode === 'dedicated_bot' && (
          <div
            data-testid="settings-commanders-editor"
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Números autorizados a enviar comandos, informações e instruções
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Mensagens enviadas por estes WhatsApps para a conta principal do bot são aplicadas como ordens internas e não criam leads de cliente.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 font-semibold">
                {filledCount}/{MAX_BOT_COMMANDER_NUMBERS}
              </span>
            </div>

            <div className="space-y-2">
              {rows.map((row, idx) => (
                <div
                  key={row.id}
                  data-testid={`settings-commander-row-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                    placeholder={`Nome do comandante #${idx + 1}`}
                    aria-label={`Nome do comandante ${idx + 1}`}
                    className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                  <input
                    type="tel"
                    value={row.phone}
                    onChange={(e) => updateRow(row.id, { phone: e.target.value })}
                    placeholder="(11) 99999-9999"
                    aria-label={`WhatsApp do comandante ${idx + 1}`}
                    className="sm:col-span-4 px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                  <select
                    value={row.role}
                    onChange={(e) => updateRow(row.id, { role: e.target.value as BotCommanderRole })}
                    aria-label={`Permissão do comandante ${idx + 1}`}
                    className="sm:col-span-3 px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
                  >
                    {(Object.keys(BOT_COMMANDER_ROLE_LABELS) as BotCommanderRole[]).map((role) => (
                      <option key={role} value={role}>
                        {BOT_COMMANDER_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      aria-label={`Remover comandante ${idx + 1}`}
                      className="p-2 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {rows.length < MAX_BOT_COMMANDER_NUMBERS && (
              <button
                type="button"
                data-testid="settings-add-commander-btn"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar número comandante ({rows.length}/{MAX_BOT_COMMANDER_NUMBERS})
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {saveError && <p className="text-xs text-red-600">{saveError}</p>}
            {saveMessage && (
              <p className="text-xs text-emerald-700 flex items-center gap-1 font-medium">
                <Check className="w-3.5 h-3.5" />
                {saveMessage}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            data-testid="save-bot-mode-btn"
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? 'Salvando...'
              : draftMode === 'dedicated_bot'
                ? 'Salvar modo e comandantes'
                : 'Salvar modo Próprio Número'}
          </button>
        </div>
      </form>

      {config.mode === 'dedicated_bot' && (
        <div className="pt-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-700" />
                Instruções ativas dos comandantes ({config.commanderInstructions.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Injetadas automaticamente no cérebro do bot em todas as respostas aos clientes.
              </p>
            </div>

            {config.commanderInstructions.length === 0 ? (
              <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-md p-3">
                Nenhuma instrução temporária ativa. Quando um dos números autorizados enviar uma mensagem para o WhatsApp principal do bot, ela aparecerá aqui.
              </p>
            ) : (
              <ul
                data-testid="commander-instructions-list"
                className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white"
              >
                {config.commanderInstructions.map((instruction, idx) => (
                  <li
                    key={`${idx}-${instruction.slice(0, 24)}`}
                    className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs text-slate-800"
                  >
                    <span className="leading-relaxed">
                      <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                      {instruction}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteCommanderInstruction(idx)}
                      aria-label={`Remover instrução ${idx + 1}`}
                      className="text-slate-400 hover:text-red-600 p-0.5 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleSendTestCommand}
              data-testid="bot-commander-test-form"
              className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-slate-900">
                Enviar instrução ou comando ao bot agora
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={selectedCommanderPhone}
                  onChange={(e) => setSelectedCommanderPhone(e.target.value)}
                  disabled={config.commanderNumbers.length === 0}
                  aria-label="Selecionar número comandante"
                  className="sm:col-span-5 px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600 disabled:bg-slate-100"
                >
                  {config.commanderNumbers.length === 0 ? (
                    <option value="">Salve ao menos 1 comandante acima</option>
                  ) : (
                    config.commanderNumbers.map((c) => (
                      <option key={c.id} value={c.normalizedDigits}>
                        {c.label} ({c.phone})
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  value={commandText}
                  onChange={(e) => setCommandText(e.target.value)}
                  data-testid="bot-commander-input"
                  placeholder="Ex.: Hoje temos frete grátis acima de R$ 199 ou /status"
                  className="sm:col-span-5 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="submit"
                  disabled={sendingCommand || config.commanderNumbers.length === 0}
                  data-testid="bot-commander-send-btn"
                  className="sm:col-span-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  Enviar
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Atalhos aceitos via WhatsApp (texto ou áudio): <code className="text-slate-700">instrução: ...</code>, <code className="text-slate-700">info: ...</code>, <code className="text-slate-700">/status</code>, <code className="text-slate-700">/pausar</code>, <code className="text-slate-700">/retomar</code>, <code className="text-slate-700">/limpar_instrucoes</code>.
              </p>
              {commandError && <p className="text-xs text-red-600">{commandError}</p>}
              {commandReply && (
                <div
                  data-testid="bot-commander-reply"
                  className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md p-2.5 whitespace-pre-line"
                >
                  {commandReply}
                </div>
              )}
            </form>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
                Histórico de comandos recebidos ({config.commandHistory.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Auditoria das ordens enviadas pelos números autorizados para a conta principal do bot.
              </p>
            </div>

            {config.commandHistory.length === 0 ? (
              <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-md p-3">
                Nenhum comando registrado ainda.
              </p>
            ) : (
              <div
                data-testid="commander-history-list"
                className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white max-h-72 overflow-y-auto"
              >
                {config.commandHistory.slice(0, 12).map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-900">
                        {entry.commanderLabel}{' '}
                        <span className="font-normal font-mono tabular-nums text-slate-500">
                          {entry.commanderPhone}
                        </span>
                      </span>
                      <span className="font-medium text-emerald-700">
                        {COMMAND_TYPE_LABELS[entry.commandType]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{entry.rawText}</p>
                    <p className="text-[11px] text-slate-500">{entry.appliedSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
