const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function killStuck() {
    console.log("Forzando fin del live_session atascado...");
    const res = await fetch(`${url}/rest/v1/live_sessions?id=eq.fd4c9fa9-27dd-44a8-90ba-fc57a23b6995`, {
        method: 'PATCH',
        headers: {
            'apikey': key,
            'Authorization': `Bearer ${key}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=representation'
        },
        body: JSON.stringify({
            status: 'ended',
            ended_at: new Date().toISOString()
        })
    });
    
    // Also we must restore the hours!
    // Since the system might deduct hours later through the cron, we won't deduct them.
    // Actually, wait! The cron job might have ALREADY deducted them incrementally?
    // Let's check `live_extra_hours`
    const extraRes = await fetch(`${url}/rest/v1/live_extra_hours?user_id=eq.86f3aca0-5d8d-41e6-923c-bd5e014c9abd`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const extraData = await extraRes.json();
    console.log("Extra hours DB Balance:", extraData);
}
killStuck();
