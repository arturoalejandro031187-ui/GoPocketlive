require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
    const { error } = await db.rpc('exec_sql', { sql: 'ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cover_url TEXT;' });
    if (error && error.message.includes('function "exec_sql" does not exist')) {
        // If no RPC, let's just make a subagent do it if we must. But we can't from node without pg.
        console.log('NO RPC');
    } else {
        console.log('RPC RES:', error);
    }
}
run();
