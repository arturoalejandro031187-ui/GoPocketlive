const fs = require('fs');
const { execSync } = require('child_process');

const envLocal = fs.readFileSync('C:\\\\Users\\\\ALEJANDRO\\\\Documents\\\\pocketcash\\\\.env.local', 'utf8');

const anonMatch = envLocal.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=\"(.+)\"/);
const urlMatch = envLocal.match(/NEXT_PUBLIC_SUPABASE_URL=\"(.+)\"/);
const serviceMatch = envLocal.match(/SUPABASE_SERVICE_ROLE_KEY=\"(.+)\"/);

const anon = anonMatch[1];
const url = urlMatch[1];
const service = serviceMatch[1];

function push(key, value) {
   console.log('Pushing ' + key + '...');
   try { execSync(`vercel env rm ${key} production preview development --yes`, {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash'}) } catch(e){}
   execSync(`node -e "process.stdout.write('${value}')" | vercel env add ${key} production preview development`, {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash', stdio: 'inherit', shell: 'powershell.exe'});
}

console.log('Syncing keys to vercel...');
push('NEXT_PUBLIC_SUPABASE_ANON_KEY', anon);
push('NEXT_PUBLIC_SUPABASE_URL', url);
push('SUPABASE_SERVICE_ROLE_KEY', service);

console.log('Deploying...');
try {
   execSync('npx vercel --prod --yes', {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash', stdio: 'inherit', shell: 'powershell.exe'});
} catch(e) {
   console.error('Error in deployment, probably Vercel CLI sync');
}
