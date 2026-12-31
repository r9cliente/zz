import { Boom } from '@hapi/boom';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from '@whiskeysockets/baileys';
import fs from 'node:fs/promises';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import {
  extractPhoneFromJid,
  normalizeWhatsAppDigits,
  phoneToWhatsAppJid,
  type WhatsAppSession,
} from '../shared/consortium.js';
import {
  generateTenantAwareReply,
  hasAnyAiConfiguredForTenant,
  synthesizeWithTenantOrEnv,
  transcribeWithTenantOrEnv,
} from './aiRouter.js';
import { convertAudioToOggOpus, saveMediaBuffer } from './media.js';
import { evaluateTenantQuotaGate } from '../shared/billing.js';
import {
  applyBotCommanderMessage,
  findOrCreateLeadFromWhatsApp,
  getActiveTenant,
  getTenantAiKeys,
  getTenantCatalogConfig,
  getTenantCatalogItems,
  getTenantKnowledgeBase,
  getTenantPlatformConfig,
  getTenantWhatsAppBotMode,
  getTimeStampShort,
  getWhatsAppBusinessStatus,
  notifyStoreChanged,
  recordCatalogMentionsFromText,
  store,
  upsertSyncedWhatsAppCatalogItems,
} from './store.js';
import {
  buildCommanderInstructionsPromptBlock,
  matchAuthorizedCommander,
} from '../shared/whatsappBotMode.js';
import { buildExternalStockPromptBlock } from '../shared/externalStockApi.js';
import {
  applyCustomFieldUpdates,
  buildCustomLeadFieldsPromptBlock,
  extractCustomFieldUpdatesFromAiReply,
  extractCustomFieldValuesHeuristic,
  getCustomFieldsForLead,
  getOverwriteAllowedKeys,
} from '../shared/customLeadFields.js';
import {
  evaluateNumberFilter,
  extractLinksFromText,
  normalizeExtendedWhatsAppMessage,
  sanitizeWhatsAppMarkdownLinks,
  shouldRespondInGroup,
} from '../shared/agentPlatform.js';
import {
  buildMascotVoicePromptBlock,
  resolveAgentVoiceProfile,
} from '../shared/agentMascots.js';
import type { BaileysCatalogProductLike } from '../shared/catalog.js';
import { emitTenantWebhookEvent } from './webhookDispatcher.js';

const TOKENS_DIR = path.resolve(process.cwd(), 'tokens');
const silentLogger = pino({ level: 'silent' });

interface ManagedSocket {
  sock: WASocket;
  manualClose: boolean;
  retries: number;
}

class WhatsAppManager {
  private readonly sockets = new Map<string, ManagedSocket>();

  hasConnectedSession(): boolean {
    return store.sessions.some((s) => s.status === 'conectado' && this.sockets.has(s.id));
  }

  getActiveSocket(): { session: WhatsAppSession; sock: WASocket } | null {
    for (const session of store.sessions) {
      const managed = this.sockets.get(session.id);
      if (session.status === 'conectado' && managed) {
        return { session, sock: managed.sock };
      }
    }
    return null;
  }

  async connectSession(
    sessionId: string,
    options?: { pairingPhone?: string },
  ): Promise<WhatsAppSession> {
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) {
      throw new Error('Sessão WhatsApp não encontrada.');
    }

    await this.disconnectSession(sessionId, false);

    const authDir = path.join(TOKENS_DIR, sessionId.replace(/[^a-zA-Z0-9_-]/g, ''));
    await fs.mkdir(authDir, { recursive: true });

    session.status = 'conectando';
    session.lastError = undefined;
    session.pairingCode = undefined;
    session.qrDataUrl = undefined;
    session.lastSync = 'Iniciando conexão Baileys...';
    notifyStoreChanged();

    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      auth: state,
      version,
      logger: silentLogger,
      browser: Browsers.ubuntu('ZapSaaSPro'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    const managed: ManagedSocket = {
      sock,
      manualClose: false,
      retries: 0,
    };
    this.sockets.set(sessionId, managed);

    sock.ev.on('creds.update', () => {
      void saveCreds();
    });

    if (options?.pairingPhone && !state.creds.registered) {
      const digits = normalizeWhatsAppDigits(options.pairingPhone);
      if (digits.length >= 10) {
        setTimeout(() => {
          void sock
            .requestPairingCode(digits)
            .then((code) => {
              const formatted = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
              session.pairingCode = formatted;
              session.phone = extractPhoneFromJid(`${digits}@s.whatsapp.net`);
              session.status = 'aguardando_qr';
              session.lastSync = `Código de pareamento pronto (${getTimeStampShort()})`;
              notifyStoreChanged();
            })
            .catch((err) => {
              session.lastError =
                err instanceof Error
                  ? `Erro ao solicitar código de pareamento: ${err.message}`
                  : 'Não foi possível gerar o código de pareamento.';
              notifyStoreChanged();
            });
        }, 1500);
      }
    }

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        session.qrPayload = qr;
        session.status = 'aguardando_qr';
        session.lastError = undefined;
        session.lastSync = `QR Code atualizado às ${getTimeStampShort()}`;
        void QRCode.toDataURL(qr, { width: 280, margin: 2 })
          .then((dataUrl) => {
            session.qrDataUrl = dataUrl;
            notifyStoreChanged();
          })
          .catch(() => {
            notifyStoreChanged();
          });
      }

      if (connection === 'open') {
        managed.retries = 0;
        session.status = 'conectado';
        session.qrDataUrl = undefined;
        session.qrPayload = '';
        session.pairingCode = undefined;
        session.lastError = undefined;
        const userJid = sock.user?.id ?? '';
        if (userJid) {
          const formatted = extractPhoneFromJid(userJid);
          session.connectedPhone = formatted;
          session.phone = formatted;
        }
        session.lastSync = `Conectado em Hoje, ${getTimeStampShort()}`;
        emitTenantWebhookEvent(store.activeTenantId, 'whatsapp.session_updated', {
          sessionId: session.id,
          sessionName: session.name,
          status: session.status,
          phone: session.connectedPhone ?? session.phone,
        });
        notifyStoreChanged();
        void this.detectBusinessAccountAndSyncCatalog(session, sock).catch(() => undefined);
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as Boom | undefined)?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;

        if (managed.manualClose) {
          session.status = 'desconectado';
          session.qrDataUrl = undefined;
          session.pairingCode = undefined;
          session.lastSync = `Desconectado às ${getTimeStampShort()}`;
          notifyStoreChanged();
          return;
        }

        if (isLoggedOut) {
          this.sockets.delete(sessionId);
          session.status = 'desconectado';
          session.connectedPhone = undefined;
          session.qrDataUrl = undefined;
          session.pairingCode = undefined;
          session.lastError = 'Sessão desconectada no aparelho. Clique em Conectar para ler um novo QR Code.';
          session.lastSync = 'Sessão encerrada';
          void fs.rm(authDir, { recursive: true, force: true }).catch(() => undefined);
          notifyStoreChanged();
          return;
        }

        if (managed.retries < 3) {
          managed.retries += 1;
          session.status = 'conectando';
          session.lastSync = `Reconectando (tentativa ${managed.retries}/3)...`;
          notifyStoreChanged();
          setTimeout(() => {
            if (!managed.manualClose) {
              void this.connectSession(sessionId).catch(() => undefined);
            }
          }, 2500);
        } else {
          this.sockets.delete(sessionId);
          session.status = 'desconectado';
          session.qrDataUrl = undefined;
          const reasonMsg =
            lastDisconnect?.error instanceof Error
              ? lastDisconnect.error.message
              : `Código ${statusCode ?? 'desconhecido'}`;
          session.lastError = `Conexão WhatsApp interrompida: ${reasonMsg}`;
          session.lastSync = 'Desconectado';
          notifyStoreChanged();
        }
      }
    });

    sock.ev.on('messages.upsert', (event) => {
      if (event.type !== 'notify') return;
      for (const msg of event.messages) {
        void this.handleIncomingMessage(session, sock, msg).catch((err) => {
          console.error('[Baileys] Erro ao processar mensagem recebida:', err);
        });
      }
    });

    return session;
  }

  async disconnectSession(sessionId: string, clearCredentials = false): Promise<WhatsAppSession | undefined> {
    const session = store.sessions.find((s) => s.id === sessionId);
    const managed = this.sockets.get(sessionId);
    if (managed) {
      managed.manualClose = true;
      try {
        if (clearCredentials) {
          await managed.sock.logout().catch(() => undefined);
        }
        managed.sock.end(undefined);
      } catch {
        // ignore close errors
      }
      this.sockets.delete(sessionId);
    }

    if (clearCredentials) {
      const authDir = path.join(TOKENS_DIR, sessionId.replace(/[^a-zA-Z0-9_-]/g, ''));
      await fs.rm(authDir, { recursive: true, force: true }).catch(() => undefined);
    }

    if (session) {
      session.status = 'desconectado';
      session.qrDataUrl = undefined;
      session.qrPayload = '';
      session.pairingCode = undefined;
      if (clearCredentials) {
        session.connectedPhone = undefined;
      }
      session.lastSync = clearCredentials
        ? 'Sessão removida — pronto para novo QR'
        : `Desconectado às ${getTimeStampShort()}`;
      notifyStoreChanged();
    }
    return session;
  }

  private normalizeSelfJid(rawUserId?: string): string {
    if (!rawUserId) return '';
    const base = rawUserId.split(':')[0]?.split('@')[0]?.replace(/\D/g, '') ?? '';
    return base ? `${base}@s.whatsapp.net` : rawUserId;
  }

  private async detectBusinessAccountAndSyncCatalog(
    session: WhatsAppSession,
    sock: WASocket,
  ): Promise<{ isBusiness: boolean; syncedCount: number; message: string }> {
    const selfJid = this.normalizeSelfJid(sock.user?.id);
    if (!selfJid) {
      return { isBusiness: false, syncedCount: 0, message: 'JID da sessão indisponível.' };
    }

    try {
      const profile = await sock.getBusinessProfile(selfJid);
      if (profile && (profile.wid || profile.category || profile.description)) {
        session.accountType = 'business';
        session.businessProfile = {
          businessName: sock.user?.name || store.settings.companyName,
          category: profile.category || session.businessProfile?.category,
          description: profile.description || session.businessProfile?.description,
          website: Array.isArray(profile.website) ? profile.website[0] : undefined,
          email: profile.email || undefined,
          catalogSyncedAt: session.businessProfile?.catalogSyncedAt,
          catalogItemsCount: session.businessProfile?.catalogItemsCount,
        };
        notifyStoreChanged();

        const catalogConfig = getTenantCatalogConfig(store.activeTenantId);
        if (catalogConfig.autoSyncOnConnect) {
          const syncRes = await this.pullCatalogFromSocket(session, sock, selfJid);
          return {
            isBusiness: true,
            syncedCount: syncRes.syncedCount,
            message: syncRes.message,
          };
        }
        return {
          isBusiness: true,
          syncedCount: 0,
          message: 'Conta WhatsApp Business detectada com sucesso.',
        };
      }

      session.accountType = 'personal';
      notifyStoreChanged();
      return {
        isBusiness: false,
        syncedCount: 0,
        message: 'Conta conectada identificada como WhatsApp Pessoal (sem perfil Business).',
      };
    } catch {
      // Keep previously configured accountType if profile query is transiently unavailable
      return {
        isBusiness: session.accountType === 'business',
        syncedCount: 0,
        message: 'Não foi possível consultar o perfil Business agora.',
      };
    }
  }

  private async pullCatalogFromSocket(
    session: WhatsAppSession,
    sock: WASocket,
    selfJid: string,
  ): Promise<{ syncedCount: number; message: string }> {
    const allProducts: BaileysCatalogProductLike[] = [];
    let cursor: string | undefined;
    let pages = 0;

    while (pages < 3 && allProducts.length < 100) {
      const res = await sock.getCatalog({ jid: selfJid, limit: 40, cursor });
      if (Array.isArray(res?.products)) {
        for (const p of res.products) {
          allProducts.push({
            id: p.id,
            name: p.name,
            retailerId: p.retailerId,
            url: p.url,
            description: p.description,
            price: p.price,
            currency: p.currency,
            isHidden: p.isHidden,
            availability: p.availability,
            imageUrls: p.imageUrls,
          });
        }
      }
      cursor = res?.nextPageCursor;
      pages += 1;
      if (!cursor) break;
    }

    const nowIso = new Date().toISOString();
    session.businessProfile = {
      ...(session.businessProfile ?? {}),
      businessName: session.businessProfile?.businessName || sock.user?.name || store.settings.companyName,
      catalogSyncedAt: nowIso,
      catalogItemsCount: allProducts.length,
    };

    if (allProducts.length > 0) {
      const result = upsertSyncedWhatsAppCatalogItems(store.activeTenantId, allProducts);
      session.lastSync = `Catálogo Business sincronizado (${result.syncedCount} itens · ${getTimeStampShort()})`;
      notifyStoreChanged();
      return {
        syncedCount: result.syncedCount,
        message: `${result.syncedCount} itens importados do Catálogo oficial do WhatsApp Business.`,
      };
    }

    notifyStoreChanged();
    return {
      syncedCount: 0,
      message: 'Conta WhatsApp Business conectada, porém nenhum item ativo foi retornado do catálogo.',
    };
  }

  async syncBusinessCatalog(sessionId?: string): Promise<{
    liveSynced: boolean;
    isBusinessAccount: boolean;
    syncedCount: number;
    message: string;
  }> {
    const targetSession = sessionId
      ? store.sessions.find((s) => s.id === sessionId)
      : store.sessions.find((s) => s.status === 'conectado' && this.sockets.has(s.id)) ??
        store.sessions[0];

    if (!targetSession) {
      return {
        liveSynced: false,
        isBusinessAccount: false,
        syncedCount: 0,
        message: 'Nenhuma sessão WhatsApp configurada.',
      };
    }

    const managed = this.sockets.get(targetSession.id);
    if (!managed || targetSession.status !== 'conectado') {
      const isBiz = targetSession.accountType === 'business';
      return {
        liveSynced: false,
        isBusinessAccount: isBiz,
        syncedCount: getTenantCatalogItems(store.activeTenantId).length,
        message: isBiz
          ? 'Sessão WhatsApp Business ainda offline. Conecte via QR Code para importar automaticamente os itens reais do seu aparelho; enquanto isso, os itens locais do catálogo continuam ativos no ranking.'
          : 'Conecte uma conta WhatsApp Business em "WhatsApp e IA" para sincronizar o catálogo oficial.',
      };
    }

    const selfJid = this.normalizeSelfJid(managed.sock.user?.id);
    const detected = await this.detectBusinessAccountAndSyncCatalog(targetSession, managed.sock);
    if (!detected.isBusiness) {
      return {
        liveSynced: true,
        isBusinessAccount: false,
        syncedCount: 0,
        message: detected.message,
      };
    }

    const pullRes = await this.pullCatalogFromSocket(targetSession, managed.sock, selfJid);
    return {
      liveSynced: true,
      isBusinessAccount: true,
      syncedCount: pullRes.syncedCount,
      message: pullRes.message,
    };
  }

  private async handleIncomingMessage(
    session: WhatsAppSession,
    sock: WASocket,
    msg: WAMessage,
  ): Promise<void> {
    const jid = msg.key.remoteJid;
    if (!jid || msg.key.fromMe || jid === 'status@broadcast') return;

    const platformCfg = getTenantPlatformConfig(store.activeTenantId);
    const content = msg.message;
    if (!content) return;

    const rawTextPreview =
      content.conversation ||
      content.extendedTextMessage?.text ||
      content.imageMessage?.caption ||
      '';
    const isGroup = jid.endsWith('@g.us');
    let isGroupMention = false;
    if (isGroup) {
      const mentionedJids = content.extendedTextMessage?.contextInfo?.mentionedJid ?? [];
      isGroupMention = shouldRespondInGroup(
        rawTextPreview,
        mentionedJids,
        sock.user?.id,
        platformCfg.groups,
      );
      if (store.settings.ignoreGroups && !isGroupMention) return;
    }

    const senderFilterCheck = evaluateNumberFilter(
      msg.key.participant || jid,
      platformCfg.numberFilters,
      {
        isGroupMention,
        bypassOnlyRespondForMentions: platformCfg.groups.bypassOnlyRespondForMentions,
      },
    );
    if (!senderFilterCheck.allowed) return;

    const botModeConfig = getTenantWhatsAppBotMode(store.activeTenantId);
    const authorizedCommander = !isGroup
      ? matchAuthorizedCommander(msg.key.participant || jid, botModeConfig)
      : null;

    if (authorizedCommander) {
      let commandText = rawTextPreview.trim();
      const commanderAudioMsg = content.audioMessage;
      if (!commandText && commanderAudioMsg) {
        try {
          const audioMime = commanderAudioMsg.mimetype || 'audio/ogg; codecs=opus';
          const audioBuffer = (await downloadMediaMessage(
            msg,
            'buffer',
            {},
            {
              logger: silentLogger,
              reuploadRequest: sock.updateMediaMessage,
            },
          )) as Buffer;
          const tenantKeys = getTenantAiKeys(store.activeTenantId);
          if (hasAnyAiConfiguredForTenant(tenantKeys)) {
            commandText = (await transcribeWithTenantOrEnv(tenantKeys, audioBuffer, audioMime)).trim();
          }
        } catch {
          commandText = '';
        }
      }

      if (commandText) {
        const result = applyBotCommanderMessage(
          store.activeTenantId,
          msg.key.participant || jid,
          commandText,
        );
        if (result.handled && result.replyText) {
          session.messagesToday += 1;
          session.lastSync = `Comando de ${authorizedCommander.label} às ${getTimeStampShort()}`;
          await sock.sendMessage(jid, { text: result.replyText }).catch(() => undefined);
          notifyStoreChanged();
          return;
        }
      }
      return;
    }

    const lead = findOrCreateLeadFromWhatsApp(jid, msg.pushName ?? undefined);
    const time = getTimeStampShort();
    session.messagesToday += 1;
    session.lastSync = `Última mensagem às ${time}`;

    const imageMsg = content.imageMessage;
    const audioMsg = content.audioMessage;
    let textContent = rawTextPreview;
    const extendedMsg =
      !imageMsg && !audioMsg && !textContent.trim()
        ? normalizeExtendedWhatsAppMessage(content as unknown as Record<string, unknown>)
        : null;

    let imageBuffer: Buffer | undefined;
    let imageMimeType: string | undefined;
    let audioTranscript: string | undefined;

    if (imageMsg) {
      imageMimeType = imageMsg.mimetype || 'image/jpeg';
      imageBuffer = (await downloadMediaMessage(
        msg,
        'buffer',
        {},
        {
          logger: silentLogger,
          reuploadRequest: sock.updateMediaMessage,
        },
      )) as Buffer;
      const saved = await saveMediaBuffer(imageBuffer, imageMimeType, 'wa-img');
      lead.messages.push({
        id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        sender: 'cliente',
        text: textContent || 'Imagem recebida via WhatsApp',
        timestamp: time,
        mediaType: 'image',
        mediaUrl: saved.url,
        mediaMimeType: imageMimeType,
      });
    } else if (audioMsg) {
      const audioMime = audioMsg.mimetype || 'audio/ogg; codecs=opus';
      const audioBuffer = (await downloadMediaMessage(
        msg,
        'buffer',
        {},
        {
          logger: silentLogger,
          reuploadRequest: sock.updateMediaMessage,
        },
      )) as Buffer;
      const saved = await saveMediaBuffer(audioBuffer, audioMime, 'wa-audio');

      const tenantKeys = getTenantAiKeys(store.activeTenantId);
      if (hasAnyAiConfiguredForTenant(tenantKeys)) {
        try {
          audioTranscript = await transcribeWithTenantOrEnv(tenantKeys, audioBuffer, audioMime);
        } catch (err) {
          audioTranscript = `[Falha na transcrição: ${err instanceof Error ? err.message : 'erro'}]`;
        }
      }

      lead.messages.push({
        id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        sender: 'cliente',
        text: audioTranscript || 'Áudio recebido via WhatsApp',
        timestamp: time,
        mediaType: 'audio',
        mediaUrl: saved.url,
        mediaMimeType: audioMime,
        transcript: audioTranscript,
      });
    } else if (extendedMsg) {
      textContent = extendedMsg.normalizedText;
      lead.messages.push({
        id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        sender: 'cliente',
        text: extendedMsg.normalizedText,
        timestamp: time,
        mediaType: extendedMsg.mediaType,
      });
    } else if (textContent.trim()) {
      lead.messages.push({
        id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        sender: 'cliente',
        text: textContent.trim(),
        timestamp: time,
        mediaType: 'text',
      });
    } else {
      return;
    }

    lead.lastInteraction = `Hoje, ${time}`;
    emitTenantWebhookEvent(store.activeTenantId, 'message.received', {
      leadId: lead.id,
      customerName: lead.name,
      phone: lead.phone,
      mediaType: imageMsg ? 'image' : audioMsg ? 'audio' : extendedMsg?.mediaType ?? 'text',
      text: textContent.trim() || audioTranscript || '',
      channel: 'whatsapp_baileys',
    });
    notifyStoreChanged();

    const activeKeys = getTenantAiKeys(store.activeTenantId);
    if (lead.aiPaused || !hasAnyAiConfiguredForTenant(activeKeys)) return;

    const activeTenant = getActiveTenant();
    const quotaCheck = evaluateTenantQuotaGate(
      activeTenant,
      audioMsg ? 'whatsapp_audio' : 'whatsapp_message',
      store.sessions.length,
    );
    if (!quotaCheck.allowed) {
      console.warn(
        `[Baileys] Resposta automática bloqueada para tenant ${activeTenant.id}: ${quotaCheck.reason}`,
      );
      return;
    }

    const shouldReplyWithAudio = Boolean(audioMsg && store.settings.replyAudioWithAudio);

    if (store.settings.simulateTyping) {
      await sock.sendPresenceUpdate(shouldReplyWithAudio ? 'recording' : 'composing', jid).catch(() => undefined);
    }

    try {
      const bizStatus = getWhatsAppBusinessStatus();
      const customFields = platformCfg.customLeadFields ?? [];
      const leadCustomFields = getCustomFieldsForLead(customFields, lead.id);
      const leadCollectionRules = platformCfg.leadCollectionRules;
      const overwriteAllowedKeys = getOverwriteAllowedKeys(leadCustomFields);
      const activeMascot =
        platformCfg.agentTeam.find((a) => a.enabled && a.isEntryAgent) ??
        platformCfg.agentTeam.find((a) => a.enabled);
      const clientTextForExtract = [textContent.trim(), audioTranscript].filter(Boolean).join('\n');
      if (leadCollectionRules?.enabled !== false && leadCustomFields.length > 0 && clientTextForExtract) {
        const heuristicUpdates = extractCustomFieldValuesHeuristic(
          clientTextForExtract,
          leadCustomFields,
          lead.customFields,
        );
        applyCustomFieldUpdates(lead, heuristicUpdates, {
          onlyEmpty: true,
          overwriteAllowedKeys,
        });
      }
      const activeMascotIndex = Math.max(
        0,
        activeMascot ? platformCfg.agentTeam.findIndex((a) => a.id === activeMascot.id) : 0,
      );
      const mascotVoice = resolveAgentVoiceProfile(activeMascot, activeMascotIndex, store.settings);
      const { text: replyText } = await generateTenantAwareReply(activeKeys, lead, store.settings, {
        text: textContent.trim() || undefined,
        imageBuffer,
        imageMimeType,
        audioTranscript,
        businessCatalog: {
          isBusinessAccount: bizStatus.isBusinessAccount,
          businessProfileName: bizStatus.businessProfileName,
          items: getTenantCatalogItems(store.activeTenantId),
          config: getTenantCatalogConfig(store.activeTenantId),
        },
        tenantKnowledge: getTenantKnowledgeBase(store.activeTenantId),
        commanderInstructionsBlock: [
          buildCommanderInstructionsPromptBlock(botModeConfig),
          buildMascotVoicePromptBlock(activeMascot, activeMascotIndex),
          buildExternalStockPromptBlock(platformCfg.externalStock),
          buildCustomLeadFieldsPromptBlock(leadCustomFields, lead, activeMascot?.id, leadCollectionRules),
        ]
          .filter(Boolean)
          .join('\n\n'),
      });
      const extracted = extractCustomFieldUpdatesFromAiReply(replyText, leadCustomFields);
      if (leadCollectionRules?.enabled !== false && Object.keys(extracted.updates).length > 0) {
        applyCustomFieldUpdates(lead, extracted.updates, {
          onlyEmpty: true,
          overwriteAllowedKeys,
        });
      }
      const cleanReply = sanitizeWhatsAppMarkdownLinks(extracted.cleanText);
      recordCatalogMentionsFromText(store.activeTenantId, cleanReply);

      if (shouldReplyWithAudio) {
        const splitAudio = platformCfg.aiRuntime.separateLinksFromAudio
          ? extractLinksFromText(cleanReply)
          : { spokenText: cleanReply, links: [] };
        const textForTts = splitAudio.spokenText || cleanReply;
        const wavBuffer = await synthesizeWithTenantOrEnv(
          activeKeys,
          textForTts,
          mascotVoice.ttsVoice,
          mascotVoice.speechTone,
          mascotVoice.ttsSpeed,
        );
        const ogg = await convertAudioToOggOpus(wavBuffer, 'wav');
        const savedOut = await saveMediaBuffer(wavBuffer, 'audio/wav', 'ai-tts');
        await sock.sendMessage(jid, {
          audio: ogg.buffer,
          mimetype: ogg.mimeType,
          ptt: true,
        });
        lead.messages.push({
          id: `msg-${Date.now()}-ai`,
          sender: 'ia',
          text: textForTts,
          timestamp: getTimeStampShort(),
          mediaType: 'audio',
          mediaUrl: savedOut.url,
          mediaMimeType: 'audio/wav',
          transcript: textForTts,
          whatsappDelivered: true,
        });
        if (splitAudio.links.length > 0) {
          const linksText = `Links mencionados:\n${splitAudio.links.join('\n')}`;
          await sock.sendMessage(jid, { text: linksText });
          lead.messages.push({
            id: `msg-${Date.now()}-links`,
            sender: 'ia',
            text: linksText,
            timestamp: getTimeStampShort(),
            mediaType: 'text',
            whatsappDelivered: true,
          });
        }
      } else {
        await sock.sendMessage(jid, { text: cleanReply });
        lead.messages.push({
          id: `msg-${Date.now()}-ai`,
          sender: 'ia',
          text: cleanReply,
          timestamp: getTimeStampShort(),
          mediaType: 'text',
          whatsappDelivered: true,
        });
      }

      session.messagesToday += 1;
      lead.lastInteraction = `Hoje, ${getTimeStampShort()}`;
      emitTenantWebhookEvent(store.activeTenantId, 'message.sent', {
        leadId: lead.id,
        customerName: lead.name,
        phone: lead.phone,
        sender: 'ia',
        mediaType: shouldReplyWithAudio ? 'audio' : 'text',
        text: replyText,
        channel: 'whatsapp_baileys',
      });
    } catch (err) {
      console.error('[Baileys] Erro ao responder automaticamente via Gemini:', err);
    } finally {
      if (store.settings.simulateTyping) {
        await sock.sendPresenceUpdate('paused', jid).catch(() => undefined);
      }
      notifyStoreChanged();
    }
  }

  async sendText(phoneOrJid: string, text: string): Promise<boolean> {
    const active = this.getActiveSocket();
    const jid = phoneToWhatsAppJid(phoneOrJid);
    if (!active || !jid) return false;

    if (store.settings.simulateTyping) {
      await active.sock.sendPresenceUpdate('composing', jid).catch(() => undefined);
    }
    await active.sock.sendMessage(jid, { text });
    if (store.settings.simulateTyping) {
      await active.sock.sendPresenceUpdate('paused', jid).catch(() => undefined);
    }
    active.session.messagesToday += 1;
    active.session.lastSync = `Hoje, ${getTimeStampShort()}`;
    notifyStoreChanged();
    return true;
  }

  async sendImage(
    phoneOrJid: string,
    imageBuffer: Buffer,
    mimeType: string,
    caption?: string,
  ): Promise<boolean> {
    const active = this.getActiveSocket();
    const jid = phoneToWhatsAppJid(phoneOrJid);
    if (!active || !jid) return false;

    await active.sock.sendMessage(jid, {
      image: imageBuffer,
      mimetype: mimeType.split(';')[0]?.trim() || 'image/png',
      caption: caption || undefined,
    });
    active.session.messagesToday += 1;
    active.session.lastSync = `Hoje, ${getTimeStampShort()}`;
    notifyStoreChanged();
    return true;
  }

  async sendAudioPtt(
    phoneOrJid: string,
    audioBuffer: Buffer,
    inputExt: string,
  ): Promise<boolean> {
    const active = this.getActiveSocket();
    const jid = phoneToWhatsAppJid(phoneOrJid);
    if (!active || !jid) return false;

    if (store.settings.simulateTyping) {
      await active.sock.sendPresenceUpdate('recording', jid).catch(() => undefined);
    }
    const ogg = await convertAudioToOggOpus(audioBuffer, inputExt);
    await active.sock.sendMessage(jid, {
      audio: ogg.buffer,
      mimetype: ogg.mimeType,
      ptt: true,
    });
    if (store.settings.simulateTyping) {
      await active.sock.sendPresenceUpdate('paused', jid).catch(() => undefined);
    }
    active.session.messagesToday += 1;
    active.session.lastSync = `Hoje, ${getTimeStampShort()}`;
    notifyStoreChanged();
    return true;
  }
}

export const whatsappManager = new WhatsAppManager();
