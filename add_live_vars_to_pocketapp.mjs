/**
 * Agrega las variables del proyecto Live (uswmgucdgmdvpyxowjwk) a Vercel pocket-app
 * para que GoPocket Main lea live_extra_hours del mismo DB que GoPocket Live.
 */
import { execSync } from 'child_process';

const CWD = 'c:\\Users\\ALEJANDRO\\Documents\\Pocket-App';

const envs = {
    SUPABASE_URL_LIVE: 'https://uswmgucdgmdvpyxowjwk.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY_LIVE: 'sb_secret_VAqcIZVmznSNrvraQUUZ9Q_XiDEbe3x',
};

for (const [key, value] of Object.entries(envs)) {
    try {
        try {
            execSync(`npx vercel env rm ${key} production --yes --cwd "${CWD}"`, { stdio: 'pipe' });
            console.log(`🗑  Removed: ${key}`);
        } catch (_) {}

        execSync(`npx vercel env add ${key} production --cwd "${CWD}"`, {
            input: value,
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        console.log(`✅ Set ${key}`);
    } catch (e) {
        console.error(`❌ Failed ${key}:`, e.stderr || e.message);
    }
}
