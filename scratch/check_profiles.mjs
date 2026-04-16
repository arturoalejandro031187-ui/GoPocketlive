import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function checkProfiles() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  console.log(`Checking profiles in Default DB: ${process.env.NEXT_PUBLIC_SUPABASE_URL}`);
  const { data, error } = await supabase.from('profiles').select('id').limit(1);
  if (error) {
    console.log(`❌ Default DB: Profiles table missing or error: ${error.message}`);
  } else {
    console.log(`✅ Default DB: Profiles table exists!`);
  }
}

checkProfiles();
