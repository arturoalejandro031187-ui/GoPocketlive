import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkTables() {
    const { data, error } = await supabase.rpc('get_tables_info', {}).catch(() => ({ data: null, error: 'RPC not found' }));
    if (error) {
        // Fallback: try to select from a common table
        const { error: err2 } = await supabase.from('notifications').select('id').limit(1);
        console.log('Notifications table exists:', !err2);
        
        const { error: err3 } = await supabase.from('business_notifications').select('id').limit(1);
        console.log('Business Notifications table exists:', !err3);
    } else {
        console.log('Tables:', data);
    }
}

checkTables();
