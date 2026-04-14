const { createClient } = require('@supabase/supabase-js');

// Configuración Destino (Ledger Standalone) - JWT RECORREGIDO
const TARGET_URL = 'https://xrvdhczenmpkypolcrwq.supabase.co';
const TARGET_REF = 'xrvdhczenmpkypolcrwq';
const TARGET_SIG = 'PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog';

function generateSupabaseJwt(ref, role, signature) {
  const header = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
  const payload = Buffer.from(JSON.stringify({
    iss: 'supabase',
    ref: ref,
    role: role,
    iat: 1772566388,
    exp: 2088142388
  })).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${header}.${payload}.${signature}`;
}

const TARGET_KEY = generateSupabaseJwt(TARGET_REF, 'service_role', TARGET_SIG);

async function deepDiag() {
    console.log(`🔍 DIAGNÓSTICO PROFUNDO: ${TARGET_URL}`);
    const target = createClient(TARGET_URL, TARGET_KEY);

    // 1. Probar conexión básica
    console.log('📡 Probando autenticación...');
    const { data: authTest, error: authError } = await target.from('wallets').select('id').limit(1);
    
    if (authError) {
        console.error('❌ Error en consulta:', authError.message);
        if (authError.message.includes('API key')) {
            console.log('⚠️ LA LLAVE SIGUE SIENDO INVÁLIDA.');
        } else if (authError.message.includes('not exist')) {
            console.log('⚠️ LA TABLA NO EXISTE (Revisar si se aplicó en el esquema correcto).');
        }
    } else {
        console.log('✅ Conexión exitosa y tabla encontrada.');
    }

    // 2. Intentar listar esquemas (si es posible)
    const { data: schemas, error: schemaErr } = await target.rpc('get_schemas'); // Probable fallo si no existe RPC
    if (schemaErr) {
        console.log('ℹ️ RPC get_schemas no disponible (Normal).');
    }

    process.exit(0);
}

deepDiag();
