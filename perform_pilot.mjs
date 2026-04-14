import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

function getEnv(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const content = fs.readFileSync(filePath, 'utf8');
    const env = {};
    content.split('\n').forEach(line => {
        const parts = line.split('=');
        if (parts.length >= 2) {
            const key = parts[0].trim();
            let value = parts.slice(1).join('=').trim();
            // Remove surround quotes if present
            if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
                value = value.slice(1, -1);
            }
            env[key] = value;
        }
    });
    return env;
}

const sourceEnv = getEnv('c:/Users/ALEJANDRO/Documents/Pocket-App/.env.local');
const ledgerEnv = getEnv('c:/Users/ALEJANDRO/Documents/pocketcash/.env.local');

const SOURCE_URL = sourceEnv.SUPABASE_URL || sourceEnv.NEXT_PUBLIC_SUPABASE_URL;
const SOURCE_KEY = sourceEnv.SUPABASE_SERVICE_ROLE_KEY;

const LEDGER_URL = ledgerEnv.POCKETCASH_SUPABASE_URL;
const LEDGER_KEY = ledgerEnv.POCKETCASH_SERVICE_ROLE_KEY;

if (!SOURCE_KEY || !LEDGER_KEY) {
    console.error("❌ Faltan Service Role Keys en los archivos .env.local");
    process.exit(1);
}

const sourceClient = createClient(SOURCE_URL, SOURCE_KEY);
const ledgerClient = createClient(LEDGER_URL, LEDGER_KEY);

const PILOT_EMAILS = ['alejandrodorantes847@gmail.com', 'arturoalejandro031187@gmail.com'];

async function pilot() {
    console.log("🚀 Iniciando MIGRACIÓN PILOTO (Escritura Real)...");
    
    // 1. Obtener Perfiles
    const { data: profiles, error: pErr } = await sourceClient.from('profiles').select('id, email').in('email', PILOT_EMAILS);
    if (pErr) throw pErr;
    if (!profiles || profiles.length === 0) {
        console.error("❌ No se encontraron perfiles.");
        return;
    }

    // 2. Obtener Wallets
    const profileIds = profiles.map(p => p.id);
    const { data: wallets, error: wErr } = await sourceClient.from('wallets').select('*').in('user_id', profileIds);
    if (wErr) throw wErr;

    const results = [];

    for (const pw of wallets) {
        const email = profiles.find(p => p.id === pw.user_id)?.email;
        console.log(`⏳ Migrando ${email} ($${pw.balance}) a ${LEDGER_URL}...`);

        const { data, error: upsertErr } = await ledgerClient
            .from('wallets')
            .upsert({ 
                user_id: pw.user_id, 
                balance: pw.balance, 
                currency: pw.currency || 'MXN',
                status: 'active',
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' })
            .select();

        if (upsertErr) {
            console.error(`❌ Error migrando ${email}:`, upsertErr.message);
            results.push({ email, status: 'ERROR', error: upsertErr.message });
        } else {
            console.log(`✅ ${email} migrado con éxito.`);
            results.push({ email, status: 'SUCCESS', balance: pw.balance });
        }
    }

    console.log(`\n✨ RESULTADOS DEL PILOTO:`);
    console.table(results);
}

pilot().catch(err => {
    console.error("💥 Error fatal:", err.message);
});
