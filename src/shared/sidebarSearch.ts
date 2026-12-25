import { formatBRL, type BotSettings, type Invoice, type Lead, type WhatsAppSession } from './consortium';
import type { RankedCatalogProduct } from './catalog';
import type { TenantRecord } from './tenants';
import type { TenantPlatformConfig } from './agentPlatform';

export type SidebarSearchResultCategory =
  | 'menu'
  | 'lead'
  | 'venda'
  | 'item'
  | 'numero'
  | 'local'
  | 'operacao';

export interface SidebarNavDescriptor {
  key: string;
  label: string;
  group: string;
  keywords?: string[];
  badge?: string;
}

export interface SidebarSearchResultItem {
  id: string;
  category: SidebarSearchResultCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  targetSection: string;
  leadId?: string;
  score: number;
  matchedHint?: string;
}

export interface SidebarSearchIndexSource {
  navItems: SidebarNavDescriptor[];
  leads?: Lead[];
  invoices?: Invoice[];
  catalogItems?: RankedCatalogProduct[];
  sessions?: WhatsAppSession[];
  activeTenant?: TenantRecord | null;
  settings?: BotSettings | null;
  platformConfig?: TenantPlatformConfig | null;
}

export interface SidebarSearchOutput {
  query: string;
  matchedNavKeys: string[];
  records: SidebarSearchResultItem[];
  totalCount: number;
}

export const SIDEBAR_NAV_KEYWORDS: Record<string, string[]> = {
  dashboard_ia: ['painel', 'inicio', 'home', 'metricas', 'kpi', 'resumo', 'treino', 'ia'],
  adestrar_mascote: ['adestrar', 'mascote', 'treinar', 'livros', 'arquivos', 'pdf', 'sites', 'textos', 'comandar', 'vendas', 'closer', 'objecoes', 'arena', 'conversao', 'pix', 'caixa'],
  editor_agente: ['agente', 'estudio', 'bot', 'prompt', 'mascote', 'empresa', 'local', 'cep', 'cidade', 'conhecimento'],
  followup: ['follow-up', 'retorno', 'cadencia', 'lembrete', 'recuperacao', 'reengajamento'],
  campanhas: ['disparo', 'broadcast', 'massa', 'envio', 'lista', 'campanha'],
  modelos: ['template', 'mensagem', 'script', 'copiar', 'atalho', 'modelos'],
  integracoes: ['google', 'calendar', 'agenda', 'reuniao', 'mcp', 'claude', 'ferramentas', 'estoque', 'fornecedor'],
  webhooks: ['evento', 'disparar', 'api', 'http', 'integracao', 'callback', 'notificacao'],
  chaves: ['api key', 'gemini', 'openai', 'token', 'credencial', 'cofre', 'chave'],
  dev_portal: ['dev', 'desenvolvedor', 'docs', 'documentacao', 'api', 'openapi', 'swagger', 'sdk', 'addons', 'add-ons', 'plugins', 'extensoes', 'conexoes', 'implementacoes', 'sandbox', 'hmac', 'mcp', 'scaffold'],
  marketplace: ['marketplace', 'loja', 'addons', 'add-ons', 'plugins', 'publicar', 'estudio', 'dev', 'contratar', 'extensoes', 'assinatura', 'aprovacao', 'moderacao', 'vagas', 'freelancer', 'freelancers', 'freela', 'talentos', 'qualificacoes', 'interesses', 'avaliacao', 'pontuacao', 'ranking', 'chamados', 'diarias', 'garcom', 'barbeiro', 'pintor', 'pedreiro', 'diarista', 'escrow', 'retencao', 'freelas'],
  configuracoes: ['whatsapp', 'numero', 'qr', 'qrcode', 'baileys', 'sessao', 'voz', 'audio', 'tts', 'instalador'],
  conversas: ['chat', 'inbox', 'mensagens', 'atendimento', 'whatsapp', 'cliente', 'lead', 'conversa'],
  crm: ['kanban', 'funil', 'pipeline', 'lead', 'leads', 'etapa', 'negocio', 'oportunidade', 'vendas'],
  catalogo: ['produtos', 'itens', 'item', 'preco', 'valor', 'estoque', 'sku', 'loja', 'fornecedor', 'foto'],
  delivery: ['delivery', 'entrega', 'entregas', 'motoboy', 'motoboys', 'rota', 'rotas', 'roteirizacao', 'despacho', 'pronto', 'mapa', 'gps', 'fila'],
  simulador: ['proposta', 'card', 'simulacao', 'orcamento', 'parcela', 'credito', 'valor', 'consorcio'],
  faturas: ['pix', 'boleto', 'cobranca', 'venda', 'vendas', 'pagamento', 'valor', 'fatura', 'receita'],
  nichos: ['segmento', 'nicho', 'template', 'ambiente', 'ramo', 'setor'],
  apps_android: ['apk', 'android', 'app', 'celular', 'mobile', 'build', 'builds', 'versao', 'colaboradores', 'pwa', 'qrcode'],
  admin: ['super admin', 'licenca', 'tenants', 'env', 'vps', 'mrr', 'afiliados'],
};

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSearchDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function formatNumericVariants(amount: number): string {
  if (!Number.isFinite(amount)) return '';
  const rounded = Math.round(amount);
  const brl = formatBRL(amount);
  return `${brl} ${rounded} ${amount.toFixed(2).replace('.', ',')}`;
}

function extractCepMatches(text: string): string[] {
  const matches = text.match(/\b\d{5}-?\d{3}\b/g);
  return matches ? Array.from(new Set(matches)) : [];
}

function scoreFieldMatch(
  tokens: string[],
  rawQueryNorm: string,
  queryDigits: string,
  primaryText: string,
  secondaryText: string,
  keywordsText: string,
): { matched: boolean; score: number } {
  if (tokens.length === 0) return { matched: false, score: 0 };

  const pNorm = normalizeSearchText(primaryText);
  const sNorm = normalizeSearchText(secondaryText);
  const kNorm = normalizeSearchText(keywordsText);
  const combinedText = `${pNorm} ${sNorm} ${kNorm}`;
  const combinedDigits = extractSearchDigits(`${primaryText} ${secondaryText} ${keywordsText}`);

  let score = 0;

  for (const token of tokens) {
    const tokenDigits = extractSearchDigits(token);
    const hasAlpha = /[a-z]/.test(token);
    const matchesInPrimary = pNorm.includes(token);
    const matchesInSecondary = sNorm.includes(token);
    const matchesInKeywords = kNorm.includes(token);
    const matchesDigits =
      !hasAlpha && tokenDigits.length >= 2 && combinedDigits.includes(tokenDigits);

    if (!matchesInPrimary && !matchesInSecondary && !matchesInKeywords && !matchesDigits) {
      return { matched: false, score: 0 };
    }

    if (pNorm === token) score += 45;
    else if (pNorm.startsWith(token)) score += 32;
    else if (matchesInPrimary) score += 22;
    else if (matchesInSecondary) score += 14;
    else if (matchesInKeywords) score += 10;
    else if (matchesDigits) score += 16;
  }

  if (pNorm.startsWith(rawQueryNorm)) score += 30;
  else if (combinedText.includes(rawQueryNorm)) score += 15;
  if (queryDigits.length >= 4 && combinedDigits.includes(queryDigits)) score += 20;

  return { matched: true, score };
}

export function searchSidebarIndex(
  rawQuery: string,
  source: SidebarSearchIndexSource,
  maxRecords = 24,
): SidebarSearchOutput {
  const trimmed = rawQuery.trim();
  const normalizedQuery = normalizeSearchText(trimmed);

  if (!normalizedQuery) {
    return {
      query: '',
      matchedNavKeys: source.navItems.map((item) => item.key),
      records: [],
      totalCount: source.navItems.length,
    };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const queryDigits = extractSearchDigits(trimmed);

  // 1. Filter sidebar navigation items by name, group, badge, and domain keywords
  const matchedNavScored: Array<{ key: string; score: number }> = [];
  for (const nav of source.navItems) {
    const extraKeywords = [
      ...(SIDEBAR_NAV_KEYWORDS[nav.key] ?? []),
      ...(nav.keywords ?? []),
      nav.group,
      nav.badge ?? '',
    ].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, nav.label, nav.key, extraKeywords);
    if (res.matched) {
      matchedNavScored.push({ key: nav.key, score: res.score });
    }
  }
  matchedNavScored.sort((a, b) => b.score - a.score);
  const matchedNavKeys = matchedNavScored.map((entry) => entry.key);

  const records: SidebarSearchResultItem[] = [];

  // 2. Leads (nome, número/telefone, etapa, valor, categoria, tags, notas, CEP/local em notas ou mensagens)
  for (const lead of source.leads ?? []) {
    const messageBlob = (lead.messages ?? [])
      .slice(-12)
      .map((m) => `${m.text ?? ''} ${m.transcript ?? ''}`)
      .join(' ');
    const cepHits = extractCepMatches(`${lead.notes ?? ''} ${messageBlob}`);
    const secondary = [
      lead.phone,
      lead.category,
      lead.stage,
      lead.assignee ?? '',
      formatNumericVariants(lead.creditAmount),
    ].join(' ');
    const deepText = [
      lead.id,
      lead.notes ?? '',
      (lead.tags ?? []).join(' '),
      cepHits.join(' '),
      messageBlob,
      'lead cliente contato telefone numero zap whatsapp',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, lead.name, secondary, deepText);
    if (res.matched) {
      const matchedCep = cepHits.find(
        (cep) =>
          queryDigits.length >= 3 && extractSearchDigits(cep).includes(queryDigits),
      );
      records.push({
        id: `lead:${lead.id}`,
        category: 'lead',
        categoryLabel: 'Leads',
        title: lead.name,
        subtitle: `${lead.phone} · ${lead.category}`,
        meta: `${formatBRL(lead.creditAmount)}`,
        targetSection: 'conversas',
        leadId: lead.id,
        score: res.score + 4,
        matchedHint: matchedCep ? `CEP ${matchedCep}` : lead.stage,
      });
    }
  }

  // 3. Vendas & Faturas PIX (id, cliente, descrição, valor, status, vencimento, pix/boleto)
  for (const invoice of source.invoices ?? []) {
    const secondary = [
      invoice.id,
      invoice.customerName,
      invoice.status,
      formatNumericVariants(invoice.amount),
      invoice.dueDate,
    ].join(' ');
    const deepText = [
      invoice.description,
      invoice.pixCode,
      invoice.boletoLine,
      invoice.pixTxid ?? '',
      invoice.pixPayerName ?? '',
      invoice.pixProvider ?? '',
      'venda vendas fatura faturas pix cobranca pagamento valor',
    ].join(' ');

    const res = scoreFieldMatch(
      tokens,
      normalizedQuery,
      queryDigits,
      `${invoice.customerName} (${invoice.id})`,
      secondary,
      deepText,
    );
    if (res.matched) {
      records.push({
        id: `venda:${invoice.id}`,
        category: 'venda',
        categoryLabel: 'Vendas & PIX',
        title: invoice.customerName,
        subtitle: `${invoice.id} · ${invoice.description}`,
        meta: formatBRL(invoice.amount),
        targetSection: 'faturas',
        leadId: invoice.leadId,
        score: res.score + 3,
        matchedHint: invoice.status,
      });
    }
  }

  // 4. Catálogo & Itens (nome, SKU/retailerId, categoria, descrição, preço/valor, estoque)
  for (const item of source.catalogItems ?? []) {
    const secondary = [
      item.category,
      item.retailerId ?? '',
      item.externalProductId ?? '',
      formatNumericVariants(item.priceBRL),
      item.availability === 'in_stock' ? 'disponivel estoque' : 'indisponivel sem estoque',
    ].join(' ');
    const deepText = [
      item.description,
      formatNumericVariants(item.revenueBRL),
      `${item.salesCount} vendas`,
      'item itens produto produtos catalogo sku preco valor venda',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, item.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `item:${item.id}`,
        category: 'item',
        categoryLabel: 'Catálogo & Itens',
        title: item.name,
        subtitle: `${item.category}${item.retailerId ? ` · SKU ${item.retailerId}` : ''}`,
        meta: formatBRL(item.priceBRL),
        targetSection: 'catalogo',
        score: res.score + 3,
        matchedHint: item.availability === 'in_stock' ? 'Em estoque' : 'Sob encomenda',
      });
    }
  }

  // 4b. Itens de Estoque Externo varridos & pedidos sob encomenda
  const externalStock = source.platformConfig?.externalStock;
  for (const extItem of externalStock?.storefrontScannedItems ?? []) {
    const secondary = [
      extItem.sku,
      extItem.category,
      extItem.warehouse ?? '',
      externalStock?.supplierName ?? '',
      formatNumericVariants(extItem.priceBRL),
    ].join(' ');
    const deepText = [
      extItem.matchReason ?? '',
      extItem.productUrl ?? '',
      'estoque externo fornecedor encomenda item produto valor local deposito',
    ].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, extItem.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `ext-item:${extItem.sku}`,
        category: 'item',
        categoryLabel: 'Catálogo & Itens',
        title: extItem.name,
        subtitle: `Fornecedor · SKU ${extItem.sku}${extItem.warehouse ? ` · ${extItem.warehouse}` : ''}`,
        meta: formatBRL(extItem.priceBRL),
        targetSection: 'integracoes',
        score: res.score + 1,
        matchedHint: 'Estoque externo',
      });
    }
  }
  for (const bo of externalStock?.backorderRequests ?? []) {
    const secondary = [
      bo.sku,
      bo.customerName,
      bo.customerPhone,
      bo.supplierName,
      formatNumericVariants(bo.estimatedUnitPriceBRL * bo.quantity),
    ].join(' ');
    const deepText = `${bo.status} ${bo.managerNote ?? ''} encomenda pedido venda fornecedor`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, bo.productName, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `backorder:${bo.id}`,
        category: 'venda',
        categoryLabel: 'Vendas & PIX',
        title: `${bo.productName} (${bo.quantity}x)`,
        subtitle: `${bo.customerName} · ${bo.customerPhone}`,
        meta: formatBRL(bo.estimatedUnitPriceBRL * bo.quantity),
        targetSection: 'integracoes',
        score: res.score + 1,
        matchedHint: 'Encomenda',
      });
    }
  }

  // 5. Números & Sessões WhatsApp (nome, telefone, conectado, perfil business)
  for (const session of source.sessions ?? []) {
    const phoneDisplay = session.connectedPhone || session.phone || 'Sem número';
    const secondary = [
      session.phone,
      session.connectedPhone ?? '',
      session.status,
      session.businessProfile?.businessName ?? '',
    ].join(' ');
    const deepText = [
      session.id,
      session.businessProfile?.category ?? '',
      session.businessProfile?.website ?? '',
      session.businessProfile?.email ?? '',
      'numero telefone whatsapp sessao chip linha',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, session.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `numero:${session.id}`,
        category: 'numero',
        categoryLabel: 'Números WhatsApp',
        title: session.name,
        subtitle: phoneDisplay,
        meta: session.status,
        targetSection: 'configuracoes',
        score: res.score + 2,
      });
    }
  }

  // 6. Local, CEP, CNPJ & Dados da Empresa / Agenda
  const profile = source.activeTenant?.knowledgeBase?.profile;
  if (source.activeTenant || profile) {
    const companyName = source.activeTenant?.companyName || source.settings?.companyName || 'Empresa';
    const locationText = [
      profile?.cityRegion ?? '',
      profile?.legalName ?? '',
      profile?.cnpj ?? '',
      profile?.businessHours ?? '',
      profile?.websiteUrl ?? '',
      source.activeTenant?.ownerName ?? '',
      source.activeTenant?.ownerPhone ?? '',
      source.activeTenant?.ownerEmail ?? '',
      source.activeTenant?.installSerial ?? '',
      ...(source.activeTenant?.knowledgeBase?.extractedKeywords ?? []),
    ].join(' ');
    const cepHits = extractCepMatches(locationText);
    const deepText = [
      profile?.segmentDetails ?? '',
      profile?.productsServicesSummary ?? '',
      profile?.differentials ?? '',
      cepHits.join(' '),
      'local cidade regiao endereco cep cnpj empresa unidade filial',
    ].join(' ');

    const res = scoreFieldMatch(
      tokens,
      normalizedQuery,
      queryDigits,
      companyName,
      locationText,
      deepText,
    );
    if (res.matched) {
      records.push({
        id: `local:${source.activeTenant?.id ?? 'company'}`,
        category: 'local',
        categoryLabel: 'Local & Empresa',
        title: companyName,
        subtitle: profile?.cityRegion || source.activeTenant?.ownerPhone || 'Perfil da empresa',
        meta: profile?.cnpj || (cepHits[0] ? `CEP ${cepHits[0]}` : undefined),
        targetSection: 'editor_agente',
        score: res.score,
      });
    }
  }

  // Calendar events (reuniões / agendamentos / local)
  for (const evt of source.platformConfig?.calendar?.events ?? []) {
    const secondary = [
      evt.customerName,
      evt.customerPhone,
      evt.customerEmail ?? '',
      evt.dateIso,
      evt.timeSlot,
      evt.status,
    ].join(' ');
    const deepText = [evt.meetingLink, 'agenda reuniao local horario evento'].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, evt.title, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `agenda:${evt.id}`,
        category: 'local',
        categoryLabel: 'Local & Empresa',
        title: evt.title,
        subtitle: `${evt.customerName} · ${evt.customerPhone}`,
        meta: evt.timeSlot || evt.status,
        targetSection: 'integracoes',
        leadId: evt.leadId,
        score: res.score,
      });
    }
  }

  // 7. Agentes de IA, Campanhas, Modelos & Webhooks
  for (const agent of source.platformConfig?.agentTeam ?? []) {
    const secondary = `${agent.role} ${agent.objective}`;
    const deepText = `${agent.handoffTriggers.join(' ')} agente bot ia especialista`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, agent.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `agente:${agent.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: agent.name,
        subtitle: agent.role,
        meta: agent.enabled ? 'Ativo' : 'Pausado',
        targetSection: 'editor_agente',
        score: res.score,
      });
    }
  }

  for (const campaign of source.platformConfig?.broadcastCampaigns ?? []) {
    const secondary = `${campaign.status} ${campaign.targetStages.join(' ')}`;
    const deepText = `${campaign.messageTemplate} campanha disparo massa`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, campaign.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `campanha:${campaign.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: campaign.name,
        subtitle: `Campanha · ${campaign.status}`,
        targetSection: 'campanhas',
        score: res.score,
      });
    }
  }

  for (const webhook of source.activeTenant?.webhooks ?? []) {
    const secondary = `${webhook.url} ${webhook.events.join(' ')}`;
    const deepText = 'webhook endpoint evento integracao api';
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, webhook.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `webhook:${webhook.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: webhook.name,
        subtitle: webhook.url,
        meta: webhook.enabled ? 'Ativo' : 'Inativo',
        targetSection: 'webhooks',
        score: res.score,
      });
    }
  }

  records.sort((a, b) => b.score - a.score);
  const limitedRecords = records.slice(0, maxRecords);

  return {
    query: trimmed,
    matchedNavKeys,
    records: limitedRecords,
    totalCount: matchedNavKeys.length + limitedRecords.length,
  };
}
