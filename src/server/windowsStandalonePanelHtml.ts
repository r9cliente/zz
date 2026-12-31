/**
 * Builds the zero-CDN, 100% offline-ready standalone Local Web App HTML generator
 * embedded inside `agent.mjs` inside the compiled Windows `.exe`.
 *
 * NOTE: Returned JS function `renderLocalUiHtml(view)` runs inside `agent.mjs` on Node.js
 * and uses only `COMPANY_NAME`, `INSTALL_SERIAL`, `LICENSE_KEY`, `STANDALONE_MODE`,
 * `PUBLIC_PORTAL_URL`, `state`, and `escapeHtml` already in scope in `agent.mjs`.
 */
export function buildStandalonePanelRendererJs(): string {
  return `function renderLocalUiHtml(view) {
  const safeCompany = escapeHtml(COMPANY_NAME);
  const safeSerial = escapeHtml(INSTALL_SERIAL);
  const safeLicense = escapeHtml(LICENSE_KEY);
  const isPanel = view === 'painel';
  const showExternalPortal = !STANDALONE_MODE && PUBLIC_PORTAL_URL;
  const safeExternalPortal = showExternalPortal ? escapeHtml(\`\${PUBLIC_PORTAL_URL}/app\`) : '';

  return \`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>ZapSaaSPro Desktop — \${safeCompany}</title>
<style>
  :root{
    --bg:#f8fafc;--card:#ffffff;--card2:#f1f5f9;--border:#e2e8f0;--text:#0f172a;--muted:#475569;--muted2:#64748b;
    --em:#047857;--em-bg:#ecfdf5;--em-border:#a7f3d0;--danger:#b91c1c;--danger-bg:#fef2f2;--warn:#b45309;--warn-bg:#fffbeb;
    --shadow:0 10px 30px rgba(15,23,42,.06);
  }
  html.dark{
    --bg:#070d17;--card:#0f172a;--card2:#172136;--border:#1e293b;--text:#f1f5f9;--muted:#cbd5e1;--muted2:#94a3b8;
    --em:#10b981;--em-bg:rgba(16,185,129,.12);--em-border:rgba(16,185,129,.35);--danger:#fca5a5;--danger-bg:rgba(127,29,29,.35);--warn:#fcd34d;--warn-bg:rgba(120,53,15,.35);
    --shadow:0 16px 40px rgba(0,0,0,.45);
  }
  *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
  body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);transition:background .2s,color .2s}
  .wrap{max-width:\${isPanel ? '1220px' : '640px'};margin:0 auto;padding:\${isPanel ? '18px' : '28px 18px'}}
  .topbar{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;box-shadow:var(--shadow);margin-bottom:16px}
  .brand{display:flex;align-items:center;gap:12px}
  .logo-badge{width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#047857,#10b981);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:18px;flex-shrink:0}
  .brand h1{margin:0;font-size:16px;font-weight:700}
  .brand p{margin:2px 0 0;font-size:12px;color:var(--muted2)}
  .pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--em-border);background:var(--em-bg);color:var(--em)}
  .pill.warn{border-color:rgba(245,158,11,.4);background:var(--warn-bg);color:var(--warn)}
  .pill.err{border-color:rgba(239,68,68,.4);background:var(--danger-bg);color:var(--danger)}
  .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  button,a.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;text-decoration:none;border:1px solid var(--border);background:var(--card);color:var(--text);transition:.15s}
  button:hover,a.btn:hover{background:var(--card2)}
  button.primary,a.btn.primary{background:#047857;border-color:#047857;color:#fff}
  button.primary:hover,a.btn.primary:hover{background:#065f46}
  button.danger{color:var(--danger);border-color:rgba(239,68,68,.35)}
  button.sm{padding:5px 10px;font-size:11px;border-radius:8px}
  .tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;background:var(--card);padding:6px;border-radius:14px;border:1px solid var(--border)}
  .tab{padding:8px 13px;border-radius:10px;font-size:12px;font-weight:600;border:0;background:transparent;color:var(--muted2);cursor:pointer}
  .tab.active{background:#047857;color:#fff}
  .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px;box-shadow:var(--shadow)}
  .grid{display:grid;gap:14px}
  .g2{grid-template-columns:repeat(2,minmax(0,1fr))}
  .g3{grid-template-columns:repeat(3,minmax(0,1fr))}
  .g4{grid-template-columns:repeat(4,minmax(0,1fr))}
  @media(max-width:860px){.g2,.g3,.g4{grid-template-columns:1fr}}
  .kpi{background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:12px 14px}
  .kpi span{display:block;font-size:11px;color:var(--muted2)}
  .kpi strong{display:block;margin-top:4px;font-size:20px;font-variant-numeric:tabular-nums}
  .field{display:grid;gap:5px;margin-bottom:10px}
  .field label{font-size:11px;font-weight:600;color:var(--muted)}
  input,select,textarea{width:100%;padding:9px 11px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:13px;outline:none}
  input:focus,select:focus,textarea:focus{border-color:#10b981}
  textarea{resize:vertical;min-height:80px}
  .qr-box{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:270px;padding:20px;border:1px dashed var(--border);border-radius:14px;background:var(--card2);text-align:center}
  .qr-box img{width:236px;height:236px;background:#fff;padding:10px;border-radius:12px;border:1px solid #cbd5e1}
  .chat-shell{display:grid;grid-template-columns:300px 1fr;gap:14px;min-height:540px}
  @media(max-width:860px){.chat-shell{grid-template-columns:1fr}}
  .chat-list{border:1px solid var(--border);border-radius:12px;background:var(--bg);overflow-y:auto;max-height:540px}
  .chat-item{padding:11px 12px;border-bottom:1px solid var(--border);cursor:pointer}
  .chat-item:hover,.chat-item.active{background:var(--em-bg)}
  .chat-pane{border:1px solid var(--border);border-radius:12px;background:var(--bg);display:flex;flex-direction:column;max-height:540px}
  .chat-head{padding:12px 14px;border-bottom:1px solid var(--border);background:var(--card);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;border-radius:12px 12px 0 0}
  .chat-msgs{flex:1;padding:14px;overflow-y:auto;display:flex;flex-direction:column;gap:9px}
  .bubble{max-width:80%;padding:9px 12px;border-radius:12px;font-size:13px;line-height:1.45;white-space:pre-wrap;word-break:break-word}
  .bubble.client{align-self:flex-start;background:var(--card);border:1px solid var(--border)}
  .bubble.ai,.bubble.human{align-self:flex-end;background:var(--em-bg);border:1px solid var(--em-border)}
  .bubble small{display:block;margin-top:4px;font-size:10px;color:var(--muted2)}
  .chat-compose{padding:10px 12px;border-top:1px solid var(--border);background:var(--card);display:flex;gap:8px;border-radius:0 0 12px 12px}
  .list-item{padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--bg);display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .toast{position:fixed;bottom:18px;right:18px;z-index:90;padding:10px 16px;border-radius:10px;background:#047857;color:#fff;font-size:12px;font-weight:600;box-shadow:var(--shadow);display:none}
  .toast.err{background:#b91c1c}
  .section{display:none}.section.active{display:block}
  .mono{font-family:ui-monospace,Consolas,monospace}
  .muted{font-size:12px;color:var(--muted2)}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--border)}
  th{font-size:11px;color:var(--muted2);text-transform:uppercase}
  .hidden{display:none!important}
</style>
</head>
<body>
<div class="wrap">
  <div class="topbar">
    <div class="brand">
      <div class="logo-badge">Z</div>
      <div>
        <h1>\${safeCompany}</h1>
        <p>\${STANDALONE_MODE ? 'Modo 100% Autônomo · Banco Local + IA + WhatsApp no seu PC (Sem Servidor)' : 'Agente WhatsApp Desktop · Bandeja do Windows'}</p>
      </div>
    </div>
    <div class="row">
      <span id="waBadge" class="pill warn">Iniciando...</span>
      <span id="aiBadge" class="pill">IA: Verificando</span>
      <button type="button" onclick="toggleTheme()" id="themeBtn">Tema</button>
      \${safeExternalPortal ? \`<a class="btn" href="\${safeExternalPortal}" target="_blank" rel="noreferrer">Portal Web</a>\` : ''}
      \${isPanel ? '<a class="btn" href="/">Tela QR</a>' : '<a class="btn primary" href="/painel">Abrir Painel Completo</a>'}
    </div>
  </div>

  \${isPanel ? \`
  <div class="tabs" id="navTabs">
    <button class="tab active" data-tab="conexao" onclick="switchTab('conexao')">Conexão WhatsApp</button>
    <button class="tab" data-tab="chat" onclick="switchTab('chat')">Chat ao Vivo</button>
    <button class="tab" data-tab="crm" onclick="switchTab('crm')">CRM &amp; Leads</button>
    <button class="tab" data-tab="mascote" onclick="switchTab('mascote')">Adestrar Mascote &amp; IA</button>
    <button class="tab" data-tab="catalogo" onclick="switchTab('catalogo')">Catálogo &amp; PIX</button>
    <button class="tab" data-tab="followup" onclick="switchTab('followup')">Follow-up &amp; Disparos</button>
    <button class="tab" data-tab="config" onclick="switchTab('config')">Chave IA &amp; Backup</button>
  </div>

  <!-- TAB 1: CONEXAO -->
  <div id="tab-conexao" class="section active">
    <div class="grid g4" style="margin-bottom:14px">
      <div class="kpi"><span>Número Conectado</span><strong id="kPhone">-</strong></div>
      <div class="kpi"><span>Mensagens Recebidas</span><strong id="kMsgs">0</strong></div>
      <div class="kpi"><span>Leads no CRM Local</span><strong id="kLeads">0</strong></div>
      <div class="kpi"><span>Respostas da IA</span><strong id="kAi">0</strong></div>
    </div>
    <div class="card" style="margin-bottom:14px">
      <div class="row" style="justify-content:space-between">
        <div>
          <h3 style="margin:0;font-size:15px">Sessões WhatsApp Conectadas (Multi-Sessão)</h3>
          <p class="muted" style="margin:2px 0 0">Conecte mais de um número simultaneamente no mesmo computador.</p>
        </div>
        <div class="row">
          <input id="newSessionLabel" placeholder="Ex: Vendas 2 ou Suporte" style="width:200px" />
          <button class="primary" onclick="createWaSession()">+ Nova Sessão</button>
        </div>
      </div>
      <div id="sessionChips" class="row" style="margin-top:10px"></div>
    </div>
    <div class="grid g2">
      <div class="card">
        <h3 style="margin:0 0 8px;font-size:15px">Pareamento WhatsApp — <span id="activeSessionLabel" style="color:var(--em)">Sessão Principal</span></h3>
        <p class="muted" style="margin:0 0 12px">Conecte pelo QR Code abaixo ou solicite um código numérico de 8 dígitos direto no celular.</p>
        <div class="qr-box" id="qrBoxPanel">Carregando QR Code...</div>
        <div class="row" style="margin-top:12px">
          <button onclick="reconnectWa()">Novo QR / Reconectar</button>
          <button class="danger" onclick="logoutWa()">Desconectar Sessão</button>
        </div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
          <label style="display:block;font-size:11px;font-weight:600;margin-bottom:6px">Conectar sem câmera (Código de 8 dígitos)</label>
          <div class="row">
            <input id="pairPhone" placeholder="5511999998888 (com DDI + DDD)" style="flex:1" />
            <button class="primary" onclick="requestPairing()">Gerar Código</button>
          </div>
          <div id="pairResult" class="muted mono" style="margin-top:6px"></div>
        </div>
      </div>
      <div class="card">
        <h3 style="margin:0 0 8px;font-size:15px">Licença, Armazenamento &amp; Motor Local</h3>
        <div class="grid" style="gap:10px;margin-top:10px">
          <div class="kpi"><span>Serial de Instalação</span><strong class="mono" style="font-size:14px">\${safeSerial}</strong></div>
          <div class="kpi"><span>Chave de Licença</span><strong class="mono" style="font-size:14px">\${safeLicense}</strong></div>
          <div class="kpi"><span>Modo de Operação</span><strong style="font-size:14px" id="kMode">100% Autônomo (Banco Local JSON)</strong></div>
          <div class="kpi"><span>Porta HTTP Local</span><strong class="mono" style="font-size:14px" id="kPort">127.0.0.1</strong></div>
        </div>
        <p class="muted" style="margin-top:12px">Áudios recebidos (PTT) e imagens/comprovantes são transcritos e analisados automaticamente quando uma chave Gemini/OpenAI/Groq estiver configurada. Todos os dados ficam salvos no seu PC.</p>
      </div>
    </div>
  </div>

  <!-- TAB 2: CHAT AO VIVO -->
  <div id="tab-chat" class="section">
    <div class="chat-shell">
      <div class="chat-list">
        <div style="padding:10px;border-bottom:1px solid var(--border)">
          <input id="chatSearch" placeholder="Buscar contato ou telefone..." oninput="renderChats()" />
        </div>
        <div id="chatContacts"></div>
      </div>
      <div class="chat-pane">
        <div class="chat-head">
          <div>
            <strong id="chatPeerName">Selecione uma conversa</strong>
            <div class="muted mono" id="chatPeerPhone"></div>
          </div>
          <div class="row">
            <select id="chatStageSelect" onchange="changeSelectedLeadStage()" style="width:auto;padding:6px 10px;font-size:12px"></select>
            <button id="chatAiToggleBtn" class="sm" onclick="toggleSelectedLeadAi()">IA Ativa</button>
            <button class="sm" onclick="sendPixCardToSelectedLead()">Card PNG + PIX</button>
            <button class="sm primary" onclick="sendPixToSelectedLead()">Enviar PIX</button>
          </div>
        </div>
        <div class="chat-msgs" id="chatMessages"><p class="muted" style="text-align:center;margin-top:40px">Escolha um contato à esquerda ou aguarde novas mensagens no WhatsApp.</p></div>
        <div class="chat-compose">
          <input id="chatInput" placeholder="Escreva sua mensagem para enviar pelo WhatsApp real..." onkeydown="if(event.key==='Enter')sendManualChat()" />
          <input type="file" id="chatAudioFile" accept="audio/*" class="hidden" onchange="uploadAudioPtt(this)" />
          <button onclick="sendTtsOrUploadAudio()" title="Enviar texto como voz (OpenAI TTS) ou escolher arquivo OGG/MP3">Voz PTT</button>
          <button class="primary" onclick="sendManualChat()">Enviar</button>
        </div>
      </div>
    </div>
  </div>

  <!-- TAB 3: CRM & LEADS -->
  <div id="tab-crm" class="section">
    <div class="card" style="margin-bottom:14px">
      <div class="row" style="justify-content:space-between">
        <div>
          <h3 style="margin:0;font-size:15px">Funil CRM Local</h3>
          <p class="muted" style="margin:2px 0 0">Cada contato novo no WhatsApp entra automaticamente no funil.</p>
        </div>
        <div class="row">
          <button onclick="exportCsv()">Exportar CSV</button>
          <button class="primary" onclick="document.getElementById('newLeadBox').classList.toggle('hidden')">+ Novo Lead</button>
        </div>
      </div>
      <div id="newLeadBox" class="hidden" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
        <div class="grid g4">
          <input id="nlName" placeholder="Nome do cliente" />
          <input id="nlPhone" placeholder="WhatsApp 5511999998888" />
          <input id="nlValue" type="number" placeholder="Valor R$" value="0" />
          <button class="primary" onclick="createLocalLead()">Salvar Lead</button>
        </div>
      </div>
    </div>
    <div class="card" style="overflow-x:auto">
      <table>
        <thead><tr><th>Cliente</th><th>Telefone</th><th>Etapa do Funil</th><th>Valor R$</th><th>IA</th><th>Última Msg</th><th>Ações</th></tr></thead>
        <tbody id="crmTableBody"></tbody>
      </table>
    </div>
  </div>

  <!-- TAB 4: ADESTRAR MASCOTE & IA -->
  <div id="tab-mascote" class="section">
    <div class="grid g2">
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Identidade &amp; Prompt do Vendedor IA</h3>
        <div class="field"><label>Nome do Assistente / Mascote</label><input id="mAssistantName" /></div>
        <div class="field"><label>Cargo / Papel</label><input id="mRole" /></div>
        <div class="field"><label>Prompt Principal e Instruções de Venda</label><textarea id="mPrompt" rows="5"></textarea></div>
        <div class="field"><label>Mensagem de Boas-vindas (Fallback / Primeiro Contato)</label><textarea id="mWelcome" rows="2"></textarea></div>
        <button class="primary" onclick="saveAgentPersona()">Salvar Identidade &amp; Prompt</button>

        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">
          <h4 style="margin:0 0 8px;font-size:13px">Simulador de Vendas Offline / IA</h4>
          <div class="row">
            <input id="simInput" placeholder="Ex: Qual o valor e vocês aceitam PIX?" style="flex:1" />
            <button class="primary" onclick="runAiSimulator()">Testar Resposta</button>
          </div>
          <div id="simOutput" class="card" style="margin-top:10px;background:var(--card2);font-size:12px;display:none"></div>
        </div>
      </div>

      <div class="grid" style="gap:14px">
        <div class="card">
          <h3 style="margin:0 0 8px;font-size:15px">Ordens Diretas do Mascote</h3>
          <div class="row" style="margin-bottom:10px">
            <input id="cmdText" placeholder="Ex: Sempre feche oferecendo 5% no PIX hoje" style="flex:1" />
            <select id="cmdPrio" style="width:120px"><option value="critica">Crítica</option><option value="alta">Alta</option><option value="normal">Normal</option></select>
            <button class="primary" onclick="addMascotCommand()">+ Ordem</button>
          </div>
          <div id="cmdList" class="grid" style="gap:8px"></div>
        </div>

        <div class="card">
          <h3 style="margin:0 0 8px;font-size:15px">Quebra de Objeções</h3>
          <div class="grid g2" style="gap:8px;margin-bottom:8px">
            <input id="objTrigger" placeholder="Gatilho (ex: caro, vou pensar)" />
            <input id="objReply" placeholder="Resposta vencedora da IA" />
          </div>
          <button class="primary sm" onclick="addObjection()">+ Adicionar Objeção</button>
          <div id="objList" class="grid" style="gap:8px;margin-top:10px"></div>
        </div>

        <div class="card">
          <h3 style="margin:0 0 8px;font-size:15px">Base de Conhecimento (Textos, Regras &amp; FAQ)</h3>
          <div class="field"><input id="kbTitle" placeholder="Título (ex: Política de Entrega / Tabela)" /></div>
          <div class="field"><textarea id="kbContent" rows="2" placeholder="Cole textos, catálogo, links, horários ou FAQ..."></textarea></div>
          <button class="primary sm" onclick="addKnowledge()">+ Ensinar à IA</button>
          <div id="kbList" class="grid" style="gap:8px;margin-top:10px"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- TAB 5: CATALOGO & PIX -->
  <div id="tab-catalogo" class="section">
    <div class="grid g2">
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Catálogo de Produtos &amp; Serviços</h3>
        <p class="muted" style="margin:0 0 10px">A IA consulta preços, descrições e estoque deste catálogo ao atender seus clientes.</p>
        <div class="grid g2" style="gap:8px;margin-bottom:8px">
          <input id="catName" placeholder="Nome do produto/serviço" />
          <input id="catPrice" type="number" step="0.01" placeholder="Preço (R$)" />
          <input id="catSku" placeholder="SKU / Código" />
          <input id="catStock" type="number" placeholder="Estoque" value="10" />
        </div>
        <div class="field"><input id="catDesc" placeholder="Descrição curta para a IA explicar" /></div>
        <button class="primary sm" onclick="addCatalogItem()">+ Cadastrar Item</button>
        <div id="catList" class="grid" style="gap:8px;margin-top:12px"></div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Recebedor PIX Local (EMV BACEN)</h3>
        <p class="muted" style="margin:0 0 10px">Gere QR Code e PIX Copia e Cola válidos 100% offline, direto no seu PC.</p>
        <div class="field"><label>Chave PIX (CPF, CNPJ, E-mail, Celular ou Aleatória)</label><input id="pixKey" placeholder="Ex: financeiro@empresa.com.br" /></div>
        <div class="grid g2">
          <div class="field"><label>Nome do Recebedor</label><input id="pixName" /></div>
          <div class="field"><label>Cidade</label><input id="pixCity" value="SAO PAULO" /></div>
        </div>
        <button class="primary" onclick="savePixConfig()">Salvar Chave PIX</button>

        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">
          <h4 style="margin:0 0 8px;font-size:13px">Gerar Cobrança PIX &amp; Card PNG de Proposta</h4>
          <div class="grid g2" style="gap:8px;margin-bottom:8px">
            <input id="pixCardTitle" placeholder="Título da proposta (ex: Kit Premium)" />
            <input id="pixAmount" type="number" step="0.01" placeholder="Valor R$ (ex: 199.90)" />
          </div>
          <div class="row">
            <button onclick="generateLocalPix()">Gerar QR PIX</button>
            <button class="primary" onclick="generateLocalPixCard()">Gerar Card PNG + PIX</button>
          </div>
          <div id="pixOutput" style="margin-top:12px;display:none;text-align:center">
            <img id="pixQrImg" style="max-width:100%;max-height:260px;background:#fff;padding:8px;border-radius:10px;border:1px solid var(--border)" />
            <div class="row" style="justify-content:center;margin-top:8px">
              <a id="pixCardDownload" class="btn sm hidden" download="proposta-pix-zapsaaspro.png">Baixar Card PNG</a>
            </div>
            <textarea id="pixCopiaCola" readonly rows="3" class="mono" style="margin-top:8px;font-size:11px"></textarea>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- TAB 6: FOLLOW-UP & DISPAROS -->
  <div id="tab-followup" class="section">
    <div class="grid g2">
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Follow-up Automático Local</h3>
        <label class="row" style="margin-bottom:12px;cursor:pointer"><input type="checkbox" id="fuEnabled" style="width:auto" /> <span>Ativar reengajamento automático quando o lead não responder</span></label>
        <div class="grid g2">
          <div class="field"><label>Aguardar (minutos)</label><input id="fuDelay" type="number" min="5" value="120" /></div>
          <div class="field"><label>Máximo de tentativas</label><input id="fuMax" type="number" min="1" max="5" value="2" /></div>
        </div>
        <div class="field"><label>Mensagem de Follow-up (use {nome})</label><textarea id="fuMsg" rows="3"></textarea></div>
        <button class="primary" onclick="saveFollowUp()">Salvar Regra de Follow-up</button>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Disparo Controlado para Leads do CRM</h3>
        <p class="muted" style="margin:0 0 10px">Envia em fila com intervalo seguro direto pelo seu WhatsApp conectado.</p>
        <div class="field"><label>Filtrar por Etapa</label><select id="campStage"></select></div>
        <div class="field"><label>Mensagem (use {nome})</label><textarea id="campMsg" rows="4" placeholder="Olá {nome}! Temos uma condição especial hoje..."></textarea></div>
        <button class="primary" onclick="sendCampaign()">Disparar Agora</button>
        <div id="campResult" class="muted" style="margin-top:8px"></div>
      </div>
    </div>
  </div>

  <!-- TAB 7: CONFIGURACOES, CHAVE IA & BACKUP -->
  <div id="tab-config" class="section">
    <div class="grid g2">
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Motor de Inteligência Artificial (Local no seu PC)</h3>
        <p class="muted" style="margin:0 0 12px">Sua chave fica salva apenas no arquivo local do computador. Sem chave, o Motor de Regras Offline usa seu catálogo, comandos e objeções automaticamente.</p>
        <div class="field">
          <label>Provedor de IA</label>
          <select id="cfgProvider">
            <option value="local_rules">Motor Inteligente Offline (Sem API Key)</option>
            <option value="gemini">Google Gemini API (Recomendado)</option>
            <option value="openai">OpenAI (GPT-4o / GPT-4.1)</option>
            <option value="groq">Groq Cloud (Llama 3 Rápido)</option>
            <option value="openrouter">OpenRouter</option>
            <option value="ollama">Ollama Local (100% Offline na sua GPU/CPU)</option>
          </select>
        </div>
        <div class="field"><label>Modelo</label><input id="cfgModel" placeholder="Ex: gemini-2.5-flash ou gpt-4o-mini ou llama3.1" /></div>
        <div class="field"><label>API Key (salva apenas neste PC) — <span id="cfgKeyMasked" class="mono"></span></label><input id="cfgApiKey" type="password" placeholder="Cole sua chave aqui (deixe vazio para manter a atual)" /></div>
        <div class="field"><label>URL Ollama (se usar Ollama Local)</label><input id="cfgOllamaUrl" placeholder="http://127.0.0.1:11434" /></div>
        <div class="grid g2">
          <div class="field"><label>Atraso antes de responder (seg)</label><input id="cfgDelay" type="number" min="0" max="60" value="3" /></div>
          <div class="field" style="align-content:end"><label class="row" style="cursor:pointer"><input type="checkbox" id="cfgAutoReply" style="width:auto" /> <span>Responder WhatsApp automaticamente</span></label></div>
        </div>
        <button class="primary" onclick="saveAiConfig()">Salvar Motor de IA</button>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Backup, Restauração &amp; Versão</h3>
        <p class="muted" style="margin:0 0 14px">Exporte todos os seus leads, conversas, catálogo e treinamento do mascote em JSON para guardar ou migrar de computador.</p>
        <div class="row" style="margin-bottom:14px">
          <a class="btn primary" href="/api/local/backup" download="backup-zapsaaspro-local.json">Baixar Backup (.json)</a>
          <button onclick="checkLocalUpdate()">Verificar Atualização</button>
        </div>
        <div id="updateStatusBox" class="muted" style="margin-bottom:12px">Versão instalada: <strong class="mono">4.0.0</strong> · Desinstalador registrado em <i>Aplicativos Instalados</i> do Windows.</div>
        <div class="field">
          <label>Restaurar Backup JSON</label>
          <input type="file" id="restoreFile" accept=".json,application/json" onchange="restoreBackup(this)" />
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="grid g2">
        <div>
          <h3 style="margin:0 0 8px;font-size:15px">Webhooks Locais (Saída HMAC-SHA256 &amp; Baixa PIX)</h3>
          <p class="muted" style="margin:0 0 10px">Envie eventos (<span class="mono">message.received</span>, <span class="mono">lead.created</span>, <span class="mono">pix.confirmed</span>) para seu ERP/n8n ou receba confirmação PIX automática no endpoint local:</p>
          <div class="kpi" style="margin-bottom:10px">
            <span>Endpoint Local de Confirmação PIX (POST)</span>
            <strong class="mono" style="font-size:12px" id="pixWebhookEndpoint">http://127.0.0.1:3845/api/local/pix/webhook</strong>
          </div>
          <div class="field"><label>URL do Webhook de Saída (ERP / Zapier / n8n)</label><input id="whOutgoingUrl" placeholder="https://seu-erp.com.br/webhook/zapsaas" /></div>
          <div class="grid g2">
            <div class="field"><label>Segredo HMAC Saída (<span id="whOutMask" class="mono">opcional</span>)</label><input id="whOutgoingSecret" type="password" placeholder="Deixe vazio para manter" /></div>
            <div class="field"><label>Segredo Entrada PIX (<span id="whPixMask" class="mono">opcional</span>)</label><input id="whPixSecret" type="password" placeholder="Deixe vazio para manter" /></div>
          </div>
          <label class="row" style="margin-bottom:12px;cursor:pointer"><input type="checkbox" id="whConfirmWa" style="width:auto" /> <span>Avisar cliente no WhatsApp automaticamente ao confirmar PIX</span></label>
          <div class="row">
            <button class="primary" onclick="saveWebhookConfig()">Salvar Webhooks</button>
            <button onclick="testOutgoingWebhook()">Testar Webhook de Saída</button>
          </div>
        </div>
        <div>
          <h4 style="margin:0 0 8px;font-size:13px">Histórico de Webhooks Disparados</h4>
          <div id="whLogsList" class="grid" style="gap:6px;max-height:260px;overflow-y:auto"></div>
        </div>
      </div>
    </div>
  </div>
  \` : \`
  <div class="card">
    <div class="qr-box" id="qrBoxRoot"><p class="muted">Verdinho e Laranjinha estão preparando seu QR Code...</p></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="kpi"><span>Serial de Instalação</span><strong class="mono" style="font-size:14px">\${safeSerial}</strong></div>
      <div class="kpi"><span>Licença Vinculada</span><strong class="mono" style="font-size:14px">\${safeLicense}</strong></div>
    </div>
    <div class="row" style="justify-content:space-between;margin-top:14px">
      <div class="row">
        <button onclick="reconnectWa()">Novo QR / Reconectar</button>
        <button class="danger" onclick="logoutWa()">Desconectar</button>
      </div>
      <a class="btn primary" href="/painel">Abrir Painel Completo (CRM, IA &amp; Chat)</a>
    </div>
    <p class="muted" style="text-align:center;margin-top:12px">Modo 100% autônomo ativo. O agente continua funcionando em segundo plano na bandeja do Windows.</p>
  </div>
  \`}
</div>
<div id="toast" class="toast"></div>
<script>
const IS_PANEL = \${isPanel ? 'true' : 'false'};
let DB = null;
let SELECTED_PHONE = '';
let ACTIVE_SESSION = 'principal';
let LAST_SESSIONS = [];

function esc(v){return String(v||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/\\\\/g,'&#92;');}
function toast(msg, isErr){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isErr ? ' err' : '');
  t.style.display = 'block';
  setTimeout(()=>{ t.style.display = 'none'; }, 2800);
}
function applyTheme(m){
  document.documentElement.classList.toggle('dark', m === 'dark');
  const b = document.getElementById('themeBtn');
  if (b) b.textContent = m === 'dark' ? 'Tema Claro' : 'Tema Escuro';
  localStorage.setItem('zsp_local_theme', m);
}
function toggleTheme(){
  const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  applyTheme(next);
}
applyTheme(localStorage.getItem('zsp_local_theme') || 'dark');

function switchTab(name){
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active', b.dataset.tab===name));
  document.querySelectorAll('.section').forEach(s=>s.classList.toggle('active', s.id==='tab-'+name));
}

async function api(url, opts){
  const r = await fetch(url, opts);
  const data = await r.json();
  if(!r.ok) throw new Error(data.error || 'Falha na operacao local.');
  return data;
}

function selectSession(id){
  ACTIVE_SESSION = id || 'principal';
  pollStatus();
}

async function createWaSession(){
  const inp = document.getElementById('newSessionLabel');
  const label = (inp?.value || '').trim();
  if (!label) return toast('Digite um nome para a nova sessão (ex: Vendas 2).', true);
  try{
    const res = await api('/api/local/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({label})});
    if (inp) inp.value = '';
    if (res.session?.id) ACTIVE_SESSION = res.session.id;
    toast('Sessão "' + label + '" iniciada!');
    pollStatus();
  }catch(e){ toast(e.message, true); }
}

async function removeWaSession(id){
  try{
    await api('/api/local/sessions',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
    if (ACTIVE_SESSION === id) ACTIVE_SESSION = 'principal';
    toast('Sessão removida.');
    pollStatus();
  }catch(e){ toast(e.message, true); }
}

function renderSessionChips(sessions){
  const box = document.getElementById('sessionChips');
  if (!box) return;
  const list = Array.isArray(sessions) && sessions.length ? sessions : [{id:'principal',label:'Sessão Principal',connected:false,status:'iniciando'}];
  if (!list.some(s=>s.id===ACTIVE_SESSION)) ACTIVE_SESSION = list[0].id;
  box.textContent = '';
  list.forEach(s => {
    const active = s.id === ACTIVE_SESSION;
    const dot = s.connected ? '● ' : '○ ';
    const wrap = document.createElement('div');
    wrap.className = 'row';
    wrap.style.gap = '2px';
    const selBtn = document.createElement('button');
    selBtn.type = 'button';
    selBtn.className = 'sm ' + (active ? 'primary' : '');
    selBtn.textContent = dot + String(s.label || '') + (s.phone ? (' (+' + String(s.phone) + ')') : '');
    selBtn.addEventListener('click', () => selectSession(String(s.id || 'principal')));
    wrap.appendChild(selBtn);
    if (s.id !== 'principal') {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'sm danger';
      delBtn.style.padding = '2px 6px';
      delBtn.style.marginLeft = '4px';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        removeWaSession(String(s.id || ''));
      });
      wrap.appendChild(delBtn);
    }
    box.appendChild(wrap);
  });
}

async function reconnectWa(){ await api('/api/reconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:ACTIVE_SESSION})}); toast('Reiniciando sessão '+ACTIVE_SESSION+'...'); pollStatus(); }
async function logoutWa(){ await api('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:ACTIVE_SESSION})}); toast('Sessão '+ACTIVE_SESSION+' desconectada.'); pollStatus(); }

async function requestPairing(){
  try{
    const phone = document.getElementById('pairPhone').value;
    const res = await api('/api/pairing-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,sessionId:ACTIVE_SESSION})});
    document.getElementById('pairResult').textContent = 'Código de pareamento ('+ACTIVE_SESSION+'): ' + res.code;
    toast('Código gerado! Digite no WhatsApp > Dispositivos conectados.');
  }catch(e){ toast(e.message, true); }
}

async function pollStatus(){
  try{
    const s = await api('/api/status');
    LAST_SESSIONS = Array.isArray(s.sessions) ? s.sessions : [];
    const activeSess = LAST_SESSIONS.find(x=>x.id===ACTIVE_SESSION) || LAST_SESSIONS[0] || s;
    const waBadge = document.getElementById('waBadge');
    const aiBadge = document.getElementById('aiBadge');
    if (s.connected) {
      waBadge.className = 'pill';
      waBadge.textContent = 'WhatsApp Online: +' + (s.phone || '');
    } else if (activeSess.qrDataUrl || s.qrDataUrl) {
      waBadge.className = 'pill warn';
      waBadge.textContent = 'Aguardando QR Code';
    } else {
      waBadge.className = s.status === 'erro' ? 'pill err' : 'pill warn';
      waBadge.textContent = s.status === 'reconectando' ? 'Reconectando...' : 'Conectando...';
    }
    if (aiBadge) {
      aiBadge.textContent = s.aiReady ? ('IA: ' + s.aiProviderLabel) : 'IA: Motor Offline';
    }
    const lblEl = document.getElementById('activeSessionLabel');
    if (lblEl) lblEl.textContent = activeSess.label || ACTIVE_SESSION;
    renderSessionChips(LAST_SESSIONS);

    const box = document.getElementById(IS_PANEL ? 'qrBoxPanel' : 'qrBoxRoot');
    if (box) {
      box.textContent = '';
      if (activeSess.connected) {
        const strong = document.createElement('strong');
        strong.style.fontSize = '15px';
        strong.style.color = 'var(--em)';
        strong.textContent = 'WhatsApp Conectado e Ativo!';
        const p = document.createElement('p');
        p.className = 'muted';
        p.appendChild(document.createTextNode('Sessão: '));
        const b1 = document.createElement('b');
        b1.textContent = String(activeSess.label || ACTIVE_SESSION);
        p.appendChild(b1);
        p.appendChild(document.createTextNode(' · Número: '));
        const b2 = document.createElement('b');
        b2.textContent = String(activeSess.phone || '-');
        p.appendChild(b2);
        box.appendChild(strong);
        box.appendChild(p);
      } else if (typeof activeSess.qrDataUrl === 'string' && /^data:image\\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(activeSess.qrDataUrl)) {
        const img = document.createElement('img');
        img.src = activeSess.qrDataUrl;
        img.alt = 'QR WhatsApp';
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = 'WhatsApp no celular → Dispositivos conectados → Conectar';
        box.appendChild(img);
        box.appendChild(p);
      } else {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = String(activeSess.lastError || 'Preparando QR Code do WhatsApp...');
        box.appendChild(p);
      }
    }
    if (IS_PANEL) {
      document.getElementById('kPhone').textContent = s.connected ? (s.phone||'Online') : 'Offline';
      document.getElementById('kMsgs').textContent = String(s.messagesReceived||0);
      document.getElementById('kPort').textContent = '127.0.0.1:' + s.port;
      const whEp = document.getElementById('pixWebhookEndpoint');
      if (whEp) whEp.textContent = 'http://127.0.0.1:' + s.port + '/api/local/pix/webhook';
    }
  }catch{}
}

async function loadWorkspace(){
  if (!IS_PANEL) return;
  try{
    DB = await api('/api/local/state');
    document.getElementById('kLeads').textContent = String((DB.leads||[]).length);
    document.getElementById('kAi').textContent = String(DB.stats?.aiRepliesCount || 0);
    hydrateForms();
    renderAllLists();
  }catch(e){ console.error(e); }
}

function hydrateForms(){
  if (!DB) return;
  const st = DB.settings || {};
  document.getElementById('mAssistantName').value = st.assistantName || '';
  document.getElementById('mRole').value = st.role || '';
  document.getElementById('mPrompt').value = st.systemPrompt || '';
  document.getElementById('mWelcome').value = st.welcomeMessage || '';
  document.getElementById('cfgProvider').value = st.aiProvider || 'local_rules';
  document.getElementById('cfgModel').value = st.model || '';
  document.getElementById('cfgKeyMasked').textContent = DB.apiKeyMasked || 'Nenhuma configurada';
  document.getElementById('cfgOllamaUrl').value = st.ollamaUrl || 'http://127.0.0.1:11434';
  document.getElementById('cfgDelay').value = st.responseDelaySec ?? 3;
  document.getElementById('cfgAutoReply').checked = st.autoReplyEnabled !== false;
  document.getElementById('pixKey').value = DB.pix?.pixKey || '';
  document.getElementById('pixName').value = DB.pix?.receiverName || DB.companyName || '';
  document.getElementById('pixCity').value = DB.pix?.receiverCity || 'SAO PAULO';
  document.getElementById('fuEnabled').checked = Boolean(DB.followUp?.enabled);
  document.getElementById('fuDelay').value = DB.followUp?.delayMinutes || 120;
  document.getElementById('fuMax').value = DB.followUp?.maxAttempts || 2;
  document.getElementById('fuMsg').value = DB.followUp?.message || '';
  if (document.getElementById('whOutgoingUrl')) {
    document.getElementById('whOutgoingUrl').value = DB.webhooks?.outgoingUrl || '';
    document.getElementById('whOutMask').textContent = DB.webhooks?.outgoingSecretMasked || 'opcional';
    document.getElementById('whPixMask').textContent = DB.webhooks?.pixWebhookSecretMasked || 'opcional';
    document.getElementById('whConfirmWa').checked = DB.webhooks?.confirmWhatsappOnPix !== false;
  }

  const stages = DB.funnelStages || [];
  const stageSel = document.getElementById('chatStageSelect');
  const campSel = document.getElementById('campStage');
  stageSel.innerHTML = stages.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
  campSel.innerHTML = '<option value="all">Todos os Leads</option>' + stages.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
}

function renderAllLists(){
  if (!DB) return;
  renderChats();
  renderCrm();
  renderMascot();
  renderCatalog();
  renderWebhookLogs();
}

function renderChats(){
  if (!DB) return;
  const q = (document.getElementById('chatSearch')?.value || '').toLowerCase();
  const leads = (DB.leads || []).filter(l => !q || (l.name||'').toLowerCase().includes(q) || (l.phone||'').includes(q));
  const listEl = document.getElementById('chatContacts');
  if (!leads.length) {
    listEl.innerHTML = '<p class="muted" style="padding:16px;text-align:center">Nenhuma conversa ainda.</p>';
  } else {
    if (!SELECTED_PHONE || !leads.some(l=>l.phone===SELECTED_PHONE)) SELECTED_PHONE = leads[0].phone;
    listEl.innerHTML = leads.map(l => '<div class="chat-item '+(l.phone===SELECTED_PHONE?'active':'')+'" onclick="selectChat(\\''+esc(l.phone)+'\\')"><div class="row" style="justify-content:space-between"><strong>'+esc(l.name||l.phone)+'</strong><span class="muted" style="font-size:10px">'+(l.aiPaused?'Pausada':'IA')+'</span></div><div class="muted" style="font-size:11px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(l.lastMessage||'Sem mensagens')+'</div></div>').join('');
  }
  renderActiveChat();
}

function selectChat(phone){ SELECTED_PHONE = phone; renderChats(); }

function renderActiveChat(){
  if (!DB || !SELECTED_PHONE) return;
  const lead = (DB.leads||[]).find(l=>l.phone===SELECTED_PHONE);
  if (!lead) return;
  document.getElementById('chatPeerName').textContent = lead.name || lead.phone;
  document.getElementById('chatPeerPhone').textContent = '+' + lead.phone;
  document.getElementById('chatStageSelect').value = lead.stage || '';
  const btn = document.getElementById('chatAiToggleBtn');
  btn.textContent = lead.aiPaused ? 'Reativar IA' : 'Pausar IA';
  btn.className = 'sm ' + (lead.aiPaused ? 'primary' : '');
  const msgs = (DB.conversations && DB.conversations[SELECTED_PHONE]) || [];
  const box = document.getElementById('chatMessages');
  box.innerHTML = msgs.length
    ? msgs.map(m => '<div class="bubble '+esc(m.role)+'">'+esc(m.text)+'<small>'+(m.role==='client'?'Cliente':(m.role==='ai'?'IA Mascote':'Você'))+' · '+esc(m.at)+'</small></div>').join('')
    : '<p class="muted" style="text-align:center">Nenhuma mensagem trocada.</p>';
  box.scrollTop = box.scrollHeight;
}

async function sendManualChat(){
  const inp = document.getElementById('chatInput');
  const text = inp.value.trim();
  if (!text || !SELECTED_PHONE) return;
  try{
    DB = await api('/api/local/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:SELECTED_PHONE,text})});
    inp.value = '';
    renderAllLists();
  }catch(e){ toast(e.message, true); }
}

async function toggleSelectedLeadAi(){
  const lead = (DB?.leads||[]).find(l=>l.phone===SELECTED_PHONE);
  if (!lead) return;
  DB = await api('/api/local/leads',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:lead.phone,aiPaused:!lead.aiPaused})});
  renderAllLists();
}

async function changeSelectedLeadStage(){
  if (!SELECTED_PHONE) return;
  const stage = document.getElementById('chatStageSelect').value;
  DB = await api('/api/local/leads',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:SELECTED_PHONE,stage})});
  renderAllLists();
}

async function sendPixToSelectedLead(){
  if (!SELECTED_PHONE) return;
  const lead = (DB?.leads||[]).find(l=>l.phone===SELECTED_PHONE);
  const amount = Number(lead?.valueBRL || 0) || 100;
  try{
    const res = await api('/api/local/pix/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount,phone:SELECTED_PHONE,sendToWhatsapp:true,sessionId:ACTIVE_SESSION})});
    DB = res.state;
    renderAllLists();
    toast('Cobrança PIX enviada no WhatsApp!');
  }catch(e){ toast(e.message, true); }
}

async function sendPixCardToSelectedLead(){
  if (!SELECTED_PHONE) return;
  const lead = (DB?.leads||[]).find(l=>l.phone===SELECTED_PHONE);
  const amount = Number(lead?.valueBRL || 0) || 100;
  const title = (DB?.catalogItems?.[0]?.name) || ('Proposta ' + (lead?.name || 'Cliente'));
  try{
    const res = await api('/api/local/pix/card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount,title,phone:SELECTED_PHONE,sendToWhatsapp:true,sessionId:ACTIVE_SESSION})});
    DB = res.state;
    renderAllLists();
    toast('Card PNG + PIX enviado no WhatsApp!');
  }catch(e){ toast(e.message, true); }
}

async function sendTtsOrUploadAudio(){
  if (!SELECTED_PHONE) return toast('Selecione uma conversa primeiro.', true);
  const text = (document.getElementById('chatInput')?.value || '').trim();
  if (text && DB?.settings?.aiProvider === 'openai') {
    try{
      const res = await api('/api/local/audio/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:SELECTED_PHONE,text,sessionId:ACTIVE_SESSION})});
      DB = res.state;
      document.getElementById('chatInput').value = '';
      renderAllLists();
      toast('Nota de voz (TTS OpenAI) enviada!');
      return;
    }catch(e){ toast(e.message, true); return; }
  }
  document.getElementById('chatAudioFile')?.click();
}

function uploadAudioPtt(input){
  const f = input.files && input.files[0];
  if (!f || !SELECTED_PHONE) return;
  const r = new FileReader();
  r.onload = async () => {
    try{
      const res = await api('/api/local/audio/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:SELECTED_PHONE,audioBase64:String(r.result||''),mimetype:f.type||'audio/ogg; codecs=opus',sessionId:ACTIVE_SESSION})});
      DB = res.state;
      renderAllLists();
      toast('Áudio PTT enviado pelo WhatsApp!');
    }catch(e){ toast(e.message, true); }
    input.value = '';
  };
  r.readAsDataURL(f);
}

function renderCrm(){
  const tbody = document.getElementById('crmTableBody');
  const stages = DB.funnelStages || [];
  const leads = DB.leads || [];
  tbody.innerHTML = leads.map(l => {
    const opts = stages.map(s => '<option value="'+esc(s.id)+'" '+(s.id===l.stage?'selected':'')+'>'+esc(s.name)+'</option>').join('');
    return '<tr><td><strong>'+esc(l.name)+'</strong></td><td class="mono">+'+esc(l.phone)+'</td><td><select style="padding:5px 8px;font-size:11px" onchange="updateLeadStage(\\''+esc(l.phone)+'\\',this.value)">'+opts+'</select></td><td>R$ '+Number(l.valueBRL||0).toFixed(2)+'</td><td>'+(l.aiPaused?'Pausada':'Ativa')+'</td><td class="muted" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(l.lastMessage||'-')+'</td><td><button class="sm" onclick="switchTab(\\'chat\\');selectChat(\\''+esc(l.phone)+'\\')">Chat</button></td></tr>';
  }).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">Nenhum lead cadastrado ainda.</td></tr>';
}

async function createLocalLead(){
  const name = document.getElementById('nlName').value.trim();
  const phone = document.getElementById('nlPhone').value.trim();
  const valueBRL = Number(document.getElementById('nlValue').value || 0);
  if (!phone) return toast('Informe o telefone com DDI+DDD.', true);
  try{
    DB = await api('/api/local/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,phone,valueBRL})});
    document.getElementById('nlName').value = '';
    document.getElementById('nlPhone').value = '';
    renderAllLists();
    toast('Lead salvo localmente!');
  }catch(e){ toast(e.message, true); }
}

async function updateLeadStage(phone, stage){
  DB = await api('/api/local/leads',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,stage})});
  renderAllLists();
}

function exportCsv(){
  const rows = [['Nome','Telefone','Etapa','ValorBRL','UltimaMensagem']].concat((DB?.leads||[]).map(l=>[l.name,l.phone,l.stage,l.valueBRL,l.lastMessage||'']));
  const csv = rows.map(r=>r.map(v=>'"'+String(v||'').replace(/"/g,'""')+'"').join(',')).join('\\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download = 'leads-zapsaaspro-local.csv';
  a.click();
}

function renderMascot(){
  const m = DB.mascot || {};
  document.getElementById('cmdList').innerHTML = (m.commands||[]).map(c => '<div class="list-item"><div><span class="pill" style="font-size:10px">'+esc(c.priority)+'</span> <span style="font-size:12px">'+esc(c.commandText)+'</span></div><button class="sm danger" onclick="delMascotCmd(\\''+esc(c.id)+'\\')">Remover</button></div>').join('') || '<p class="muted">Nenhuma ordem.</p>';
  document.getElementById('objList').innerHTML = (m.objections||[]).map(o => '<div class="list-item"><div><strong style="font-size:12px">'+esc(o.triggerPhrase)+'</strong><div class="muted">'+esc(o.winningResponse)+'</div></div><button class="sm danger" onclick="delObjection(\\''+esc(o.id)+'\\')">Remover</button></div>').join('') || '<p class="muted">Nenhuma objeção cadastrada.</p>';
  document.getElementById('kbList').innerHTML = (m.knowledgeNotes||[]).map(k => '<div class="list-item"><div><strong style="font-size:12px">'+esc(k.title)+'</strong><div class="muted">'+esc(k.content.slice(0,120))+'</div></div><button class="sm danger" onclick="delKnowledge(\\''+esc(k.id)+'\\')">Remover</button></div>').join('') || '<p class="muted">Nenhum material cadastrado.</p>';
}

async function saveAgentPersona(){
  DB = await api('/api/local/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    assistantName: document.getElementById('mAssistantName').value,
    role: document.getElementById('mRole').value,
    systemPrompt: document.getElementById('mPrompt').value,
    welcomeMessage: document.getElementById('mWelcome').value,
  })});
  toast('Identidade e prompt salvos no PC!');
}

async function addMascotCommand(){
  const commandText = document.getElementById('cmdText').value.trim();
  const priority = document.getElementById('cmdPrio').value;
  if (!commandText) return;
  DB = await api('/api/local/mascot/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({commandText,priority})});
  document.getElementById('cmdText').value = '';
  renderMascot();
}
async function delMascotCmd(id){ DB = await api('/api/local/mascot/command',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}); renderMascot(); }

async function addObjection(){
  const triggerPhrase = document.getElementById('objTrigger').value.trim();
  const winningResponse = document.getElementById('objReply').value.trim();
  if (!triggerPhrase || !winningResponse) return;
  DB = await api('/api/local/mascot/objection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({triggerPhrase,winningResponse})});
  document.getElementById('objTrigger').value = ''; document.getElementById('objReply').value = '';
  renderMascot();
}
async function delObjection(id){ DB = await api('/api/local/mascot/objection',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}); renderMascot(); }

async function addKnowledge(){
  const title = document.getElementById('kbTitle').value.trim();
  const content = document.getElementById('kbContent').value.trim();
  if (!title || !content) return;
  DB = await api('/api/local/mascot/knowledge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,content})});
  document.getElementById('kbTitle').value = ''; document.getElementById('kbContent').value = '';
  renderMascot();
}
async function delKnowledge(id){ DB = await api('/api/local/mascot/knowledge',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}); renderMascot(); }

async function runAiSimulator(){
  const message = document.getElementById('simInput').value.trim();
  if (!message) return;
  const res = await api('/api/local/ai/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
  const box = document.getElementById('simOutput');
  box.style.display = 'block';
  box.innerHTML = '<strong>Provedor: '+esc(res.provider)+'</strong><p style="margin:6px 0 0;white-space:pre-wrap">'+esc(res.reply)+'</p>';
}

function renderCatalog(){
  document.getElementById('catList').innerHTML = (DB.catalogItems||[]).map(c => '<div class="list-item"><div><strong>'+esc(c.name)+'</strong> <span class="mono" style="color:var(--em)">R$ '+Number(c.priceBRL||0).toFixed(2)+'</span><div class="muted">SKU: '+esc(c.sku||'-')+' · Estoque: '+Number(c.stock||0)+' · '+esc(c.description||'')+'</div></div><button class="sm danger" onclick="delCatalog(\\''+esc(c.id)+'\\')">Remover</button></div>').join('') || '<p class="muted">Catálogo vazio.</p>';
}
async function addCatalogItem(){
  const name = document.getElementById('catName').value.trim();
  const priceBRL = Number(document.getElementById('catPrice').value || 0);
  const sku = document.getElementById('catSku').value.trim();
  const stock = Number(document.getElementById('catStock').value || 0);
  const description = document.getElementById('catDesc').value.trim();
  if (!name) return;
  DB = await api('/api/local/catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,priceBRL,sku,stock,description})});
  document.getElementById('catName').value = ''; document.getElementById('catDesc').value = '';
  renderCatalog();
}
async function delCatalog(id){ DB = await api('/api/local/catalog',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}); renderCatalog(); }

async function savePixConfig(){
  DB = await api('/api/local/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    pix:{
      pixKey: document.getElementById('pixKey').value,
      receiverName: document.getElementById('pixName').value,
      receiverCity: document.getElementById('pixCity').value,
    }
  })});
  toast('Chave PIX salva localmente!');
}
async function generateLocalPix(){
  try{
    const amount = Number(document.getElementById('pixAmount').value || 0);
    const res = await api('/api/local/pix/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount})});
    document.getElementById('pixOutput').style.display = 'block';
    document.getElementById('pixQrImg').src = res.qrDataUrl;
    document.getElementById('pixCardDownload')?.classList.add('hidden');
    document.getElementById('pixCopiaCola').value = res.payload;
    toast('PIX gerado 100% offline!');
  }catch(e){ toast(e.message, true); }
}

async function generateLocalPixCard(){
  try{
    const amount = Number(document.getElementById('pixAmount').value || 0);
    const title = (document.getElementById('pixCardTitle')?.value || '').trim() || 'Proposta Comercial';
    const res = await api('/api/local/pix/card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount,title})});
    document.getElementById('pixOutput').style.display = 'block';
    document.getElementById('pixQrImg').src = res.dataUrl;
    const dl = document.getElementById('pixCardDownload');
    if (dl) { dl.href = res.dataUrl; dl.classList.remove('hidden'); }
    document.getElementById('pixCopiaCola').value = res.payload;
    toast('Card PNG de Proposta + PIX gerado em Node puro!');
  }catch(e){ toast(e.message, true); }
}

async function saveFollowUp(){
  DB = await api('/api/local/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    followUp:{
      enabled: document.getElementById('fuEnabled').checked,
      delayMinutes: Number(document.getElementById('fuDelay').value || 120),
      maxAttempts: Number(document.getElementById('fuMax').value || 2),
      message: document.getElementById('fuMsg').value,
    }
  })});
  toast('Regra de follow-up salva!');
}

async function sendCampaign(){
  try{
    const stage = document.getElementById('campStage').value;
    const message = document.getElementById('campMsg').value.trim();
    const res = await api('/api/local/campaigns/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stage,message})});
    document.getElementById('campResult').textContent = 'Disparo concluído: ' + res.sent + ' mensagem(ns) enviada(s).';
    toast('Campanha enviada pelo WhatsApp!');
  }catch(e){ toast(e.message, true); }
}

async function saveAiConfig(){
  const payload = {
    aiProvider: document.getElementById('cfgProvider').value,
    model: document.getElementById('cfgModel').value.trim(),
    ollamaUrl: document.getElementById('cfgOllamaUrl').value.trim(),
    responseDelaySec: Number(document.getElementById('cfgDelay').value || 3),
    autoReplyEnabled: document.getElementById('cfgAutoReply').checked,
  };
  const key = document.getElementById('cfgApiKey').value.trim();
  if (key) payload.apiKey = key;
  DB = await api('/api/local/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  document.getElementById('cfgApiKey').value = '';
  hydrateForms();
  toast('Motor de IA atualizado localmente!');
}

function restoreBackup(input){
  const f = input.files && input.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = async () => {
    try{
      const parsed = JSON.parse(String(r.result||'{}'));
      DB = await api('/api/local/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(parsed)});
      hydrateForms();
      renderAllLists();
      toast('Backup restaurado com sucesso!');
    }catch(e){ toast(e.message, true); }
  };
  r.readAsText(f);
}

function renderWebhookLogs(){
  const box = document.getElementById('whLogsList');
  if (!box || !DB) return;
  const logs = DB.webhooks?.logs || [];
  box.innerHTML = logs.length
    ? logs.map(l => '<div class="list-item"><div><strong style="font-size:11px">'+esc(l.event)+'</strong> <span class="pill '+(l.ok?'':'err')+'" style="font-size:10px">'+(l.ok?('HTTP '+esc(l.status)):('Falha '+esc(l.status||'')))+'</span><div class="muted mono" style="font-size:10px">'+esc(l.at)+' · '+esc(l.url)+'</div></div></div>').join('')
    : '<p class="muted">Nenhum webhook disparado ainda.</p>';
}

async function saveWebhookConfig(){
  try{
    const wh = {
      outgoingUrl: document.getElementById('whOutgoingUrl').value.trim(),
      confirmWhatsappOnPix: document.getElementById('whConfirmWa').checked,
    };
    const outSec = document.getElementById('whOutgoingSecret').value.trim();
    const pixSec = document.getElementById('whPixSecret').value.trim();
    if (outSec) wh.outgoingSecret = outSec;
    if (pixSec) wh.pixWebhookSecret = pixSec;
    DB = await api('/api/local/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({webhooks:wh})});
    document.getElementById('whOutgoingSecret').value = '';
    document.getElementById('whPixSecret').value = '';
    hydrateForms();
    toast('Configurações de Webhook salvas!');
  }catch(e){ toast(e.message, true); }
}

async function testOutgoingWebhook(){
  try{
    const res = await api('/api/local/webhooks/test',{method:'POST'});
    DB = res.state;
    renderWebhookLogs();
    toast(res.result.ok ? 'Webhook de teste entregue (HTTP '+res.result.status+')!' : 'Webhook falhou: ' + (res.result.error || res.result.status), !res.result.ok);
  }catch(e){ toast(e.message, true); }
}

async function checkLocalUpdate(){
  try{
    const res = await api('/api/local/update/check');
    const box = document.getElementById('updateStatusBox');
    if (box) {
      box.innerHTML = res.updateAvailable
        ? '<strong style="color:var(--warn)">Nova versão ' + esc(res.latestVersion) + ' disponível!</strong> (Instalada: ' + esc(res.currentVersion) + ')'
        : 'Versão instalada: <strong class="mono">' + esc(res.currentVersion) + '</strong> · Sistema atualizado (' + esc(res.source) + ').';
    }
    toast('Verificação concluída.');
  }catch(e){ toast(e.message, true); }
}

function applyHashTab(){
  if (!IS_PANEL) return;
  const allowed = ['conexao','chat','crm','mascote','catalogo','followup','config'];
  const h = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  if (allowed.indexOf(h) >= 0) switchTab(h);
}
window.addEventListener('hashchange', applyHashTab);
applyHashTab();
pollStatus();
loadWorkspace();
setInterval(pollStatus, 2500);
setInterval(()=>{ if (IS_PANEL) loadWorkspace(); }, 6000);
</script>
</body>
</html>\`;
}`;
}
