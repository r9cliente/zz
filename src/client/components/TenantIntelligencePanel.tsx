import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Radar,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  BRAND_TONE_SPECS,
  type TenantKnowledgeBase,
  type TenantKnowledgeInput,
} from '../../shared/tenantKnowledge';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
  type CompanyIntelligenceDraft,
} from './CompanyIntelligenceFields';

interface TenantIntelligencePanelProps {
  tenantId: string;
  companyName: string;
  knowledgeBase?: TenantKnowledgeBase;
  onSaveKnowledge: (tenantId: string, profile: TenantKnowledgeInput) => Promise<void>;
  onScanKnowledge: (tenantId: string, profile?: TenantKnowledgeInput) => Promise<TenantKnowledgeBase>;
}

function knowledgeBaseToDraft(kb?: TenantKnowledgeBase): CompanyIntelligenceDraft {
  if (!kb?.profile) return createEmptyCompanyIntelligenceDraft();
  const p = kb.profile;
  return {
    cnpj: p.cnpj ?? '',
    cityRegion: p.cityRegion ?? '',
    businessHours: p.businessHours ?? '',
    communicationTone: p.communicationTone ?? 'consultivo',
    segmentDetails: p.segmentDetails ?? '',
    productsServicesSummary: p.productsServicesSummary ?? '',
    targetAudience: p.targetAudience ?? '',
    differentials: p.differentials ?? '',
    websiteUrl: p.websiteUrl ?? '',
    instagram: p.socialLinks.instagram ?? '',
    linkedin: p.socialLinks.linkedin ?? '',
    facebook: p.socialLinks.facebook ?? '',
    youtube: p.socialLinks.youtube ?? '',
    tiktok: p.socialLinks.tiktok ?? '',
    x: p.socialLinks.x ?? '',
    referenceUrls: [...(p.referenceUrls ?? [])],
    runInitialScan: true,
  };
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function TenantIntelligencePanel({
  tenantId,
  companyName,
  knowledgeBase,
  onSaveKnowledge,
  onScanKnowledge,
}: TenantIntelligencePanelProps) {
  const [draft, setDraft] = useState<CompanyIntelligenceDraft>(() =>
    knowledgeBaseToDraft(knowledgeBase),
  );
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(knowledgeBaseToDraft(knowledgeBase));
  }, [tenantId, knowledgeBase?.lastScannedAt]);

  const handleSaveOnly = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onSaveKnowledge(tenantId, draftToCompanyProfileInput(draft));
      setFeedback('Dados da empresa e diretrizes operacionais atualizados na IA.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar dados empresariais.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndScan = async () => {
    setScanning(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const scanned = await onScanKnowledge(tenantId, draftToCompanyProfileInput(draft));
      setFeedback(
        scanned.lastScanSummary ||
          `Varredura concluída (${scanned.sources.length} fonte(s) analisada(s)).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar varredura das páginas.');
    } finally {
      setScanning(false);
    }
  };

  const sources = knowledgeBase?.sources ?? [];
  const guidelines = knowledgeBase?.leadHandlingGuidelines ?? [];
  const keywords = knowledgeBase?.extractedKeywords ?? [];
  const toneLabel =
    BRAND_TONE_SPECS.find((t) => t.id === draft.communicationTone)?.label ?? 'Consultivo';

  return (
    <section
      aria-label="Inteligência Operacional e Varredura Web da Empresa"
      className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
    >
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Inteligência Empresarial &amp; Varredura Web ({companyName})
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            O bot varre o site oficial, redes sociais, blogs e matérias relacionadas para alinhar a
            inteligência operacional interna da empresa ao tratamento dos seus leads no WhatsApp e no Copiloto IA.
          </p>
          {knowledgeBase?.lastScannedAt && (
            <p className="text-[11px] text-slate-500 font-mono tabular-nums pt-0.5">
              Última varredura:{' '}
              {new Date(knowledgeBase.lastScannedAt).toLocaleString('pt-BR')} · Tom: {toneLabel}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={scanning}
          onClick={() => void handleSaveAndScan()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Varrendo fontes...' : 'Varrer site, redes e links agora'}
        </button>
      </div>

      {/* Editable Company Profile + Sources Form */}
      <form onSubmit={(e) => void handleSaveOnly(e)} className="p-5 sm:p-6 space-y-4">
        <CompanyIntelligenceFields
          idPrefix="tenant-intel"
          value={draft}
          onChange={setDraft}
          compact
          showInitialScanToggle={false}
        />

        {errorMsg && (
          <p
            role="alert"
            className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
          >
            {errorMsg}
          </p>
        )}

        {feedback && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {feedback}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || scanning}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar dados empresariais'}
          </button>
          <button
            type="button"
            disabled={scanning || saving}
            onClick={() => void handleSaveAndScan()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <Radar className="w-3.5 h-3.5" />
            {scanning ? 'Analisando páginas...' : 'Salvar e reescanear fontes'}
          </button>
        </div>
      </form>

      {/* Scanned Sources + Synthesized Operational Briefing */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Fontes Varridas e Indexadas ({sources.length})
            </h3>
            <span className="text-[11px] text-slate-500">
              Leitura segura somente de endereços públicos HTTP/HTTPS
            </span>
          </div>

          {sources.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600">
              Adicione o site oficial, redes sociais ou links de blogs/matérias acima e clique em{' '}
              <span className="font-semibold text-slate-800">Varrer site, redes e links agora</span>{' '}
              para extrair automaticamente o contexto empresarial.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
              {sources.map((src) => (
                <li key={src.id} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-900">{src.label}</span>
                        <span
                          className={`text-[11px] font-medium ${
                            src.status === 'varrido'
                              ? 'text-emerald-700'
                              : src.status === 'parcial'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          ·{' '}
                          {src.status === 'varrido'
                            ? 'Varrido'
                            : src.status === 'parcial'
                              ? 'Perfil indexado'
                              : 'Indisponível'}
                        </span>
                      </div>
                      {isSafeHttpUrl(src.url) ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 hover:underline break-all mt-0.5"
                        >
                          {src.url}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500 break-all">
                          {src.url}
                        </span>
                      )}
                    </div>
                    {src.httpStatus && (
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                        HTTP {src.httpStatus}
                      </span>
                    )}
                  </div>

                  {src.title && <p className="font-medium text-slate-800">{src.title}</p>}
                  {src.description && (
                    <p className="text-slate-600 leading-relaxed">{src.description}</p>
                  )}
                  {src.headings.length > 0 && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">Tópicos: </span>
                      {src.headings.slice(0, 4).join(' · ')}
                    </p>
                  )}
                  {src.error && <p className="text-[11px] text-red-700">{src.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Active AI Operational Briefing */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Briefing Operacional Ativo na IA
            </h3>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <p className="whitespace-pre-line text-slate-700 leading-relaxed">
              {knowledgeBase?.operationalBriefing ||
                'Preencha os dados da empresa ou execute a varredura para gerar o briefing operacional injetado automaticamente nas respostas aos leads.'}
            </p>

            {guidelines.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 space-y-1">
                <p className="font-semibold text-slate-900">Diretrizes de atendimento aos leads</p>
                <ul className="space-y-1 text-slate-600 list-disc pl-4">
                  {guidelines.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {keywords.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Vocabulário extraído da marca</p>
                <p className="text-[11px] text-slate-600 font-mono">
                  {keywords.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
