const { execSync } = require('child_process');

const addEnv = (cwd, key, value) => {
    const targets = 'production,preview,development';
    console.log(`Adding ${key} to ${cwd}...`);
    try {
        execSync(`vercel env rm ${key} ${targets} -y`, { cwd, stdio: 'ignore' });
    } catch(e) {}

    try {
        execSync(`vercel env add ${key} ${targets}`, { cwd, input: value, stdio: 'inherit' });
        console.log(`✅ Success: ${key} injected into Vercel cloud.`);
    } catch (e) {
        console.error(`❌ Failed ${key}: ${e.message}`);
    }
};

const dir = 'C:\\Users\\ALEJANDRO\\Documents\\GOPOCKET LIVE ORIGINAL';
addEnv(dir, 'BRIDGE_SECRET', 'e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d');
addEnv(dir, 'POCKETCASH_API_URL', 'https://www.pocketcash.com.mx');
addEnv(dir, 'GOPOCKET_API_URL', 'https://www.gopocket.com.mx');

console.log('✅ ENV propagation script complete.');
