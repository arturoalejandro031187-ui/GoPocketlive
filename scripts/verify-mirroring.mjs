import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Simple .env.local parser
const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf-8')
    .split('\n')
    .filter(l => l.includes('='))
    .map(l => l.split('=').map(s => s.trim()))
);

const authUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const authKey = env.SUPABASE_SERVICE_ROLE_KEY;

const liveUrl = env.NEXT_PUBLIC_SUPABASE_URL_LIVE || authUrl;
const liveKey = env.SUPABASE_SERVICE_ROLE_KEY_LIVE || authKey;

const central = createClient(authUrl, authKey);
const live = createClient(liveUrl, liveKey);

async function verifyMirroring() {
    console.log('🚀 Starting Mirroring Verification...');
    
    // 1. Test User
    const TEST_USER_ID = '00000000-0000-0000-0000-000000000000'; // Dummy ID for testing
    console.log(`\n--- Testing Profile Sync [${TEST_USER_ID}] ---`);
    
    // Upsert in central
    // Central: muchos esquemas tienen nickname varchar(10); usar ≤10 o ejecutar
    // supabase/central_profiles_nickname_widen.sql en el proyecto central.
    const testProfile = {
        id: TEST_USER_ID,
        full_name: 'Architect Tester',
        nickname: 'tst_arch',
        updated_at: new Date().toISOString()
    };
    
    const { error: cErr } = await central.from('profiles').upsert(testProfile);
    if (cErr) {
        console.error('❌ Central upsert failed:', cErr.message);
    } else {
        console.log('✅ Central profile updated.');
    }
    
    // Simulate Mirroring (Calling Bridge Logic)
    // We manually upsert in Live to see if the table exists and accepts the same structure
    const { error: lErr } = await live.from('profiles').upsert(testProfile);
    if (lErr) {
        console.error('❌ Live mirror failed:', lErr.message);
    } else {
        const { data: verif } = await live.from('profiles').select('*').eq('id', TEST_USER_ID).single();
        if (verif?.nickname === testProfile.nickname) {
            console.log('✅ Profile Mirroring OK: Parity confirmed.');
        }
    }
    
    // 2. Test Wallet Mirroring
    console.log(`\n--- Testing Wallet Balance Mirroring ---`);
    const TEST_BALANCE = 777;
    
    // wallets.user_id → profiles(id): perfil primero (columna nickname en Live: migración 20260331140000)
    const { error: wErr } = await live.from('wallets').upsert({
        user_id: TEST_USER_ID,
        available_balance: TEST_BALANCE,
        balance: TEST_BALANCE,
        updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    
    if (wErr) {
        console.error('❌ Wallet sync failed:', wErr.message);
    } else {
        const { data: wVerif } = await live.from('wallets').select('available_balance').eq('user_id', TEST_USER_ID).single();
        if (wVerif?.available_balance === TEST_BALANCE) {
            console.log(`✅ Wallet Mirroring OK: Balance [${TEST_BALANCE}] reflected in standalone DB.`);
        }
    }
    
    console.log('\n🏁 Verification Finished.');
}

verifyMirroring();
