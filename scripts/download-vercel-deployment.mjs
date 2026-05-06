/**
 * Descarga el árbol de source de un deployment de Vercel (CLI/API) vía REST.
 * Uso:
 *   set VERCEL_TOKEN=tu_token
 *   node scripts/download-vercel-deployment.mjs [prefijo_uid_opcional]
 *
 * Si no pasas argumento, usa el deployment de producción más reciente en READY.
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PROJECT_JSON = join(ROOT, '.vercel', 'project.json');

const token = process.env.VERCEL_TOKEN?.trim();
if (!token) {
  console.error('Falta VERCEL_TOKEN en el entorno. Crea un token en vercel.com/account/tokens y en PowerShell:');
  console.error('  $env:VERCEL_TOKEN="..."');
  console.error('  node scripts/download-vercel-deployment.mjs');
  process.exit(1);
}

const { projectId, orgId: teamId } = JSON.parse(readFileSync(PROJECT_JSON, 'utf8'));
/** Por defecto: el deployment Current que mostraste (producción READY). */
const userPrefix = process.argv[2]?.trim() || 'CDrhr1Je6';

async function api(path, opts = {}) {
  const url = new URL(`https://api.vercel.com${path}`);
  if (teamId) url.searchParams.set('teamId', teamId);
  const r = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      ...opts.headers,
    },
  });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* noop */
  }
  if (!r.ok) {
    const err = json?.error?.message || text || r.statusText;
    throw new Error(`${r.status} ${path}: ${err}`);
  }
  return json;
}

/** Encuentra uid completo del deployment (ej. URL muestra CDrhr1Je6…). */
async function resolveDeploymentUid() {
  if (userPrefix && userPrefix.length > 12) {
    return userPrefix;
  }
  const data = await api(
    `/v6/deployments?projectId=${encodeURIComponent(projectId)}&target=production&limit=25`,
  );
  const list = data.deployments || [];
  for (const d of list) {
    const uid = d.uid || '';
    const state = d.readyState || '';
    if (!uid.startsWith(userPrefix) && !uid.includes(userPrefix)) continue;
    if (state === 'READY') return uid;
  }
  for (const d of list) {
    const uid = d.uid || '';
    if (uid.startsWith(userPrefix) || uid.includes(userPrefix)) return uid;
  }
  if (userPrefix) {
    const hit = list.find((d) => String(d.url || '').includes(userPrefix));
    if (hit) return hit.uid;
  }
  const firstReady = list.find((d) => d.readyState === 'READY');
  if (firstReady) return firstReady.uid;
  throw new Error('No se encontró deployment READY. Pasa el uid completo: node scripts/download-vercel-deployment.mjs dpl_xxx');
}

async function fetchFileTree(deployUid) {
  return api(`/v6/deployments/${encodeURIComponent(deployUid)}/files`);
}

async function fetchFileContent(deployUid, fileUid) {
  const url = new URL(
    `https://api.vercel.com/v8/deployments/${encodeURIComponent(deployUid)}/files/${encodeURIComponent(fileUid)}`,
  );
  if (teamId) url.searchParams.set('teamId', teamId);
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} file ${fileUid}: ${j?.error?.message || r.statusText}`);
  return j;
}

function walkTree(nodes, basePath, out) {
  if (!Array.isArray(nodes)) return;
  for (const n of nodes) {
    const name = n.name || '';
    const p = join(basePath, name).replace(/\\/g, '/');
    if (n.type === 'directory' && n.children) {
      walkTree(n.children, p, out);
    } else if (n.type === 'file' && n.uid) {
      out.push({ path: p, uid: n.uid });
    }
  }
}

const outDir = join(ROOT, 'VERCEL_DEPLOY_DOWNLOAD');
console.log('Resolviendo deployment…');
const deployUid = await resolveDeploymentUid();
console.log('Deployment uid:', deployUid);

console.log('Descargando listado de archivos…');
const tree = await fetchFileTree(deployUid);
const files = [];
walkTree(tree, '', files);
console.log('Archivos a descargar:', files.length);

let ok = 0;
for (const { path: rel, uid } of files) {
  const dest = join(outDir, rel);
  try {
    const j = await fetchFileContent(deployUid, uid);
    const b64 = j?.data;
    if (typeof b64 !== 'string') {
      console.warn('Sin base64:', rel);
      continue;
    }
    const buf = Buffer.from(b64, 'base64');
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, buf);
    ok++;
    if (ok % 100 === 0) console.log(' …', ok);
  } catch (e) {
    console.warn('Fallo:', rel, e.message);
  }
}

console.log('\nListo. Descargados:', ok, 'de', files.length);
console.log('Carpeta:', outDir);
console.log('Para sustituir el proyecto: revisa el contenido y copia encima de la raíz (mejor con backup previo).');
