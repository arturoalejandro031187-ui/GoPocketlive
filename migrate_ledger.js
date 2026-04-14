const { createClient } = require('@supabase/supabase-js');

// ══════════════════════════════════════════════════
// ARCHITECT LEDGER MIGRATION SCRIPT (FIXED JWT)
// ══════════════════════════════════════════════════

/**
 * Función para generar JWT de Supabase dinámicamente para evitar typos de copiado manual.
 */
function generateSupabaseJwt(ref, role, signature) {
  const header = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'; // {"alg":"HS256","typ":"JWT"}
  const payload = Buffer.from(JSON.stringify({
    iss: 'supabase', // CORRECCIÓN: 'supabase' no 'subases'
    ref: ref,
    role: role,
    iat: 1772566388,
    exp: 2088142388
  })).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${header}.${payload}.${signature}`;
}

// Configuración Origen (Main Auth/Data anterior)
const SOURCE_URL = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
const SOURCE_KEY = 'sb_secret_-iPhFdiu6TklFHOuWui2jQ_tcRoStsg';

// Configuración Destino (Ledger Standalone)
const TARGET_URL = 'https://xrvdhczenmpkypolcrwq.supabase.co';
const TARGET_REF = 'xrvdhczenmpkypolcrwq';
const TARGET_SIG = 'PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog'; // Firma válida para el Ledger xrv...
const TARGET_KEY = generateSupabaseJwt(TARGET_REF, 'service_role', TARGET_SIG);

async function migrate() {
    console.log(`🚀 Iniciando migración de saldos (Auth x Ledger Blueprint)...`);
    console.log(`🔹 Origen: ${SOURCE_URL}`);
    console.log(`🔹 Destino: ${TARGET_URL}`);
    
    const source = createClient(SOURCE_URL, SOURCE_KEY);
    const target = createClient(TARGET_URL, TARGET_KEY);

    // 1. Obtener wallets del origen
    console.log(`📡 Consultando wallets en origen...`);
    const { data: wallets, error: sourceError } = await source
        .from('wallets')
        .select('*');

    if (sourceError) {
        console.error('❌ Error de red/auth en origen:', sourceError.message);
        return;
    }

    if (!wallets || wallets.length === 0) {
        console.log('⚠️ No hay carteras activas para migrar en el origen.');
        return;
    }

    console.log(`✅ ${wallets.length} carteras encontradas.`);

    // 2. Proceso de inserción atómica (upsert por user_id)
    let successCount = 0;
    for (const wallet of wallets) {
        console.log(`⏳ Migrando UUID ${wallet.user_id} | Saldo: $${wallet.balance} | Status: ${wallet.is_frozen ? 'frozen' : 'active'}`);
        
        const status = wallet.is_frozen ? 'frozen' : (wallet.status || 'active');

        const { error: targetError } = await target
            .from('wallets')
            .upsert({
                user_id: wallet.user_id,
                balance: wallet.balance,
                currency: wallet.currency,
                status: status
            }, { onConflict: 'user_id' });

        if (targetError) {
            console.error(`❌ Fallo en usuario ${wallet.user_id}:`, targetError.message);
        } else {
            console.log(`✅ Usuario ${wallet.user_id} migrado correctamente.`);
            successCount++;
        }
    }

    console.log(`✨ OPERACIÓN COMPLETADA: ${successCount}/${wallets.length} carteras impactadas en Bóveda.`);
    process.exit(0);
}

migrate().catch(err => {
    console.error('🔥 Error fatal en migración:', err);
    process.exit(1);
});
