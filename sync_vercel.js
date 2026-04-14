const { execSync } = require('child_process');

// ══════════════════════════════════════════════════
// ARCHITECT VERCEL SYNC: AUTH X LEDGER
// ══════════════════════════════════════════════════

const POCKETCASH_DIR = 'C:\\Users\\ALEJANDRO\\Documents\\pocketcash';
const LIVE_DIR = 'C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL';
const APP_DIR = 'C:\\Users\\ALEJANDRO\\Documents\\Pocket-App';

const AUTH_URL = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
const AUTH_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2VzIiwicmVmIjoieGxhbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg';

const LEDGER_URL = 'https://xrvdhczenmpkypolcrwq.supabase.co';
const LEDGER_SERVICE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2VzIiwicmVmIjoieHJ2ZGhjemVubXBreXBvbGNyd3EiLCJyb2xlIjoic2VydmljZV9yb2xlIiwiaWF0IjoxNzcyNTY2Mzg4LCJleHAiOjIMDg4MTQyMzg4fQ.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog';

const BRIDGE_SECRET = 'e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d';

function push(dir, key, value) {
    console.log(`📡 Pushing ${key} to ${dir}...`);
    try {
        execSync(`vercel env rm ${key} production preview development --yes`, { cwd: dir, stdio: 'ignore' });
    } catch {}
    execSync(`node -e "process.stdout.write('${value}')" | vercel env add ${key} production preview development`, { cwd: dir, stdio: 'inherit', shell: 'powershell.exe' });
}

async function sync() {
    console.log('🚀 Iniciando sincronización de variables en Vercel...');

    // 1. Sincronizar PocketCash
    console.log('--- PocketCash Envs ---');
    push(POCKETCASH_DIR, 'NEXT_PUBLIC_SUPABASE_URL', AUTH_URL);
    push(POCKETCASH_DIR, 'NEXT_PUBLIC_SUPABASE_ANON_KEY', AUTH_ANON);
    push(POCKETCASH_DIR, 'POCKETCASH_SUPABASE_URL', LEDGER_URL);
    push(POCKETCASH_DIR, 'POCKETCASH_SERVICE_ROLE_KEY', LEDGER_SERVICE);
    push(POCKETCASH_DIR, 'BRIDGE_SECRET', BRIDGE_SECRET);

    // 2. Sincronizar Live (Identity)
    console.log('--- Live Envs ---');
    push(LIVE_DIR, 'NEXT_PUBLIC_SUPABASE_URL', AUTH_URL);
    push(LIVE_DIR, 'BRIDGE_SECRET', BRIDGE_SECRET);

    console.log('✨ Sincronización exitosa.');
}

sync().catch(console.error);
