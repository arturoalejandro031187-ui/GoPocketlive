const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

// SOURCE (AUTH PROJECT)
const SOURCE_URL = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
const SOURCE_KEY = 'sb_secret_-iPhFdiu6TklFHOuWui2jQ_tcRoStsg';

async function generateSql() {
    console.log('📡 Leyendo saldos del proyecto principal...');
    const source = createClient(SOURCE_URL, SOURCE_KEY);

    const { data: wallets, error } = await source
        .from('wallets')
        .select('*');

    if (error) {
        console.error('❌ Error leyendo origen:', error.message);
        return;
    }

    console.log(`✅ ${wallets.length} carteras encontradas. Generando SQL atómico...`);

    let sql = `-- MIGRACIÓN DE SALDOS GENERADA POR THE ARCHITECT\n`;
    sql += `INSERT INTO wallets (user_id, balance, currency, status)\nVALUES\n`;

    const rows = wallets.map(w => {
        const status = w.is_frozen ? 'frozen' : (w.status || 'active');
        return `  ('${w.user_id}', ${w.balance}, '${w.currency}', '${status}')`;
    });

    sql += rows.join(',\n');
    sql += `\nON CONFLICT (user_id) DO UPDATE SET \n  balance = EXCLUDED.balance,\n  status = EXCLUDED.status,\n  updated_at = now();`;

    fs.writeFileSync('C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL\\MIGRACION_SALDOS_FINAL.sql', sql);
    console.log('✨ SQL generado en MIGRACION_SALDOS_FINAL.sql');
}

generateSql();
