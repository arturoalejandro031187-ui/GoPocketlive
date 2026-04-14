const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function fix() {
    const userId = '86f3aca0-5d8d-41e6-923c-bd5e014c9abd';
    
    const extraRes = await fetch(`${url}/rest/v1/live_extra_hours?user_id=eq.${userId}`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const extraData = await extraRes.json();
    console.log("Current Extra DB Balance:", extraData[0]?.minutes_balance);

    const targetMinutes = 6000;
    if (extraData[0]?.minutes_balance !== targetMinutes) {
        console.log(`Forcing balance to ${targetMinutes} minutes...`);
        await fetch(`${url}/rest/v1/live_extra_hours?user_id=eq.${userId}`, {
            method: 'PATCH',
            headers: {
                'apikey': key,
                'Authorization': `Bearer ${key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                minutes_balance: targetMinutes,
                updated_at: new Date().toISOString()
            })
        });
        console.log("Done.");
    }
}
fix();
