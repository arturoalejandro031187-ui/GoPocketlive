import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Define NEXT_PUBLIC_SUPABASE_URL (o SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey);

async function checkFinal() {
  const { data: appSettings, error: aError } = await supabase.from('app_settings').select('*');
  if (aError) console.error('app_settings Error:', aError.message);
  else console.log('APP_SETTINGS:', JSON.stringify(appSettings));

  const { data: alejandro } = await supabase
    .from('profiles')
    .select('*')
    .eq('full_name', 'Alejandro Dorantes');
  console.log('ALEJANDRO_PROFILE:', JSON.stringify(alejandro));
}

checkFinal();
