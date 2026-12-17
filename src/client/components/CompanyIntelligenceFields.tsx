import { useState } from 'react';
import { Globe, Link2, Plus, Radar, Share2, Trash2 } from 'lucide-react';
import {
  BRAND_TONE_SPECS,
  MAX_REFERENCE_URLS,
  type BrandCommunicationTone,
  type TenantKnowledgeInput,
} from '../../shared/tenantKnowledge';

export interface CompanyIntelligenceDraft {
  cnpj: string;
  cityRegion: string;
  businessHours: string;
  communicationTone: BrandCommunicationTone;
  segmentDetails: string;
  productsServicesSummary: string;
  targetAudience: string;
  differentials: string;
  websiteUrl: string;
  instagram: string;
  linkedin: string;
  facebook: string;
  youtube: string;
  tiktok: string;
  x: string;
  referenceUrls: string[];
  runInitialScan: boolean;
}

export function createEmptyCompanyIntelligenceDraft(): CompanyIntelligenceDraft {
  return {
    cnpj: '',
    cityRegion: '',
    businessHours: '',
    communicationTone: 'consultivo',
    segmentDetails: '',
    productsServicesSummary: '',
    targetAudience: '',
    differentials: '',
    websiteUrl: '',
    instagram: '',
    linkedin: '',
    facebook: '',
    youtube: '',
    tiktok: '',
    x: '',
    referenceUrls: [],
    runInitialScan: true,
  };
}

export function draftToCompanyProfileInput(
  draft: CompanyIntelligenceDraft,
): TenantKnowledgeInput {
  return {
    cnpj: draft.cnpj.trim() || undefined,
    cityRegion: draft.cityRegion.trim() || undefined,
    businessHours: draft.businessHours.trim() || undefined,
    communicationTone: draft.communicationTone,
    segmentDetails: draft.segmentDetails.trim() || undefined,
    productsServicesSummary: draft.productsServicesSummary.trim() || undefined,
    targetAudience: draft.targetAudience.trim() || undefined,
    differentials: draft.differentials.trim() || undefined,
    websiteUrl: draft.websiteUrl.trim() || undefined,
    socialLinks: {
      instagram: draft.instagram.trim() || undefined,
      linkedin: draft.linkedin.trim() || undefined,
      facebook: draft.facebook.trim() || undefined,
      youtube: draft.youtube.trim() || undefined,
      tiktok: draft.tiktok.trim() || undefined,
      x: draft.x.trim() || undefined,
    },
    referenceUrls: draft.referenceUrls.filter((u) => u.trim().length > 0),
  };
}

interface CompanyIntelligenceFieldsProps {
  value: CompanyIntelligenceDraft;
  onChange: (next: CompanyIntelligenceDraft) => void;
  idPrefix: string;
  compact?: boolean;
  narrow?: boolean;
  showInitialScanToggle?: boolean;
}

export function CompanyIntelligenceFields({
  value,
  onChange,
  idPrefix,
  compact = false,
  narrow = false,
  showInitialScanToggle = true,
}: CompanyIntelligenceFieldsProps) {
  const [newRefUrl, setNewRefUrl] = useState('');

  const update = <K extends keyof CompanyIntelligenceDraft>(
    key: K,
    nextVal: CompanyIntelligenceDraft[K],
  ) => {
    onChange({ ...value, [key]: nextVal });
  };

  const handleAddReferenceUrl = () => {
    const trimmed = newRefUrl.trim();
    if (!trimmed) return;
    if (value.referenceUrls.length >= MAX_REFERENCE_URLS) return;
    if (value.referenceUrls.some((u) => u.toLowerCase() === trimmed.toLowerCase())) {
      setNewRefUrl('');
      return;
    }
    update('referenceUrls', [...value.referenceUrls, trimmed]);
    setNewRefUrl('');
  };

  const handleRemoveReferenceUrl = (index: number) => {
    update(
      'referenceUrls',
      value.referenceUrls.filter((_, idx) => idx !== index),
    );
  };

  const inputClass = compact
    ? 'w-full px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white dark:bg-slate-950'
    : 'w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white dark:bg-slate-950';

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
      <div className="flex items-start gap-2.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <Radar className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            Dados da Empresa, Redes Sociais &amp; Varredura Web da IA
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
            O robô varre o site, redes sociais, blogs e matérias relacionadas para absorver a realidade
            empresarial do tenant e personalizar o atendimento aos leads.
          </p>
        </div>
      </div>

      {/* Section A: Company reality */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${narrow ? '' : 'lg:grid-cols-4'} gap-3 items-end`}
      >
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-city`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Cidade / Região de atuação
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            value={value.cityRegion}
            onChange={(e) => update('cityRegion', e.target.value)}
            placeholder="Ex: São Paulo - SP e Brasil"
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-cnpj`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            CNPJ (opcional)
          </label>
          <input
            id={`${idPrefix}-cnpj`}
            type="text"
            value={value.cnpj}
            onChange={(e) => update('cnpj', e.target.value)}
            placeholder="00.000.000/0001-00"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-hours`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Horário de atendimento
          </label>
          <input
            id={`${idPrefix}-hours`}
            type="text"
            value={value.businessHours}
            onChange={(e) => update('businessHours', e.target.value)}
            placeholder="Seg a Sex, 08h às 18h"
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-tone`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Tom de voz da marca
          </label>
          <select
            id={`${idPrefix}-tone`}
            value={value.communicationTone}
            onChange={(e) => update('communicationTone', e.target.value as BrandCommunicationTone)}
            className={inputClass}
          >
            {BRAND_TONE_SPECS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${narrow ? '' : 'sm:grid-cols-2'} gap-3`}>
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-products`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            O que a empresa vende / principal oferta
          </label>
          <textarea
            id={`${idPrefix}-products`}
            rows={2}
            value={value.productsServicesSummary}
            onChange={(e) => update('productsServicesSummary', e.target.value)}
            placeholder="Ex: Loja online com envio para todo o Brasil, clínica odontológica, consultoria empresarial ou serviços locais..."
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-differentials`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Diferenciais e perfil do público-alvo
          </label>
          <textarea
            id={`${idPrefix}-differentials`}
            rows={2}
            value={value.differentials}
            onChange={(e) => update('differentials', e.target.value)}
            placeholder="Ex: 12 anos de mercado, aprovação rápida, garantia estendida, foco em famílias e PMEs..."
            className={inputClass}
          />
        </div>
      </div>

      {/* Section B: Official Website & Social Media */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          Site oficial &amp; Redes Sociais para varredura
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-website`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Site oficial da empresa
          </label>
          <input
            id={`${idPrefix}-website`}
            type="url"
            value={value.websiteUrl}
            onChange={(e) => update('websiteUrl', e.target.value)}
            placeholder="https://www.suaempresa.com.br"
            className={inputClass}
          />
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${narrow ? '' : 'lg:grid-cols-3'} gap-2.5 items-end`}
        >
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-instagram`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Instagram (@perfil ou URL)
            </label>
            <input
              id={`${idPrefix}-instagram`}
              type="text"
              value={value.instagram}
              onChange={(e) => update('instagram', e.target.value)}
              placeholder="@suaempresa"
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-linkedin`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              LinkedIn (slug ou URL)
            </label>
            <input
              id={`${idPrefix}-linkedin`}
              type="text"
              value={value.linkedin}
              onChange={(e) => update('linkedin', e.target.value)}
              placeholder="linkedin.com/company/suaempresa"
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-facebook`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Facebook (página ou URL)
            </label>
            <input
              id={`${idPrefix}-facebook`}
              type="text"
              value={value.facebook}
              onChange={(e) => update('facebook', e.target.value)}
              placeholder="facebook.com/suaempresa"
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-youtube`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              YouTube (@canal ou URL)
            </label>
            <input
              id={`${idPrefix}-youtube`}
              type="text"
              value={value.youtube}
              onChange={(e) => update('youtube', e.target.value)}
              placeholder="@canalsuaempresa"
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-tiktok`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              TikTok (@perfil ou URL)
            </label>
            <input
              id={`${idPrefix}-tiktok`}
              type="text"
              value={value.tiktok}
              onChange={(e) => update('tiktok', e.target.value)}
              placeholder="@suaempresa"
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-x`} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              X / Twitter (@perfil ou URL)
            </label>
            <input
              id={`${idPrefix}-x`}
              type="text"
              value={value.x}
              onChange={(e) => update('x', e.target.value)}
              placeholder="@suaempresa"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Section C: Related Sites, Pages, Blogs & Articles */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Share2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Sites, páginas, blogs e matérias relacionadas
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {value.referenceUrls.length}/{MAX_REFERENCE_URLS}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={`${idPrefix}-ref-input`} className="sr-only">
            Adicionar URL de blog, página ou matéria relacionada
          </label>
          <input
            id={`${idPrefix}-ref-input`}
            type="url"
            value={newRefUrl}
            onChange={(e) => setNewRefUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddReferenceUrl();
              }
            }}
            placeholder="https://suaempresa.com.br/blog ou link de matéria/FAQ..."
            className={inputClass}
          />
          <button
            type="button"
            onClick={handleAddReferenceUrl}
            disabled={!newRefUrl.trim() || value.referenceUrls.length >= MAX_REFERENCE_URLS}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar
          </button>
        </div>

        {value.referenceUrls.length > 0 && (
          <ul className="space-y-1.5">
            {value.referenceUrls.map((url, idx) => (
              <li
                key={`${url}-${idx}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-xs"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300 font-mono truncate">
                  <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{url}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveReferenceUrl(idx)}
                  aria-label={`Remover link ${url}`}
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showInitialScanToggle && (
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={value.runInitialScan}
            onChange={(e) => update('runInitialScan', e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-700 focus:ring-emerald-600"
          />
          Executar varredura automática do site, redes sociais e links relacionados ao criar o tenant
        </label>
      )}
    </div>
  );
}
