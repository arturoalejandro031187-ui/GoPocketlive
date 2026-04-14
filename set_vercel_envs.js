const { execSync } = require('child_process');

const addEnv = (cwd, key, value) => {
    const targets = 'production,preview,development';
    console.log(`Adding ${key} to ${cwd}...`);
    try {
        // Ignoramos el error si no existe previamente
        execSync(`vercel env rm ${key} ${targets} -y`, { cwd, stdio: 'ignore' });
    } catch(e) {}

    try {
        execSync(`vercel env add ${key} ${targets}`, { cwd, input: value, stdio: 'inherit' });
        console.log(`✅ Success: ${key} injected into Vercel cloud.`);
    } catch (e) {
        console.error(`❌ Failed ${key}: ${e.message}`);
    }
};

addEnv('C:\\Users\\ALEJANDRO\\Documents\\Pocket-App', 'BRIDGE_SECRET', 'e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d');
addEnv('C:\\Users\\ALEJANDRO\\Documents\\pocketcash', 'NEXT_PUBLIC_APP_URL', 'https://www.pocketcash.com.mx');
addEnv('C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL', 'GOPOCKET_API_URL', 'https://www.gopocket.com.mx');
addEnv('C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL', 'NEXT_PUBLIC_APP_URL', 'https://live.gopocket.com.mx');

console.log('✅ ENV propagation script complete.');
