const { createClient } = require('@supabase/supabase-js');
const dbAuth = createClient('https://xlnxdzocwgrzqoznmarc.supabase.co', process.env.SUPABASE_SERVICE_ROLE_KEY);

async function check() {
  const { data: pAuth } = await dbAuth.from('profiles').select('id, full_name, nickname, avatar_url').ilike('full_name', '%Alejandro%');
  console.log(pAuth);
}
check();
