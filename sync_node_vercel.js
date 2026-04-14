const { spawn } = require('child_process');
const fs = require('fs');

const vars = {
    "NEXT_PUBLIC_SUPABASE_URL": "https://xlnxdzocwgrzqoznmarc.supabase.co",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg",
    "SUPABASE_URL": "https://xlnxdzocwgrzqoznmarc.supabase.co",
    "SUPABASE_SERVICE_ROLE_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2ODc4MjM2NywiZXhwIjoyMDg0MzU4MzY3fQ.ZJA4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi17ahxY",
    "BRIDGE_SECRET": "e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d",
    "POCKETCASH_API_URL": "https://www.pocketcash.com.mx",
    "LIVEKIT_API_KEY": "gopocket-livekit",
    "LIVEKIT_API_SECRET": "7SCiMk0Qb9EOoDeYIpsX1T3cvtUNRVmhrLKAf2Z5J84xu6wB",
    "LIVEKIT_URL": "wss://livekit.gopocket.com.mx"
};

const evs = ['production']; // Only overriding production this time

async function removeKey(key, env) {
    return new Promise((resolve) => {
        const proc = spawn('vercel', ['env', 'rm', key, env, '-y'], { shell: true });
        proc.on('close', () => resolve());
    });
}

async function setKey(key, value, env) {
    return new Promise((resolve, reject) => {
        console.log(`Setting ${key} for ${env}...`);
        const proc = spawn('vercel', ['env', 'add', key, env], { shell: true });
        proc.stdin.write(value);
        proc.stdin.end();
        proc.on('close', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`Failed to add ${key}`));
        });
    });
}

async function run() {
    for (const key of Object.keys(vars)) {
        await removeKey(key, 'production');
        await setKey(key, vars[key], 'production');
    }
    console.log("All clean variables set successfully WITHOUT ANY NEWLINE BYTES!");
}

run().catch(console.error);
