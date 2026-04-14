const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function test() {
    console.log("Forcing order error on live_qa_items to get columns hint:");
    const res = await fetch(`${url}/rest/v1/live_qa_items?order=foo.asc`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    console.log("Result:", data);
}
test();
