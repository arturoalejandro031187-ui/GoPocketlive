const cp = require('child_process');
const fs = require('fs');

const env = fs.readFileSync('C:\\Users\\ALEJANDRO\\Documents\\pocketcash\\.env.local', 'utf8');
const anonPair = env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY="([^"]+)"/);
const svcPair = env.match(/SUPABASE_SERVICE_ROLE_KEY="([^"]+)"/);

const setKey = (k, v) => {
   console.log('Borrando', k);
   ['production', 'preview', 'development'].forEach(envType => {
      try { cp.execSync(`npx vercel env rm ${k} ${envType} --yes`, {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash', shell: 'powershell.exe'}); } catch(e){}
   });
   console.log('Aplicando', k);
   ['production', 'preview', 'development'].forEach(envType => {
      cp.execSync(`node -e "process.stdout.write('${v}')" | npx vercel env add ${k} ${envType}`, {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash', shell: 'powershell.exe'});
   });
}

setKey('NEXT_PUBLIC_SUPABASE_ANON_KEY', anonPair[1]);
setKey('SUPABASE_SERVICE_ROLE_KEY', svcPair[1]);

console.log('Nuevas Keys Aplicadas. Forzando despliegue...');
cp.execSync('npx vercel --prod --yes', {cwd:'C:\\Users\\ALEJANDRO\\Documents\\pocketcash', stdio: 'inherit', shell: 'powershell.exe'});
