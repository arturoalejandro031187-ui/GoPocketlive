import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Define NEXT_PUBLIC_SUPABASE_URL (o SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey);

async function findMaster() {
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .or('full_name.ilike.%gopocket%,email.ilike.%gopocket%')
    .limit(5);

  if (error) {
    console.error('Error searching master account:', error);
    return;
  }

  console.log('SEARCH_RESULTS:', JSON.stringify(profiles));
}

findMaster();
