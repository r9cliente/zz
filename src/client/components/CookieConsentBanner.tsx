import { Cookie } from 'lucide-react';
import type { CookieConsentStatus } from '../../shared/siteAnalytics';

interface CookieConsentBannerProps {
  consent: CookieConsentStatus;
  onDecide: (status: CookieConsentStatus) => void;
}

export function CookieConsentBanner({ consent, onDecide }: CookieConsentBannerProps) {
  if (consent !== 'pendente') return null;

  return (
    <aside
      role="region"
      aria-label="Aviso de cookies e privacidade"
      className="fixed bottom-4 left-4 z-40 max-w-[330px] sm:max-w-[370px] bg-white/95 backdrop-blur border border-slate-200 rounded-2xl shadow-lg p-4 space-y-3 text-xs text-slate-600"
    >
      <div className="flex items-start gap-2.5">
        <Cookie className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Usamos cookies próprios para melhorar sua experiência e medir o desempenho das páginas
          (LGPD). Nenhum dado sensível é coletado.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-track-id="cookie-accept-all"
          onClick={() => onDecide('aceito')}
          className="flex-1 px-3 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
        >
          Aceitar cookies
        </button>
        <button
          type="button"
          data-track-id="cookie-essential-only"
          onClick={() => onDecide('essenciais')}
          className="px-3 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          Apenas essenciais
        </button>
      </div>
    </aside>
  );
}
