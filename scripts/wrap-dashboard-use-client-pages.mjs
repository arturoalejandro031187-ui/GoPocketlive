// Envuelve dashboard/.../page.tsx con "use client" en Server Component + *Client.tsx (fix Vercel lambda).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const TARGET = process.argv[2]
  ? path.join(ROOT, process.argv[2])
  : path.join(ROOT, 'app', '(app-shell)');

function walkPageTsx(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkPageTsx(p, out);
    else if (e.name === 'page.tsx') out.push(p);
  }
  return out;
}

function toClientExportName(oldName) {
  if (oldName.endsWith('Page')) return oldName.slice(0, -4) + 'Client';
  return `${oldName}Client`;
}

let wrapped = 0;
for (const pagePath of walkPageTsx(TARGET)) {
  let s = fs.readFileSync(pagePath, 'utf8');
  const trimmed = s.trimStart();
  if (!trimmed.startsWith("'use client'")) continue;

  const m = s.match(/export\s+default\s+function\s+(\w+)\s*\(/);
  if (!m) {
    console.warn('Sin export default function:', pagePath);
    continue;
  }
  const oldExport = m[1];
  const newExport = toClientExportName(oldExport);
  const dir = path.dirname(pagePath);
  const clientFile = path.join(dir, `${newExport}.tsx`);
  if (fs.existsSync(clientFile)) {
    console.log('Ya existe', path.relative(ROOT, clientFile));
    continue;
  }

  const newContent = s.replace(
    new RegExp(`export\\s+default\\s+function\\s+${oldExport}\\s*\\(`),
    `export default function ${newExport}(`,
  );
  fs.writeFileSync(clientFile, newContent, 'utf8');

  const relImport = `./${newExport}`;
  const serverPage = `import ${newExport} from '${relImport}';

export const dynamic = 'force-dynamic';

export default function ${oldExport}() {
    return <${newExport} />;
}
`;
  fs.writeFileSync(pagePath, serverPage, 'utf8');
  console.log('Wrapped', path.relative(ROOT, pagePath), '→', path.relative(ROOT, clientFile));
  wrapped++;
}

console.log('\nListo. Archivos envueltos:', wrapped);
