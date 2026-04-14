const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

function base64urlEncode(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

const header = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const payloadAnon = base64urlEncode({'iss':'supabase','ref':'xrvdhczenmpkypolcrwq','role':'anon','iat':1772566388,'exp':2088142388});
const sigAnon = '7DJbUn2FWbXegBTRrsbpymyeQCz0EAqUAEdr2X6Azhk';
const fixedAnon = `${header}.${payloadAnon}.${sigAnon}`;

const payloadService = base64urlEncode({'iss':'supabase','ref':'xrvdhczenmpkypolcrwq','role':'service_role','iat':1772566388,'exp':2088142388});
const sigService = 'PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog';
const fixedService = `${header}.${payloadService}.${sigService}`;

(async () => {
    try {
        const sb = createClient('https://xrvdhczenmpkypolcrwq.supabase.co', fixedService);
        const { data, error } = await sb.from('wallets').select('*').limit(1);
        if (error) {
            console.error('Error con fixedService:', error);
        } else {
            console.log('SUCCESS! Las llaves arregladas funcionan. Reemplazando .env.local de PocketCash...');
            
            // Read old env
            let envLocal = fs.readFileSync('C:\\Users\\ALEJANDRO\\Documents\\pocketcash\\.env.local', 'utf8');
            
            // Reemplazar keys
            envLocal = envLocal.replace(/NEXT_PUBLIC_SUPABASE_ANON_KEY=".+"/, `NEXT_PUBLIC_SUPABASE_ANON_KEY="${fixedAnon}"`);
            envLocal = envLocal.replace(/SUPABASE_SERVICE_ROLE_KEY=".+"/, `SUPABASE_SERVICE_ROLE_KEY="${fixedService}"`);
            
            fs.writeFileSync('C:\\Users\\ALEJANDRO\\Documents\\pocketcash\\.env.local', envLocal);
            console.log('Se guardaron las llaves NUEVAS en pocketcash');
        }
    } catch(e) {
        console.error(e);
    }
})();
