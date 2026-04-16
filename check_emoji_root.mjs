import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function check() {
  console.log('Validando conexión a Supabase...');
  const { data, error } = await supabase.from('user_owned_emoji_packs').select('*').limit(1);
  if (error) {
    console.error('❌ Error o la tabla user_owned_emoji_packs NO existe:', error.message);
  } else {
    console.log('✅ ¡La tabla user_owned_emoji_packs EXISTE en Supabase!');
  }
}
check();
