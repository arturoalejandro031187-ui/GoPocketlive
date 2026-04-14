/**
 * migrate_ledger_real.mjs
 * Migracion REAL de saldos desde GoPocket Legacy -> PocketCash Ledger.
 * Uso: node migrate_ledger_real.mjs [--dry-run]
 */
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

function getEnv(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const content = fs.readFileSync(filePath, 'utf8');
    const env = {};
    content.split('\n').forEach(line => {
        const parts = line.split('=');
        if (parts.length >= 2) {
            const key = parts[0].trim().replace(/\r$/, '');
            let value = parts.slice(1).join('=').trim().replace(/\r$/, '');
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
            env[key] = value;
        }
    });
    return env;
}

const sourceEnv = getEnv('c:/Users/ALEJANDRO/Documents/Pocket-App/.env.local');
const ledgerEnv = getEnv('c:/Users/ALEJANDRO/Documents/GOPOCKET LIVE ORIGINAL/.env.local');

const SOURCE_URL = sourceEnv.SUPABASE_URL;
const SOURCE_KEY = sourceEnv.SUPABASE_SERVICE_ROLE_KEY;
const LEDGER_URL = ledgerEnv.POCKETCASH_SUPABASE_URL;
const LEDGER_KEY = ledgerEnv.POCKETCASH_SERVICE_ROLE_KEY;

const DRY_RUN = process.argv.includes('--dry-run');

if (!SOURCE_URL || !SOURCE_KEY) {
    console.error('ERROR: Faltan vars SOURCE (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
    process.exit(1);
}
if (!LEDGER_URL || !LEDGER_KEY) {
    console.error('ERROR: Faltan vars LEDGER (POCKETCASH_SUPABASE_URL / POCKETCASH_SERVICE_ROLE_KEY)');
    process.exit(1);
}

const sourceClient = createClient(SOURCE_URL, SOURCE_KEY);
const ledgerClient = createClient(LEDGER_URL, LEDGER_KEY);

console.log('='.repeat(60));
console.log('MIGRACION REAL DE SALDOS -> PocketCash Ledger');
console.log('Modo: ' + (DRY_RUN ? 'DRY-RUN (sin escrituras)' : 'REAL (escribira en DB)'));
console.log('='.repeat(60));

async function run() {
    // 1. Leer wallets del origen
    const { data: sourceWallets, error: sErr } = await sourceClient.from('wallets').select('*');
    if (sErr) throw new Error('[SOURCE] Error leyendo wallets: ' + sErr.message);

    const { data: profiles, error: pErr } = await sourceClient.from('profiles').select('id, email');
    if (pErr) throw new Error('[SOURCE] Error leyendo profiles: ' + pErr.message);

    const profileMap = new Map(profiles.map(p => [p.id, p]));

    // Retiros pendientes (held)
    const { data: withdrawals } = await sourceClient.from('withdrawal_requests').select('*').eq('status', 'pending');
    const heldMap = new Map();
    if (withdrawals) {
        withdrawals.forEach(w => {
            const cur = heldMap.get(w.user_id) || 0;
            heldMap.set(w.user_id, cur + Number(w.amount));
        });
    }

    // 2. Leer wallets actuales del Ledger
    const { data: ledgerWallets, error: lErr } = await ledgerClient.from('wallets').select('user_id, balance');
    if (lErr) throw new Error('[LEDGER] Error leyendo wallets: ' + lErr.message);
    const ledgerMap = new Map((ledgerWallets || []).map(w => [w.user_id, Number(w.balance)]));

    console.log('Wallets en origen:  ' + sourceWallets.length);
    console.log('Wallets en Ledger:  ' + (ledgerWallets?.length ?? 0));
    console.log('');

    // 3. Calcular plan
    const plan = [];
    let checksumSource = 0;
    let checksumToWrite = 0;

    for (const sw of sourceWallets) {
        const profile = profileMap.get(sw.user_id);
        const email   = profile?.email || 'N/A';
        const held    = heldMap.get(sw.user_id) || 0;
        const targetBalance = Number(sw.balance) + held;
        checksumSource += targetBalance;

        const currentLedger = ledgerMap.has(sw.user_id) ? ledgerMap.get(sw.user_id) : null;
        const diff = targetBalance - (currentLedger ?? 0);

        let action;
        if (currentLedger === null) action = 'CREATE';
        else if (diff > 0.005) action = 'CREDIT';
        else if (diff < -0.005) action = 'SKIP_LEDGER_AHEAD';
        else action = 'SKIP_EQUAL';

        if (action === 'CREATE' || action === 'CREDIT') {
            checksumToWrite += diff;
        }

        plan.push({ user_id: sw.user_id, email, targetBalance, currentLedger, diff, action });
    }

    // 4. Mostrar plan
    console.log('-'.repeat(90));
    console.log(
        'EMAIL'.padEnd(40) +
        'ORIGEN'.padStart(12) +
        'LEDGER'.padStart(12) +
        '  ACCION'
    );
    console.log('-'.repeat(90));

    for (const p of plan) {
        const src = ('$' + p.targetBalance.toFixed(2)).padStart(12);
        const led = p.currentLedger !== null
            ? ('$' + p.currentLedger.toFixed(2)).padStart(12)
            : '       NUEVO';
        console.log(p.email.slice(0, 39).padEnd(40) + src + led + '  ' + p.action);
    }

    console.log('-'.repeat(90));
    console.log('Checksum Origen Total:          $' + checksumSource.toFixed(2));
    console.log('Total a Acreditar en Ledger:    $' + checksumToWrite.toFixed(2));
    console.log('');

    if (DRY_RUN) {
        console.log('DRY-RUN completado. Sin cambios en la base de datos.');
        return;
    }

    // 5. Ejecucion real
    const results = { created: 0, credited: 0, skipped: 0, errors: [] };

    for (const p of plan) {
        if (p.action === 'SKIP_EQUAL' || p.action === 'SKIP_LEDGER_AHEAD') {
            console.log('SKIP    ' + p.email.slice(0, 50));
            results.skipped++;
            continue;
        }

        if (p.action === 'CREATE') {
            // Crear wallet con saldo correcto
            const { error: upsertErr } = await ledgerClient.from('wallets').upsert({
                user_id:    p.user_id,
                balance:    p.targetBalance,
                currency:   'MXN',
                status:     'active',
                updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' });

            if (upsertErr) {
                console.error('ERROR CREATE ' + p.email + ': ' + upsertErr.message);
                results.errors.push({ ...p, error: upsertErr.message });
                continue;
            }

            // Registrar transaccion de apertura en el historial
            if (p.targetBalance > 0) {
                await ledgerClient.from('wallet_transactions').insert({
                    wallet_id:      p.user_id,
                    type:           'credit',
                    amount:         p.targetBalance,
                    balance_after:  p.targetBalance,
                    concept:        'Migracion inicial de saldo desde GoPocket',
                    reference_type: 'migration',
                    reference_id:   'migration_' + p.user_id.slice(0, 8),
                    created_at:     new Date().toISOString(),
                });
            }

            console.log('CREATE  ' + p.email.padEnd(42) + ' $' + p.targetBalance.toFixed(2));
            results.created++;
        } else if (p.action === 'CREDIT') {
            // Verificar idempotencia: no duplicar si ya hay una tx de migracion
            const { data: existingTx } = await ledgerClient
                .from('wallet_transactions')
                .select('id')
                .eq('wallet_id', p.user_id)
                .eq('reference_type', 'migration')
                .maybeSingle();

            if (existingTx) {
                console.log('SKIP (ya migrado) ' + p.email.slice(0, 42));
                results.skipped++;
                continue;
            }

            const { data: rpc, error: rpcErr } = await ledgerClient.rpc('manage_pocket_funds', {
                p_user_id:  p.user_id,
                p_amount:   p.diff,
                p_type:     'credit',
                p_concept:  'Ajuste de migracion de saldo desde GoPocket',
                p_ref_type: 'migration',
                p_ref_id:   'migration_diff_' + p.user_id.slice(0, 8),
            });

            if (rpcErr || !rpc?.success) {
                const errMsg = rpcErr?.message || rpc?.message || 'unknown';
                console.error('ERROR CREDIT ' + p.email + ': ' + errMsg);
                results.errors.push({ ...p, error: errMsg });
                continue;
            }

            console.log('CREDIT  ' + p.email.padEnd(42) + ' +$' + p.diff.toFixed(2));
            results.credited++;
        }
    }

    // 6. Resumen final
    console.log('');
    console.log('='.repeat(60));
    console.log('RESULTADOS:');
    console.log('  Creados:    ' + results.created);
    console.log('  Acreditados:' + results.credited);
    console.log('  Saltados:   ' + results.skipped);
    console.log('  Errores:    ' + results.errors.length);

    if (results.errors.length > 0) {
        console.log('\nERRORES DETALLADOS:');
        results.errors.forEach(e => console.log('  - ' + e.email + ': ' + e.error));
    }

    // Checksum final del Ledger
    const { data: finalLedger } = await ledgerClient.from('wallets').select('balance');
    const finalSum = (finalLedger || []).reduce((s, w) => s + Number(w.balance), 0);
    console.log('');
    console.log('Checksum final en Ledger:   $' + finalSum.toFixed(2));
    console.log('Checksum esperado (origen): $' + checksumSource.toFixed(2));

    const diff = Math.abs(finalSum - checksumSource);
    if (diff < 0.02) {
        console.log('MIGRACION EXITOSA - Los saldos coinciden.');
    } else {
        console.log('ADVERTENCIA: Diferencia = $' + diff.toFixed(2));
    }
    console.log('='.repeat(60));
}

run().catch(e => {
    console.error('Error fatal: ' + e.message);
    process.exit(1);
});
