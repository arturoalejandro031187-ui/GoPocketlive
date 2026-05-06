/**
 * Compara la raíz del repo con VERCEL_DEPLOY_DOWNLOAD/src (lo bajado de Vercel API).
 * Omite .next-dev y node_modules. Usa SHA256.
 */
import { createHash } from 'crypto';
import { readdirSync, readFileSync, statSync, existsSync } from 'fs';
import { join, relative } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DL = join(ROOT, 'VERCEL_DEPLOY_DOWNLOAD', 'src');

const SKIP_DIR = new Set(['.next-dev', 'node_modules', '.git', '.next']);

function sha256File(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

/** Lista archivos bajo dir, paths relativos a dir, con / */
function walkFiles(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIR.has(name.name)) continue;
    const p = join(dir, name.name);
    if (name.isDirectory()) {
      walkFiles(p, base, out);
    } else {
      out.push(relative(base, p).split('\\').join('/'));
    }
  }
  return out;
}

if (!existsSync(DL)) {
  console.error('No existe', DL);
  process.exit(2);
}

const rels = walkFiles(DL);
let same = 0;
let diff = 0;
let missingLocal = 0;
let readErr = 0;
const samples = [];

for (const rel of rels) {
  const a = join(DL, rel);
  const b = join(ROOT, rel);
  if (!existsSync(b)) {
    missingLocal++;
    if (samples.length < 15) samples.push({ rel, issue: 'falta_en_local' });
    continue;
  }
  try {
    const ha = sha256File(a);
    const hb = sha256File(b);
    if (ha === hb) same++;
    else {
      diff++;
      if (samples.length < 15) samples.push({ rel, issue: 'distinto_hash' });
    }
  } catch {
    readErr++;
  }
}

console.log(JSON.stringify({
  deployment_download_src: DL.replace(/\\/g, '/'),
  archivos_en_descarga: rels.length,
  iguales_sha256: same,
  distintos: diff,
  faltan_en_raiz_proyecto: missingLocal,
  errores_lectura: readErr,
  muestra_problemas: samples,
}, null, 2));

if (missingLocal === 0 && diff === 0 && readErr === 0 && rels.length > 0) {
  console.log('\nRESULTADO: la raíz del proyecto coincide byte-a-byte con VERCEL_DEPLOY_DOWNLOAD/src (archivos comparados).');
  process.exit(0);
}
console.log('\nRESULTADO: NO coincide del todo — revisa muestra_problemas.');
process.exit(1);
