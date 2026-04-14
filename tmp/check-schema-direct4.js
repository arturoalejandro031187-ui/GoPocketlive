const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function test(col) {
    const res = await fetch(`${url}/rest/v1/live_qa_items?select=${col}&limit=1`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    console.log(`Checking ${col}:`, data);
}
test('content');
test('text');
test('body');
test('mensaje');
