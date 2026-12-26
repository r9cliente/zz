import React, { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import {
  requestStepUpChallengeApi,
  verifyStepUpChallengeApi,
  type StepUpClientAction,
} from '../api';

export interface StepUpConfirmModalProps {
  action: StepUpClientAction;
  title: string;
  description: string;
  confirmLabel?: string;
  onCancel: () => void;
  /** Called with a verified single-use proof token, or undefined if the user opts to proceed without a code. */
  onProceed: (proofToken?: string) => Promise<void> | void;
}

export const StepUpConfirmModal: React.FC<StepUpConfirmModalProps> = ({
  action,
  title,
  description,
  confirmLabel = 'Confirmar e salvar',
  onCancel,
  onProceed,
}) => {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRequestCode = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await requestStepUpChallengeApi(action);
      setChallengeId(res.challengeId);
      setStatusMsg(
        `Código de 6 dígitos gerado com validade de 10 min (máx. ${res.maxAttempts} tentativas). Informe o código abaixo para assinar esta alteração.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível solicitar o código agora. Você pode continuar sem código se desejar.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndProceed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg('Informe exatamente os 6 dígitos do código de confirmação.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const verified = await verifyStepUpChallengeApi({
        challengeId,
        code: digits,
        action,
      });
      await onProceed(verified.proofToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Código inválido ou expirado.');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipOptional = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onProceed(undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir a alteração.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#009966]" />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {description}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
            >
              {errorMsg}
            </p>
          )}
          {statusMsg && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200"
            >
              {statusMsg}
            </p>
          )}

          {!challengeId ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Confirmação extra opcional: gere um código único de 6 dígitos para reforçar o registro desta alteração financeira na auditoria encadeada.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRequestCode()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{busy ? 'Solicitando...' : 'Solicitar código de 6 dígitos'}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyAndProceed} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Código de verificação (6 dígitos)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center font-mono text-lg tracking-[0.4em]"
                />
              </label>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRequestCode()}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Reenviar código
                </button>
                <button
                  type="submit"
                  disabled={busy || code.replace(/\D/g, '').length !== 6}
                  className="px-4 py-2 rounded-lg bg-[#009966] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Validando...' : `Validar e ${confirmLabel.toLowerCase()}`}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSkipOptional()}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Salvando...' : 'Salvar sem código (opcional)'}
          </button>
        </div>
      </div>
    </div>
  );
};
