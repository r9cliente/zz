import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildPixCopyPaste,
  calculateConsortiumSimulation,
  type ConsortiumCategory,
  type InvoiceStatus,
  type LeadStage,
} from './shared/consortium.js';
import { generateConsortiumReply, hasGeminiKey } from './server/gemini.js';
import { getTimeStampShort, store } from './server/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const VALID_CATEGORIES: ConsortiumCategory[] = ['imovel', 'automovel', 'pesados', 'servicos'];
const VALID_STAGES: LeadStage[] = ['novo', 'qualificado', 'simulacao', 'proposta', 'fechado'];
const VALID_INVOICE_STATUSES: InvoiceStatus[] = ['pendente', 'pago', 'vencido'];

function isValidCategory(value: unknown): value is ConsortiumCategory {
  return typeof value === 'string' && VALID_CATEGORIES.includes(value as ConsortiumCategory);
}

function isValidStage(value: unknown): value is LeadStage {
  return typeof value === 'string' && VALID_STAGES.includes(value as LeadStage);
}

function isValidInvoiceStatus(value: unknown): value is InvoiceStatus {
  return typeof value === 'string' && VALID_INVOICE_STATUSES.includes(value as InvoiceStatus);
}

export async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'consorciobot-pro',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      geminiConfigured: hasGeminiKey(),
    });
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json({
      leads: store.leads,
      invoices: store.invoices,
      sessions: store.sessions,
      settings: store.settings,
      geminiConfigured: hasGeminiKey(),
    });
  });

  app.post('/api/leads', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const creditAmount = Number(body.creditAmount);
    const termMonths = Number(body.termMonths || 120);
    const category = isValidCategory(body.category) ? body.category : 'imovel';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

    if (!name || !phone || !Number.isFinite(creditAmount) || creditAmount < 10000) {
      res.status(400).json({
        error: 'Informe nome, telefone WhatsApp e valor de carta de crédito (mínimo R$ 10.000).',
      });
      return;
    }

    const newLead = {
      id: `lead-${Date.now()}`,
      name,
      phone,
      category,
      creditAmount,
      termMonths: Math.max(12, Math.min(240, Math.round(termMonths))),
      stage: 'novo' as LeadStage,
      aiPaused: false,
      lastInteraction: `Hoje, ${getTimeStampShort()}`,
      notes,
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'cliente' as const,
          text: `Olá, tenho interesse em consórcio (${category}) no valor de R$ ${creditAmount.toLocaleString('pt-BR')}.`,
          timestamp: getTimeStampShort(),
        },
      ],
    };

    store.leads.unshift(newLead);
    res.status(201).json(newLead);
  });

  app.patch('/api/leads/:id', (req: Request, res: Response) => {
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (isValidStage(body.stage)) lead.stage = body.stage;
    if (typeof body.aiPaused === 'boolean') lead.aiPaused = body.aiPaused;
    if (typeof body.notes === 'string') lead.notes = body.notes.trim();
    if (typeof body.creditAmount === 'number' && body.creditAmount >= 10000) {
      lead.creditAmount = body.creditAmount;
    }
    if (typeof body.termMonths === 'number' && body.termMonths >= 12) {
      lead.termMonths = Math.round(body.termMonths);
    }
    if (typeof body.proposalNote === 'string' && body.proposalNote.trim()) {
      lead.messages.push({
        id: `msg-${Date.now()}`,
        sender: 'corretor',
        text: body.proposalNote.trim(),
        timestamp: getTimeStampShort(),
      });
      lead.lastInteraction = `Hoje, ${getTimeStampShort()}`;
    }

    res.json(lead);
  });

  app.delete('/api/leads/:id', (req: Request, res: Response) => {
    const idx = store.leads.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }
    store.leads.splice(idx, 1);
    res.json({ deleted: true });
  });

  app.post('/api/leads/:id/messages', async (req: Request, res: Response) => {
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const sender = body.sender === 'corretor' ? 'corretor' : 'cliente';
    const triggerAi = Boolean(body.triggerAi);

    if (!text) {
      res.status(400).json({ error: 'Digite uma mensagem antes de enviar.' });
      return;
    }

    const time = getTimeStampShort();
    lead.messages.push({
      id: `msg-${Date.now()}`,
      sender,
      text,
      timestamp: time,
    });
    lead.lastInteraction = `Hoje, ${time}`;

    const activeSession = store.sessions.find((s) => s.status === 'conectado');
    if (activeSession) {
      activeSession.messagesToday += 1;
      activeSession.lastSync = `Hoje, ${time}`;
    }

    let aiError: string | null = null;
    if (triggerAi && sender === 'cliente' && !lead.aiPaused) {
      try {
        const reply = await generateConsortiumReply(lead, store.settings, text);
        lead.messages.push({
          id: `msg-${Date.now() + 1}`,
          sender: 'ia',
          text: reply,
          timestamp: getTimeStampShort(),
        });
        if (activeSession) {
          activeSession.messagesToday += 1;
        }
      } catch (err) {
        aiError = err instanceof Error ? err.message : 'Erro ao consultar o modelo Gemini.';
      }
    }

    res.json({ lead, aiError });
  });

  app.post('/api/simulations', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const result = calculateConsortiumSimulation({
      category: isValidCategory(body.category) ? body.category : 'imovel',
      creditAmount: Number(body.creditAmount || 300000),
      termMonths: Number(body.termMonths || 180),
      adminFeePercent: Number(body.adminFeePercent ?? 16),
      reserveFundPercent: Number(body.reserveFundPercent ?? 2),
      bidPercent: Number(body.bidPercent ?? 25),
      embeddedBidPercent: Number(body.embeddedBidPercent ?? 15),
    });
    res.json(result);
  });

  app.get('/api/invoices/:id', (req: Request, res: Response) => {
    const invoice = store.invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    res.json(invoice);
  });

  app.post('/api/invoices', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const amount = Number(body.amount);
    const dueDate = typeof body.dueDate === 'string' && body.dueDate ? body.dueDate : '2026-12-20';
    const leadId = typeof body.leadId === 'string' ? body.leadId : '';

    if (!customerName || !description || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Informe cliente, descrição e valor válido para gerar a fatura.' });
      return;
    }

    const seq = String(store.invoices.length + 85).padStart(3, '0');
    const id = `FAT-2026-${seq}`;
    const invoice = {
      id,
      leadId,
      customerName,
      description,
      amount,
      dueDate,
      status: 'pendente' as InvoiceStatus,
      pixCode: buildPixCopyPaste(id, customerName, amount),
      boletoLine: `23793.38128 60083.013528 56000.063304 9 9935${String(Math.round(amount * 100)).padStart(10, '0')}`,
    };

    store.invoices.unshift(invoice);
    res.status(201).json(invoice);
  });

  app.patch('/api/invoices/:id', (req: Request, res: Response) => {
    const invoice = store.invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (isValidInvoiceStatus(body.status)) {
      invoice.status = body.status;
      if (body.status === 'pago') {
        invoice.paidAt = `2026-12-09 ${getTimeStampShort()}`;
      } else {
        delete invoice.paidAt;
      }
    }
    res.json(invoice);
  });

  app.post('/api/sessions', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!name || !phone) {
      res.status(400).json({ error: 'Informe o nome da sessão e o número WhatsApp.' });
      return;
    }
    const id = `sess-${Date.now()}`;
    const session = {
      id,
      name,
      phone,
      status: 'aguardando_qr' as const,
      lastSync: 'Aguardando leitura',
      qrPayload: `consorciobot://pair/${id}/${Date.now()}`,
      messagesToday: 0,
    };
    store.sessions.push(session);
    res.status(201).json(session);
  });

  app.patch('/api/sessions/:id', (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sessão não encontrada.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (body.action === 'connect') {
      session.status = 'conectado';
      session.lastSync = `Hoje, ${getTimeStampShort()}`;
    } else if (body.action === 'disconnect') {
      session.status = 'desconectado';
      session.lastSync = 'Desconectado manualmente';
    } else if (body.action === 'refresh_qr') {
      session.status = 'aguardando_qr';
      session.qrPayload = `consorciobot://pair/${session.id}/${Date.now()}`;
      session.lastSync = 'Novo QR gerado';
    }
    res.json(session);
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.botNiche === 'string' && body.botNiche.trim()) {
      store.settings.botNiche = body.botNiche.trim();
    }
    if (typeof body.systemPrompt === 'string' && body.systemPrompt.trim()) {
      store.settings.systemPrompt = body.systemPrompt.trim();
    }
    if (typeof body.geminiModel === 'string' && body.geminiModel.trim()) {
      store.settings.geminiModel = body.geminiModel.trim();
    }
    if (typeof body.simulateTyping === 'boolean') {
      store.settings.simulateTyping = body.simulateTyping;
    }
    if (typeof body.autoFollowUpHours === 'number' && body.autoFollowUpHours >= 1) {
      store.settings.autoFollowUpHours = Math.min(168, Math.round(body.autoFollowUpHours));
    }
    if (typeof body.publicBaseUrl === 'string' && body.publicBaseUrl.trim()) {
      store.settings.publicBaseUrl = body.publicBaseUrl.trim();
    }
    res.json(store.settings);
  });

  app.post('/api/telemetry/heartbeat', (req: Request, res: Response) => {
    res.json({
      ok: true,
      receivedAt: new Date().toISOString(),
      agentId: (req.body as Record<string, unknown>)?.agentId ?? 'local-agent',
    });
  });

  app.post('/api/billing/webhook/:provider', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId : '';
    const invoice = store.invoices.find((inv) => inv.id === invoiceId);
    if (invoice) {
      invoice.status = 'pago';
      invoice.paidAt = `2026-12-09 ${getTimeStampShort()}`;
    }
    res.json({ received: true, provider: req.params.provider, matchedInvoice: invoice?.id ?? null });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const clientDistDir = path.join(rootDir, 'dist', 'client');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota API não encontrada.' });
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return app;
}

const PORT = Number(process.env.PORT || 3000);

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`ConsorcioBot Pro rodando em http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Falha ao iniciar o servidor ConsorcioBot Pro:', err);
    process.exit(1);
  });
