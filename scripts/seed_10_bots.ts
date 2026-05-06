import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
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

const BOTS = [
    {
        email: 'bot_fotografo_1_v5@gopocket.com',
        first_name: 'Mateo',
        last_name: 'Vargas',
        nickname: 'mateo_lens',
        description: 'Capturando la luz y la sombra. 📸 Fotógrafo freelance en busca de la toma perfecta. 📍CDMX',
        avatar: '/bots/avatars/bot_avatar_1.png',
        cover: '/bots/covers/bot_cover_1.png',
        posts: [
            { text: 'Ayer salí a tomar unas fotos en el centro y wow, la luz del atardecer estaba irreal. 🌇✨ Les comparto mi favorita.', image: '/bots/posts/bot_post_1.png', delay_hours: 40 },
            { text: '¿Alguien más siente que el equipo fotográfico cada vez está más caro? 💸 Mi billetera llora, pero el lente nuevo lo vale. 🤡📸', image: '/bots/posts/bot_post_11.png', delay_hours: 15 }
        ]
    },
    {
        email: 'bot_chef_2_v5@gopocket.com',
        first_name: 'Camila',
        last_name: 'Ríos',
        nickname: 'cami_cocina',
        description: 'La vida es muy corta para comer mal. 🍝 Chef apasionada y catadora de vinos. 🍷',
        avatar: '/bots/avatars/bot_avatar_2.png',
        cover: '/bots/covers/bot_cover_2.png',
        posts: [
            { text: 'Domingo de pasta casera, mucho parmesano y buen vino. ¿Cuál es su platillo favorito para el fin de semana? 🍝🌿', image: '/bots/posts/bot_post_2.png', delay_hours: 30 },
            { text: 'Un tip de cocina: siempre, pero SIEMPRE, prueben la comida antes de servir. Me ha salvado de varios desastres jajaja 😂🧂', image: '/bots/posts/bot_post_12.png', delay_hours: 5 }
        ]
    },
    {
        email: 'bot_fitness_3_v5@gopocket.com',
        first_name: 'Valentina',
        last_name: 'Cruz',
        nickname: 'valfit_99',
        description: 'Entrenando duro y viviendo sano. 🏋️‍♀️ Coach de fitness. No pain, no gain.',
        avatar: '/bots/avatars/bot_avatar_3.png',
        cover: '/bots/covers/bot_cover_3.png',
        posts: [
            { text: 'Terminando el leg day y no siento las piernas 🫠 Pero la proteína post-entreno no puede faltar. ¡A darle! 💪🔥', image: '/bots/posts/bot_post_3.png', delay_hours: 45 },
            { text: 'Recordatorio diario: la motivación dura un rato, la disciplina te lleva a la meta. Levántate y entrena. ✨🏃‍♀️', image: '/bots/posts/bot_post_13.png', delay_hours: 12 }
        ]
    },
    {
        email: 'bot_designer_4_v5@gopocket.com',
        first_name: 'Diego',
        last_name: 'Navarro',
        nickname: 'diegodesign',
        description: 'Píxeles, café y tipografías. 🎨 Diseñador gráfico y UI/UX enthusiast. Minimalismo a tope.',
        avatar: '/bots/avatars/bot_avatar_4.png',
        cover: '/bots/covers/bot_cover_4.png',
        posts: [
            { text: 'Nuevo póster tipográfico en el que estuve trabajando esta semana. A veces menos es más. ✒️🖤', image: '/bots/posts/bot_post_4.png', delay_hours: 24 },
            { text: 'El cliente me pidió que el logo sea "más grande y más minimalista" a la vez. Cosas de diseñadores 🤡 Adobe no paga solo.', image: '/bots/posts/bot_post_14.png', delay_hours: 2 }
        ]
    },
    {
        email: 'bot_travel_5_v5@gopocket.com',
        first_name: 'Isabella',
        last_name: 'Gómez',
        nickname: 'isa_viajera',
        description: 'Coleccionando sellos en el pasaporte. ✈️🌍 Lifestyle, viajes y mucha comida.',
        avatar: '/bots/avatars/bot_avatar_5.png',
        cover: '/bots/covers/bot_cover_5.png',
        posts: [
            { text: 'Vistas desde el cielo a las 6 am. No importa cuántas veces vuele, esto nunca deja de asombrarme. ☁️✈️🌅', image: '/bots/posts/bot_post_5.png', delay_hours: 48 },
            { text: 'Acabo de encontrar el café más aesthetic de la ciudad y el matcha está 10/10. Mi nuevo lugar favorito. 🍵💖', image: '/bots/posts/bot_post_15.png', delay_hours: 8 }
        ]
    },
    {
        email: 'bot_musician_6_v5@gopocket.com',
        first_name: 'Leo',
        last_name: 'Silva',
        nickname: 'leosilva_music',
        description: 'Haciendo ruido y escribiendo canciones tristes. 🎸 Indie rock vibes. Escucha mi último sencillo.',
        avatar: '/bots/avatars/bot_avatar_6.png',
        cover: '/bots/covers/bot_cover_6.png',
        posts: [
            { text: 'Nada supera el sonido cálido del vinilo. Pasando la tarde escuchando los clásicos para inspirarme para el nuevo EP. 🎶📀', image: '/bots/posts/bot_post_6.png', delay_hours: 36 },
            { text: '¿Soy el único que piensa que la música de los 2000s fue la mejor época del rock indie? Los Arctic Monkeys viejos, The Strokes... ufff 🎸🔥', image: '/bots/posts/bot_post_16.png', delay_hours: 18 }
        ]
    },
    {
        email: 'bot_student_7_v5@gopocket.com',
        first_name: 'Sofía',
        last_name: 'Mendoza',
        nickname: 'sofi_med',
        description: 'Sobreviviendo a la carrera de Medicina a base de café. ☕📚 Futura doctora.',
        avatar: '/bots/avatars/bot_avatar_7.png',
        cover: '/bots/covers/bot_cover_7.png',
        posts: [
            { text: 'Semana de parciales be like: mis únicos amigos son el resaltador y el café doble. Deséenme suerte 🫠📖☕', image: '/bots/posts/bot_post_7.png', delay_hours: 28 },
            { text: 'Dormir 8 horas es un mito que te cuentan cuando entras a la facultad de medicina. Confirmo. 😴🏥', image: '/bots/posts/bot_post_17.png', delay_hours: 4 }
        ]
    },
    {
        email: 'bot_dev_8_v5@gopocket.com',
        first_name: 'Alejandro',
        last_name: 'Castro',
        nickname: 'ale_codes',
        description: 'Traduciendo café en código. 💻 Fullstack Developer. NextJS & TypeScript fan.',
        avatar: '/bots/avatars/bot_avatar_8.png',
        cover: '/bots/covers/bot_cover_8.png',
        posts: [
            { text: 'Nuevo teclado mecánico en el setup y no puedo estar más feliz. Ese sonido "thock" es terapia pura. ⌨️🕹️', image: '/bots/posts/bot_post_8.png', delay_hours: 42 },
            { text: 'Llevaba horas buscando por qué fallaba el build en producción y era una coma. UNA COMA. Amo programar. 🙃🖥️', image: '/bots/posts/bot_post_18.png', delay_hours: 10 }
        ]
    },
    {
        email: 'bot_entrepreneur_9_v5@gopocket.com',
        first_name: 'Daniela',
        last_name: 'Paz',
        nickname: 'dany_business',
        description: 'Construyendo mi propio imperio. 🚀 Emprendedora, moda y negocios. CEO de mi vida.',
        avatar: '/bots/avatars/bot_avatar_9.png',
        cover: '/bots/covers/bot_cover_9.png',
        posts: [
            { text: 'Empezando la semana planificando las metas de este mes. Si no lo escribes, no pasa. ¡A romperla! 📝 iced coffee en mano 🧊☕', image: '/bots/posts/bot_post_9.png', delay_hours: 33 },
            { text: 'A veces el síndrome del impostor pega duro, pero volteas atrás y ves todo lo que has construido. Un día a la vez. ✨💼', image: '/bots/posts/bot_post_19.png', delay_hours: 6 }
        ]
    },
    {
        email: 'bot_plants_10_v5@gopocket.com',
        first_name: 'Lucía',
        last_name: 'Ríos',
        nickname: 'lu_plantas',
        description: 'Loca de las plantas. 🌿 Mi departamento es una selva y no me arrepiento. 🪴',
        avatar: '/bots/avatars/bot_avatar_10.png',
        cover: '/bots/covers/bot_cover_10.png',
        posts: [
            { text: 'Miren qué preciosa amaneció mi Monstera hoy. Las hojas nuevas siempre me dan mucha alegría. 🌿💧', image: '/bots/posts/bot_post_10.png', delay_hours: 20 },
            { text: 'Fui al vivero "solo a ver" y regresé con 3 suculentas nuevas. No tengo remedio, necesito terapia o más macetas. 😂🪴', image: '/bots/posts/bot_post_20.png', delay_hours: 1 }
        ]
    }
];

async function seedBots() {
    console.log('Iniciando inyección de bots...');

    for (const bot of BOTS) {
        // 1. Delete existing bot if any
        console.log(`[${bot.nickname}] Verificando si existe...`);
        const { data: existingUsers, error: listError } = await supabase.auth.admin.listUsers();
        if (listError) {
            console.error('Error listando usuarios:', listError);
            continue;
        }

        const existingBot = existingUsers.users.find(u => u.email === bot.email);
        if (existingBot) {
            console.log(`[${bot.nickname}] Borrando usuario previo...`);
            await supabase.auth.admin.deleteUser(existingBot.id);
        }

        // 2. Create Auth User
        console.log(`[${bot.nickname}] Creando usuario auth...`);
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
            email: bot.email,
            password: 'BotPassword123!',
            email_confirm: true,
            user_metadata: {
                first_name: bot.first_name,
                last_name: bot.last_name,
                is_system_bot: true
            }
        });

        if (authError || !authData.user) {
            console.error(`Error creando a ${bot.email}:`, authError);
            continue;
        }

        const userId = authData.user.id;

        // 3. Upsert Profile
        console.log(`[${bot.nickname}] Creando/Actualizando perfil...`);
        const { error: profileError } = await supabase.from('profiles').upsert({
            id: userId,
            first_name: bot.first_name,
            last_name: bot.last_name,
            nickname: bot.nickname,
            bio: bot.description,
            avatar_url: bot.avatar,
            cover_url: bot.cover
        });

        if (profileError) {
            console.error(`Error en perfil de ${bot.nickname}:`, profileError);
        }

        // 4. Create Posts
        console.log(`[${bot.nickname}] Creando posts...`);
        for (const post of bot.posts) {
            const date = new Date();
            date.setHours(date.getHours() - post.delay_hours);

            const { error: postError } = await supabase.from('social_posts').insert({
                user_id: userId,
                body: post.text,
                images: post.image ? [post.image] : [],
                created_at: date.toISOString(),
                updated_at: date.toISOString()
            });

            if (postError) {
                console.error(`Error creando post para ${bot.nickname}:`, postError);
            }
        }
        console.log(`[${bot.nickname}] ¡Completado!`);
    }

    console.log('✅ Inyección terminada.');
}

seedBots().catch(console.error);
