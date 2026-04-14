/**
 * Corrige NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY
 * en el proyecto pocketcash de Vercel.
 * 
 * Problema: apuntaban al Ledger (xrvdhczenmpkypolcrwq) — sin Google OAuth.
 * Corrección: apuntar al Auth compartido (xlnxdzocwgrzqoznmarc) — con Google OAuth.
 */
const https = require('https');

const VERCEL_TOKEN = process.argv[2];
if (!VERCEL_TOKEN) { console.error('Falta token'); process.exit(1); }

const PROJECT_ID = 'prj_mwedv56QWnRZPGNA29gkBkVKPxEy'; // pocketcash
const TEAM_ID    = 'team_GmZDGyqFohFnSAWucwqkp5o8';

// Valores correctos: Auth compartido (GoPocket Main)
const CORRECT_ENVS = [
    {
        key:    'NEXT_PUBLIC_SUPABASE_URL',
        value:  'https://xlnxdzocwgrzqoznmarc.supabase.co',
        type:   'plain',
        target: ['production', 'preview', 'development'],
    },
    {
        key:    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
        // anon key del proyecto Auth xlnxdzocwgrzqoznmarc
        value:  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzY4NzgyMzY3LCJleHAiOjIwODQzNTgzNjd9.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg',
        type:   'plain',
        target: ['production', 'preview', 'development'],
    },
];

function apiRequest(method, path, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = body ? JSON.stringify(body) : null;
        const options = {
            hostname: 'api.vercel.com', port: 443, path, method,
            headers: {
                'Authorization': `Bearer ${VERCEL_TOKEN}`,
                'Content-Type': 'application/json',
                ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
            },
        };
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
                catch { resolve({ status: res.statusCode, body: data }); }
            });
        });
        req.on('error', reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

async function main() {
    console.log('🔧 Corrigiendo Auth URL en pocketcash de Vercel...\n');

    for (const env of CORRECT_ENVS) {
        console.log(`⏳ Actualizando ${env.key}...`);

        // 1. Buscar TODAS las instancias existentes (una por environment en Vercel)
        const listRes = await apiRequest('GET',
            `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}&key=${env.key}`
        );
        const existingList = listRes.body?.envs || [];

        // 2. Eliminar TODAS las instancias
        for (const existing of existingList) {
            await apiRequest('DELETE',
                `/v9/projects/${PROJECT_ID}/env/${existing.id}?teamId=${TEAM_ID}`
            );
            console.log(`  🗑 Eliminada instancia: ${existing.id} (target: ${JSON.stringify(existing.target)})`);
        }

        // 3. Crear unificada con valor correcto
        const createRes = await apiRequest('POST',
            `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}`,
            [{ key: env.key, value: env.value, type: env.type, target: env.target }]
        );

        if (createRes.status >= 400) {
            console.error(`❌ Error en ${env.key}:`, JSON.stringify(createRes.body).substring(0, 300));
        } else {
            console.log(`✅ ${env.key} → Auth (xlnxdzocwgrzqoznmarc)`);
        }
    }

    console.log('\n🚀 Listo. Redesplegar pocketcash para que tome los cambios.');
}

main().catch(console.error);
