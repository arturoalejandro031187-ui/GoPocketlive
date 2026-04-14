import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
// Use explicit paths for dotenv
dotenv.config({ path: '.env.production' });
dotenv.config({ path: '.env.local' });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE!, process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE!);

async function main() {
  const { data, error } = await db.from('social_reports').insert({
      reporter_id: '123e4567-e89b-12d3-a456-426614174000', // random uuid
      target_id: '123e4567-e89b-12d3-a456-426614174000',
      target_type: 'post',
      reason: '[COMUNIDAD] Spam',
      comment: 'si',
      status: 'pending'
  });
  console.log('Error:', error);
}
main();
