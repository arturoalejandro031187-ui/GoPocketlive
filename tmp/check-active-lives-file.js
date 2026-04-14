const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function check() {
    const res = await fetch(`${url}/rest/v1/live_sessions?status=eq.live&select=id,status,started_at,host_id`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    fs.writeFileSync('tmp/active_lives.json', JSON.stringify(data, null, 2));
}
check();
