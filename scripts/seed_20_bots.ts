import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE || '';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Faltan variables de entorno SUPABASE_URL_LIVE o SUPABASE_SERVICE_ROLE_KEY_LIVE');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const randomItem = <T>(arr: T[]): T => arr[randomInt(0, arr.length - 1)];
const randomItems = <T>(arr: T[], count: number): T[] => {
    const shuffled = [...arr].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
};

const BOTS_20 = [
    { first_name: 'Roberto', last_name: 'Gómez', nickname: 'beto_mecanico', description: 'Amante de los motores y los clásicos 🚗. Si no estoy en el taller, estoy buscando refacciones.', phrase: 'La grasa sale, la pasión se queda.', avatar: '/bots/avatars/bot_avatar_11.png', cover: '/bots/covers/bot_cover_11.png' },
    { first_name: 'Hugo', last_name: 'Ortiz', nickname: 'hugo_fitness', description: 'Entrenador personal 💪 | Vida fit y buena alimentación. Asesorías DM.', phrase: 'No hay excusas, solo resultados.', avatar: '/bots/avatars/bot_avatar_12.png', cover: '/bots/covers/bot_cover_12.png' },
    { first_name: 'Laura', last_name: 'Vargas', nickname: 'lau_profe', description: 'Maestra de primaria 🍎. Educando a las futuras generaciones de México.', phrase: 'Enseñar es dejar una huella para siempre.', avatar: '/bots/avatars/bot_avatar_13.png', cover: '/bots/covers/bot_cover_13.png' },
    { first_name: 'Ana', last_name: 'Ríos', nickname: 'ana_kpopper', description: 'Multifandom 💜 | BTS, Stray Kids. Bailo cover dance en mis ratos libres.', phrase: 'Borahae 💜', avatar: '/bots/avatars/bot_avatar_14.png', cover: '/bots/covers/bot_cover_14.png' },
    { first_name: 'Carlos', last_name: 'Mendoza', nickname: 'charly_gamer', description: 'Tryhard en Warzone y Valorant 🎮. Streamer los fines de semana.', phrase: 'GG WP. Si me matas es porque había lag.', avatar: '/bots/avatars/bot_avatar_15.png', cover: '/bots/covers/bot_cover_15.png' },
    { first_name: 'Carmen', last_name: 'López', nickname: 'carmen_bakery', description: 'Panadera y emprendedora 🥐. Todo hecho con amor y mantequilla.', phrase: 'Endulzando tus días, un pancito a la vez.', avatar: '/bots/avatars/bot_avatar_16.png', cover: '/bots/covers/bot_cover_16.png' },
    { first_name: 'Miguel', last_name: 'Ángel', nickname: 'mike_skates', description: 'Skater 🛹. Rodando por toda la ciudad.', phrase: 'Caerse está permitido, levantarse es obligatorio.', avatar: '/bots/avatars/bot_avatar_17.png', cover: '/bots/covers/bot_cover_17.png' },
    { first_name: 'Andrea', last_name: 'Navarro', nickname: 'andy_dogs', description: 'Mamá perruna 🐶 | Rescatista independiente. Adoptar salva vidas.', phrase: 'Mis mejores amigos tienen cuatro patas.', avatar: '/bots/avatars/bot_avatar_18.png', cover: '/bots/covers/bot_cover_18.png' },
    { first_name: 'Javier', last_name: 'Soto', nickname: 'dr_javi', description: 'Médico Residente 🩺. Sobreviviendo a base de café y guardias.', phrase: 'Cuidando vidas, durmiendo poco.', avatar: '/bots/avatars/bot_avatar_19.png', cover: '/bots/covers/bot_cover_19.png' },
    { first_name: 'Valeria', last_name: 'Díaz', nickname: 'vale_makeup', description: 'MUA 💄 | Amante del glitter y el skincare. Tips de belleza todos los días.', phrase: 'Tu rostro es el mejor lienzo.', avatar: '/bots/avatars/bot_avatar_20.png', cover: '/bots/covers/bot_cover_20.png' },
    { first_name: 'Ricardo', last_name: 'Pérez', nickname: 'rich_dev', description: 'Fullstack Dev 💻 | Next.js, React. Amante del café de especialidad y el código limpio.', phrase: 'Si compila a la primera, sospecha.', avatar: '/bots/avatars/bot_avatar_21.png', cover: '/bots/covers/bot_cover_21.png' },
    { first_name: 'Bety', last_name: 'García', nickname: 'bety_salon', description: 'Colorista profesional 💇‍♀️. Especialista en balayage y cambios radicales.', phrase: 'Renueva tu look, renueva tu energía.', avatar: '/bots/avatars/bot_avatar_22.png', cover: '/bots/covers/bot_cover_22.png' },
    { first_name: 'José', last_name: 'Cruz', nickname: 'pepe_construye', description: 'Maestro albañil 🧱. Aquí pura calidad y buen cimiento.', phrase: 'Echando mezcla y buena vibra.', avatar: '/bots/avatars/bot_avatar_23.png', cover: '/bots/covers/bot_cover_23.png' },
    { first_name: 'Fernanda', last_name: 'Ruiz', nickname: 'fer_yoga', description: 'Instructora de Yoga 🧘‍♀️. Paz mental y flexibilidad.', phrase: 'Inhala paz, exhala estrés.', avatar: '/bots/avatars/bot_avatar_24.png', cover: '/bots/covers/bot_cover_24.png' },
    { first_name: 'Luis', last_name: 'Campos', nickname: 'luis_foodie', description: 'Explorando las mejores taquerías y restaurantes de México 🌮🥂', phrase: 'Barriga llena, corazón contento.', avatar: '/bots/avatars/bot_avatar_25.png', cover: '/bots/covers/bot_cover_25.png' },
    { first_name: 'Luna', last_name: 'Mística', nickname: 'luna_tarot', description: 'Astrología y Tarot 🔮. Lecturas de energía y consejos espirituales.', phrase: 'El universo tiene un mensaje para ti.', avatar: '/bots/avatars/bot_avatar_26.png', cover: '/bots/covers/bot_cover_26.png' },
    { first_name: 'Daniel', last_name: 'Rojas', nickname: 'dani_driver', description: 'Conductor de Uber 🚗. Conociendo cada bache de esta ciudad.', phrase: 'Siempre cinco estrellas.', avatar: '/bots/avatars/bot_avatar_27.png', cover: '/bots/covers/bot_cover_27.png' },
    { first_name: 'Paola', last_name: 'Vega', nickname: 'pao_design', description: 'Diseñadora Gráfica 🎨. Illustrator, Procreate y muchas ideas.', phrase: 'Haciendo que todo se vea más bonito.', avatar: '/bots/avatars/bot_avatar_28.png', cover: '/bots/covers/bot_cover_28.png' },
    { first_name: 'Alex', last_name: 'Mora', nickname: 'alex_guitar', description: 'Músico independiente 🎸. Tocando en bares y componiendo rolas tristes.', phrase: 'La música expresa lo que no se puede decir.', avatar: '/bots/avatars/bot_avatar_29.png', cover: '/bots/covers/bot_cover_29.png' },
    { first_name: 'Diana', last_name: 'Silva', nickname: 'diana_med', description: 'Estudiante de Medicina 📚. Futura cirujana, actual adicta al RedBull.', phrase: 'Un día menos para graduarme.', avatar: '/bots/avatars/bot_avatar_30.png', cover: '/bots/covers/bot_cover_30.png' }
];

const TIKTOK_VIDEOS = [
    '/bots/videos/bot_video_1.mp4', '/bots/videos/bot_video_2.mp4', '/bots/videos/bot_video_3.mp4',
    '/bots/videos/bot_video_4.mp4', '/bots/videos/bot_video_5.mp4', '/bots/videos/bot_video_6.mp4',
    '/bots/videos/bot_video_7.mp4', '/bots/videos/bot_video_8.mp4', '/bots/videos/bot_video_9.mp4',
    '/bots/videos/bot_video_10.mp4', '/bots/videos/bot_video_11.mp4', '/bots/videos/bot_video_12.mp4',
    '/bots/videos/bot_video_13.mp4', '/bots/videos/bot_video_14.mp4', '/bots/videos/bot_video_15.mp4',
    '/bots/videos/bot_video_16.mp4', '/bots/videos/bot_video_17.mp4', '/bots/videos/bot_video_18.mp4',
    '/bots/videos/bot_video_19.mp4', '/bots/videos/bot_video_20.mp4', '/bots/videos/bot_video_21.mp4',
    '/bots/videos/bot_video_22.mp4', '/bots/videos/bot_video_23.mp4', '/bots/videos/bot_video_24.mp4',
    '/bots/videos/bot_video_25.mp4', '/bots/videos/bot_video_26.mp4', '/bots/videos/bot_video_27.mp4'
];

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
    "¿Qué pasaría si descubrimos que vivimos en una simulación? Yo pediría que me reinicien con más dinero. 💸",
    "A veces extraño a esa persona, luego me acuerdo por qué me alejé y se me pasa. 🛑",
    "México es mágico y surrealista. En ningún otro lado ves a un perro en una moto con lentes de sol. 😎🐕"
];

async function run() {
    console.log('🚀 Iniciando inyección masiva de 20 bots interactivos...');
    const botIds: string[] = [];
    const allInsertedPosts: any[] = [];

    // 1. Crear Perfiles y Publicaciones
    for (let i = 0; i < BOTS_20.length; i++) {
        const bot = BOTS_20[i];
        const email = `bot_${bot.nickname}_v1@gopocket.com`;
        const password = 'PasswordSeguro123!';

        console.log(`\n[${bot.nickname}] Procesando bot...`);

        // Borrar usuario anterior si existe
        const { data: usersData } = await supabase.auth.admin.listUsers();
        const existingUser = usersData?.users.find(u => u.email === email);
        if (existingUser) {
            await supabase.auth.admin.deleteUser(existingUser.id);
        }

        // Crear auth user
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { is_system_bot: true, first_name: bot.first_name, last_name: bot.last_name }
        });

        if (authError || !authData.user) {
            console.error(`Error creando auth para ${bot.nickname}:`, authError);
            continue;
        }

        const userId = authData.user.id;
        botIds.push(userId);

        // Upsert profile
        const fullBio = `${bot.description}\n\n"${bot.phrase}"`;
        const { error: profileError } = await supabase.from('profiles').upsert({
            id: userId,
            first_name: bot.first_name,
            last_name: bot.last_name,
            nickname: bot.nickname,
            bio: fullBio,
            avatar_url: bot.avatar,
            cover_url: bot.cover
        });

        if (profileError) {
            console.error(`Error actualizando perfil para ${bot.nickname}:`, profileError);
            continue;
        }

        // Crear 5 posts por bot
        console.log(`[${bot.nickname}] Creando 5 publicaciones...`);
        const botPosts = [];
        for (let j = 0; j < 5; j++) {
            // Fecha aleatoria en los últimos 7 días
            const date = new Date();
            date.setHours(date.getHours() - randomInt(1, 168)); // 1 a 168 horas atrás
            
            // 3 posts multimedia, 2 de texto
            const hasMedia = j < 3;
            let mediaUrl = null;
            let text = "";

            if (hasMedia) {
                const postNum = randomInt(1, 20); // Usamos bot_post_1 a bot_post_20
                mediaUrl = `/bots/posts/bot_post_${postNum}.png`;
                text = "Mi vibra de hoy ✨📸";
            } else {
                text = randomItem(TEXT_POSTS);
            }

            const { data: postData, error: postError } = await supabase.from('social_posts').insert({
                user_id: userId,
                body: text,
                images: mediaUrl ? [mediaUrl] : [],
                created_at: date.toISOString()
            }).select().single();

            if (postError) {
                console.error(`Error creando post para ${bot.nickname}:`, postError);
            } else if (postData) {
                botPosts.push(postData);
                allInsertedPosts.push(postData);
            }
        }
    }

    console.log(`\n✅ Creados ${botIds.length} bots y ${allInsertedPosts.length} posts.`);

    if (allInsertedPosts.length === 0) {
        console.log("No hay posts para interactuar. Terminando.");
        process.exit(0);
    }

    // 2. Simulación de Interacciones (Likes y Shares)
    console.log('\n🤖 Iniciando simulación de Likes y Shares cruzados...');
    
    for (const botId of botIds) {
        // Dar Like a 4 posts de otros bots
        const otherPosts = allInsertedPosts.filter(p => p.author_id !== botId);
        const postsToLike = randomItems(otherPosts, Math.min(4, otherPosts.length));
        
        for (const post of postsToLike) {
            await supabase.from('social_reactions').upsert({
                post_id: post.id,
                user_id: botId,
                reaction_type: 'like'
            });
        }

        // Compartir 1 a 3 posts de otros bots
        const shareCount = randomInt(1, 3);
        const postsToShare = randomItems(otherPosts, Math.min(shareCount, otherPosts.length));

        for (const post of postsToShare) {
            const shareDate = new Date();
            shareDate.setHours(shareDate.getHours() - randomInt(1, 24));
            
            await supabase.from('social_posts').insert({
                user_id: botId,
                is_share: true,
                shared_post_id: post.id,
                created_at: shareDate.toISOString()
            });
        }
    }

    console.log('✅ Interacciones completadas exitosamente.');
    console.log('🚀 Fin del script.');
}

run();
