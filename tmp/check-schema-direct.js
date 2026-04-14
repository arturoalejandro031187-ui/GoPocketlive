const fs = require('fs');
const env = fs.readFileSync('.env.local', 'utf-8');
const urlMatch = env.match(/NEXT_PUBLIC_SUPABASE_URL_LIVE=(.*)/);
const keyMatch = env.match(/SUPABASE_SERVICE_ROLE_KEY_LIVE=(.*)/);

const url = urlMatch ? urlMatch[1].trim() : null;
const key = keyMatch ? keyMatch[1].trim() : null;

if (!url || !key) {
    console.error("Missing credentials");
    process.exit(1);
}

// Fetch 1 row or check if column exists
async function test() {
    try {
        console.log("Checking live_qa_items via direct REST...");
        const res = await fetch(`${url}/rest/v1/live_qa_items?select=*&limit=1`, {
            headers: {
                'apikey': key,
                'Authorization': `Bearer ${key}`
            }
        });
        const data = await res.json();
        console.log("Data/Error:", data);
        
        // Let's also check the schema definition directly if we can
        // By triggering an error on a non-existent column, we see if it's listed.
    } catch(e) {
        console.error(e);
    }
}
test();
