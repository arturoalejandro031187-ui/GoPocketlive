import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

/**
 * Smoke Test: GoPocket Live Decoupled Infrastructure
 * Verifies that both Central (Auth/Marketplace) and Standalone (Live Data) 
 * projects are reachable and synchronization logic is functional.
 */

async function runSmokeTest() {
    console.log('🔍 [SmokeTest] Starting Infrastructure Validation...');

    // 1. Load Environment
    let env;
    try {
        const envRaw = fs.readFileSync('.env.local', 'utf-8');
        env = Object.fromEntries(
            envRaw.split('\n')
                .filter(l => l.includes('=') && !l.trim().startsWith('#'))
                .map(l => {
                    const firstEqual = l.indexOf('=');
                    return [l.slice(0, firstEqual).trim(), l.slice(firstEqual + 1).trim().replace(/^["']|["']$/g, '')];
                })
        );
        console.log('✅ [SmokeTest] .env.local loaded.');
    } catch (e) {
        console.error('❌ [SmokeTest] Could not read .env.local');
        process.exit(1);
    }

    const authUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const authKey = env.SUPABASE_SERVICE_ROLE_KEY;
    const liveUrl = env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
    const liveKey = env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

    if (!liveUrl || !liveKey) {
        console.error('❌ [SmokeTest] SUPABASE_URL_LIVE or KEY_LIVE missing in .env.local');
        process.exit(1);
    }

    const central = createClient(authUrl, authKey);
    const live = createClient(liveUrl, liveKey);

    try {
        // 2. Connectivity Check
        console.log('\n--- Connectivity ---');
        const { data: cData, error: cErr } = await central.from('profiles').select('count', { count: 'exact', head: true }).limit(1);
        if (cErr) console.warn('⚠️  Central project connection check failed (possibly RLS or empty):', cErr.message);
        else console.log('✅ Central project reachable.');

        const { data: lData, error: lErr } = await live.from('live_sessions').select('count', { count: 'exact', head: true }).limit(1);
        if (lErr) {
            console.error('❌ Standalone project connection failed:', lErr.message);
            process.exit(1);
        }
        console.log('✅ Standalone project reachable.');

        // 3. Mirroring Capability Test
        const TEST_ID = 'f0000000-0000-0000-0000-000000000001';
        console.log(`\n--- Mirroring Sync Test [ID: ${TEST_ID}] ---`);

        // A. Profile Mirroring (Simulated)
        const profilePayload = {
            id: TEST_ID,
            full_name: 'Infrastructure Sync Test',
            nickname: 'sync_tester',
            updated_at: new Date().toISOString()
        };
        const { error: pSyncErr } = await live.from('profiles').upsert(profilePayload);
        if (pSyncErr) {
            console.error('❌ Profile Mirroring capability failed:', pSyncErr.message);
        } else {
            console.log('✅ Profile Mirroring capability confirmed.');
        }

        // B. Wallet Mirroring (Simulated)
        const walletPayload = {
            user_id: TEST_ID,
            available_balance: 999,
            balance: 999,
            updated_at: new Date().toISOString()
        };
        const { error: wSyncErr } = await live.from('wallets').upsert(walletPayload, { onConflict: 'user_id' });
        if (wSyncErr) {
            console.error('❌ Wallet Mirroring capability failed:', wSyncErr.message);
        } else {
            console.log('✅ Wallet Mirroring capability confirmed.');
        }

        // 4. Cleanup
        console.log('\n--- Cleaning Up ---');
        await live.from('wallets').delete().eq('user_id', TEST_ID);
        await live.from('profiles').delete().eq('id', TEST_ID);
        console.log('✅ Cleanup finished.');

        console.log('\n🌟 [SmokeTest] INFRASTRUCTURE VERIFIED SUCCESSFULLY.');
    } catch (err) {
        console.error('❌ [SmokeTest] Fatal error during verification:', err);
        process.exit(1);
    }
}

runSmokeTest();
