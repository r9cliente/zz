# Guia de Deploy em VPS / Nuvem (HTTPS + Telemetria + `/site` + `/fatura`)

Este guia coloca o **ConsorcioBot Pro** 24/7 na nuvem (Ubuntu 22.04/24.04) para servir:
- `/site` — Loja comercial + checkout PIX/Cartão + upgrade de adicionais (`addon_upgrade`)
- `/api/telemetry/heartbeat` — Central Super Admin de licenças para clientes com instalador `.exe`
- `/fatura/:id` — Faturas públicas com QR Code PIX, Boleto FEBRABAN e download PDF A4
- `/api/billing/webhook/mercadopago` e `/api/billing/webhook/asaas` — Webhooks com baixa automática

## 1. Pré-requisitos na VPS
1. VPS Linux com pelo menos **2 vCPU / 4 GB RAM** (Chromium + IA + Puppeteer).
2. Domínio apontado (registro `A`) para o IP da VPS (ex.: `app.suacorretora.com.br`).
3. Docker e Docker Compose instalados:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```

## 2. Subir o Servidor Mestre (Super Admin + Loja + Painel)
```bash
git clone <seu-repositorio> consorciobot
cd consorciobot
cp .env.example .env
docker compose up -d --build
```

## 3. Ativar HTTPS Automático (Caddy)
1. Edite [`Caddyfile.example`](Caddyfile.example) trocando `app.seudominio.com.br` pelo seu domínio real.
2. Descomente o bloco `caddy:` e `volumes:` em [`docker-compose.yml`](docker-compose.yml).
3. Execute:
   ```bash
   docker compose up -d
   ```

## 4. Configuração pós-deploy no Painel
1. Acesse `https://app.seudominio.com.br/painel`, inicialize o **Super Admin** e salve sua Chave Mestra.
2. Em **Super Admin > Loja `/site`**: informe `publicBaseUrl = https://app.seudominio.com.br` para que os instaladores `.exe` baixados pelos compradores já venham apontando para seu domínio HTTPS.
3. Para webhooks automáticos de faturas:
   - Mercado Pago: `https://app.seudominio.com.br/api/billing/webhook/mercadopago` (ou `/api/superadmin/billing/webhook/mercadopago`)
   - Asaas: `https://app.seudominio.com.br/api/billing/webhook/asaas` + header `asaas-access-token` com o Token Webhook configurado em **Faturas & PIX > Configurações**.

## 5. Backups & Atualizações
- Use **Configurações > Backup Criptografado** para baixar snapshots `.cbbackup` (protegidos por senha AES-256-GCM).
- Clientes com `.exe` local podem verificar e aplicar atualizações direto em **Configurações > Atualização do Sistema** apontando para a central.
