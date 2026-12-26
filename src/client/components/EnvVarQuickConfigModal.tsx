import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { EnvVarPublicItem } from '../../shared/envConfig';
import {
  evaluateQuickApplySafety,
  generateSecureEnvSecret,
  type EnvQuickPresetOption,
  type EnvVarQuickConfigMeta,
} from '../../shared/envVarQuickOptions';
import { evaluateLicenseTunnelSubdomainField } from '../../shared/licenseTunnel';

interface EnvVarQuickConfigModalProps {
  item: EnvVarPublicItem;
  meta: EnvVarQuickConfigMeta;
  initialDraftValue?: string;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onApplyValue: (item: EnvVarPublicItem, value: string) => Promise<void>;
  onServerGenerateEd25519?: (item: EnvVarPublicItem) => Promise<void>;
  onDeleteVar: (item: EnvVarPublicItem) => Promise<void>;
  onCopyText?: (value: string) => Promise<boolean>;
}

export function EnvVarQuickConfigModal({
  item,
  meta,
  initialDraftValue,
  saving,
  deleting,
  onClose,
  onApplyValue,
  onServerGenerateEd25519,
  onDeleteVar,
  onCopyText,
}: EnvVarQuickConfigModalProps) {
  const [draft, setDraft] = useState<string>(() => {
    if (initialDraftValue !== undefined) return initialDraftValue;
    return item.isSecret ? '' : item.value || item.defaultValue || '';
  });
  const [revealed, setRevealed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedGenerated, setCopiedGenerated] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    value: string;
    message: string;
    label: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving, deleting]);

  const subdomainEval = useMemo(() => {
    if (item.key !== 'LICENSE_TUNNEL_SUBDOMAIN') return null;
    return evaluateLicenseTunnelSubdomainField(draft, {
      enabled: false,
      tunnelAuthMode: 'token',
    });
  }, [item.key, draft]);

  const submitValueWithSafety = async (rawValue: string, label: string) => {
    setLocalError(null);
    let valueToApply = rawValue;

    if (item.key === 'LICENSE_TUNNEL_SUBDOMAIN') {
      const subEval = evaluateLicenseTunnelSubdomainField(rawValue, {
        enabled: false,
        tunnelAuthMode: 'token',
      });
      if (subEval.state === 'invalid') {
        setLocalError(subEval.message || 'Subdomínio inválido.');
        return;
      }
      valueToApply = subEval.normalizedHostname || rawValue.trim();
    }

    const safety = evaluateQuickApplySafety(item, valueToApply);
    if (!safety.allowed) {
      setLocalError(safety.error || 'Valor inválido para esta variável.');
      return;
    }

    if (safety.requiresConfirm && safety.confirmMessage) {
      setPendingConfirm({
        value: safety.normalizedValue,
        message: safety.confirmMessage,
        label,
      });
      return;
    }

    setPendingConfirm(null);
    await onApplyValue(item, safety.normalizedValue);
  };

  const handlePresetClick = async (preset: EnvQuickPresetOption) => {
    if (saving || deleting) return;
    setDraft(preset.value);
    setLocalError(null);

    if (preset.caution) {
      const safety = evaluateQuickApplySafety(item, preset.value);
      if (!safety.allowed) {
        setLocalError(safety.error || 'Valor inválido.');
        return;
      }
      setPendingConfirm({
        value: safety.normalizedValue,
        message: preset.caution,
        label: preset.label,
      });
      return;
    }

    await submitValueWithSafety(preset.value, preset.label);
  };

  const handleGenerateOnly = () => {
    if (!meta.generator) return;
    try {
      const secret = generateSecureEnvSecret(meta.generator.kind);
      setDraft(secret);
      setRevealed(true);
      setLocalError(null);
      setPendingConfirm(null);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Não foi possível gerar o segredo seguro.',
      );
    }
  };

  const handleGenerateAndApply = async () => {
    if (!meta.generator || saving || deleting) return;
    if (meta.generator.kind === 'ed25519_pem') {
      if (onServerGenerateEd25519) {
        await onServerGenerateEd25519(item);
      } else {
        setLocalError('Geração de chave Ed25519 no servidor indisponível neste contexto.');
      }
      return;
    }
    try {
      const secret = generateSecureEnvSecret(meta.generator.kind);
      setDraft(secret);
      setRevealed(true);
      await submitValueWithSafety(secret, meta.generator.buttonLabel);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Não foi possível gerar e aplicar o segredo.',
      );
    }
  };

  const handleCopyDraft = async () => {
    if (!draft || !onCopyText) return;
    const ok = await onCopyText(draft);
    if (ok) {
      setCopiedGenerated(true);
      setTimeout(() => setCopiedGenerated(false), 1800);
    }
  };

  const canApplyDraft = item.isSecret ? draft.trim().length > 0 : true;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving && !deleting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="env-quick-modal-title"
        data-testid="env-var-quick-modal"
        className="w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#007a52] to-[#009966] text-white flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                <Zap className="w-3 h-3" />
                Configuração rápida
              </span>
              {item.isSecret && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white/15 text-white">
                  <Lock className="w-2.5 h-2.5" />
                  Segredo protegido
                </span>
              )}
              {item.requiresRestart && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-400/25 text-amber-100">
                  Exige reinício
                </span>
              )}
            </div>
            <h3
              id="env-quick-modal-title"
              className="text-base font-extrabold tracking-tight leading-snug"
            >
              {item.label}
            </h3>
            <p className="text-[11px] font-mono text-emerald-100/95 truncate">{item.key}</p>
          </div>
          <button
            type="button"
            aria-label="Fechar pop-up de configuração"
            disabled={saving || deleting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {item.description}
            </p>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 rounded-lg px-3 py-2">
              {meta.quickTip}
            </p>
            {item.isSecret && item.configured && item.maskedValue && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Valor atual protegido no servidor: <span className="font-semibold">{item.maskedValue}</span>
              </p>
            )}
          </div>

          {/* Official Console Link */}
          {meta.externalLink && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/40 px-3.5 py-2.5">
              <span className="text-xs text-sky-900 dark:text-sky-200 font-medium">
                Precisa obter ou renovar esta credencial?
              </span>
              <a
                href={meta.externalLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 transition-colors shrink-0"
              >
                {meta.externalLink.label}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* 1-Click CSPRNG Secret Generator */}
          {meta.generator && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                    Gerador criptográfico em 1 clique
                  </p>
                  <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/90 mt-0.5">
                    {meta.generator.helperText}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {meta.generator.kind !== 'ed25519_pem' && (
                  <button
                    type="button"
                    data-testid="modal-generate-only"
                    disabled={saving || deleting}
                    onClick={handleGenerateOnly}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Gerar no campo
                  </button>
                )}
                <button
                  type="button"
                  data-testid="modal-generate-and-apply"
                  disabled={saving || deleting}
                  onClick={() => void handleGenerateAndApply()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5" />
                  {saving ? 'Aplicando...' : `${meta.generator.buttonLabel} e aplicar`}
                </button>
              </div>
            </div>
          )}

          {/* 1-Click Preset Option Cards */}
          {meta.presets.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Opções prontas (clique para aplicar agora)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meta.presets.map((preset) => {
                  const isCurrent =
                    !item.isSecret &&
                    item.configured &&
                    (item.value || '').trim() === preset.value.trim();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`modal-preset-${preset.id}`}
                      disabled={saving || deleting}
                      onClick={() => void handlePresetClick(preset)}
                      className={`text-left rounded-xl border p-3 transition-all cursor-pointer disabled:opacity-50 ${
                        isCurrent
                          ? 'border-emerald-600 bg-emerald-50/75 dark:bg-emerald-950/50 ring-1 ring-emerald-500/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {preset.label}
                        </span>
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            <Check className="w-3 h-3" />
                            Atual
                          </span>
                        ) : preset.recommended ? (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            Recomendado
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {preset.description}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-1.5 truncate">
                        {item.key}={preset.value}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Caution Confirmation Box (inline inside modal) */}
          {pendingConfirm && (
            <div
              role="alertdialog"
              aria-label="Confirmar alteração sensível"
              className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Confirme antes de aplicar: {pendingConfirm.label}</p>
                  <p className="text-[11px] text-amber-900 dark:text-amber-200 mt-0.5">
                    {pendingConfirm.message}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPendingConfirm(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="modal-confirm-risky-apply"
                  disabled={saving}
                  onClick={() => void onApplyValue(item, pendingConfirm.value)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Aplicando...' : 'Sim, aplicar mesmo assim'}
                </button>
              </div>
            </div>
          )}

          {/* Manual Value Editor */}
          <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
            <label
              htmlFor="env-modal-input"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Ou informe o valor manualmente
            </label>

            {item.inputType === 'textarea' ? (
              <textarea
                id="env-modal-input"
                rows={4}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setLocalError(null);
                  setPendingConfirm(null);
                }}
                placeholder={item.placeholder}
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            ) : item.inputType === 'select' && item.options?.length ? (
              <select
                id="env-modal-input"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setLocalError(null);
                  setPendingConfirm(null);
                }}
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {item.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : item.isSecret ? (
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="env-modal-input"
                    type={revealed ? 'text' : 'password'}
                    autoComplete="off"
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setLocalError(null);
                      setPendingConfirm(null);
                    }}
                    placeholder={
                      item.configured
                        ? `Novo segredo (atual: ${item.maskedValue})`
                        : item.placeholder
                    }
                    className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    aria-label={revealed ? 'Ocultar segredo' : 'Mostrar segredo'}
                    onClick={() => setRevealed((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {draft && onCopyText && (
                  <button
                    type="button"
                    onClick={() => void handleCopyDraft()}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
                    title="Copiar valor digitado/gerado"
                  >
                    {copiedGenerated ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedGenerated ? 'Copiado' : 'Copiar'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <input
                  id="env-modal-input"
                  type={item.inputType === 'number' ? 'number' : 'text'}
                  autoComplete="off"
                  spellCheck={false}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setLocalError(null);
                    setPendingConfirm(null);
                  }}
                  placeholder={item.placeholder}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {subdomainEval?.message && (
                  <p
                    className={`text-[11px] font-medium ${
                      subdomainEval.state === 'invalid'
                        ? 'text-red-700 dark:text-red-400'
                        : subdomainEval.state === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {subdomainEval.message}
                  </p>
                )}
              </div>
            )}

            {localError && (
              <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
                {localError}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            {(item.configured || item.isCustom) && !confirmDelete && (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {item.isCustom ? 'Remover variável' : 'Limpar valor'}
              </button>
            )}
            {confirmDelete && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void onDeleteVar(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  {deleting ? 'Removendo...' : 'Confirmar'}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Fechar
            </button>
            <button
              type="button"
              data-testid="modal-apply-manual"
              disabled={saving || deleting || !canApplyDraft}
              onClick={() => void submitValueWithSafety(draft, item.key)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              {saving ? 'Aplicando...' : 'Aplicar no .env agora'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
