import { createClient } from '@supabase/supabase-js';

// Load env vars
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const supabaseLiveUrl = process.env.EXPO_PUBLIC_SUPABASE_LIVE_URL;
const supabaseLiveKey = process.env.EXPO_PUBLIC_SUPABASE_LIVE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing main token env vars");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);
const supabaseLive = createClient(supabaseLiveUrl, supabaseLiveKey);

async function checkTokens() {
  console.log("Checking MAIN DB...");
  const { data: mainData, error: mainErr } = await supabase.from('push_tokens').select('*').limit(10);
  if (mainErr) console.error("Main DB Error:", mainErr);
  else console.log(`Found ${mainData.length} tokens in Main DB`, mainData);

  console.log("\nChecking LIVE DB...");
  const { data: liveData, error: liveErr } = await supabaseLive.from('push_tokens').select('*').limit(10);
  if (liveErr) console.error("Live DB Error:", liveErr);
  else console.log(`Found ${liveData.length} tokens in Live DB`, liveData);
}

checkTokens();
