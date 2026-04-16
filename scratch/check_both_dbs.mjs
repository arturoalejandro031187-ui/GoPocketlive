import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function check(url, key, label) {
  const supabase = createClient(url, key);
  console.log(`Checking ${label}: ${url}`);
  const { data, error } = await supabase.from('user_owned_emoji_packs').select('*').limit(1);
  if (error) {
    console.log(`❌ ${label}: Table missing or error: ${error.message}`);
  } else {
    console.log(`✅ ${label}: Table exists!`);
  }
}

async function run() {
  await check(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, 'Default DB');
  await check(process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE, process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE, 'Live DB');
}

run();
