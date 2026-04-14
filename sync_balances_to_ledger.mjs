import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// --- CONFIGURACIÓN ---
const SOURCE_URL = "https://xlnxdzocwgrzqoznmarc.supabase.co";
const SOURCE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.17ahxY4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi1";

const LEDGER_URL = "https://xrvdhczenmpkypolcrwq.supabase.co";
const LEDGER_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4NDM1ODM2N30.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog";

const sourceClient = createClient(SOURCE_URL, SOURCE_KEY);
const ledgerClient = createClient(LEDGER_URL, LEDGER_KEY);

const ARTURO_EMAILS = ['arturogarcia@gopocket.com.mx', 'arturoalejandro031187@gmail.com'];
const TARGET_ARTURO_EMAIL = 'arturoalejandro031187@gmail.com';

async function sync() {
    console.log("🚀 Iniciando sincronización de saldos al Ledger...");
    
    // 1. Obtener todos los saldos del sistema Legacy
    const { data: legacyWallets, error: walletErr } = await sourceClient
        .from('wallets')
        .select('user_id, balance, currency');
    
    if (walletErr) { console.error("❌ Error leyendo wallets legacy:", walletErr); return; }
    console.log(`📊 Encontradas ${legacyWallets.length} wallets en el sistema legacy.`);

    // 2. Obtener correos para el mapeo
    const { data: profiles, error: profileErr } = await sourceClient
        .from('profiles')
        .select('id, email');
    
    if (profileErr) { console.error("❌ Error leyendo profiles legacy:", profileErr); return; }
    const emailMap = new Map(profiles.map(p => [p.id, p.email]));

    let totalMigrated = 0;
    let arturoSum = 0;

    // 3. Procesar saldos
    const results = [];
    
    for (const lw of legacyWallets) {
        const email = emailMap.get(lw.user_id);
        if (!email) {
            console.warn(`⚠️ No se encontró email para user_id: ${lw.user_id}. Saltando.`);
            continue;
        }

        // Lógica especial Arturo
        if (ARTURO_EMAILS.includes(email.toLowerCase())) {
            arturoSum += lw.balance;
            results.push({ email, balance: lw.balance, status: 'unifying_arturo' });
            continue;
        }

        // Migración normal para otros usuarios
        const { data: targetUser } = await ledgerClient.rpc('get_user_id_by_email', { p_email: email });
        // Si no hay RPC, usamos el ID directo si asumimos que es el mismo mundo de Auth (lo es: xlnxdz...)
        
        const targetId = lw.user_id; // Ambos proyectos comparten el mismo Auth central

        const { error: upsertErr } = await ledgerClient
            .from('wallets')
            .upsert({ 
                user_id: targetId, 
                balance: lw.balance, 
                currency: lw.currency || 'MXN',
                status: 'active',
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });

        if (upsertErr) {
            console.error(`❌ Error migrando ${email}:`, upsertErr);
        } else {
            totalMigrated += lw.balance;
            results.push({ email, balance: lw.balance, status: 'success' });
        }
    }

    // 4. Ejecutar unificación de Arturo
    const arturoUUID = profiles.find(p => p.email === TARGET_ARTURO_EMAIL)?.id;
    if (arturoUUID) {
        const { error: arturoErr } = await ledgerClient
            .from('wallets')
            .upsert({ 
                user_id: arturoUUID, 
                balance: arturoSum, 
                currency: 'MXN',
                status: 'active',
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });
        
        if (!arturoErr) {
            console.log(`✅ Arturo unificado con éxito: $${arturoSum}`);
            totalMigrated += arturoSum;
        }
    }

    console.log(`\n✨ FIN DE LA MIGRACIÓN`);
    console.log(`💰 Total Migrado: $${totalMigrated}`);
    fs.writeFileSync('./migration_result.json', JSON.stringify(results, null, 2));
}

sync();
