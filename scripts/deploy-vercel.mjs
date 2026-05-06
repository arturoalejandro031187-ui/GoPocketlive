/**
 * Deploy a Vercel SIEMPRE desde la carpeta canónica (disco C: donde Cursor edita),
 * aunque ejecutes `npm run deploy` desde una copia en D: u otra unidad.
 *
 * Config: archivo `deploy-canonical-root.txt` en la raíz del repo (gitignored)
 *         o variable de entorno GOPOCKET_LIVE_ROOT
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

const isPreview = process.argv.includes('--preview');
const cwdWhereYouRanNpm = process.cwd();
const configPath = join(cwdWhereYouRanNpm, 'deploy-canonical-root.txt');

let targetRoot = null;

if (existsSync(configPath)) {
    const text = readFileSync(configPath, 'utf8');
    for (const line of text.split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        targetRoot = t;
        break;
    }
}

if (!targetRoot && process.env.GOPOCKET_LIVE_ROOT) {
    targetRoot = process.env.GOPOCKET_LIVE_ROOT.trim();
}

if (!targetRoot) {
    // Sin config: permitir solo si la carpeta actual ya está en C: (donde suele estar el proyecto real)
    if (/^[cC]:[\\/]/.test(cwdWhereYouRanNpm)) {
        targetRoot = cwdWhereYouRanNpm;
    }
}

if (!targetRoot) {
    console.error('\n❌ DEPLOY BLOQUEADO');
    console.error('   Carpeta desde la que ejecutaste npm:', cwdWhereYouRanNpm);
    console.error('   Eso NO es disco C:. Vercel subiría la copia de D: (u otra unidad), no los archivos que edita Cursor en C:.\n');
    console.error('   Solución (elige una):\n');
    console.error('   A) En ESTA carpeta (D:), crea el archivo: deploy-canonical-root.txt');
    console.error('      con UNA línea: la ruta absoluta al proyecto en C:, por ejemplo:');
    console.error('      C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL\n');
    console.error('   B) PowerShell antes de deploy:');
    console.error('      $env:GOPOCKET_LIVE_ROOT="C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL"\n');
    console.error('   C) Abre terminal en la carpeta de C: y ejecuta npm run deploy ahí.\n');
    process.exit(1);
}

const normalized = targetRoot.replace(/[/\\]+$/, '');
const pkg = join(normalized, 'package.json');
if (!existsSync(pkg)) {
    console.error('❌ No hay package.json en la ruta canónica:', normalized);
    process.exit(1);
}

// vercel@latest: tokens vcp_* y sesión actual fallan con la CLI 33.x de `npx vercel`.
const vercelArgs = isPreview ? ['vercel@latest', '--yes'] : ['vercel@latest', '--prod', '--yes'];
console.log('\n📦 Vercel deploy desde (canónico):', normalized);
console.log('   (ejecutaste npm desde:', cwdWhereYouRanNpm + ')\n');

const result = spawnSync('npx', vercelArgs, {
    cwd: normalized,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env },
});

process.exit(result.status === null ? 1 : result.status);
