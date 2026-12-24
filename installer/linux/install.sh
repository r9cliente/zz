#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "==> ZapSaaSPro - Instalador Linux"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERRO] Node.js 18+ não encontrado. Instale Node.js 20 LTS antes de continuar."
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "[ERRO] Node.js $NODE_MAJOR detectado. É necessário Node.js 18 ou superior."
  exit 1
fi

echo "==> Instalando dependências de produção..."
npm install --omit=dev --no-audit --no-fund

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "==> Arquivo .env criado a partir de .env.example. Preencha suas variáveis antes de iniciar em produção."
fi

echo ""
echo "==> Instalação concluída!"
echo "Para iniciar o servidor: npm start"
echo "Para iniciar com PM2:    pm2 start npm --name zapsaaspro -- start"
