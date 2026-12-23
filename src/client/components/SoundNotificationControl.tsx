import { useEffect, useRef, useState } from 'react';
import { Bell, Kanban, MessageCircle, Volume2, VolumeX, X } from 'lucide-react';
import {
  clampChimeVolume,
  type NotificationChimePrefs,
} from '../../shared/notificationChimes';
import {
  playMessageArrivalChime,
  playStageChangeChime,
  unlockNotificationAudio,
} from '../utils/soundChimes';

interface SoundNotificationControlProps {
  prefs: NotificationChimePrefs;
  onChangePrefs: (next: NotificationChimePrefs) => void;
}

export function SoundNotificationControl({
  prefs,
  onChangePrefs,
}: SoundNotificationControlProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const update = (patch: Partial<NotificationChimePrefs>) => {
    unlockNotificationAudio();
    onChangePrefs({ ...prefs, ...patch });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="sound-notification-toggle"
        aria-label="Configurar sons de notificação"
        aria-expanded={open}
        title={prefs.enabled ? 'Sons de notificação ativos' : 'Sons de notificação silenciados'}
        onClick={() => {
          unlockNotificationAudio();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
          prefs.enabled
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
        }`}
      >
        {prefs.enabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Preferências de som"
          className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3.5 z-50 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
              <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Sons e notificações</span>
            </div>
            <button
              type="button"
              aria-label="Fechar preferências de som"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 cursor-pointer">
            <span className="font-medium text-slate-800 dark:text-slate-100">
              Alertas sonoros ativos
            </span>
            <input
              type="checkbox"
              checked={prefs.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-300">Volume sutil</span>
              <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                {Math.round(prefs.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Volume dos alertas sonoros"
              min={0.05}
              max={0.6}
              step={0.05}
              value={prefs.volume}
              onChange={(e) => update({ volume: clampChimeVolume(Number(e.target.value)) })}
              className="w-full accent-emerald-700 cursor-pointer"
            />
          </div>

          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.onNewMessage}
                  disabled={!prefs.enabled}
                  onChange={(e) => update({ onNewMessage: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                />
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Nova mensagem</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  unlockNotificationAudio();
                  playMessageArrivalChime(prefs, { forcePreview: true });
                }}
                className="px-2 py-0.5 text-[10.5px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
              >
                Testar
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.onStageChange}
                  disabled={!prefs.enabled}
                  onChange={(e) => update({ onStageChange: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                />
                <Kanban className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Etapa no Kanban</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  unlockNotificationAudio();
                  playStageChangeChime(prefs, { isWon: false, forcePreview: true });
                }}
                className="px-2 py-0.5 text-[10.5px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/50 cursor-pointer"
              >
                Testar
              </button>
            </div>
          </div>

          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
            Salvo neste navegador. Não toca no carregamento inicial nem ao trocar de empresa.
          </p>
        </div>
      )}
    </div>
  );
}
