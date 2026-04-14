import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE!, process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE!);

async function main() {
  const { data, error } = await db.from('social_reports').select('*').limit(1);
  console.log('Error:', error);
  console.log('Data:', data);
}
main();
