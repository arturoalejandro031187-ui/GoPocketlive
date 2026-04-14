import { createClient } from '@supabase/supabase-js';

// Keys from original working script (Fase 3.1)
const SOURCE_URL = "https://xlnxdzocwgrzqoznmarc.supabase.co";
const SOURCE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.17ahxY4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi1";

const LEDGER_URL = "https://xrvdhczenmpkypolcrwq.supabase.co";
const LEDGER_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4NDM1ODM2N30.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog";

const sC = createClient(SOURCE_URL, SOURCE_KEY);
const lC = createClient(LEDGER_URL, LEDGER_KEY);

const ids = ['86f3aca0-5d8d-41e6-923c-bd5e014c9abd', '84fcaca5-3e25-465a-baeb-c771bc497df8'];

async function run() {
    console.log("🚀 MIGRACIÓN PILOTO ARTURO...");
    const { data, error: sErr } = await sC.from('wallets').select('*').in('user_id', ids);
    if (sErr) throw sErr;

    for (const w of data) {
        console.log(`⏳ Migrando ${w.user_id} ($${w.balance})...`);
        const { error: lErr } = await lC.from('wallets').upsert({
            user_id: w.user_id,
            balance: w.balance,
            currency: w.currency || 'MXN',
            status: 'active',
            updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });

        if (lErr) console.error(`❌ Error en ${w.user_id}:`, lErr.message);
        else console.log(`✅ Success para ${w.user_id}`);
    }
}

run().catch(console.error);
