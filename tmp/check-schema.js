const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function check() {
    console.log("Checking live_qa_items:");
    const { data: q1, error: e1 } = await supabase.from('live_qa_items').select('*').limit(1);
    console.log("Data:", q1);
    console.log("Error:", e1);
    
    // Also, tell postgREST to reload the schema specifically.
    console.log("If missing, trying to notify pgrst reload...");
    await supabase.rpc('reload_schema'); // This might not exist, but let's try
}
check();
