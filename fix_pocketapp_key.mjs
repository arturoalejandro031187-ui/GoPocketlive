/**
 * Reemplaza POCKETCASH_SERVICE_ROLE_KEY en pocket-app con la clave correcta (sb_secret_ format).
 */
import { execSync } from 'child_process';

const CWD = 'c:\\Users\\ALEJANDRO\\Documents\\Pocket-App';
const CORRECT_KEY = 'sb_secret_8om5sZJzmj1447IcD_kxpA_DKQVwuv2';

try {
    execSync(`npx vercel env rm POCKETCASH_SERVICE_ROLE_KEY production --yes --cwd "${CWD}"`, { stdio: 'pipe' });
    console.log('🗑  Removed old POCKETCASH_SERVICE_ROLE_KEY');
} catch (_) {
    console.log('(key was not present or already removed)');
}

try {
    execSync(`npx vercel env add POCKETCASH_SERVICE_ROLE_KEY production --cwd "${CWD}"`, {
        input: CORRECT_KEY,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
    });
    console.log('✅ POCKETCASH_SERVICE_ROLE_KEY updated to sb_secret_ format');
} catch (e) {
    console.error('❌ Failed:', e.stderr || e.message);
}
