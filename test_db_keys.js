const { createClient } = require('@supabase/supabase-js');

async function testKeys() {
    console.log("Testing Live Standalone DB keys...");
    const urlLive = 'https://uswmgucdgmdvpyxowjwk.supabase.co';
    const keyLive = 'sb_secret_VAqcIZVmznSNrvraQUUZ9Q_XiDEbe3x';
    
    try {
        const adminLive = createClient(urlLive, keyLive);
        const { data, error } = await adminLive.from('live_sessions').select('id').limit(1);
        if (error) {
            console.error("LIVE DB ERROR:", error.message);
        } else {
            console.log("LIVE DB SUCCESS:", data);
        }
    } catch(e) {
        console.error("LIVE DB FATAL:", e.message);
    }

    console.log("Testing Main Hub DB keys...");
    const urlMain = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
    const keyMain = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2ODc4MjM2NywiZXhwIjoyMDg0MzU4MzY3fQ.ZJA4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi17ahxY';
    try {
        const adminMain = createClient(urlMain, keyMain);
        const { data, error } = await adminMain.from('profiles').select('id').limit(1);
        if (error) {
            console.error("MAIN DB ERROR:", error.message);
        } else {
            console.log("MAIN DB SUCCESS:", data);
        }
    } catch(e) {
        console.error("MAIN DB FATAL:", e.message);
    }
}
testKeys();
