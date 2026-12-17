import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  PackageCheck,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import {
  type ApprovalDecisionStatus,
  type EcommerceAddonId,
} from '../../shared/ecommercePlaybook';
import {
  VISUAL_SEARCH_CATALOG,
  VISUAL_SEARCH_DEMO_CASES,
  buildVisualSearchOutcome,
  type ExtractedVisualProduct,
  type VisualSearchDemoCase,
} from '../../shared/visualProductMatch';
import { GreenMascot } from './BrandMascots';

interface EcommerceVisualSearchSectionProps {
  isAddonSelected: boolean;
  onToggleVisualAddon: (id: EcommerceAddonId) => void;
  billingCycle: 'monthly' | 'annual';
  onProceedToSignup: () => void;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function compressImageFileToBase64(file: File): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
}> {
  const mimeType = ACCEPTED_TYPES.has(file.type) ? file.type : 'image/jpeg';

  // Read original file as DataURL first
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  // Resize large photos via offscreen canvas so uploads stay fast and reliable
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao decodificar a imagem.'));
      el.src = dataUrl;
    });

    const maxSide = 1024;
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressedUrl = canvas.toDataURL(outputMime, 0.84);
      const base64 = compressedUrl.split(',')[1] || '';
      if (base64.length >= 64) {
        return { base64, mimeType: outputMime, previewUrl: compressedUrl };
      }
    }
  } catch {
    // Fall back to original DataURL if canvas decode fails
  }

  const fallbackBase64 = dataUrl.split(',')[1] || '';
  return { base64: fallbackBase64, mimeType, previewUrl: dataUrl };
}

function SamplePhotoThumb({ kind }: { kind: VisualSearchDemoCase['previewKind'] }) {
  if (kind === 'jacket') {
    return (
      <svg
        viewBox="0 0 88 88"
        className="w-full h-full"
        role="img"
        aria-label="Foto de jaqueta de linho areia"
      >
        <rect width="88" height="88" rx="12" fill="#f5f0e6" />
        <path
          d="M28 20 L38 16 L44 24 L50 16 L60 20 L70 36 L62 42 L58 34 L58 70 L30 70 L30 34 L26 42 L18 36 Z"
          fill="#d8cbb8"
          stroke="#8c7456"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="44" y1="24" x2="44" y2="70" stroke="#8c7456" strokeWidth="1.5" />
        <circle cx="48" cy="34" r="1.6" fill="#786144" />
        <circle cx="48" cy="45" r="1.6" fill="#786144" />
        <circle cx="48" cy="56" r="1.6" fill="#786144" />
        <rect x="33" y="48" width="8" height="10" rx="1.5" fill="#cbbca5" stroke="#8c7456" strokeWidth="1.2" />
        <rect x="49" y="48" width="8" height="10" rx="1.5" fill="#cbbca5" stroke="#8c7456" strokeWidth="1.2" />
      </svg>
    );
  }
  if (kind === 'armchair') {
    return (
      <svg
        viewBox="0 0 88 88"
        className="w-full h-full"
        role="img"
        aria-label="Print de poltrona bouclé off-white"
      >
        <rect width="88" height="88" rx="12" fill="#f4f1ea" />
        <path
          d="M22 42 C22 25 32 20 44 20 C56 20 66 25 66 42 L66 56 C66 60 62 62 58 62 L30 62 C26 62 22 60 22 56 Z"
          fill="#faf7f2"
          stroke="#b8ab96"
          strokeWidth="2"
        />
        <path
          d="M28 45 C34 42 54 42 60 45 L58 57 L30 57 Z"
          fill="#ece5d8"
          stroke="#b8ab96"
          strokeWidth="1.5"
        />
        <line x1="31" y1="62" x2="27" y2="74" stroke="#9d7952" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="57" y1="62" x2="61" y2="74" stroke="#9d7952" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="30" y1="66" x2="58" y2="66" stroke="#9d7952" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'inverter') {
    return (
      <svg
        viewBox="0 0 88 88"
        className="w-full h-full"
        role="img"
        aria-label="Foto de etiqueta de inversor 5kW IND-INV-5000"
      >
        <rect width="88" height="88" rx="12" fill="#e2e8f0" />
        <rect x="20" y="14" width="48" height="60" rx="5" fill="#334155" stroke="#0f172a" strokeWidth="2" />
        <rect x="27" y="21" width="34" height="14" rx="2" fill="#0f172a" />
        <text
          x="44"
          y="31"
          textAnchor="middle"
          fill="#34d399"
          fontSize="8.5"
          fontFamily="monospace"
          fontWeight="700"
        >
          380V 5kW
        </text>
        <rect x="26" y="41" width="36" height="14" rx="2" fill="#f8fafc" />
        <text
          x="44"
          y="50.5"
          textAnchor="middle"
          fill="#0f172a"
          fontSize="6"
          fontFamily="monospace"
          fontWeight="700"
        >
          IND-INV-5000
        </text>
        <line x1="27" y1="62" x2="61" y2="62" stroke="#64748b" strokeWidth="2" strokeDasharray="3 3" />
        <line x1="27" y1="67" x2="61" y2="67" stroke="#64748b" strokeWidth="2" strokeDasharray="3 3" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 88 88"
      className="w-full h-full"
      role="img"
      aria-label="Foto escura e desfocada"
    >
      <rect width="88" height="88" rx="12" fill="#1e293b" />
      <ellipse cx="44" cy="46" rx="22" ry="18" fill="#334155" opacity="0.65" />
      <ellipse cx="48" cy="43" rx="15" ry="12" fill="#475569" opacity="0.45" />
      <text
        x="44"
        y="76"
        textAnchor="middle"
        fill="#94a3b8"
        fontSize="8"
        fontFamily="monospace"
      >
        BAIXA LUZ
      </text>
    </svg>
  );
}

export function EcommerceVisualSearchSection({
  isAddonSelected,
  onToggleVisualAddon,
  billingCycle,
  onProceedToSignup,
}: EcommerceVisualSearchSectionProps) {
  const [activeCaseId, setActiveCaseId] = useState<string>(VISUAL_SEARCH_DEMO_CASES[1].id);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedExtracted, setUploadedExtracted] = useState<ExtractedVisualProduct | null>(null);
  const [uploadedModelUsed, setUploadedModelUsed] = useState<string>('');
  const [customerNote, setCustomerNote] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [supplierQuoteStatus, setSupplierQuoteStatus] =
    useState<ApprovalDecisionStatus>('pending');
  const [managerApprovalStatus, setManagerApprovalStatus] =
    useState<ApprovalDecisionStatus>('pending');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDemoCase = useMemo(
    () => VISUAL_SEARCH_DEMO_CASES.find((c) => c.id === activeCaseId) ?? VISUAL_SEARCH_DEMO_CASES[0],
    [activeCaseId],
  );

  const isUsingUploadedPhoto = uploadedExtracted !== null;
  const activeExtracted = uploadedExtracted ?? activeDemoCase.extracted;

  const outcome = useMemo(
    () =>
      buildVisualSearchOutcome(
        activeExtracted,
        { supplierQuoteStatus, managerApprovalStatus },
        VISUAL_SEARCH_CATALOG,
      ),
    [activeExtracted, supplierQuoteStatus, managerApprovalStatus],
  );

  const visualAddonPrice = billingCycle === 'annual' ? Math.round(139 * 0.8) : 139;

  const handleSelectDemoCase = (demoId: string) => {
    setActiveCaseId(demoId);
    setUploadedExtracted(null);
    setUploadedPreviewUrl(null);
    setUploadedFileName('');
    setUploadedModelUsed('');
    setAnalysisError(null);
    setSupplierQuoteStatus('pending');
    setManagerApprovalStatus('pending');
  };

  const handleAnalyzeFile = async (file: File) => {
    setAnalysisError(null);
    if (!ACCEPTED_TYPES.has(file.type)) {
      setAnalysisError('Formato não suportado. Envie uma imagem JPG, PNG ou WebP.');
      return;
    }

    setIsAnalyzing(true);
    setUploadedFileName(file.name);
    setSupplierQuoteStatus('pending');
    setManagerApprovalStatus('pending');

    try {
      const { base64, mimeType, previewUrl } = await compressImageFileToBase64(file);
      setUploadedPreviewUrl(previewUrl);

      const res = await fetch('/api/ecommerce/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          customerNote: customerNote.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        extracted?: ExtractedVisualProduct;
        modelUsed?: string;
      };

      if (!res.ok || !data.extracted) {
        setUploadedExtracted(null);
        setAnalysisError(
          data.error ||
            'Não foi possível concluir a análise visual desta imagem agora. Tente novamente.',
        );
        return;
      }

      setUploadedExtracted(data.extracted);
      setUploadedModelUsed(data.modelUsed || 'gemini-4-hydrogen');
    } catch (err) {
      setUploadedExtracted(null);
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Erro de conexão ao enviar a foto para análise visual.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleAnalyzeFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleAnalyzeFile(file);
    }
  };

  const showApprovalControls =
    outcome.stage === 'exact_out_of_stock_similars' || outcome.stage === 'no_match_sourcing';

  return (
    <section
      id="ecommerce-busca-foto"
      data-testid="ecommerce-visual-search-section"
      className="scroll-mt-16 bg-white dark:bg-[#090e1a] border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-2.5">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <ScanSearch className="w-4 h-4 shrink-0" />
              <span>Busca Visual por Foto com IA · OCR de Etiqueta · Estoque Real</span>
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              Cliente mandou só uma foto perguntando “vocês têm esse produto?” A IA identifica e
              vende na hora
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Sem vendedor perdendo 15 minutos caçando referência no catálogo. O agente lê a foto ou
              print recebido no WhatsApp, extrai cor, material, modelo e código de etiqueta, cruza
              com o estoque externo e oferece pronta entrega, similares visuais ou encomenda sob
              alçada.
            </p>
          </div>

          <button
            type="button"
            data-testid="toggle-visual-search-addon-btn"
            onClick={() => onToggleVisualAddon('visual-photo-search')}
            className={`shrink-0 inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              isAddonSelected
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                : 'bg-slate-950 dark:bg-slate-800 text-white border-slate-950 dark:border-slate-700 hover:bg-slate-800 dark:hover:bg-slate-700'
            }`}
          >
            {isAddonSelected ? (
              <>
                <Check className="w-4 h-4" />
                Add-on Busca por Foto ativado (+{formatBRL(visualAddonPrice)}/mês)
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" />
                Incluir Busca por Foto (+{formatBRL(visualAddonPrice)}/mês)
              </>
            )}
          </button>
        </div>

        {/* 4-Stage Pipeline Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              step: '01 · Visão IA + OCR',
              title: 'Lê foto, print ou etiqueta',
              desc: 'Extrai categoria, cor, acabamento, formato e códigos técnicos (SKU/placa) da imagem.',
            },
            {
              step: '02 · Estoque Externo',
              title: 'Consulta saldo real',
              desc: 'Cruza com seu ERP, servidor próprio ou loja virtual antes de prometer pronta entrega.',
            },
            {
              step: '03 · Similares Visuais',
              title: 'Salva a venda na ruptura',
              desc: 'Se o modelo da foto zerou ou for de fora, ranqueia similares parecidos em estoque.',
            },
            {
              step: '04 · Trava & Alçada',
              title: 'Zero chute e zero promessa falsa',
              desc: 'Pede foto melhor se vier escura e só libera encomenda com orçamento ou aval do gerente.',
            },
          ].map((stage) => (
            <div
              key={stage.step}
              className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1"
            >
              <p className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">{stage.step}</p>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">{stage.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{stage.desc}</p>
            </div>
          ))}
        </div>

        {/* Interactive Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Upload real photo OR pick instant sample scenarios */}
          <div className="lg:col-span-5 space-y-5">
            {/* Real Photo Upload Card */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Teste real com Visão Computacional IA
                </p>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  Envie uma foto de produto agora
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Suba qualquer foto do computador ou celular para testar a identificação real via
                  Gemini Vision no servidor.
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="visual-customer-note"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Legenda opcional do cliente no WhatsApp
                </label>
                <input
                  id="visual-customer-note"
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Ex: Vocês têm esse modelo no tamanho M ou parecido?"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragOver
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/50'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-emerald-500'
                }`}
              >
                <input
                  ref={fileInputRef}
                  data-testid="visual-search-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {uploadedPreviewUrl ? (
                  <div className="space-y-3">
                    <img
                      src={uploadedPreviewUrl}
                      alt={uploadedFileName || 'Foto enviada para análise'}
                      className="w-28 h-28 object-cover rounded-xl mx-auto border border-slate-200 dark:border-slate-700"
                    />
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                      {uploadedFileName}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Arraste uma foto aqui ou clique para escolher
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      JPG, PNG ou WebP · redimensionamento automático seguro
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="visual-search-upload-btn"
                  disabled={isAnalyzing}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3.5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Analisando foto com IA...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      {uploadedPreviewUrl ? 'Enviar outra foto' : 'Selecionar foto do dispositivo'}
                    </>
                  )}
                </button>
              </div>

              {analysisError && (
                <div
                  data-testid="visual-search-error"
                  role="alert"
                  className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{analysisError}</p>
                </div>
              )}
            </div>

            {/* Instant Sample Customer Photo Cases */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Ou teste 4 casos reais de fotos de clientes
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Veja como a IA decide em estoque, ruptura, etiqueta OCR e foto escura
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {VISUAL_SEARCH_DEMO_CASES.map((demo) => {
                  const selected = !isUsingUploadedPhoto && activeCaseId === demo.id;
                  return (
                    <button
                      key={demo.id}
                      type="button"
                      data-testid={`visual-demo-case-${demo.id}`}
                      onClick={() => handleSelectDemoCase(demo.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-3.5 ${
                        selected
                          ? 'bg-emerald-50/75 dark:bg-emerald-950/50 border-emerald-500 shadow-2xs'
                          : 'bg-slate-50/60 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden border border-slate-200/80 dark:border-slate-700">
                        <SamplePhotoThumb kind={demo.previewKind} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-xs font-bold text-slate-950 dark:text-white leading-snug">
                          {demo.shortTitle}
                        </p>
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 leading-snug">
                          {demo.scenarioTag}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: Live Visual Extraction, Catalog Ranking, Approval Gate & WhatsApp Output */}
          <div className="lg:col-span-7 bg-[#070d17] text-white rounded-2xl border border-slate-800 p-5 sm:p-6 space-y-5 shadow-lg">
            {/* Top Status Strip */}
            <div className="space-y-3.5 pb-4 border-b border-white/10">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-14 h-14 shrink-0 rounded-xl overflow-hidden border border-white/15 bg-white/5">
                  {isUsingUploadedPhoto && uploadedPreviewUrl ? (
                    <img
                      src={uploadedPreviewUrl}
                      alt="Foto analisada"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <SamplePhotoThumb kind={activeDemoCase.previewKind} />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-mono text-emerald-400">
                    {isUsingUploadedPhoto
                      ? `Análise real · ${uploadedModelUsed || 'Gemini Vision'}`
                      : `Foto de ${activeDemoCase.customerName} · WhatsApp`}
                  </p>
                  <h3
                    data-testid="visual-outcome-headline"
                    className="text-base sm:text-lg font-bold text-white leading-snug"
                  >
                    {outcome.headline}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    “
                    {isUsingUploadedPhoto
                      ? customerNote.trim() || 'Vocês têm esse produto da foto?'
                      : activeDemoCase.customerCaption}
                    ”
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <p
                  data-testid="visual-outcome-status"
                  className={`text-xs font-semibold ${
                    outcome.stage === 'exact_in_stock' || outcome.canOfferBackorder
                      ? 'text-emerald-300'
                      : outcome.stage === 'low_quality_photo'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                  }`}
                >
                  {outcome.statusLabel}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  Confiança visual:{' '}
                  <strong className="text-white">{outcome.confidenceScore}%</strong>
                </p>
              </div>
            </div>

            {/* Extracted Visual Attributes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <p className="text-[11px] text-slate-400">Leitura visual</p>
                <p className="font-semibold text-white leading-snug">
                  {activeExtracted.productName}
                </p>
                <p className="text-[11px] text-slate-400">{activeExtracted.category}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <p className="text-[11px] text-slate-400">Cor &amp; Acabamento</p>
                <p className="font-semibold text-white leading-snug">
                  {activeExtracted.dominantColors.length > 0
                    ? activeExtracted.dominantColors.join(' · ')
                    : 'Não identificável'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {activeExtracted.materialOrFinish || 'Acabamento padrão'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <p className="text-[11px] text-slate-400">Etiqueta / Código OCR</p>
                <p
                  data-testid="visual-ocr-value"
                  className={`font-mono font-semibold ${
                    activeExtracted.ocrTextOrCode ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {activeExtracted.ocrTextOrCode || 'Sem código visível'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {activeExtracted.technicalSpecs.slice(0, 2).join(' · ') ||
                    activeExtracted.imageQualityNote.slice(0, 52)}
                </p>
              </div>
            </div>

            {/* Decision Content by Stage */}
            {outcome.stage === 'low_quality_photo' ? (
              <div
                data-testid="visual-low-quality-panel"
                className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-2.5 text-xs"
              >
                <div className="flex items-center gap-2 text-amber-200 font-bold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Trava Antialucinação ativada — a IA não chuta SKU errado</span>
                </div>
                <p className="text-amber-100/90 leading-relaxed">
                  {activeExtracted.imageQualityNote}
                </p>
                <ul className="space-y-1 text-amber-100/80 pt-1">
                  {outcome.clarificationQuestions.map((q) => (
                    <li key={q} className="flex items-start gap-2">
                      <span className="text-amber-300 font-mono">→</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Exact Match Card (if found) */}
                {outcome.exactMatch && (
                  <div
                    data-testid="visual-exact-match-card"
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      outcome.exactMatch.item.inStockQty > 0
                        ? 'bg-emerald-500/12 border-emerald-400/35'
                        : 'bg-white/5 border-white/15'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className="w-4 h-4 mt-0.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: outcome.exactMatch.item.swatchHex }}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-bold text-white leading-snug">
                            {outcome.exactMatch.item.name}
                          </p>
                          <p className="text-[11px] font-mono text-slate-300">
                            SKU {outcome.exactMatch.item.sku} ·{' '}
                            {outcome.exactMatch.item.warehouseLabel}
                          </p>
                        </div>
                      </div>
                      <div className="sm:text-right font-mono tabular-nums shrink-0 space-y-0.5">
                        <p className="text-sm font-bold text-white whitespace-nowrap">
                          {formatBRL(outcome.exactMatch.item.priceBRL)}
                        </p>
                        <p
                          className={`text-[11px] font-semibold whitespace-nowrap ${
                            outcome.exactMatch.item.inStockQty > 0
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {outcome.exactMatch.score}% match ·{' '}
                          {outcome.exactMatch.item.inStockQty > 0
                            ? `${outcome.exactMatch.item.inStockQty} un. pronta entrega`
                            : 'Saldo 0 (esgotado)'}
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 pt-1.5 border-t border-white/10">
                      Sinais confirmados: {outcome.exactMatch.matchedSignals.join(' · ')}
                    </p>
                  </div>
                )}

                {/* Ranked Visual Similars in Stock */}
                {outcome.similarMatches.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4" />
                      {outcome.exactMatch && outcome.exactMatch.item.inStockQty === 0
                        ? 'Similares visuais em pronta entrega (oferecidos imediatamente)'
                        : 'Alternativas similares no estoque'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {outcome.similarMatches.map((match) => (
                        <div
                          key={match.item.sku}
                          className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-white leading-snug">
                              {match.item.name}
                            </p>
                            <span className="font-mono tabular-nums text-[11px] text-emerald-300 shrink-0">
                              {match.score}%
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {match.matchedSignals.slice(0, 2).join(' · ')}
                          </p>
                          <div className="flex items-center justify-between pt-1.5 border-t border-white/10 font-mono tabular-nums">
                            <span className="text-white font-bold">
                              {formatBRL(match.item.priceBRL)}
                            </span>
                            <span className="text-emerald-300">
                              {match.item.inStockQty} un. · pronta entrega
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Backorder Supplier / Manager Approval Gate (when exact item is out of stock or unlisted) */}
                {showApprovalControls && (
                  <div
                    data-testid="visual-approval-gate"
                    className="p-4 rounded-xl bg-white/[0.04] border border-white/12 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-emerald-400" />
                          Quer o item exato da foto sob encomenda?
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {outcome.backorderTarget
                            ? `${outcome.backorderTarget.supplierQuote.supplierName} · Prazo ${outcome.backorderTarget.supplierQuote.leadTimeDays} dias úteis · ${formatBRL(outcome.backorderTarget.supplierQuote.customerPriceBRL)}`
                            : 'Acione fornecedor ou gerente para liberar cotação especial'}
                        </p>
                      </div>
                      <span
                        data-testid="visual-backorder-state"
                        className={`text-[11px] font-mono font-semibold ${
                          outcome.canOfferBackorder ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {outcome.canOfferBackorder ? 'Encomenda liberada' : 'Travado aguardando aval'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="visual-approve-supplier-btn"
                          onClick={() =>
                            setSupplierQuoteStatus((prev) =>
                              prev === 'approved' ? 'pending' : 'approved',
                            )
                          }
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            supplierQuoteStatus === 'approved'
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-white/5 text-white border-white/15 hover:bg-white/10'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {supplierQuoteStatus === 'approved'
                            ? 'Orçamento aprovado'
                            : 'Aprovar orçamento'}
                        </button>
                        <button
                          type="button"
                          aria-label="Recusar orçamento do fornecedor"
                          onClick={() =>
                            setSupplierQuoteStatus((prev) =>
                              prev === 'rejected' ? 'pending' : 'rejected',
                            )
                          }
                          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                            supplierQuoteStatus === 'rejected'
                              ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                              : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="visual-approve-manager-btn"
                          onClick={() =>
                            setManagerApprovalStatus((prev) =>
                              prev === 'approved' ? 'pending' : 'approved',
                            )
                          }
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            managerApprovalStatus === 'approved'
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-white/5 text-white border-white/15 hover:bg-white/10'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          {managerApprovalStatus === 'approved'
                            ? 'Aval do gerente OK'
                            : 'Dar aval do gerente'}
                        </button>
                        <button
                          type="button"
                          aria-label="Negar aval do gerente"
                          onClick={() =>
                            setManagerApprovalStatus((prev) =>
                              prev === 'rejected' ? 'pending' : 'rejected',
                            )
                          }
                          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                            managerApprovalStatus === 'rejected'
                              ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                              : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live WhatsApp AI Reply Preview */}
            <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GreenMascot className="w-7 h-7 shrink-0" />
                  <p className="text-xs font-semibold text-emerald-300">
                    Resposta automática enviada ao cliente no WhatsApp
                  </p>
                </div>
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <p
                data-testid="visual-whatsapp-reply"
                className="text-xs sm:text-sm text-emerald-50 leading-relaxed"
              >
                “{outcome.whatsappReplyPreview}”
              </p>
            </div>

            {/* Pipeline Execution Log + CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
              <div className="space-y-0.5 text-slate-300">
                {outcome.pipelineSteps.map((st) => (
                  <p key={st.step} className="leading-snug">
                    <span
                      className={`font-mono font-semibold ${
                        st.status === 'done'
                          ? 'text-emerald-400'
                          : st.status === 'blocked'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {st.step}:
                    </span>{' '}
                    {st.detail}
                  </p>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isAddonSelected) {
                    onToggleVisualAddon('visual-photo-search');
                  }
                  onProceedToSignup();
                }}
                className="shrink-0 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Ativar na minha loja
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
