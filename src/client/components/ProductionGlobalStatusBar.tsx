import { useEffect, useState } from 'react';
import { AlertTriangle, Info, ShieldAlert, Wrench } from 'lucide-react';
import { fetchPublicProductionStatusApi } from '../api';
import type { PublicProductionStatus } from '../../shared/productionControl';

interface ProductionGlobalStatusBarProps {
  isSuperAdmin?: boolean;
}

export function ProductionGlobalStatusBar({ isSuperAdmin = false }: ProductionGlobalStatusBarProps) {
  const [status, setStatus] = useState<PublicProductionStatus | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicProductionStatusApi()
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        // Ignore transient boot network errors
      });

    const onChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<PublicProductionStatus>).detail;
      if (detail && typeof detail === 'object') {
        setStatus(detail);
      }
    };
    window.addEventListener('zapsaas:production-status-changed', onChanged);
    return () => {
      active = false;
      window.removeEventListener('zapsaas:production-status-changed', onChanged);
    };
  }, []);

  if (!status) return null;

  const showMaintenance = status.maintenanceMode;
  const showAnnouncement = status.announcementEnabled && Boolean(status.announcementText.trim());
  if (!showMaintenance && !showAnnouncement) return null;

  return (
    <div className="space-y-0">
      {showMaintenance && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs bg-red-600 text-white border-b border-red-700 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Wrench className="w-4 h-4 shrink-0" />
            <span className="font-bold">{status.maintenanceTitle}:</span>
            <span className="truncate">{status.maintenanceMessage}</span>
            {status.maintenanceEta && (
              <span className="px-2 py-0.5 rounded bg-red-700/80 font-mono text-[11px] shrink-0">
                Previsão: {status.maintenanceEta}
              </span>
            )}
          </div>
          {isSuperAdmin && (
            <span className="text-[11px] font-semibold bg-white/15 px-2 py-0.5 rounded shrink-0">
              Acesso Super Admin mantido
            </span>
          )}
        </div>
      )}

      {showAnnouncement && (
        <div
          role="status"
          className={`px-4 py-2 text-xs border-b flex items-center gap-2 ${
            status.announcementSeverity === 'critical'
              ? 'bg-red-50 text-red-900 border-red-200'
              : status.announcementSeverity === 'warning'
                ? 'bg-amber-50 text-amber-950 border-amber-200'
                : 'bg-sky-50 text-sky-950 border-sky-200'
          }`}
        >
          {status.announcementSeverity === 'critical' ? (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          ) : status.announcementSeverity === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
          )}
          <span className="font-medium">{status.announcementText}</span>
        </div>
      )}
    </div>
  );
}
