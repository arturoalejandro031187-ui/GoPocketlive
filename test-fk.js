require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.SUPABASE_URL_LIVE, process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE);

async function test() {
  const { error } = await db.from('profiles').upsert({ id: '00000000-0000-0000-0000-000000000000', full_name: 'Test' });
  console.log(error);
}
test();
