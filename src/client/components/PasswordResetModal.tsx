import { useCallback, useEffect, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  fetchPasswordResetHistoryApi,
  generateTenantPasswordResetLinkApi,
  recordPasswordResetChannelApi,
} from '../api';
import {
  buildResetMessageText,
  buildSafeMailtoResetHref,
  buildSafeWhatsappResetHref,
  type PasswordResetAuditEntry,
  type PasswordResetChannel,
} from '../../shared/passwordReset';

export interface PasswordResetTargetUser {
  id: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
}

interface PasswordResetModalProps {
  target: PasswordResetTargetUser;
  onClose: () => void;
}

const STATUS_STYLE: Record<PasswordResetAuditEntry['status'], { label: string; cls: string }> = {
  pendente: {
    label: 'Aguardando uso',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  usado: {
    label: 'Senha alterada',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  expirado: {
    label: 'Expirado',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400',
  },
  revogado: {
    label: 'Substituído',
    cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-500',
  },
};

const CHANNEL_LABEL: Record<PasswordResetChannel, string> = {
  firebase_email: 'E-mail Firebase',
  link_copiado: 'Link copiado',
  whatsapp: 'WhatsApp',
  mailto: 'Cliente de e-mail',
};

function formatDateTimeBR(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function mapFirebaseResetError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  if (code === 'auth/operation-not-allowed') {
    return 'O login por E-mail/Senha ainda não está ativado no Firebase Console. Ative-o lá para disparo automático, ou use o link seguro abaixo via WhatsApp/E-mail.';
  }
  if (code === 'auth/user-not-found') {
    return 'Este e-mail ainda não possui senha cadastrada no Firebase Auth (provavelmente usa login Google). Use o link seguro abaixo para enviar diretamente.';
  }
  if (code === 'auth/invalid-email') {
    return 'O endereço de e-mail cadastrado para este usuário não é válido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas no Firebase. Aguarde alguns minutos ou envie o link seguro abaixo.';
  }
  return 'Não foi possível disparar o e-mail automático agora. Você pode enviar o link seguro abaixo por WhatsApp ou E-mail.';
}

export function PasswordResetModal({ target, onClose }: PasswordResetModalProps) {
  const [ttlMinutes, setTtlMinutes] = useState<30 | 60 | 1440>(60);
  const [generating, setGenerating] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [resetUrl, setResetUrl] = useState<string>('');
  const [activeEntry, setActiveEntry] = useState<PasswordResetAuditEntry | null>(null);
  const [history, setHistory] = useState<PasswordResetAuditEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetchPasswordResetHistoryApi(target.id);
      setHistory(res.items);
    } catch {
      // non-blocking
    }
  }, [target.id]);

  const generateLink = useCallback(
    async (minutes: 30 | 60 | 1440) => {
      setGenerating(true);
      setCopied(false);
      setFeedback(null);
      try {
        const res = await generateTenantPasswordResetLinkApi(target.id, minutes);
        setResetUrl(res.resetUrl);
        setActiveEntry(res.entry);
        await loadHistory();
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Falha ao gerar o link de redefinição.',
        });
      } finally {
        setGenerating(false);
      }
    },
    [loadHistory, target.id],
  );

  // Immediately generate a fresh single-use link when the popup opens
  useEffect(() => {
    void generateLink(60);
  }, [generateLink]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const markChannel = async (channel: PasswordResetChannel) => {
    if (!activeEntry) return;
    try {
      const res = await recordPasswordResetChannelApi(activeEntry.id, channel);
      setActiveEntry(res.entry);
      setHistory((prev) => prev.map((item) => (item.id === res.entry.id ? res.entry : item)));
    } catch {
      // best effort audit
    }
  };

  const handleCopyLink = async () => {
    if (!resetUrl) return;
    try {
      await navigator.clipboard.writeText(resetUrl);
      setCopied(true);
      setFeedback({ kind: 'ok', text: 'Link copiado! Envie para o usuário pelo canal de sua preferência.' });
      void markChannel('link_copiado');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setFeedback({ kind: 'info', text: 'Selecione e copie o link manualmente no campo acima.' });
    }
  };

  const handleFirebaseEmailReset = async () => {
    setSendingEmail(true);
    setFeedback(null);
    try {
      await sendPasswordResetEmail(auth, target.ownerEmail);
      setFeedback({
        kind: 'ok',
        text: `E-mail oficial de redefinição enviado para ${target.ownerEmail} via Firebase Auth.`,
      });
      void markChannel('firebase_email');
    } catch (err) {
      setFeedback({
        kind: 'info',
        text: mapFirebaseResetError(err),
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const shareMessage = resetUrl
    ? buildResetMessageText({
        ownerName: target.ownerName,
        companyName: target.companyName,
        resetUrl,
        expiresInMinutes: ttlMinutes,
      })
    : '';
  const whatsappHref = resetUrl ? buildSafeWhatsappResetHref(target.ownerPhone, shareMessage) : null;
  const mailtoHref = resetUrl
    ? buildSafeMailtoResetHref(target.ownerEmail, target.companyName, shareMessage)
    : '#';

  return (
    <div
      data-testid="password-reset-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-reset-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="password-reset-modal"
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="password-reset-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-50 truncate"
              >
                Redefinir senha do usuário
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                {target.ownerName} · {target.companyName}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                {target.ownerEmail}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="password-reset-modal-close"
            onClick={onClose}
            aria-label="Fechar popup"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Expiration selector */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Validade do link único
            </span>
            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
              {(
                [
                  { v: 30, label: '30 min' },
                  { v: 60, label: '1 hora' },
                  { v: 1440, label: '24 horas' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  disabled={generating}
                  onClick={() => {
                    setTtlMinutes(opt.v);
                    void generateLink(opt.v);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                    ttlMinutes === opt.v
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Generated single-use link box */}
          <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Link seguro gerado (uso único)
              </span>
              <button
                type="button"
                disabled={generating}
                onClick={() => void generateLink(ttlMinutes)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${generating ? 'animate-spin' : ''}`} />
                Novo link
              </button>
            </div>

            {generating ? (
              <div className="h-10 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse flex items-center justify-center text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                Gerando link criptografado...
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  data-testid="password-reset-url-input"
                  value={resetUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Link seguro de redefinição de senha"
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  data-testid="password-reset-copy-btn"
                  onClick={() => void handleCopyLink()}
                  className="h-10 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ao gerar um novo link, qualquer link anterior não utilizado deste usuário é revogado automaticamente.
            </p>
          </div>

          {/* Instant Send Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="password-reset-send-email-btn"
              disabled={sendingEmail || !target.ownerEmail}
              onClick={() => void handleFirebaseEmailReset()}
              className="h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              {sendingEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              E-mail Firebase
            </button>

            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="password-reset-whatsapp-link"
                onClick={() => void markChannel('whatsapp')}
                className="h-10 px-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            ) : (
              <span className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 text-xs font-medium inline-flex items-center justify-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5" />
                Sem telefone
              </span>
            )}

            <a
              href={mailtoHref}
              onClick={() => void markChannel('mailto')}
              data-testid="password-reset-mailto-link"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              Abrir E-mail
            </a>
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              role="status"
              data-testid="password-reset-feedback"
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                  : feedback.kind === 'err'
                    ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/50 dark:border-red-800 dark:text-red-200'
                    : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
              }`}
            >
              {feedback.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Audit history for this user */}
          {history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Histórico recente deste usuário ({history.length})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {history.slice(0, 6).map((item) => {
                  const st = STATUS_STYLE[item.status];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-slate-700 dark:text-slate-300 truncate">
                          {formatDateTimeBR(item.createdAt)} · expira {formatDateTimeBR(item.expiresAt)}
                        </p>
                        {item.channelsUsed.length > 0 && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {item.channelsUsed.map((c) => CHANNEL_LABEL[c]).join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
