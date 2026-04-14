/**
 * Orquesta validación de keys + migración de perfiles y sesiones hacia Live DB.
 * Uso: npm run migrate:live
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function runNodeScript(relativeName) {
  const scriptPath = path.join(__dirname, relativeName);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: process.cwd(),
      stdio: 'inherit',
      env: process.env,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${relativeName} terminó con código ${code}`));
    });
  });
}

async function main() {
  console.log('\n▶ Paso 1/3: Validar claves Supabase (source + target)\n');
  await runNodeScript('test-keys.mjs');

  console.log('\n▶ Paso 2/3: Migrar perfiles\n');
  await runNodeScript('migrate-profiles.mjs');

  console.log('\n▶ Paso 3/3: Migrar sesiones\n');
  await runNodeScript('migrate-sessions.mjs');

  console.log('\n✅ migrate:live completado.\n');
}

main().catch((err) => {
  console.error('\n❌ migrate:live falló:', err.message);
  process.exit(1);
});
