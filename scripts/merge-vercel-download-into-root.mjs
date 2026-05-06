/**
 * Copia VERCEL_DEPLOY_DOWNLOAD/src/* sobre la raíz del repo (mismo layout que subió la CLI).
 * Omite .next-dev (basura local) y no pisa .env.local si ya existe.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'VERCEL_DEPLOY_DOWNLOAD', 'src');

if (!existsSync(SRC)) {
  console.error('No existe', SRC, '— primero termina: node scripts/download-vercel-deployment.mjs');
  process.exit(1);
}

const skipNames = new Set(['.next-dev', 'node_modules', '.git']);
const children = readdirSync(SRC, { withFileTypes: true });

for (const ent of children) {
  if (skipNames.has(ent.name)) continue;
  const from = join(SRC, ent.name);
  const to = join(ROOT, ent.name);
  console.log(ent.isDirectory() ? 'DIR ' : 'FILE', ent.name);
  if (ent.name === '.env.local' && existsSync(to)) {
    console.log('  (conservo tu .env.local actual)');
    continue;
  }
  cpSync(from, to, { recursive: true, force: true });
}

console.log('\nListo. Ejecuta: npm run build');
