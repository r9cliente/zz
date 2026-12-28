import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { NichePreset } from '../../shared/niches';
import {
  buildLeadDocumentStatus,
  formatCepMask,
  type LeadPrefillFromSearch,
} from '../../shared/handoffAlerts';
import {
  buildCustomFieldsFromDocCep,
  LeadDocumentCepFields,
  type LeadDocumentCepValue,
} from './LeadDocumentCepFields';

interface NewLeadModalProps {
  open: boolean;
  activeNiche: NichePreset;
  prefill?: LeadPrefillFromSearch | null;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    phone: string;
    category: string;
    creditAmount: number;
    termMonths: number;
    notes: string;
    customFields?: Record<string, string>;
  }) => Promise<void>;
}

const EMPTY_DOC_CEP: LeadDocumentCepValue = {
  document: '',
  cep: '',
  street: '',
  neighborhood: '',
  city: '',
  state: '',
};

export function NewLeadModal({ open, activeNiche, prefill, onClose, onCreate }: NewLeadModalProps) {
  const defaultCat = activeNiche.categories[0];
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState(defaultCat?.id ?? 'geral');
  const [creditAmount, setCreditAmount] = useState(String(defaultCat?.defaultValue ?? 1000));
  const [termMonths, setTermMonths] = useState(String(defaultCat?.defaultTerm ?? 12));
  const [notes, setNotes] = useState('');
  const [docCep, setDocCep] = useState<LeadDocumentCepValue>(EMPTY_DOC_CEP);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const first = activeNiche.categories[0];
    if (first) {
      setCategory(first.id);
      setCreditAmount(String(first.defaultValue));
      setTermMonths(String(first.defaultTerm));
    }
  }, [activeNiche.id]);

  useEffect(() => {
    if (!open || !prefill) return;
    if (prefill.name) setName(prefill.name);
    if (prefill.phone) setPhone(prefill.phone);
    if (prefill.document || prefill.cep) {
      setDocCep({
        ...EMPTY_DOC_CEP,
        document: prefill.document ?? '',
        cep: prefill.cep ? formatCepMask(prefill.cep) : '',
      });
    }
  }, [open, prefill]);

  if (!open) return null;

  const handleCategoryChange = (nextCatId: string) => {
    setCategory(nextCatId);
    const found = activeNiche.categories.find((c) => c.id === nextCatId);
    if (found) {
      setCreditAmount(String(found.defaultValue));
      setTermMonths(String(found.defaultTerm));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericCredit = Number(creditAmount);
    const numericTerm = Number(termMonths);
    if (!name.trim() || !phone.trim() || !Number.isFinite(numericCredit) || numericCredit <= 0) {
      setError('Preencha nome, telefone WhatsApp e valor estimado maior que zero.');
      return;
    }

    const docStatus = buildLeadDocumentStatus(docCep.document);
    if (docStatus.valid === false) {
      setError(`Corrija o documento informado: ${docStatus.label}.`);
      return;
    }

    const customFields = buildCustomFieldsFromDocCep(docCep);
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        phone: phone.trim(),
        category,
        creditAmount: numericCredit,
        termMonths: Math.max(1, numericTerm || 1),
        notes: notes.trim(),
        ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
      });
      setName('');
      setPhone('');
      setNotes('');
      setDocCep(EMPTY_DOC_CEP);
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
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 app-backdrop-enter"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 app-modal-enter">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 id="new-lead-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Cadastrar novo lead
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ambiente {activeNiche.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de novo lead"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="lead-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nome do cliente
              </label>
              <input
                id="lead-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: João Ribeiro"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Telefone WhatsApp (com DDD)
              </label>
              <input
                id="lead-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+55 11 98765-4321"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <LeadDocumentCepFields
            value={docCep}
            onChange={setDocCep}
            idPrefix="new-lead"
          />

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5 col-span-1">
              <label htmlFor="lead-category" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Categoria
              </label>
              <select
                id="lead-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-2.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {activeNiche.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 col-span-1">
              <label htmlFor="lead-term" className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                {activeNiche.termLabel}
              </label>
              <input
                id="lead-term"
                type="number"
                min={1}
                max={240}
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5 col-span-1">
              <label htmlFor="lead-credit" className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                {activeNiche.valueLabel}
              </label>
              <input
                id="lead-credit"
                type="number"
                min={1}
                step={100}
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Observações comerciais
            </label>
            <textarea
              id="lead-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes do atendimento, preferências ou origem do contato"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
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
