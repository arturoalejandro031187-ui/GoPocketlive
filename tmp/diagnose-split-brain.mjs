import { createClient } from '@supabase/supabase-js';

const urlMain = process.env.NEXT_PUBLIC_SUPABASE_URL;
const keyMain = process.env.SUPABASE_SERVICE_ROLE_KEY;

const urlLive = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
const keyLive = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

if (!urlMain || !keyMain || !urlLive || !keyLive) {
    console.error('Missing env vars');
    process.exit(1);
}

const supabaseMain = createClient(urlMain, keyMain, { auth: { persistSession: false } });
const supabaseLive = createClient(urlLive, keyLive, { auth: { persistSession: false } });

async function checkSplitBrain() {
    console.log('--- DIAGNÓSTICO DE IDENTIDAD (SPLIT-BRAIN) ---');
    
    // Buscar perfil con el nombre 'alejandrodorantes847' o al menos listar los perfiles parecidos
    const { data: profilesMain, error: errMain } = await supabaseMain
        .from('profiles')
        .select('*')
        .eq('email', 'alejandrodorantes847@gmail.com')
        .limit(5);
        
    const { data: profilesLive, error: errLive } = await supabaseLive
        .from('profiles')
        .select('id, email, username')
        .limit(5);

    console.log('\n[POCKETCASH / MAIN] Perfiles encontrados:');
    console.log(JSON.stringify(profilesMain || errMain, null, 2));

    console.log('\n[GOPOCKET LIVE] Perfiles encontrados:');
    console.log(JSON.stringify(profilesLive || errLive, null, 2));

    if (profilesMain?.[0]) {
        const uid = profilesMain[0].id;
        const { data: wallet } = await supabaseMain
            .from('wallets')
            .select('*')
            .eq('user_id', uid)
            .single();
        console.log(`\nWallet en PocketCash para ${uid}:`);
        console.log(JSON.stringify(wallet, null, 2));
    }
}

checkSplitBrain();
