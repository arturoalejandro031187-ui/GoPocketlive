/**
 * Configura TODAS las variables necesarias en el proyecto pocketcash de Vercel.
 * Corrige el fallo de login por variables faltantes (SUPABASE_SERVICE_ROLE_KEY, etc.)
 */
const https = require('https');
const VERCEL_TOKEN = process.argv[2];
if (!VERCEL_TOKEN) { console.error('Falta token'); process.exit(1); }

const PROJECT_ID = 'prj_mwedv56QWnRZPGNA29gkBkVKPxEy'; // pocketcash
const TEAM_ID    = 'team_GmZDGyqFohFnSAWucwqkp5o8';
const ALL_TARGETS = ['production', 'preview', 'development'];

const REQUIRED_ENVS = [
    // Auth compartido (xlnxdzocwgrzqoznmarc) — para auth y supabaseAdmin()
    { key: 'NEXT_PUBLIC_SUPABASE_URL',      value: 'https://xlnxdzocwgrzqoznmarc.supabase.co', type: 'plain' },
    { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzY4NzgyMzY3LCJleHAiOjIwODQzNTgzNjd9.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg', type: 'plain' },
    { key: 'SUPABASE_SERVICE_ROLE_KEY',      value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.17ahxY4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi1', type: 'encrypted' },
    // Ledger (xrvdhczenmpkypolcrwq) — para WalletService y Ledger
    { key: 'POCKETCASH_SUPABASE_URL',        value: 'https://xrvdhczenmpkypolcrwq.supabase.co', type: 'plain' },
    { key: 'POCKETCASH_SERVICE_ROLE_KEY',    value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4ODE0MjM4OH0.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog', type: 'encrypted' },
    // App URL
    { key: 'NEXT_PUBLIC_APP_URL',            value: 'https://www.pocketcash.com.mx', type: 'plain' },
    // Bridge
    { key: 'BRIDGE_SECRET',                 value: 'e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d', type: 'encrypted' },
];

function api(method, path, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = body ? JSON.stringify(body) : null;
        const opts = {
            hostname: 'api.vercel.com', port: 443, path, method,
            headers: { 'Authorization': `Bearer ${VERCEL_TOKEN}`, 'Content-Type': 'application/json', ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}) },
        };
        const req = https.request(opts, res => {
            let d = ''; res.on('data', c => d += c);
            res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); } });
        });
        req.on('error', reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

async function main() {
    console.log('🔧 Configurando todas las vars de pocketcash en Vercel...\n');

    // Obtener todas las existentes
    const listRes = await api('GET', `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}&limit=100`);
    const existing = listRes.body?.envs || [];
    console.log(`📋 Variables actuales: ${existing.length}`);
    existing.forEach(e => console.log(`  - ${e.key} [${e.type}]`));
    console.log('');

    for (const env of REQUIRED_ENVS) {
        const found = existing.filter(e => e.key === env.key);
        
        // Borrar existentes
        for (const ex of found) {
            const del = await api('DELETE', `/v9/projects/${PROJECT_ID}/env/${ex.id}?teamId=${TEAM_ID}`);
            console.log(`  🗑 Borrado ${env.key} (${ex.id}): ${del.status}`);
        }

        // Crear limpio
        const res = await api('POST', `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}`,
            [{ key: env.key, value: env.value, type: env.type, target: ALL_TARGETS }]
        );
        if (res.status >= 400) {
            console.error(`  ❌ ${env.key}: ${JSON.stringify(res.body).substring(0, 200)}`);
        } else {
            const proj = env.value.includes('xlnxdzocwgrzqoznmarc') ? '→ Auth' : 
                         env.value.includes('xrvdhczenmpkypolcrwq') ? '→ Ledger' : '';
            console.log(`  ✅ ${env.key} ${proj}`);
        }
    }

    console.log('\n🚀 Lanzando nuevo deploy...');
    const deps = await api('GET', `/v6/deployments?teamId=${TEAM_ID}&projectId=${PROJECT_ID}&limit=1`);
    const lastDep = deps.body?.deployments?.[0];
    if (!lastDep) { console.error('No hay deploy previo'); return; }
    
    const redeploy = await api('POST', `/v13/deployments?teamId=${TEAM_ID}&forceNew=1`,
        { deploymentId: lastDep.uid, name: 'pocketcash', target: 'production' }
    );
    console.log(`Deploy: HTTP ${redeploy.status} | uid: ${redeploy.body?.uid || 'pendiente'}`);
    if (redeploy.body?.url) console.log(`🌐 URL: https://${redeploy.body.url}`);
}

main().catch(console.error);
