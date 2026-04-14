const { createClient } = require('@supabase/supabase-js');

// Configuración Destino (Ledger Standalone)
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

async function checkSchema() {
    console.log(`🔍 Verificando esquema en: ${TARGET_URL}...`);
    const target = createClient(TARGET_URL, TARGET_KEY);

    const { data, error } = await target
        .from('wallets')
        .select('count', { count: 'exact', head: true });

    if (error) {
        console.error('❌ Error detectado:', error.message);
        if (error.message.includes('not exist')) {
            console.log('❗ LA TABLA "wallets" NO EXISTE EN EL DESTINO.');
        }
    } else {
        console.log('✅ La tabla "wallets" existe correctamente.');
    }
    process.exit(0);
}

checkSchema();
