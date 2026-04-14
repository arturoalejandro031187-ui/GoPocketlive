const { createClient } = require('@supabase/supabase-js');

async function testKeys() {
    console.log("Testing Main Hub DB ANON key...");
    const urlMain = 'https://xlnxdzocwgrzqoznmarc.supabase.co';
    const anonMainKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg';

    try {
        const anonMain = createClient(urlMain, anonMainKey);
        const { data, error } = await anonMain.from('profiles').select('id').limit(1);
        if (error) {
            console.error("MAIN DB ANON ERROR:", error.message);
        } else {
            console.log("MAIN DB ANON SUCCESS", data);
        }
    } catch(e) {
        console.error("MAIN DB ANON FATAL:", e.message);
    }
}
testKeys();
