/**
 * Script para subir vars del Ledger PocketCash a Vercel (pocket-app).
 * Usa --cwd para apuntar al proyecto Pocket-App.
 */
import { execSync } from 'child_process';
import path from 'path';

const POCKET_APP_DIR = 'c:\\Users\\ALEJANDRO\\Documents\\Pocket-App';

const envs = {
    POCKETCASH_SUPABASE_URL: 'https://xrvdhczenmpkypolcrwq.supabase.co',
    POCKETCASH_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4ODE0MjM4OH0.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog',
    BRIDGE_SECRET: 'e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d',
};

for (const [key, value] of Object.entries(envs)) {
    try {
        try {
            execSync(`npx vercel env rm ${key} production --yes --cwd "${POCKET_APP_DIR}"`, { stdio: 'pipe' });
            console.log(`🗑  Removed existing: ${key}`);
        } catch (_) { /* no existía */ }

        execSync(`npx vercel env add ${key} production --cwd "${POCKET_APP_DIR}"`, {
            input: value,
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        console.log(`✅ Set ${key}`);
    } catch (err) {
        console.error(`❌ Failed ${key}:`, err.stderr || err.message);
    }
}

console.log('\n✅ Listo. Ahora haz deploy de pocket-app para aplicar los cambios.');
