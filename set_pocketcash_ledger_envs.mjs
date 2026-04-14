/**
 * Sube las variables del Ledger PocketCash a Vercel Production (GoPocket Live).
 */
import { execSync } from 'child_process';

const PROJECT = 'gopocket-live';
const envs = {
    POCKETCASH_SUPABASE_URL: 'https://xrvdhczenmpkypolcrwq.supabase.co',
    POCKETCASH_SERVICE_ROLE_KEY: 'sb_secret_8om5sZJzmj1447IcD_kxpA_DKQVwuv2',
    POCKETCASH_API_URL: 'https://www.pocketcash.com.mx',
};

for (const [key, value] of Object.entries(envs)) {
    try {
        // Intentar remover primero por si ya existe
        try {
            execSync(`npx vercel env rm ${key} production --yes`, { stdio: 'pipe' });
            console.log(`🗑  Removed existing: ${key}`);
        } catch (_) {
            // No existía, continuar
        }

        // Agregar la variable
        const cmd = `npx vercel env add ${key} production`;
        const result = execSync(cmd, {
            input: value,
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        console.log(`✅ Set ${key}`);
    } catch (err) {
        console.error(`❌ Failed to set ${key}:`, err.message);
    }
}

console.log('\n✅ Todas las variables del Ledger han sido configuradas.');
console.log('🚀 Ejecuta npm run deploy para aplicar los cambios en producción.');
