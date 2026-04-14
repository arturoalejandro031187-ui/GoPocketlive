const { execSync } = require('child_process');
const path = require('path');

const pocketcashDir = path.resolve(__dirname, '../pocketcash');

const envs = {
    'NEXT_PUBLIC_SUPABASE_URL': 'https://xrvdhczenmpkypolcrwq.supabase.co',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2VzIiwicmVmIjoieHJ2ZGhjemVubXBreXBvbGNyd3EiLCJyb2xlIjoiYW5vbiIsImlhdCI6MTc3MjU2NjM4OCwiZXhwIjoyMDg4MTQyMzg4fQ.7DJbUn2FWbXegBTRrsbpymyeQCz0EAqUAEdr2X6Azhk',
    'SUPABASE_SERVICE_ROLE_KEY': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2VzIiwicmVmIjoieHJ2ZGhjemVubXBreXBvbGNyd3EiLCJyb2xlIjoic2VydmljZV9yb2xlIiwiaWF0IjoxNzcyNTY2Mzg4LCJleHAiOjIwODgxNDIzODh9.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog'
};

const run = (cmd) => {
    try {
        console.log(`Ejecutando: ${cmd}`);
        return execSync(cmd, { cwd: pocketcashDir, stdio: 'inherit', shell: 'powershell.exe' });
    } catch (e) {
        console.error(`Error ejecutando comando: ${cmd}`);
        // No lanzamos excepcion para poder continuar si falla el 'rm' porque no exista
    }
};

for (const [key, value] of Object.entries(envs)) {
    // Primero removemos el valor anterior (production, preview, development)
    run(`vercel env rm ${key} production --yes`);
    run(`vercel env rm ${key} preview --yes`);
    run(`vercel env rm ${key} development --yes`);
    
    // Luego lo volvemos a inyectar leyendo desde stdin sin newline (node stdout)
    run(`node -e "process.stdout.write('${value}')" | vercel env add ${key} production`);
    run(`node -e "process.stdout.write('${value}')" | vercel env add ${key} preview`);
    run(`node -e "process.stdout.write('${value}')" | vercel env add ${key} development`);
}

console.log('✅ Variables de Entorno de PocketCash inyectadas en Vercel exitosamente.');
