import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Cpu,
  Fingerprint,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchAdminTrialOverviewApi,
  revokeAdminTrialLicenseApi,
  updateAdminTrialConfigApi,
  type AdminTrialOverviewResponse,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';

export function AdminTrialLicensePanel() {
  const [data, setData] = useState<AdminTrialOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [trialDays, setTrialDays] = useState(7);
  const [enforceHardwareLock, setEnforceHardwareLock] = useState(true);
  const [requireDigitalSignature, setRequireDigitalSignature] = useState(true);
  const [installerPublicUrl, setInstallerPublicUrl] = useState('');

  const syncFromResponse = (res: AdminTrialOverviewResponse) => {
    setData(res);
    setEnabled(res.config.enabled);
    setTrialDays(res.config.trialDays);
    setEnforceHardwareLock(res.config.enforceHardwareLock);
    setRequireDigitalSignature(res.config.requireDigitalSignature);
    setInstallerPublicUrl(res.config.installerPublicUrl || '');
  };

  const load = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetchAdminTrialOverviewApi();
      syncFromResponse(res);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar licenças de teste.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await updateAdminTrialConfigApi({
        enabled,
        trialDays,
        enforceHardwareLock,
        requireDigitalSignature,
        installerPublicUrl: installerPublicUrl.trim(),
      });
      syncFromResponse(res);
      setFeedback({
        kind: 'ok',
        text: 'Política de licença de teste única e trava de hardware atualizadas.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar política de teste.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setRevokingId(id);
    setFeedback(null);
    try {
      const res = await revokeAdminTrialLicenseApi(id, 'Revogada no painel Super Admin');
      syncFromResponse(res);
      setFeedback({ kind: 'ok', text: 'Licença de teste revogada com sucesso.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao revogar licença.',
      });
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    const ok = await safeCopyToClipboard(value);
    if (!ok) return;
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  return (
    <section
      data-testid="admin-trial-license-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Instalador Universal — Licença de Teste Única por Hardware
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Qualquer cliente pode baixar o mesmo instalador: o sistema gera a marcação SHA-256 do equipamento e assina a licença única em Ed25519.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            data-testid="trial-config-save-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar política'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Key Metrics */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Instalações', value: data.stats.total, cls: 'text-slate-900 dark:text-white' },
            { label: 'Testes ativos', value: data.stats.active, cls: 'text-emerald-700 dark:text-emerald-400' },
            { label: 'Expirados', value: data.stats.expired, cls: 'text-amber-700 dark:text-amber-400' },
            { label: 'Revogados', value: data.stats.revoked, cls: 'text-red-700 dark:text-red-400' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </p>
              <p className={`text-lg font-bold tabular-nums mt-0.5 ${item.cls}`}>{item.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Policy Settings */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          Dias de teste único
          <input
            type="number"
            min={1}
            max={90}
            value={trialDays}
            onChange={(e) => setTrialDays(Number(e.target.value))}
            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
          Link direto do instalador (ex: GitHub Releases latest)
          <input
            type="url"
            value={installerPublicUrl}
            onChange={(e) => setInstallerPublicUrl(e.target.value)}
            placeholder="https://github.com/SEU-USUARIO/SEU-REPO/releases/latest/download/ZapSaaSPro-Setup-Windows.exe"
            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 accent-emerald-600 rounded"
          />
          Ativação automática ativa
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={enforceHardwareLock}
            onChange={(e) => setEnforceHardwareLock(e.target.checked)}
            className="h-4 w-4 accent-emerald-600 rounded"
          />
          Bloquear reutilização por hardware (SHA-256)
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={requireDigitalSignature}
            onChange={(e) => setRequireDigitalSignature(e.target.checked)}
            className="h-4 w-4 accent-emerald-600 rounded"
          />
          Exigir assinatura digital Ed25519
        </label>
      </div>

      {/* Digital Signature Status & Public Key */}
      {data && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Assinatura Digital Ed25519 · <span className="font-mono">{data.keyId}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopy('pub-key', data.publicKeyPem)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {copiedKey === 'pub-key' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'pub-key' ? 'Chave copiada' : 'Copiar chave pública'}
            </button>
          </div>
          {!data.persistentKeyConfigured && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Usando chave Ed25519 temporária nesta sessão. Defina <span className="font-mono">TRIAL_SIGNING_PRIVATE_KEY_PEM</span> e <span className="font-mono">TRIAL_HMAC_PEPPER</span> nas variáveis de ambiente para manter as assinaturas entre reinicializações.
            </p>
          )}
        </div>
      )}

      {/* Activated Machines List */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-emerald-600" />
          Equipamentos registrados ({data?.records.length ?? 0})
        </h4>
        {!data || data.records.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-3 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            Nenhuma instalação de teste ativada ainda. Assim que um cliente rodar o instalador, o equipamento aparecerá aqui com sua marcação de hardware.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700/80 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2 font-semibold">Licença</th>
                  <th className="px-3 py-2 font-semibold">Hardware (SHA-256)</th>
                  <th className="px-3 py-2 font-semibold">Sistema</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {data.records.map((rec) => (
                  <tr key={rec.id} className="bg-white dark:bg-slate-900">
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="w-3 h-3 text-emerald-600" />
                        {rec.licenseKey}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {rec.hardwareIdPreview}
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {rec.machineLabel} ({rec.platform})
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${
                          rec.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : rec.status === 'expired'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {rec.status === 'active'
                          ? `Ativa (${rec.daysRemaining}d)`
                          : rec.status === 'expired'
                            ? 'Expirada'
                            : 'Revogada'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {rec.status !== 'revoked' ? (
                        <button
                          type="button"
                          disabled={revokingId === rec.id}
                          onClick={() => void handleRevoke(rec.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer dark:text-red-300 dark:bg-red-950/50 dark:hover:bg-red-900/60"
                        >
                          <Ban className="w-3 h-3" />
                          {revokingId === rec.id ? 'Revogando...' : 'Revogar'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Bloqueada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
