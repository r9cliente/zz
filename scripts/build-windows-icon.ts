import fs from 'node:fs';
import path from 'node:path';
import { getZapSaaSProWindowsIconSet } from '../src/server/windowsIconBuilder.ts';

async function main() {
  const outArg = process.argv[2];
  if (!outArg) {
    throw new Error('Uso: node node_modules/tsx/dist/cli.mjs scripts/build-windows-icon.ts <caminho-saida.ico>');
  }
  const outPath = path.resolve(outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const iconSet = await getZapSaaSProWindowsIconSet();
  if (!iconSet.icoBuffer || iconSet.icoBuffer.length === 0) {
    throw new Error('Buffer do ícone zapsaaspro.ico gerado está vazio.');
  }
  fs.writeFileSync(outPath, iconSet.icoBuffer);
  console.log(`Generated ${outPath} (${iconSet.icoBuffer.length} bytes, ${iconSet.entries.length} sizes)`);
}

main().catch((err) => {
  console.error('Erro ao gerar zapsaaspro.ico:', err);
  process.exit(1);
});
