import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function checkTable() {
  const { data, error } = await supabase
    .from('user_owned_emoji_packs')
    .select('*')
    .limit(1);

  if (error) {
    console.log('Error or table missing:', error.message);
  } else {
    console.log('Table user_owned_emoji_packs exists.');
  }
}

checkTable();
