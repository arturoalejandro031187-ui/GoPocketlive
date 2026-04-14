import { createClient } from '@supabase/supabase-js';

const SOURCE_URL = "https://xlnxdzocwgrzqoznmarc.supabase.co";
const SOURCE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4bG54ZHpvY3dncnpxb3pubWFyYyIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.ZJA4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi17ahxY";

const supabase = createClient(SOURCE_URL, SOURCE_KEY);

async function inspect() {
    console.log("--- Inspecting wallets table ---");
    const { data: wallets, error } = await supabase
        .from('wallets')
        .select('*')
        .limit(1);
    
    if (error) {
        console.error("Error fetching wallets:", error);
    } else if (wallets && wallets.length > 0) {
        console.log("Columns found:", Object.keys(wallets[0]));
        console.log("Sample wallet:", wallets[0]);
    } else {
        console.log("No wallets found or empty table.");
    }

    console.log("\n--- Checking for Escrow/Held tables ---");
    const potentialTables = ['escrow_holds', 'escrow', 'pending_withdrawals', 'wallet_locks'];
    for (const table of potentialTables) {
        const { data, error: tableError } = await supabase.from(table).select('*').limit(1);
        if (!tableError) {
            console.log(`Table exists: ${table}`);
            if (data && data.length > 0) console.log(`Sample ${table}:`, data[0]);
        }
    }
}

inspect();
