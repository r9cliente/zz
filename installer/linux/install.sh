#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# When invoked from installer/linux/, step up to project root if package.json lives there
if [ ! -f "$APP_DIR/package.json" ] && [ -f "$APP_DIR/../../package.json" ]; then
  APP_DIR="$(cd "$APP_DIR/../.." && pwd)"
fi
cd "$APP_DIR"

echo "==> ZapSaaSPro - Instalador Universal Linux/macOS (Dependências Completas + Hardware Lock + Telemetria)"

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

install_system_deps() {
  echo "==> Verificando e instalando dependências do sistema (curl, git, ffmpeg, ca-certificates, build tools)..."
  if command -v apt-get >/dev/null 2>&1; then
    $SUDO apt-get update -y
    $SUDO apt-get install -y curl git ffmpeg ca-certificates gnupg jq python3 make g++
  elif command -v dnf >/dev/null 2>&1; then
    $SUDO dnf install -y curl git ffmpeg ca-certificates gnupg2 jq python3 make gcc-c++ || \
      $SUDO dnf install -y curl git ca-certificates jq python3 make gcc-c++
  elif command -v yum >/dev/null 2>&1; then
    $SUDO yum install -y curl git ca-certificates jq python3 make gcc-c++
  elif command -v apk >/dev/null 2>&1; then
    $SUDO apk add --no-cache curl git ffmpeg ca-certificates jq python3 make g++ bash
  elif command -v pacman >/dev/null 2>&1; then
    $SUDO pacman -Sy --noconfirm curl git ffmpeg ca-certificates jq python make gcc
  elif command -v brew >/dev/null 2>&1; then
    brew install curl git ffmpeg jq || true
  fi
}

install_node_20() {
  local need_node=0
  if ! command -v node >/dev/null 2>&1; then
    need_node=1
  else
    local major
    major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "$major" -lt 18 ]; then
      need_node=1
    fi
  fi

  if [ "$need_node" -eq 0 ]; then
    echo "==> [OK] Node.js $(node -v) já instalado."
    return 0
  fi

  echo "==> Instalando Node.js 20 LTS automaticamente..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO bash -
    $SUDO dnf install -y nodejs
  elif command -v apk >/dev/null 2>&1; then
    $SUDO apk add --no-cache nodejs npm
  elif command -v pacman >/dev/null 2>&1; then
    $SUDO pacman -Sy --noconfirm nodejs npm
  elif command -v brew >/dev/null 2>&1; then
    brew install node@20
  else
    echo "[ERRO] Não foi possível instalar o Node.js 20 LTS automaticamente. Instale manualmente e tente novamente."
    exit 1
  fi
  echo "==> [OK] Node.js $(node -v) instalado."
}

install_system_deps
install_node_20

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

echo "==> Instalando TODAS as dependências do projeto (npm)..."
if [ -f "package-lock.json" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

echo "==> Verificando integridade dos módulos principais..."
VERIFY_JS="const mods=['express','dotenv','qrcode','pino','@whiskeysockets/baileys','@google/genai','firebase','sharp']; Promise.all(mods.map(m=>import(m))).then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1);});"
if ! node --input-type=module -e "$VERIFY_JS"; then
  echo "==> Recompilando módulos nativos (sharp)..."
  npm rebuild sharp --no-audit --no-fund
  node --input-type=module -e "$VERIFY_JS"
fi
echo "==> [OK] Todos os módulos principais validados."

# Ensure PM2 is available for daemon execution
if ! command -v pm2 >/dev/null 2>&1; then
  echo "==> Instalando PM2 globalmente (opcional para execução contínua)..."
  $SUDO npm install -g pm2 --no-audit --no-fund || npm install -g pm2 --no-audit --no-fund || \
    echo "[AVISO] PM2 não instalado globalmente; você pode usar 'npm start' ou './node_modules/.bin/pm2'."
fi

# Compile frontend & backend if dist/index.js is missing
if [ ! -f "dist/index.js" ]; then
  echo "==> Compilando frontend e backend (npm run build)..."
  npm run build
fi

mkdir -p .data sessions uploads media logs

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
  echo "==> Ativando licença de teste única e enviando telemetria para $ACTIVATE_URL ..."
  RESP="$(node -e "
    const os = require('os');
    const fs = require('fs');
    let diskFreeGb = 0;
    try {
      const s = fs.statfsSync('/');
      diskFreeGb = Math.round(((s.bavail * s.bsize) / (1024 ** 3)) * 10) / 10;
    } catch {}
    const payload = {
      hardwareFingerprint: process.argv[2],
      platform: os.platform() === 'darwin' ? 'macos' : 'linux',
      machineLabel: os.hostname(),
      installerVersion: process.argv[3],
      contact: {
        companyName: process.env.ZAPSAASPRO_COMPANY_NAME || '',
        contactName: process.env.ZAPSAASPRO_CONTACT_NAME || '',
        email: process.env.ZAPSAASPRO_CONTACT_EMAIL || '',
        phone: process.env.ZAPSAASPRO_CONTACT_PHONE || '',
        cityState: process.env.ZAPSAASPRO_CITY_STATE || '',
        segment: process.env.ZAPSAASPRO_SEGMENT || ''
      },
      telemetry: {
        osVersion: os.type() + ' ' + os.release(),
        arch: os.arch(),
        cpuModel: (os.cpus()[0] && os.cpus()[0].model) || '',
        cpuCores: os.cpus().length,
        ramTotalGb: Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10,
        diskFreeGb,
        nodeVersion: process.version,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        locale: Intl.DateTimeFormat().resolvedOptions().locale || '',
        installSource: process.env.ZAPSAASPRO_INSTALL_SOURCE || 'linux-installer'
      }
    };
    fetch(process.argv[1], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(async (r) => {
      const txt = await r.text();
      if (!r.ok) { console.error(txt); process.exit(1); }
      console.log(txt);
    }).catch((e) => { console.error(e.message); process.exit(1); });
  " "$ACTIVATE_URL" "$HW_HASH" "$INSTALLER_VER")"
  printf '%s\n' "$RESP" | node -e "
    const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
    const out = {
      licenseServerUrl: process.argv[1].replace(/\/+$/, ''),
      hardwareHash: process.argv[2],
      record: d.record,
      certificate: d.certificate
    };
    require('fs').writeFileSync('.data/trial-certificate.json', JSON.stringify(out, null, 2));
  " "$LICENSE_SERVER" "$HW_HASH"
  echo "==> Licença de teste única ativada, assinada (Ed25519) e telemetria registrada no mapa!"
else
  echo "==> Aviso: defina ZAPSAASPRO_LICENSE_SERVER_URL para ativar a licença de teste única online."
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "==> Arquivo .env criado a partir de .env.example. Preencha suas variáveis antes de iniciar em produção."
fi

echo ""
echo "==> Instalação completa concluída!"
echo "Para iniciar o servidor: npm start"
echo "Para iniciar com PM2:    pm2 start npm --name zapsaaspro -- start"
