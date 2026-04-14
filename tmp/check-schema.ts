import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

const supabase = createClient(SUPABASE_URL!, SUPABASE_KEY!);

async function check() {
    const { data, error } = await supabase.rpc('get_live_qa_columns'); // this might not exist.
    // Let's do raw check if we don't have RPC:
    // Just select 1 row, but if it has no rows we can't see columns...
    // Let's try to notify the cache first just in case it's a cache issue
    console.log("Supabase URL:", SUPABASE_URL);
}
check();
