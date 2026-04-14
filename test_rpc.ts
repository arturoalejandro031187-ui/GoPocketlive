import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Define NEXT_PUBLIC_SUPABASE_URL (o SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY en el entorno.');
  process.exit(1);
}

const s = createClient(url, key);

async function run() {
  const userId = '86f3aca0-5d8d-41e6-923c-bd5e014c9abd';

  const skinIds = ['rgb-neon', 'cyberpunk', 'gold', 'ultra-instinct'];

  for (const skinId of skinIds) {
    const { error } = await s.from('user_owned_skins').upsert(
      { user_id: userId, skin_id: skinId },
      { onConflict: 'user_id,skin_id' }
    );
    if (error) console.log(`Error ${skinId}:`, error.message);
    else console.log(`✅ ${skinId} registered`);
  }

  const { data } = await s.from('user_owned_skins').select('skin_id').eq('user_id', userId);
  console.log('\nAll owned skins:', data?.map((d) => d.skin_id));
}
run();
