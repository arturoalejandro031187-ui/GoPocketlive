/**
 * Agrega POCKETCASH_SUPABASE_URL y POCKETCASH_SERVICE_ROLE_KEY
 * al proyecto pocket-app en Vercel vía API REST.
 * 
 * USO: node set_pocket_app_ledger_envs.js <VERCEL_TOKEN>
 */
const https = require('https');

const VERCEL_TOKEN = process.argv[2];
if (!VERCEL_TOKEN) {
    console.error('❌ Falta el VERCEL_TOKEN. Uso: node set_pocket_app_ledger_envs.js <token>');
    process.exit(1);
}

const PROJECT_ID = 'prj_JAu4pzkq9aFQhbshUqQXfiEXiUE3'; // pocket-app
const TEAM_ID   = 'team_GmZDGyqFohFnSAWucwqkp5o8';

const ENVS = [
    {
        key:   'POCKETCASH_SUPABASE_URL',
        value: 'https://xrvdhczenmpkypolcrwq.supabase.co',
        type:  'encrypted',
        target: ['production', 'preview', 'development'],
    },
    {
        key:   'POCKETCASH_SERVICE_ROLE_KEY',
        // sensitive vars cannot target 'development' in Vercel
        value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4ODE0MjM4OH0.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog',
        type:  'encrypted',
        target: ['production', 'preview', 'development'],
    },
];

function apiRequest(method, path, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = body ? JSON.stringify(body) : null;
        const options = {
            hostname: 'api.vercel.com',
            port: 443,
            path,
            method,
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
    console.log('🚀 Configurando Ledger vars en pocket-app...\n');

    for (const env of ENVS) {
        console.log(`⏳ Procesando ${env.key}...`);

        // 1. Obtener env existente
        const listRes = await apiRequest(
            'GET',
            `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}&key=${env.key}`
        );

        const existing = listRes.body?.envs?.[0];
        if (existing) {
            // 2. Actualizar (PATCH)
            const patchRes = await apiRequest(
                'PATCH',
                `/v9/projects/${PROJECT_ID}/env/${existing.id}?teamId=${TEAM_ID}`,
                { value: env.value, type: env.type, target: env.target }
            );
            if (patchRes.status >= 400) {
                console.error(`❌ Error actualizando ${env.key}:`, patchRes.body);
            } else {
                console.log(`✅ Actualizado ${env.key}`);
            }
        } else {
            // 3. Crear (POST)
            const createRes = await apiRequest(
                'POST',
                `/v9/projects/${PROJECT_ID}/env?teamId=${TEAM_ID}`,
                [{ key: env.key, value: env.value, type: env.type, target: env.target }]
            );
            if (createRes.status >= 400) {
                console.error(`❌ Error creando ${env.key}:`, createRes.body);
            } else {
                console.log(`✅ Creado ${env.key}`);
            }
        }
    }

    console.log('\n✨ Listo. Recuerda redesplegar pocket-app con: vercel --prod (desde su directorio)');
}

main().catch(console.error);
