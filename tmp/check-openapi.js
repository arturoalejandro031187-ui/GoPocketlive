const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/)[1].trim();
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/)[1].trim();

async function test() {
    console.log("Fetching OpenAPI spec...");
    const res = await fetch(`${url}/rest/v1/?apikey=${key}`);
    const spec = await res.json();
    const tableDef = spec.definitions?.live_qa_items;
    console.log("live_qa_items definitions:");
    console.log(JSON.stringify(tableDef, null, 2));
}
test();
