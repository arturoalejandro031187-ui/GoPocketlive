
import { createClient } from '@supabase/supabase-js';
import { loadEnvLocal } from './env-loader.mjs';

// Load environment variables using internal utility
loadEnvLocal();

// Targeting the LIVE project as per "The Architect" plan
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ Missing Supabase URL or Anon Key for LIVE project in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const REQUIRED_TABLES = [
  'profiles',
  'live_sessions',
  'wallets',
  'wallet_transactions',
  'live_chat_messages',
  'gift_catalog',
  'live_gift_events',
  'coin_packages',
  'wallet_topups',
  'subscription_plans',
  'subscriptions',
  'app_settings'
];

async function runDiagnostics() {
  console.log(`\n🔍 Starting DB Diagnostics for LIVE project: ${supabaseUrl}`);
  console.log("--------------------------------------------------");

  let allOk = true;

  // 1. Check Tables
  for (const table of REQUIRED_TABLES) {
    const { error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.error(`❌ Table [${table}]: MISSING or Permission Denied (${error.message})`);
      allOk = false;
    } else {
      console.log(`✅ Table [${table}]: Found`);
    }
  }

  // 2. Check standardized 'available_balance' in wallets
  const { error: walletErr } = await supabase
    .from('wallets')
    .select('available_balance, balance, held_balance')
    .limit(1);

  if (walletErr) {
    console.error(`❌ Column [wallets.available_balance]: MISSING (${walletErr.message})`);
    allOk = false;
  } else {
    console.log(`✅ Column [wallets.available_balance]: Found and accessible`);
  }

  // 3. Check stability columns in live_sessions
  const { error: sessionErr } = await supabase
    .from('live_sessions')
    .select('host_presence, host_offline_candidate, ended_by')
    .limit(1);

  if (sessionErr) {
    console.error(`❌ Stability columns in [live_sessions]: MISSING (${sessionErr.message})`);
    allOk = false;
  } else {
    console.log(`✅ Stability columns in [live_sessions]: Found`);
  }

  console.log("--------------------------------------------------");
  if (allOk) {
    console.log("✨ RESULT: All core tables and columns are valid in the LIVE project.");
  } else {
    console.log("⚠️ RESULT: Diagnostic found issues. Please review the errors above.");
    process.exit(1);
  }
}

runDiagnostics();
