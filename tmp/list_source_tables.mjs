import { createClient } from '@supabase/supabase-js';
const s = createClient('https://xlnxdzocwgrzqoznmarc.supabase.co', 'sb_secret_-iPhFdiu6TklFHOuWui2jQ_tcRoStsg');

async function main() {
  const { data, error } = await s.from('information_schema.tables').select('table_name').eq('table_schema', 'public');
  if (error) {
    console.error('ERROR:', error);
    process.exit(1);
  }
  console.log('SOURCE_TABLE_LIST:', JSON.stringify(data.map(t => t.table_name)));
  process.exit(0);
}

main();
