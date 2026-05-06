import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const randomItem = <T>(arr: T[]): T => arr[randomInt(0, arr.length - 1)];

const TEXT_POSTS = [
    "Díganme que no soy el único que se siente estafado con este clima bipolar en México. 🥶🔥",
    "Extraño cuando las cosas eran más simples y mi única preocupación era llegar a ver Dragon Ball. 🐉",
    "Todo a su tiempo, lo que es para ti te encuentra... ⏳✨",
    "Siento que estoy en ese punto de la vida donde solo quiero paz mental y unos buenos tacos al pastor. 🌮",
    "Wey, si vas a contar el chisme, cuéntalo completo. No me dejes con la duda. 🙄",
    "La vida adulta es básicamente decir 'qué cansancio' hasta el fin de semana... y luego dormir todo el fin. 💤",
    "Cerrando ciclos, pero abriendo el refri cada 5 minutos. 🤡",
    "Alguien explíqueme por qué el café sabe mil veces mejor cuando hace frío. ☕❄️",
    "Indirecta muy directa: Si no sumas, no restes. Así de simple. ✌️",
    "México es mágico y surrealista. En ningún otro lado ves a un perro en una moto con lentes de sol. 😎🐕"
];

async function run() {
    console.log('🚀 Iniciando corrección de fotos repetidas...');
    
    // Obtener los 20 bots
    const { data: usersData } = await supabase.auth.admin.listUsers();
    if (!usersData) return;

    const bots = usersData.users.filter(u => u.email && u.email.includes('_v1@gopocket.com'));
    console.log(`Encontrados ${bots.length} bots para corregir.`);

    // Eliminar todos sus posts existentes
    for (const bot of bots) {
        await supabase.from('social_posts').delete().eq('user_id', bot.id);
    }
    console.log('✅ Posts anteriores eliminados para evitar duplicados.');

    // Preparar 60 imágenes únicas (41 locales, 19 picsum)
    const uniqueImages: string[] = [];
    for (let i = 1; i <= 41; i++) {
        uniqueImages.push(`/bots/posts/bot_post_${i}.png`);
    }
    for (let i = 42; i <= 60; i++) {
        uniqueImages.push(`https://picsum.photos/seed/gopocket_${i}/800/800`);
    }

    // Mezclar las imágenes para que no queden agrupadas por temática en un solo bot
    const shuffledImages = uniqueImages.sort(() => 0.5 - Math.random());

    const allInsertedPosts: any[] = [];
    let imageIndex = 0;

    for (const bot of bots) {
        console.log(`[${bot.email}] Creando 5 publicaciones únicas...`);
        for (let j = 0; j < 5; j++) {
            const date = new Date();
            date.setHours(date.getHours() - randomInt(1, 168));
            
            const hasMedia = j < 3;
            let mediaUrl = null;
            let text = "";

            if (hasMedia) {
                mediaUrl = shuffledImages[imageIndex++];
                text = "Mi vibra de hoy ✨📸";
            } else {
                text = randomItem(TEXT_POSTS);
            }

            const { data: postData, error: postError } = await supabase.from('social_posts').insert({
                user_id: bot.id,
                body: text,
                images: mediaUrl ? [mediaUrl] : [],
                created_at: date.toISOString()
            }).select().single();

            if (!postError && postData) {
                allInsertedPosts.push(postData);
            }
        }
    }

    console.log(`\n✅ Creados ${allInsertedPosts.length} posts con fotos únicas.`);

    // Recrear Likes y Shares
    console.log('🤖 Reiniciando interacciones cruzadas...');
    for (const bot of bots) {
        const otherPosts = allInsertedPosts.filter(p => p.user_id !== bot.id);
        const shuffled = [...otherPosts].sort(() => 0.5 - Math.random());
        const postsToLike = shuffled.slice(0, 4);
        
        for (const post of postsToLike) {
            await supabase.from('social_reactions').upsert({
                post_id: post.id,
                user_id: bot.id,
                reaction_type: 'like'
            });
        }

        const shareCount = randomInt(1, 3);
        const postsToShare = shuffled.slice(4, 4 + shareCount);
        for (const post of postsToShare) {
            const shareDate = new Date();
            shareDate.setHours(shareDate.getHours() - randomInt(1, 24));
            
            await supabase.from('social_posts').insert({
                user_id: bot.id,
                is_share: true,
                shared_post_id: post.id,
                created_at: shareDate.toISOString()
            });
        }
    }
    
    console.log('✅ Corrección terminada!');
}

run();
