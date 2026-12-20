import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { exportBotCommandHistoryToCsv } from '../../shared/inbox';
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
import { safeCopyToClipboard } from '../utils/clipboard';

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
  const [confirmSwitchOwn, setConfirmSwitchOwn] = useState(false);

  const [selectedCommanderPhone, setSelectedCommanderPhone] = useState<string>(
    config.commanderNumbers[0]?.normalizedDigits ?? '',
  );
  const [commandText, setCommandText] = useState('');
  const [sendingCommand, setSendingCommand] = useState(false);
  const [commandReply, setCommandReply] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);

  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);
  const [deletingIdx, setDeletingIdx] = useState<number | null>(null);
  const [instructionError, setInstructionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'todos' | BotCommandLogEntry['commandType']>('todos');

  useEffect(() => {
    setDraftMode(config.mode);
    setRows(toDraftRows(config));
    setConfirmSwitchOwn(false);
    setSelectedCommanderPhone((prev) => {
      if (prev && config.commanderNumbers.some((c) => c.normalizedDigits === prev)) {
        return prev;
      }
      return config.commanderNumbers[0]?.normalizedDigits ?? '';
    });
  }, [config]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return config.commandHistory.filter((entry) => {
      if (historyTypeFilter !== 'todos' && entry.commandType !== historyTypeFilter) return false;
      if (!q) return true;
      return (
        entry.commanderLabel.toLowerCase().includes(q) ||
        entry.commanderPhone.toLowerCase().includes(q) ||
        entry.rawText.toLowerCase().includes(q) ||
        entry.appliedSummary.toLowerCase().includes(q)
      );
    });
  }, [config.commandHistory, historySearch, historyTypeFilter]);

  const handleCopy = async (key: string, text: string) => {
    if (!text.trim()) return;
    setInstructionError(null);
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setInstructionError('Não foi possível copiar automaticamente. Selecione o texto manualmente.');
      return;
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const handleExportHistoryCsv = () => {
    const csv = exportBotCommandHistoryToCsv(filteredHistory, COMMAND_TYPE_LABELS);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-comandos-bot-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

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

  const executeSave = async () => {
    setSaveError(null);
    setSaveMessage(null);
    setConfirmSwitchOwn(false);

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

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (
      config.mode === 'dedicated_bot' &&
      draftMode === 'own_number' &&
      config.commanderNumbers.length > 0 &&
      !confirmSwitchOwn
    ) {
      setConfirmSwitchOwn(true);
      return;
    }
    void executeSave();
  };

  const handleConfirmDeleteInstruction = async (idx: number) => {
    setDeletingIdx(idx);
    setInstructionError(null);
    try {
      await onDeleteCommanderInstruction(idx);
      setConfirmDeleteIdx(null);
    } catch (err) {
      setInstructionError(err instanceof Error ? err.message : 'Não foi possível remover a instrução.');
    } finally {
      setDeletingIdx(null);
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
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Modo de Operação do WhatsApp &amp; Números Comandantes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Defina se o sistema opera conectado no seu próprio número ou em um número exclusivo do bot como conta principal comandada por até {MAX_BOT_COMMANDER_NUMBERS} números autorizados.
          </p>
        </div>
        <span
          data-testid="bot-mode-status-summary"
          className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap"
        >
          {config.mode === 'dedicated_bot'
            ? `Conta Principal do Bot · ${config.commanderNumbers.length}/${MAX_BOT_COMMANDER_NUMBERS} comandantes`
            : 'Modo Próprio Número'}
        </span>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Comandantes ativos</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {config.commanderNumbers.length}/{MAX_BOT_COMMANDER_NUMBERS}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Instruções ativas</p>
          <p className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {config.commanderInstructions.length}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Comandos registrados</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {config.commandHistory.length}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
          role="radiogroup"
          aria-label="Modo de conexão WhatsApp"
        >
          <button
            type="button"
            role="radio"
            aria-checked={draftMode === 'own_number'}
            data-testid="settings-mode-own-number"
            onClick={() => {
              setDraftMode('own_number');
              setSaveError(null);
              setSaveMessage(null);
              setConfirmSwitchOwn(false);
            }}
            className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              draftMode === 'own_number'
                ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40 ring-1 ring-emerald-600 dark:ring-emerald-500'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  draftMode === 'own_number'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conectar no próprio número
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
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
              setConfirmSwitchOwn(false);
            }}
            className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              draftMode === 'dedicated_bot'
                ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40 ring-1 ring-emerald-600 dark:ring-emerald-500'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  draftMode === 'dedicated_bot'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Número exclusivo do bot
                  </p>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Conta principal
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  O chip do bot faz login no sistema como conta principal e recebe comandos, avisos e instruções em tempo real de até {MAX_BOT_COMMANDER_NUMBERS} números autorizados.
                </p>
              </div>
            </div>
          </button>
        </div>

        {draftMode === 'dedicated_bot' && (
          <div
            data-testid="settings-commanders-editor"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Números autorizados a enviar comandos, informações e instruções
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mensagens enviadas por estes WhatsApps para a conta principal do bot são aplicadas como ordens internas e não criam leads de cliente.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 font-semibold">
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
                    className="sm:col-span-4 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                  <input
                    type="tel"
                    value={row.phone}
                    onChange={(e) => updateRow(row.id, { phone: e.target.value })}
                    placeholder="(11) 99999-9999"
                    aria-label={`WhatsApp do comandante ${idx + 1}`}
                    className="sm:col-span-4 px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                  <select
                    value={row.role}
                    onChange={(e) => updateRow(row.id, { role: e.target.value as BotCommanderRole })}
                    aria-label={`Permissão do comandante ${idx + 1}`}
                    className="sm:col-span-3 px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-emerald-600"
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
                      className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer"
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
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar número comandante ({rows.length}/{MAX_BOT_COMMANDER_NUMBERS})
              </button>
            )}
          </div>
        )}

        {confirmSwitchOwn && (
          <div
            role="alertdialog"
            aria-label="Confirmar retorno ao modo próprio número"
            className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <p className="text-amber-900 dark:text-amber-200 font-medium">
              Voltar para Próprio Número removerá os {config.commanderNumbers.length} números comandantes salvos. Deseja continuar?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmSwitchOwn(false)}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeSave()}
                className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer disabled:opacity-60"
              >
                Confirmar troca
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {saveError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-medium">
                <Check className="w-3.5 h-3.5" />
                {saveMessage}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            data-testid="save-bot-mode-btn"
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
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
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Instruções ativas dos comandantes ({config.commanderInstructions.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Injetadas automaticamente no cérebro do bot em todas as respostas aos clientes.
              </p>
            </div>

            {instructionError && (
              <p
                role="alert"
                className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-md px-3 py-2"
              >
                {instructionError}
              </p>
            )}

            {config.commanderInstructions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md p-3">
                Nenhuma instrução temporária ativa. Quando um dos números autorizados enviar uma mensagem para o WhatsApp principal do bot, ela aparecerá aqui.
              </p>
            ) : (
              <ul
                data-testid="commander-instructions-list"
                className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              >
                {config.commanderInstructions.map((instruction, idx) => (
                  <li
                    key={`${idx}-${instruction.slice(0, 24)}`}
                    className="px-3 py-2.5 text-xs text-slate-800 dark:text-slate-200 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="leading-relaxed">
                        <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 mr-1.5">
                          {idx + 1}.
                        </span>
                        {instruction}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(`inst-${idx}`, instruction)}
                          aria-label={`Copiar instrução ${idx + 1}`}
                          className="text-slate-400 dark:text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 p-0.5 cursor-pointer"
                        >
                          {copiedKey === `inst-${idx}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdx(confirmDeleteIdx === idx ? null : idx)}
                          aria-label={`Remover instrução ${idx + 1}`}
                          className="text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {confirmDeleteIdx === idx && (
                      <div
                        role="alertdialog"
                        aria-label={`Confirmar remoção da instrução ${idx + 1}`}
                        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]"
                      >
                        <span className="text-red-700 dark:text-red-300 font-medium">
                          Remover esta instrução do bot?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIdx(null)}
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={deletingIdx === idx}
                            onClick={() => void handleConfirmDeleteInstruction(idx)}
                            className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white font-medium cursor-pointer disabled:opacity-60"
                          >
                            {deletingIdx === idx ? 'Removendo...' : 'Remover'}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleSendTestCommand}
              data-testid="bot-commander-test-form"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Enviar instrução ou comando ao bot agora
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={selectedCommanderPhone}
                  onChange={(e) => setSelectedCommanderPhone(e.target.value)}
                  disabled={config.commanderNumbers.length === 0}
                  aria-label="Selecionar número comandante"
                  className="sm:col-span-5 px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 dark:disabled:bg-slate-800"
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
                  className="sm:col-span-5 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="submit"
                  disabled={sendingCommand || config.commanderNumbers.length === 0}
                  data-testid="bot-commander-send-btn"
                  className="sm:col-span-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3 h-3" />
                  Enviar
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Atalhos aceitos via WhatsApp (texto ou áudio): <code className="text-slate-700 dark:text-slate-300">instrução: ...</code>, <code className="text-slate-700 dark:text-slate-300">info: ...</code>, <code className="text-slate-700 dark:text-slate-300">/status</code>, <code className="text-slate-700 dark:text-slate-300">/pausar</code>, <code className="text-slate-700 dark:text-slate-300">/retomar</code>, <code className="text-slate-700 dark:text-slate-300">/limpar_instrucoes</code>.
              </p>
              {commandError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {commandError}
                </p>
              )}
              {commandReply && (
                <div
                  data-testid="bot-commander-reply"
                  className="text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md p-2.5 space-y-1.5"
                >
                  <p className="whitespace-pre-line">{commandReply}</p>
                  <button
                    type="button"
                    onClick={() => void handleCopy('reply', commandReply)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copiedKey === 'reply' ? (
                      <>
                        <Check className="w-3 h-3" />
                        Resposta copiada
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copiar resposta
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Histórico de comandos recebidos ({filteredHistory.length}/{config.commandHistory.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Auditoria das ordens enviadas pelos números autorizados para a conta principal do bot.
                </p>
              </div>
              {filteredHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportHistoryCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  Exportar CSV
                </button>
              )}
            </div>

            {config.commandHistory.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Buscar comandante ou comando..."
                    aria-label="Buscar no histórico de comandos"
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <select
                  value={historyTypeFilter}
                  onChange={(e) =>
                    setHistoryTypeFilter(e.target.value as 'todos' | BotCommandLogEntry['commandType'])
                  }
                  aria-label="Filtrar por tipo de comando"
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-emerald-600"
                >
                  <option value="todos">Todos os tipos</option>
                  {(Object.keys(COMMAND_TYPE_LABELS) as BotCommandLogEntry['commandType'][]).map((key) => (
                    <option key={key} value={key}>
                      {COMMAND_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {config.commandHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md p-3">
                Nenhum comando registrado ainda.
              </p>
            ) : filteredHistory.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md p-3 space-y-1 text-center">
                <p>Nenhum comando corresponde aos filtros atuais.</p>
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearch('');
                    setHistoryTypeFilter('todos');
                  }}
                  className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              <div
                data-testid="commander-history-list"
                className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 max-h-72 overflow-y-auto"
              >
                {filteredHistory.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {entry.commanderLabel}{' '}
                        <span className="font-normal font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {entry.commanderPhone}
                        </span>
                      </span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        {COMMAND_TYPE_LABELS[entry.commandType]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 break-words">{entry.rawText}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{entry.appliedSummary}</p>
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
