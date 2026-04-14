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
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
            env[key] = value;
        }
    });
    return env;
}

const sourceEnv = getEnv('c:/Users/ALEJANDRO/Documents/Pocket-App/.env.local');
const ledgerEnv = getEnv('c:/Users/ALEJANDRO/Documents/pocketcash/.env.local');

const SOURCE_URL = sourceEnv.SUPABASE_URL;
const SOURCE_KEY = sourceEnv.SUPABASE_SERVICE_ROLE_KEY;

const LEDGER_URL = ledgerEnv.POCKETCASH_SUPABASE_URL;
const LEDGER_KEY = ledgerEnv.POCKETCASH_SERVICE_ROLE_KEY;

const sourceClient = createClient(SOURCE_URL, SOURCE_KEY);
const ledgerClient = createClient(LEDGER_URL, LEDGER_KEY);

const ARTURO_EMAILS = ['arturoalejandro031187@gmail.com', 'arturogercia@gopocket.com.mx'];

async function dryRun() {
    console.log("🔍 Iniciando DRY-RUN de migración...");
    
    // 1. Obtener Wallets Origen
    const { data: sourceWallets, error: sErr } = await sourceClient.from('wallets').select('*');
    if (sErr) throw sErr;

    // 2. Obtener Profiles para Mapeo (Email/Canonical ID)
    const { data: profiles, error: pErr } = await sourceClient.from('profiles').select('id, email');
    if (pErr) throw pErr;
    const profileMap = new Map(profiles.map(p => [p.id, p]));

    // 3. Obtener Retiros Pendientes (Fuente de "Held")
    const { data: withdrawals, error: wErr } = await sourceClient.from('withdrawal_requests').select('*').eq('status', 'pending');
    const heldMap = new Map();
    if (!wErr && withdrawals) {
        withdrawals.forEach(w => {
            const current = heldMap.get(w.user_id) || 0;
            heldMap.set(w.user_id, current + w.amount);
        });
    }

    const report = [];
    const conflicts = [];
    let checksumSource = 0;
    let checksumProposed = 0;

    for (const sw of sourceWallets) {
        const profile = profileMap.get(sw.user_id);
        const email = profile?.email || 'N/A';
        const held = heldMap.get(sw.user_id) || 0;
        const totalSource = Number(sw.balance) + Number(held);
        
        checksumSource += totalSource;

        const entry = {
            legacy_id: sw.user_id,
            canonical_id: sw.user_id, // Asumimos mismo Auth por ahora
            email: email,
            available_source: sw.balance,
            held_source: held,
            total_source: totalSource,
            proposed_ledger: totalSource,
            status: 'OK'
        };

        if (!profile) {
            entry.status = 'CONFLICT: NO_PROFILE';
            conflicts.push(entry);
        } else if (report.some(r => r.email === email && email !== 'N/A')) {
            entry.status = 'CONFLICT: DUPLICATE_EMAIL';
            conflicts.push(entry);
        }

        report.push(entry);
        checksumProposed += totalSource;
    }

    // Reporte final
    console.log(`\n--- RESULTADOS DRY-RUN ---`);
    console.log(`Wallets Analizadas: ${report.length}`);
    console.log(`Conflictos Detectados: ${conflicts.length}`);
    console.log(`Checksum Origen: $${checksumSource.toFixed(2)}`);
    console.log(`Checksum Propuesto: $${checksumProposed.toFixed(2)}`);
    
    const arturo = report.find(r => ARTURO_EMAILS.includes(r.email.toLowerCase()));
    if (arturo) {
        console.log(`🎯 Piloto Arturo ($9,638.21): $${arturo.total_source.toFixed(2)} -> ${arturo.status}`);
    }

    fs.writeFileSync('./migration_report.json', JSON.stringify({ report, conflicts, checksumSource, checksumProposed }, null, 2));
    console.log("\n✅ Reporte guardado en migration_report.json");
}

dryRun().catch(console.error);
