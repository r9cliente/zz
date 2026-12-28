<div align="center">

# ⚡ ZapSaaSPro

### Plataforma Multi-Tenant de WhatsApp com IA, CRM Kanban, Catálogo Inteligente & Agente Desktop

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0f172a)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-5-0f172a?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore_%26_Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=0f172a)](https://firebase.google.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](./Dockerfile)
[![Licença Proprietária](https://img.shields.io/badge/Licen%C3%A7a-Propriet%C3%A1ria%20%2F%20Comercial-b91c1c?style=for-the-badge)](#licenca)

<p align="center">
  <a href="#recursos">Recursos</a> •
  <a href="#arquitetura">Arquitetura</a> •
  <a href="#stack">Stack</a> •
  <a href="#execucao">Como Executar</a> •
  <a href="#configuracao">Configuração</a> •
  <a href="#deploy">Deploy</a> •
  <a href="#testes">Testes</a>
</p>

</div>

---

## 📌 Visão Geral

O **ZapSaaSPro** é uma plataforma SaaS completa para automação comercial e atendimento inteligente no **WhatsApp**. Projetada para operar múltiplos clientes (**multi-tenant**) com isolamento rigoroso de dados e credenciais, ela reúne criação guiada de agentes de IA, atendimento multimodal (texto, áudio e imagem), CRM em Kanban, catálogo inteligente com consulta a estoque externo, cobrança PIX automatizada, webhooks personalizáveis e empacotamento de agente desktop Windows (`.exe`) com ícone na bandeja do sistema.

---

<a id="recursos"></a>
## ✨ Recursos Principais

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🤖 Agentes de IA Multinicho</h3>
      <ul>
        <li>Criação assistida de agentes especializados por segmento em menos de 2 minutos.</li>
        <li>Suporte híbrido a provedores de IA (<strong>Gemini</strong> e <strong>OpenAI</strong>) com roteamento inteligente.</li>
        <li>Atendimento multimodal 24/7: compreensão de texto, áudio e envio/busca por foto de produtos.</li>
        <li>Divisão humanizada de mensagens e intervenção humana em 1 clique direto no inbox.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>📊 CRM Kanban, Inbox & Propostas</h3>
      <ul>
        <li>Pipeline personalizável (2 a 10 etapas) com métricas de funil e movimentação fluida de leads.</li>
        <li>Simulador de propostas comerciais e acompanhamento de histórico completo por contato.</li>
        <li>Sequências de <strong>Follow-up automático</strong>, campanhas de disparo e galeria de templates.</li>
        <li>Listas de permissão, bloqueio e regras de horário por empresa.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🛒 Catálogo & Estoque Externo</h3>
      <ul>
        <li>Catálogo inteligente com ranking de produtos e correspondência visual por foto.</li>
        <li>Conexão em tempo real a estoques externos via <strong>API REST</strong> para consulta de similares e pedidos sob encomenda.</li>
        <li>Fallback automático por varredura de vitrine virtual via <strong>Axios</strong> quando o fornecedor não expõe API.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>💳 PIX, Webhooks & Agente Windows</h3>
      <ul>
        <li>Cobrança instantânea via PIX com conciliação automática (Mercado Pago & Stripe).</li>
        <li>Disparo de <strong>webhooks personalizáveis</strong> diretamente pelo painel com validação criptográfica.</li>
        <li>Gerador de instalador Windows (<code>.exe</code>) ofuscado, pré-configurado com serial/licença e execução em segundo plano na bandeja.</li>
      </ul>
    </td>
  </tr>
</table>

---

<a id="arquitetura"></a>
## 🏗 Arquitetura

```mermaid
flowchart TB
    subgraph Client["🖥️ Interface Web (React 19 + Vite + Tailwind CSS 4)"]
        LP["Landing Page & Onboarding"]
        CRM["CRM Kanban, Inbox & Simulador"]
        AIUI["Studio de Agentes, Catálogo & Webhooks"]
    end

    subgraph Server["⚙️ Backend API & Workers (Node.js + Express 5 + TypeScript)"]
        API["REST API & Auth Guard"]
        WA["WhatsApp Engine (Baileys)"]
        AIR["AI Router (Gemini / OpenAI)"]
        STOCK["External Stock API + Axios Scanner"]
        WH["Webhook Dispatcher & Billing"]
        EXE["Windows .exe Packager"]
    end

    subgraph Infra["☁️ Serviços & Persistência"]
        FB["Firebase Auth & Firestore"]
        PAY["Mercado Pago / Stripe / PIX"]
        EXT["Lojas & APIs de Fornecedores"]
    end

    Client <--> API
    API --> WA
    API --> AIR
    API --> STOCK
    API --> WH
    API --> EXE
    API <--> FB
    WH <--> PAY
    STOCK <--> EXT
```

---

<a id="stack"></a>
## 🛠 Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons, Motion, Recharts |
| **Backend** | Node.js 18+, Express 5, TypeScript (`tsx` / `tsup`), Pino, Axios |
| **WhatsApp & Mídia** | `@whiskeysockets/baileys`, `qrcode`, `sharp` |
| **Inteligência Artificial** | `@google/genai` (Gemini), `openai` (Assistants & Chat API) |
| **Autenticação & Dados** | Firebase Auth, Cloud Firestore (com regras validadas) |
| **Infraestrutura & Deploy** | Docker, Docker Compose, Caddy (HTTPS automático), PM2 |

---

## 📁 Estrutura do Projeto

```text
.
├── src/
│   ├── index.ts                 # Ponto de entrada do servidor Express + Vite
│   ├── client/                  # Aplicação React (páginas, componentes, hooks e estilos)
│   │   ├── App.tsx
│   │   ├── components/          # Views do CRM, Inbox, Webhooks, Catálogo, Studio e Modais
│   │   └── index.css            # Tokens de design e estilos Tailwind CSS 4
│   ├── server/                  # Serviços de backend
│   │   ├── aiRouter.ts          # Roteador de provedores de IA (Gemini / OpenAI)
│   │   ├── whatsapp.ts          # Conexão e gerenciamento de sessões Baileys
│   │   ├── webhookDispatcher.ts # Disparo e assinatura de webhooks customizáveis
│   │   ├── storefrontScanner.ts # Varredura de catálogo/estoque externo via Axios
│   │   ├── windowsPeExeBuilder.ts # Empacotamento do instalador desktop Windows (.exe)
│   │   ├── envManager.ts        # Gerenciamento seguro de variáveis de ambiente
│   │   ├── keyVault.ts          # Criptografia de chaves por tenant
│   │   └── billing.ts           # Faturamento, licenças e conciliação PIX
│   └── shared/                  # Domínio puro, validações e testes unitários (*.test.ts)
├── public/                      # Assets estáticos
├── supabase/                    # Migrações/esquemas opcionais de suporte
├── firestore.rules              # Regras de segurança do Cloud Firestore
├── Dockerfile & docker-compose.yml
├── Caddyfile.example            # Proxy reverso com SSL automático
└── DEPLOY-VPS.md                # Guia completo de publicação em VPS Linux
```

---

<a id="execucao"></a>
## 🚀 Como Executar

### Pré-requisitos

- **Node.js** `>= 18.0.0`
- **npm** (ou **Bun**)
- Chave de API do **Google Gemini** e/ou **OpenAI**

### 1. Clonar e instalar dependências

```bash
git clone https://github.com/SEU-USUARIO/zapsaaspro.git
cd zapsaaspro
npm install
```

### 2. Configurar variáveis de ambiente

Copie o arquivo de exemplo e preencha suas credenciais (ou execute o assistente interativo):

```bash
cp .env.example .env
# Opcional: assistente interativo no terminal
npm run config
```

### 3. Iniciar em modo de desenvolvimento

```bash
npm run dev
```

A aplicação estará disponível em **`http://localhost:3000`**.

### 4. Build de produção

```bash
npm run build
npm start
```

> **💡 Dica para Windows:** O repositório também inclui atalhos prontos na raiz (`INSTALAR.bat`, `INICIAR.bat`, `ATUALIZAR.bat`, `PARAR.bat` e `DESINSTALAR.bat`) para facilitar a operação em estações locais.

---

<a id="configuracao"></a>
## 🔐 Variáveis de Ambiente

Todas as variáveis suportadas estão documentadas em [`.env.example`](./.env.example).

<details>
<summary><strong>Clique para expandir a tabela completa de variáveis</strong></summary>

<br />

| Grupo | Variável | Descrição |
| :--- | :--- | :--- |
| **Servidor** | `NODE_ENV`, `PORT` | Ambiente (`development` / `production`) e porta HTTP (padrão `3000`). |
| **IA (Gemini / OpenAI)** | `AI_SELECTED`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_PROMPT`, `OPENAI_KEY`, `OPENAI_ASSISTANT`, `OPENAI_MODEL` | Seleção do provedor padrão, credenciais, modelos e prompt base dos agentes. |
| **WhatsApp & Nicho** | `SESSIONS`, `BOT_NICHE` | Sessões ativas do WhatsApp e nicho padrão de inicialização. |
| **Firebase & Segurança** | `FIREBASE_PROJECT_ID`, `TENANT_KEY_ENCRYPTION_SECRET`, `LICENSE_REQUIRED`, `LICENSE_KEY`, `LICENSE_GRACE_HOURS` | Projeto Firestore, chave de criptografia do cofre de credenciais e política de licenciamento. |
| **Pagamentos & Webhooks** | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `PIX_WEBHOOK_SECRET` | Integração de cobranças recorrentes, PIX instantâneo e validação de assinaturas de webhook. |
| **Integrações Opcionais** | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN` | Armazenamento complementar e automação de releases/atualizações. |

</details>

---

<a id="deploy"></a>
## 🐳 Deploy em Produção

O projeto está pronto para subir em qualquer VPS Linux com **Docker Compose** e **HTTPS automático via Caddy**:

```bash
cp .env.example .env
docker compose up -d --build
```

Para configurar domínio próprio, TLS automático com [`Caddyfile.example`](./Caddyfile.example), webhooks públicos e backups criptografados, consulte o guia detalhado em **[`DEPLOY-VPS.md`](./DEPLOY-VPS.md)**.

---

<a id="testes"></a>
## 🧪 Testes e Qualidade

O núcleo de regras de negócio (`src/shared/*`), o empacotador Windows e as regras do Firestore contam com suíte de testes automatizados utilizando o test runner nativo do Node (`node:test`) via `tsx`:

| Comando | Ação |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento (Express + Vite) na porta `3000`. |
| `npm run lint` | Executa a verificação estática de tipos com `tsc --noEmit`. |
| `npm test` | Roda toda a suíte de testes unitários de domínio, webhooks, segurança e Firestore rules. |
| `npm run build` | Compila o frontend (Vite) e o servidor ESM (tsup) em `dist/`. |
| `npm start` | Executa o bundle compilado em modo de produção. |

---

## 🛡️ Segurança

- **Isolamento Multi-Tenant:** Acesso segregado por tenant com validação no backend e regras declarativas em [`firestore.rules`](./firestore.rules).
- **Proteção de Credenciais:** Chaves sensíveis de API e webhooks nunca são expostas no cliente e utilizam armazenamento protegido em servidor.
- **Auditoria Contínua:** Consulte [`security_spec.md`](./security_spec.md) para detalhes sobre controles de acesso, proteção SSRF e práticas de hardening adotadas.

---

<a id="licenca"></a>
## 📄 Licença

**Software Proprietário — Todos os direitos reservados.**

Este projeto, seu código-fonte, instaladores, pacotes e recursos visuais são de uso **exclusivo de clientes e assinantes com licença comercial ativa e paga** emitida pela **ZapSaaSPro**.

Sem uma licença paga vigente ou autorização expressa por escrito do titular, é estritamente proibido copiar, redistribuir, revender, sublicenciar, adaptar, publicar, compartilhar ou contornar os mecanismos de licenciamento e proteção do software.

Consulte o arquivo [`LICENSE`](./LICENSE) para os termos completos.

<div align="center">
  <br />
  <sub>Feito com ⚡ pelo time <strong>ZapSaaSPro</strong></sub>
</div>
