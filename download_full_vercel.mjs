import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, join } from 'path';

const TOKEN = process.env.VERCEL_TOKEN || '';
if (!TOKEN) {
  console.error('Define VERCEL_TOKEN (token de Vercel) en el entorno antes de ejecutar este script.');
  process.exit(1);
}
const DEPLOY_ID = 'dpl_GAxEAwzYRrNjcauWhqXJxRYtvyDG';
const LOCAL_ROOT = 'c:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL\\VERCEL_RESTORE_LATEST';

let downloaded = 0, errors = 0;

async function fetchVercel(url, retries = 5) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
      if (res.status === 429) {
          const retryAfter = res.headers.get('retry-after') || 1;
          await new Promise(r => setTimeout(r, retryAfter * 1000));
          continue;
      }
      return await res.json();
    } catch (e) {
      if (i === retries - 1) throw e;
      await new Promise(r => setTimeout(r, 1000 * (i + 1))); // exponential backoff
    }
  }
}

async function downloadFile(uid, localPath) {
  try {
    const data = await fetchVercel(`https://api.vercel.com/v8/deployments/${DEPLOY_ID}/files/${uid}`);
    if (data && data.data) {
      const bytes = Buffer.from(data.data, 'base64');
      const dir = dirname(localPath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      writeFileSync(localPath, bytes);
      downloaded++;
      if (downloaded % 100 === 0) console.log(`  Progreso: ${downloaded} archivos descargados...`);
    } else {
        console.warn(`  ⚠️ Sin data: ${localPath}`);
    }
  } catch (e) {
    console.error(`  ❌ ERROR en ${localPath.replace(LOCAL_ROOT, '')}: ${e.message}`);
    errors++;
  }
}

const queue = [];
function processNode(node, currentPath) {
  const nodePath = join(currentPath, node.name);
  if (node.type === 'file' && node.uid) {
    queue.push(() => downloadFile(node.uid, nodePath));
  } else if (node.type === 'directory' && node.children && node.children.length > 0) {
    node.children.forEach(child => processNode(child, nodePath));
  }
}

async function runQueue(concurrency = 5) {
  let active = 0;
  let index = 0;
  return new Promise(resolve => {
    const next = () => {
      if (index >= queue.length && active === 0) return resolve();
      while (active < concurrency && index < queue.length) {
        active++;
        const fn = queue[index++];
        fn().then(() => {
          active--;
          next();
        });
      }
    };
    next();
  });
}

async function main() {
  console.log('📥 Obteniendo árbol COMPLETO de archivos de Vercel...');
  const tree = await fetchVercel(`https://api.vercel.com/v7/deployments/${DEPLOY_ID}/files`);
  
  // No filtramos por 'src', procesamos toda la raíz
  tree.forEach(node => processNode(node, LOCAL_ROOT));
  
  console.log(`📁 Descargando ${queue.length} archivos en lotes para evitar bloqueos...`);
  
  await runQueue(5);

  console.log(`✅ Descargados: ${downloaded}, Errores: ${errors}`);
}

main().catch(e => console.error(e));
