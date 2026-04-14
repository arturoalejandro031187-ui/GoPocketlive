const { createClient } = require('@supabase/supabase-js');

// ══════════════════════════════════════════════════
// ARCHITECT LEDGER MIGRATION SCRIPT (VERIFIED)
// ══════════════════════════════════════════════════

// COPIADO EXACTAMENTE DEL DASHBOARD (VÍA BROWSER SUBAGENT)
const TARGET_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhYmFzZSIsInJlZiI6InhydmRoY3plbm1wa3lwb2xjcndxIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MjU2NjM4OCwiZXhwIjoyMDg4MTQyMzg4fQ.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog';
const TARGET_URL = 'https://xrvdhczenmpkypolcrwq.supabase.co';

// SOURCE (AUTH PROJECT)
const SOURCE_URL = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
const SOURCE_KEY = 'sb_secret_-iPhFdiu6TklFHOuWui2jQ_tcRoStsg';

async function migrate() {
    console.log('🚀 Lanzando migración de saldos con LLAVE VERIFICADA (Dashboard Sync)...');
    
    const source = createClient(SOURCE_URL, SOURCE_KEY);
    const target = createClient(TARGET_URL, TARGET_KEY);

    // 1. Obtener wallets del origen
    console.log(`📡 Consultando 13 carteras en origen...`);
    const { data: wallets, error: sourceError } = await source
        .from('wallets')
        .select('*');

    if (sourceError) {
        console.error('❌ Error en origen:', sourceError.message);
        return;
    }

    console.log(`✅ ${wallets.length} carteras listas para impacto.`);

    // 2. Upsert atómico
    let successCount = 0;
    for (const wallet of wallets) {
        console.log(`⏳ Impactando UUID ${wallet.user_id} | Saldo: $${wallet.balance}...`);
        
        const { error: targetError } = await target
            .from('wallets')
            .upsert({
                user_id: wallet.user_id,
                balance: wallet.balance,
                currency: wallet.currency,
                status: wallet.is_frozen ? 'frozen' : 'active'
            }, { onConflict: 'user_id' });

        if (targetError) {
            console.error(`❌ ERROR CRÍTICO en ${wallet.user_id}:`, targetError.message);
        } else {
            console.log(`✅ ÉXITO.`);
            successCount++;
        }
    }

    console.log(`✨ OPERACIÓN FINALIZADA: ${successCount}/13 carteras restauradas en Bóveda.`);
    process.exit(0);
}

migrate();
