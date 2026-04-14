/**
 * Verifica y rectifica TODAS las vars Supabase en pocketcash de Vercel
 * y lanza un nuevo deploy limpio vía API.
 */
const https = require('https');
const VERCEL_TOKEN = process.argv[2];
if (!VERCEL_TOKEN) { console.error('Falta token'); process.exit(1); }

const PROJECT_ID = 'prj_mwedv56QWnRZPGNA29gkBkVKPxEy';
const TEAM_ID    = 'team_GmZDGyqFohFnSAWucwqkp5o8';

const TARGET_ENVS = [
    { key: 'NEXT_PUBLIC_SUPABASE_URL',      value: 'https://xlnxdzocwgrzqoznmarc.supabase.co',  type: 'plain' },
    { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzY4NzgyMzY3LCJleHAiOjIwODQzNTgzNjd9.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg', type: 'plain' },
];
const ALL_TARGETS = ['production', 'preview', 'development'];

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
    console.log('🔍 Listando variables actuales en pocketcash...');
    const listRes = await api('GET', `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}&limit=100`);
    const allEnvs = listRes.body?.envs || [];
    
    console.log('\n📋 Variables SUPABASE actuales:');
    allEnvs.filter(e => e.key.includes('SUPABASE')).forEach(e => {
        const preview = e.value ? e.value.substring(0, 60) : '[encrypted]';
        console.log(`  ${e.key} [${e.type}] targets=${JSON.stringify(e.target)} id=${e.id}`);
        console.log(`   val: ${preview}`);
    });

    console.log('\n🔧 Aplicando correcciones...');
    for (const env of TARGET_ENVS) {
        const existing = allEnvs.filter(e => e.key === env.key);
        
        // Eliminar todas las instancias
        for (const ex of existing) {
            const del = await api('DELETE', `/v9/projects/${PROJECT_ID}/env/${ex.id}?teamId=${TEAM_ID}`);
            console.log(`  🗑 Eliminado ${ex.id} (${ex.key}): HTTP ${del.status}`);
        }

        // Crear unificada
        const created = await api('POST', `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}`,
            [{ key: env.key, value: env.value, type: env.type, target: ALL_TARGETS }]
        );
        if (created.status >= 400) {
            console.error(`  ❌ Error creando ${env.key}:`, JSON.stringify(created.body).substring(0, 300));
        } else {
            const newId = created.body?.[0]?.id || created.body?.created?.[0]?.id || '?';
            console.log(`  ✅ Creado ${env.key} → xlnxdzocwgrzqoznmarc (id: ${newId})`);
        }
    }

    // Verificación final
    console.log('\n🔍 Verificación final:');
    const verify = await api('GET', `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}&limit=100`);
    verify.body?.envs?.filter(e => e.key.includes('SUPABASE')).forEach(e => {
        const val = e.value ? e.value.substring(0, 55) : '[enc]';
        const ok = val.includes('xlnxdzocwgrzqoznmarc') ? '✅' : (val.includes('xrvdhczenmpkypolcrwq') ? '❌ LEDGER!' : '?');
        console.log(`  ${ok} ${e.key}: ${val}`);
    });

    console.log('\n🚀 Iniciando nuevo deploy de pocketcash...');
    // Obtener último deployment para usar como base
    const deps = await api('GET', `/v6/deployments?teamId=${TEAM_ID}&projectId=${PROJECT_ID}&limit=1`);
    const lastDep = deps.body?.deployments?.[0];
    if (!lastDep) { console.error('No se encontró deployment previo'); return; }
    
    const redeploy = await api('POST', `/v13/deployments?teamId=${TEAM_ID}&forceNew=1`,
        { deploymentId: lastDep.uid, name: 'pocketcash', target: 'production' }
    );
    console.log(`Deploy iniciado: HTTP ${redeploy.status} | uid: ${redeploy.body?.uid || '?'}`);
    if (redeploy.body?.url) console.log(`URL: https://${redeploy.body.url}`);
}

main().catch(console.error);
