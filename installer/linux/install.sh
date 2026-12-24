#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "==> ZapSaaSPro - Instalador Universal Linux (Hardware Lock + Assinatura Digital)"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERRO] Node.js 18+ não encontrado. Instale Node.js 20 LTS antes de continuar."
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "[ERRO] Node.js $NODE_MAJOR detectado. É necessário Node.js 18 ou superior."
  exit 1
fi

compute_hw_hash() {
  local raw=""
  if [ -r /etc/machine-id ]; then raw="${raw}mid:$(cat /etc/machine-id)|"; fi
  if [ -r /sys/class/dmi/id/product_uuid ]; then raw="${raw}uuid:$(cat /sys/class/dmi/id/product_uuid)|"; fi
  raw="${raw}host:$(hostname)|arch:$(uname -m)"
  printf '%s' "$raw" | tr '[:upper:]' '[:lower:]' | node -e "const c=require('crypto'),s=require('fs').readFileSync(0,'utf8');console.log(c.createHash('sha256').update(s).digest('hex'));"
}

HW_HASH="$(compute_hw_hash)"
HW_PREVIEW="HW-$(echo "${HW_HASH:0:6}" | tr '[:lower:]' '[:upper:]')••••$(echo "${HW_HASH:60:4}" | tr '[:lower:]' '[:upper:]')"
echo "==> Marcação de hardware calculada: $HW_PREVIEW"

echo "==> Instalando dependências de produção..."
npm install --omit=dev --no-audit --no-fund

mkdir -p .data
LICENSE_SERVER="${ZAPSAASPRO_LICENSE_SERVER_URL:-}"
INSTALLER_VER="1.0.0"
if [ -f "build-info.json" ]; then
  INSTALLER_VER="$(node -p "JSON.parse(require('fs').readFileSync('build-info.json','utf8')).version || '1.0.0'")"
  if [ -z "$LICENSE_SERVER" ]; then
    LICENSE_SERVER="$(node -p "JSON.parse(require('fs').readFileSync('build-info.json','utf8')).licenseServerUrl || ''")"
  fi
fi

if [ -n "$LICENSE_SERVER" ]; then
  ACTIVATE_URL="${LICENSE_SERVER%/}/api/trial/activate"
  echo "==> Ativando licença de teste única em $ACTIVATE_URL ..."
  RESP="$(node -e "
    fetch(process.argv[1], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hardwareFingerprint: process.argv[2],
        platform: 'linux',
        machineLabel: process.argv[3],
        installerVersion: process.argv[4]
      })
    }).then(async (r) => {
      const txt = await r.text();
      if (!r.ok) { console.error(txt); process.exit(1); }
      console.log(txt);
    }).catch((e) => { console.error(e.message); process.exit(1); });
  " "$ACTIVATE_URL" "$HW_HASH" "$(hostname)" "$INSTALLER_VER")"
  printf '%s\n' "$RESP" > .data/trial-certificate.json
  echo "==> Licença de teste única ativada e assinada digitalmente (Ed25519)!"
else
  echo "==> Aviso: defina ZAPSAASPRO_LICENSE_SERVER_URL para ativar a licença de teste única online."
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "==> Arquivo .env criado a partir de .env.example. Preencha suas variáveis antes de iniciar em produção."
fi

echo ""
echo "==> Instalação concluída!"
echo "Para iniciar o servidor: npm start"
echo "Para iniciar com PM2:    pm2 start npm --name zapsaaspro -- start"
