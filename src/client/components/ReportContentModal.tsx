import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitMarketplaceReportApi } from '../api';

export interface ReportContentTarget {
  targetType: 'job' | 'freelancer' | 'shift';
  targetId: string;
  targetLabel: string;
}

export interface ReportContentModalProps {
  target: ReportContentTarget;
  onClose: () => void;
  onSubmitted: (result: { message: string; quarantined: boolean }) => void;
}

const REPORT_REASONS = [
  'Suspeita de golpe ou cobrança antecipada',
  'Link suspeito ou solicitação fora da plataforma',
  'Informações falsas ou vagas enganosas',
  'Conteúdo impróprio ou ofensivo',
  'Outro motivo',
];

export const ReportContentModal: React.FC<ReportContentModalProps> = ({
  target,
  onClose,
  onSubmitted,
}) => {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await submitMarketplaceReportApi({
        targetType: target.targetType,
        targetId: target.targetId,
        targetLabel: target.targetLabel,
        reason,
        details: details.trim(),
      });
      onSubmitted({ message: res.message, quarantined: res.quarantined });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar a denúncia.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Denunciar ${target.targetLabel}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-amber-600" />
              <span>Denunciar conteúdo</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[300px]">{target.targetLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
            >
              {errorMsg}
            </p>
          )}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Motivo *</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Detalhes (opcional)</span>
            <textarea
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Descreva rapidamente o que aconteceu para ajudar na revisão..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </label>
          <p className="text-[11px] text-slate-500">
            Sua denúncia é confidencial. Quando múltiplas pessoas denunciam o mesmo item, ele é ocultado automaticamente para revisão.
          </p>
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Enviando...' : 'Enviar denúncia'}
          </button>
        </div>
      </form>
    </div>
  );
};
