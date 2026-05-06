import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, join } from 'path';

const TOKEN = 'vcp_5goasGYBGhe75FygAN5NjLPsgMnlRFTzmCcsUrpkvHyCaKlkbB2MXR5h';
const DEPLOY_ID = 'dpl_CDrhr1Je6MVc73qyrPpsbnBNpUWd';
const LOCAL_ROOT = 'c:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL\\VERCEL_SOURCE_ONLY';

let downloaded = 0, errors = 0;

async function fetchVercel(url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  return res.json();
}

async function downloadFile(uid, localPath) {
  try {
    const data = await fetchVercel(
      `https://api.vercel.com/v8/deployments/${DEPLOY_ID}/files/${uid}`
    );
    if (data && data.data) {
      const bytes = Buffer.from(data.data, 'base64');
      const dir = dirname(localPath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      writeFileSync(localPath, bytes);
      downloaded++;
    }
  } catch (e) {
    console.error(`  ❌ ERROR en ${localPath.replace(LOCAL_ROOT, '')}: ${e.message}`);
    errors++;
  }
}

function processNode(node, currentPath) {
  const nodePath = join(currentPath, node.name);
  if (node.type === 'file' && node.uid) {
    return downloadFile(node.uid, nodePath);
  } else if (node.type === 'directory' && node.children && node.children.length > 0) {
    return Promise.all(
      node.children.map(child => processNode(child, nodePath))
    );
  }
  return Promise.resolve();
}

async function main() {
  console.log('📥 Obteniendo árbol de archivos de Vercel (Puro)...');
  const tree = await fetchVercel(`https://api.vercel.com/v7/deployments/${DEPLOY_ID}/files`);
  const srcDir = tree.find(n => n.name === 'src');
  
  if (!srcDir) {
    console.error('ERROR: No se encontró src en Vercel');
    process.exit(1);
  }

  console.log(`📁 Descargando ${srcDir.children.length} archivos raíz y subcarpetas... (Esto tomará un minuto)`);
  
  await Promise.all(
    srcDir.children.map(node => processNode(node, LOCAL_ROOT))
  );

  console.log(`✅ Descargados: ${downloaded}, Errores: ${errors}`);
}

main().catch(e => console.error(e));
