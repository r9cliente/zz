import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ConsortiumCategory } from '../../shared/consortium';

interface NewLeadModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    phone: string;
    category: ConsortiumCategory;
    creditAmount: number;
    termMonths: number;
    notes: string;
  }) => Promise<void>;
}

export function NewLeadModal({ open, onClose, onCreate }: NewLeadModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<ConsortiumCategory>('imovel');
  const [creditAmount, setCreditAmount] = useState('300000');
  const [termMonths, setTermMonths] = useState('180');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericCredit = Number(creditAmount);
    const numericTerm = Number(termMonths);
    if (!name.trim() || !phone.trim() || !Number.isFinite(numericCredit) || numericCredit < 10000) {
      setError('Preencha nome, telefone WhatsApp e valor da carta (mínimo R$ 10.000).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        phone: phone.trim(),
        category,
        creditAmount: numericCredit,
        termMonths: Math.max(12, numericTerm || 120),
        notes: notes.trim(),
      });
      setName('');
      setPhone('');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar lead.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-lead-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 id="new-lead-title" className="text-base font-semibold text-slate-900">
            Cadastrar novo lead
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de novo lead"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="lead-name" className="block text-xs font-medium text-slate-700">
              Nome do cliente
            </label>
            <input
              id="lead-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: João Ribeiro"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-phone" className="block text-xs font-medium text-slate-700">
              Telefone WhatsApp
            </label>
            <input
              id="lead-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+55 11 98765-4321"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="lead-category" className="block text-xs font-medium text-slate-700">
                Segmento
              </label>
              <select
                id="lead-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ConsortiumCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="imovel">Imóvel</option>
                <option value="automovel">Automóvel</option>
                <option value="pesados">Pesados</option>
                <option value="servicos">Serviços</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-term" className="block text-xs font-medium text-slate-700">
                Prazo (meses)
              </label>
              <input
                id="lead-term"
                type="number"
                min={12}
                max={240}
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-credit" className="block text-xs font-medium text-slate-700">
              Valor da carta desejada (R$)
            </label>
            <input
              id="lead-credit"
              type="number"
              min={10000}
              step={5000}
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-notes" className="block text-xs font-medium text-slate-700">
              Observações comerciais
            </label>
            <textarea
              id="lead-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Interesse em lance fixo de 25% ou uso de FGTS"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
