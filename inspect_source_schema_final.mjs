import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Manual ENV loading to avoid module errors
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

const SOURCE_URL = sourceEnv.SUPABASE_URL || "https://xlnxdzocwgrzqoznmarc.supabase.co";
const SOURCE_KEY = sourceEnv.SUPABASE_SERVICE_ROLE_KEY;

if (!SOURCE_KEY) {
    console.error("❌ Faltan variables de entorno en Pocket-App/.env.local");
    process.exit(1);
}

const supabase = createClient(SOURCE_URL, SOURCE_KEY);

async function inspect() {
    console.log(`--- Investigando Proyecto Origen: ${SOURCE_URL} ---`);
    
    // 1. Wallets
    const { data: wallets, error: walletError } = await supabase
        .from('wallets')
        .select('*')
        .limit(1);

    if (walletError) {
        console.error("❌ Error en wallets:", walletError);
    } else if (wallets && wallets.length > 0) {
        console.log("✅ Columnas en 'wallets':", Object.keys(wallets[0]));
        console.log("Muestra:", wallets[0]);
    }

    // 2. Escrow/Holds/Withdrawals
    // Based on user feedback: "held" is mentioned.
    const potentialTables = ['escrow_holds', 'escrow', 'withdrawal_requests', 'locked_funds'];
    for (const table of potentialTables) {
        try {
            const { error: tableError } = await supabase.from(table).select('*').limit(1);
            if (!tableError) {
                console.log(`✅ Tabla encontrada: ${table}`);
                const { data } = await supabase.from(table).select('*').limit(1);
                if (data && data.length > 0) {
                    console.log(`   Columnas en ${table}:`, Object.keys(data[0]));
                    console.log(`   Muestra ${table}:`, data[0]);
                }
            }
        } catch (e) {
            // ignore
        }
    }
}

inspect();
