const { spawn } = require('child_process');

const keysToRemove = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SUPABASE_URL_LIVE",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE",
    "SUPABASE_SERVICE_ROLE_KEY_LIVE",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "LIVEKIT_URL",
    "BRIDGE_SECRET",
    "POCKETCASH_API_URL",
    "GOPOCKET_API_URL"
];

const envs = ["production", "preview", "development"];

async function removeKey(key, env) {
    return new Promise((resolve) => {
        // -y auto-confirms in vercel cli
        const proc = spawn('vercel', ['env', 'rm', key, env, '-y'], { shell: true });
        proc.on('close', () => resolve());
    });
}

async function run() {
    console.log("Comenzando eliminación masiva...");
    for (const key of keysToRemove) {
        for (const env of envs) {
            console.log(`Borrando ${key} de ${env}...`);
            await removeKey(key, env);
        }
    }
    console.log("¡Variables eliminadas!");
}

run().catch(console.error);
