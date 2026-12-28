import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MapPin, Search } from 'lucide-react';
import {
  buildLeadDocumentStatus,
  formatCepMask,
  normalizeCepDigits,
} from '../../shared/handoffAlerts';
import { lookupCepApi } from '../api';

export interface LeadDocumentCepValue {
  document: string;
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

interface LeadDocumentCepFieldsProps {
  value: LeadDocumentCepValue;
  onChange: (next: LeadDocumentCepValue) => void;
  idPrefix?: string;
  compact?: boolean;
}

export function LeadDocumentCepFields({
  value,
  onChange,
  idPrefix = 'lead',
  compact = false,
}: LeadDocumentCepFieldsProps) {
  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const lastAutoLookupCepRef = useRef('');
  const docStatus = buildLeadDocumentStatus(value.document);

  const runCepLookup = async (rawCep: string) => {
    const digits = normalizeCepDigits(rawCep);
    if (digits.length !== 8) {
      setCepFeedback({ kind: 'error', text: 'Informe os 8 dígitos do CEP para buscar.' });
      return;
    }
    setCepLoading(true);
    setCepFeedback(null);
    lastAutoLookupCepRef.current = digits;
    try {
      const data = await lookupCepApi(digits);
      onChange({
        ...value,
        cep: formatCepMask(data.cep || digits),
        street: data.street || value.street,
        neighborhood: data.neighborhood || value.neighborhood,
        city: data.city || value.city,
        state: data.state || value.state,
      });
      setCepFeedback({
        kind: 'success',
        text: data.city ? `Preenchido: ${data.city}${data.state ? `/${data.state}` : ''}` : 'Endereço preenchido.',
      });
    } catch (err) {
      setCepFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível consultar este CEP.',
      });
    } finally {
      setCepLoading(false);
    }
  };

  useEffect(() => {
    const digits = normalizeCepDigits(value.cep);
    if (
      digits.length === 8 &&
      digits !== lastAutoLookupCepRef.current &&
      !value.street &&
      !value.city
    ) {
      void runCepLookup(digits);
    }
  }, [value.cep]);

  const inputBase = compact
    ? 'w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600'
    : 'w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600';

  return (
    <div
      data-testid={`${idPrefix}-doc-cep-section`}
      className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          CPF/CNPJ &amp; Endereço (CEP)
        </span>
        <span className="text-[10px] text-slate-400 dark:text-slate-500">Opcional</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* CPF/CNPJ with live validation */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <label htmlFor={`${idPrefix}-doc`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              CPF ou CNPJ
            </label>
            {docStatus.label && (
              <span
                data-testid={`${idPrefix}-doc-status`}
                className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                  docStatus.valid === true
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : docStatus.valid === false
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {docStatus.valid === true && <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                {docStatus.valid === false && <AlertCircle className="w-3 h-3" aria-hidden="true" />}
                {docStatus.label}
              </span>
            )}
          </div>
          <input
            id={`${idPrefix}-doc`}
            data-testid={`${idPrefix}-doc-input`}
            type="text"
            inputMode="numeric"
            value={value.document}
            onChange={(e) => {
              const status = buildLeadDocumentStatus(e.target.value);
              onChange({ ...value, document: status.formatted });
            }}
            placeholder="000.000.000-00"
            className={`${inputBase} font-mono tabular-nums ${
              docStatus.valid === false
                ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500'
                : docStatus.valid === true
                  ? 'border-emerald-400 dark:border-emerald-700 focus:ring-emerald-500'
                  : ''
            }`}
          />
        </div>

        {/* CEP with ViaCEP lookup */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <label htmlFor={`${idPrefix}-cep`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              CEP
            </label>
            {cepFeedback && (
              <span
                data-testid={`${idPrefix}-cep-feedback`}
                className={`truncate text-[10px] font-semibold ${
                  cepFeedback.kind === 'success'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {cepFeedback.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              id={`${idPrefix}-cep`}
              data-testid={`${idPrefix}-cep-input`}
              type="text"
              inputMode="numeric"
              value={value.cep}
              onChange={(e) => {
                const nextCep = formatCepMask(e.target.value);
                setCepFeedback(null);
                onChange({ ...value, cep: nextCep });
                const digits = normalizeCepDigits(nextCep);
                if (digits.length === 8 && digits !== lastAutoLookupCepRef.current) {
                  void runCepLookup(digits);
                }
              }}
              placeholder="00000-000"
              className={`${inputBase} font-mono tabular-nums`}
            />
            <button
              type="button"
              data-testid={`${idPrefix}-cep-lookup-btn`}
              disabled={cepLoading || normalizeCepDigits(value.cep).length !== 8}
              onClick={() => void runCepLookup(value.cep)}
              title="Buscar endereço pelo CEP"
              className="shrink-0 inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 cursor-pointer"
            >
              {cepLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Buscar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Auto-filled editable address */}
      {(value.street || value.neighborhood || value.city || value.state || normalizeCepDigits(value.cep).length === 8) && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
          <div className="sm:col-span-6 space-y-1">
            <label htmlFor={`${idPrefix}-street`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Rua / Logradouro
            </label>
            <input
              id={`${idPrefix}-street`}
              data-testid={`${idPrefix}-street-input`}
              type="text"
              value={value.street}
              onChange={(e) => onChange({ ...value, street: e.target.value })}
              placeholder="Av. Paulista"
              className={inputBase}
            />
          </div>
          <div className="sm:col-span-6 space-y-1">
            <label htmlFor={`${idPrefix}-neighborhood`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Bairro
            </label>
            <input
              id={`${idPrefix}-neighborhood`}
              data-testid={`${idPrefix}-neighborhood-input`}
              type="text"
              value={value.neighborhood}
              onChange={(e) => onChange({ ...value, neighborhood: e.target.value })}
              placeholder="Bela Vista"
              className={inputBase}
            />
          </div>
          <div className="sm:col-span-9 space-y-1">
            <label htmlFor={`${idPrefix}-city`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Cidade
            </label>
            <input
              id={`${idPrefix}-city`}
              data-testid={`${idPrefix}-city-input`}
              type="text"
              value={value.city}
              onChange={(e) => onChange({ ...value, city: e.target.value })}
              placeholder="São Paulo"
              className={inputBase}
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <label htmlFor={`${idPrefix}-state`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              UF
            </label>
            <input
              id={`${idPrefix}-state`}
              data-testid={`${idPrefix}-state-input`}
              type="text"
              maxLength={2}
              value={value.state}
              onChange={(e) => onChange({ ...value, state: e.target.value.toUpperCase().slice(0, 2) })}
              placeholder="SP"
              className={`${inputBase} uppercase font-mono`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Merge document/CEP form fields cleanly into a lead customFields dictionary. */
export function buildCustomFieldsFromDocCep(
  value: LeadDocumentCepValue,
  base?: Record<string, string>,
): Record<string, string> {
  const next: Record<string, string> = { ...(base ?? {}) };
  const docStatus = buildLeadDocumentStatus(value.document);
  if (docStatus.kind === 'cpf') {
    next.cpf = docStatus.formatted;
    delete next.cnpj;
  } else if (docStatus.kind === 'cnpj') {
    next.cnpj = docStatus.formatted;
    delete next.cpf;
  } else if (!value.document.trim()) {
    delete next.cpf;
    delete next.cnpj;
  } else {
    next.cpf = value.document.trim();
  }

  const cepFormatted = formatCepMask(value.cep);
  if (cepFormatted) next.cep = cepFormatted;
  else delete next.cep;

  if (value.street.trim()) next.endereco = value.street.trim();
  else delete next.endereco;

  if (value.neighborhood.trim()) next.bairro = value.neighborhood.trim();
  else delete next.bairro;

  if (value.city.trim()) next.cidade = value.city.trim();
  else delete next.cidade;

  if (value.state.trim()) next.uf = value.state.trim().toUpperCase().slice(0, 2);
  else delete next.uf;

  return next;
}

export function extractDocCepFromCustomFields(
  customFields?: Record<string, string>,
): LeadDocumentCepValue {
  const cf = customFields ?? {};
  return {
    document: cf.cpf || cf.cnpj || cf.documento || '',
    cep: formatCepMask(cf.cep || ''),
    street: cf.endereco || cf.logradouro || cf.rua || '',
    neighborhood: cf.bairro || '',
    city: cf.cidade || '',
    state: (cf.uf || cf.estado || '').toUpperCase().slice(0, 2),
  };
}
