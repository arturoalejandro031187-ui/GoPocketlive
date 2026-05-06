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
    "México es mágico y surrealista. En ningún otro lado ves a un perro en una moto con lentes de sol. 😎🐕",
    "Yo digo que merecemos tres días de fin de semana: uno para descansar, otro para salir y otro para hacer quehacer. 🧹",
    "Mi nivel de paciencia hoy está en 1%. Procedan con cuidado. ⚠️",
    "¿Alguien más tiene la mala costumbre de dejar los mensajes en su cabeza y olvidar responderlos? Perdón. 📱",
    "A veces solo necesitas escuchar esa canción a todo volumen y olvidarte del mundo. 🎧🎶",
    "La verdadera prueba de fuego en una amistad es prestar un libro o un tupper y que te lo devuelvan. 📦",
    "Sinceramente, no sé qué haría sin mis playlists de Spotify para cada estado de ánimo. 🎵",
    "Amanecí con ganas de viajar, lástima que mi cartera amaneció con ganas de quedarse en casa. ✈️💸",
    "¿Soy el único que planea toda su vida en la regadera y luego sale y no hace nada? 🚿",
    "Esa costumbre de pedir comida a domicilio y luego arrepentirme viendo el saldo de mi tarjeta... 🍔💳",
    "Si te hace feliz, entonces vale la pena. Así de corto y de cierto. ✨",
    "Definitivamente nací para ser millonario, solo que el universo aún no se da cuenta. 💰",
    "Extrañando esos días donde no dolía la espalda por dormir mal. 🛏️",
    "A veces el mejor plan es cancelar todos los planes y quedarte a ver series. 🍿📺",
    "Mi meta del día: tomar más agua y menos decisiones cuestionables. 💧",
    "El nivel de estrés que manejo cuando veo que la batería de mi celular baja del 10% no es normal. 🔋",
    "¿Por qué los memes siempre explican exactamente lo que estoy sintiendo mejor que yo? 😂",
    "Ojalá el fin de semana pasara tan lento como el microondas cuando tienes hambre. ⏲️",
    "Solo quiero decir que el aguacate va bien con todo y quien diga lo contrario está mintiendo. 🥑",
    "Ese momento de paz cuando por fin terminas todos los pendientes del día... no tiene precio. 😌",
    "Un aplauso para todos los que seguimos intentando llevar una vida fit a pesar de las tentaciones. 👏🍕",
    "Nunca confíes en alguien a quien no le gusten los tacos. Es regla básica de vida. 🌮🚩",
    "A veces las mejores historias empiezan con un 'Wey, no vas a creer lo que me pasó'. 🗣️",
    "Agradeciendo lo bueno, aprendiendo de lo malo y dejando ir lo que no sirve. 🙏",
    "¿Cómo le hacen para despertar con energía? Yo necesito como 3 alarmas y un exorcismo. ⏰🧟‍♂️",
    "Esa sensación de encontrar dinero en un pantalón que no usabas hace meses... 💵🎉",
    "La vida es muy corta para usar zapatos incómodos. Prioridades. 👟",
    "Dicen que madurar es darse cuenta de que el queso panela no sabe a nada. 🧀",
    "Hoy es un buen día para tener un buen día. Así de simple. 🌞",
    "Sigo esperando el día en que pueda comer pizza sin remordimientos. 🍕🤷‍♂️",
    "Si algo me ha enseñado la vida es que siempre hay que leer las letras chiquitas. 🧐📄"
];

const PHOTO_POSTS = [
    // 1-20 Generics from earlier
    { url: '/bots/posts/bot_post_1.png', caption: 'Capturando momentos que valen oro. 📸✨' },
    { url: '/bots/posts/bot_post_2.png', caption: 'A veces solo necesitas mirar desde otra perspectiva. 🌆' },
    { url: '/bots/posts/bot_post_3.png', caption: 'Desconectando del mundo por un ratito. 🌿' },
    { url: '/bots/posts/bot_post_4.png', caption: 'Vibras de domingo en pleno martes. 😎' },
    { url: '/bots/posts/bot_post_5.png', caption: 'El cielo de hoy estuvo espectacular. ⛅' },
    { url: '/bots/posts/bot_post_6.png', caption: 'Pequeños detalles que hacen la diferencia. 🔍' },
    { url: '/bots/posts/bot_post_7.png', caption: 'Perdido en la ciudad, pero encontrando inspiración. 🏙️' },
    { url: '/bots/posts/bot_post_8.png', caption: 'Recargando energías para lo que viene. 🔋' },
    { url: '/bots/posts/bot_post_9.png', caption: 'La paz mental no tiene precio. 🧘‍♂️' },
    { url: '/bots/posts/bot_post_10.png', caption: 'Luces, sombras y mucho contraste. 🎭' },
    { url: '/bots/posts/bot_post_11.png', caption: 'Mi juguete nuevo. Esta lente es una locura total. 📷🔥' },
    { url: '/bots/posts/bot_post_12.png', caption: 'Caminando sin rumbo fijo, las mejores rutas son así. 🚶‍♀️' },
    { url: '/bots/posts/bot_post_13.png', caption: 'El arte está en todos lados, solo hay que saber mirar. 🎨' },
    { url: '/bots/posts/bot_post_14.png', caption: 'Un buen libro y tranquilidad, mi plan perfecto. 📖☕' },
    { url: '/bots/posts/bot_post_15.png', caption: 'No hay nada que un matcha frío no pueda arreglar. 🍵💚' },
    { url: '/bots/posts/bot_post_16.png', caption: 'Noches largas, buenas charlas y esta vista. 🌃' },
    { url: '/bots/posts/bot_post_17.png', caption: 'Disfrutando el proceso, paso a paso. ⏳' },
    { url: '/bots/posts/bot_post_18.png', caption: 'Texturas que enamoran a primera vista. ✨' },
    { url: '/bots/posts/bot_post_19.png', caption: 'Un viaje express que necesitaba demasiado. ✈️' },
    { url: '/bots/posts/bot_post_20.png', caption: 'Mi nueva suculenta. Esperemos que esta sí sobreviva. 🪴😂' },

    // 21-25 Food
    { url: '/bots/posts/bot_post_21.png', caption: 'Tacos al pastor. La verdadera vitamina T que necesita mi cuerpo. 🌮🔥' },
    { url: '/bots/posts/bot_post_22.png', caption: 'No existe tristeza que una buena rebanada de pepperoni no quite. 🍕❤️' },
    { url: '/bots/posts/bot_post_23.png', caption: 'Dándome un gusto. Este sushi está a otro nivel. 🍣🥢' },
    { url: '/bots/posts/bot_post_24.png', caption: 'La dieta empieza mañana, lo prometo. Miren esta joya. 🍔🍟' },
    { url: '/bots/posts/bot_post_25.png', caption: 'Avocado toast para empezar el día con el pie derecho. 🥑🍳' },

    // 26-30 Drinks
    { url: '/bots/posts/bot_post_26.png', caption: 'El primer café del día es sagrado. El latte art es un plus. ☕🤎' },
    { url: '/bots/posts/bot_post_27.png', caption: 'Refrescando la tarde con un iced matcha. 10/10. 🍵🧊' },
    { url: '/bots/posts/bot_post_28.png', caption: 'Brindando por las buenas noticias y el fin de semana. 🍹🏝️' },
    { url: '/bots/posts/bot_post_29.png', caption: 'Cerveza artesanal bien fría después de la oficina. ¡Salud! 🍻' },
    { url: '/bots/posts/bot_post_30.png', caption: 'Smoothie bowl verde. Vida fit activada. 🥝🌱' },

    // 31-35 Pets
    { url: '/bots/posts/bot_post_31.png', caption: 'La cosita más tierna que van a ver hoy. Durmiendo como angelito. 🐶💤' },
    { url: '/bots/posts/bot_post_32.png', caption: 'El michi juzgando a los vecinos desde la ventana. 🐈🪟' },
    { url: '/bots/posts/bot_post_33.png', caption: 'Energía infinita cuando se trata de ir al parque. ¡Atrapa! 🎾🐕' },
    { url: '/bots/posts/bot_post_34.png', caption: 'Doble dosis de ternura. No puedo con ellos. 😻🐾' },
    { url: '/bots/posts/bot_post_35.png', caption: 'Mi periquito posando para la cámara. Todo un modelo. 🦜💚' },

    // 36-40 Gym
    { url: '/bots/posts/bot_post_36.png', caption: 'A romper fierros. Día de empuje pesado. 💪🏋️‍♂️' },
    { url: '/bots/posts/bot_post_37.png', caption: 'Estrenando tenis en la pista. Listos para sumar kilómetros. 🏃‍♀️👟' },
    { url: '/bots/posts/bot_post_38.png', caption: 'Proteína lista. El músculo no crece solo. 🥤🔥' },
    { url: '/bots/posts/bot_post_39.png', caption: 'Respira, fluye y suelta. Namasté. 🧘‍♀️✨' },
    { url: '/bots/posts/bot_post_40.png', caption: 'Sacando todo el estrés en el costal. Sesión de box. 🥊💦' },

    // 41 Workspace
    { url: '/bots/posts/bot_post_41.png', caption: 'Setup limpio, mente clara. A programar se ha dicho. 💻☕' }
];

// Add 19 generic Picsum photos with varied generic captions
const GENERIC_CAPTIONS = [
    "Amo cuando los lugares tienen esta vibra tan estética. ✨",
    "Hoy toca día de relax absoluto. 😌",
    "Encontré esto por casualidad y me encantó. 📸",
    "Simplemente espectacular. No hay más palabras.",
    "A veces los lugares más raros son los mejores. 🗺️",
    "Cerrando la semana de la mejor manera. 🙏",
    "¿Qué opinan de esta toma? Me siento fotógrafo profesional. 😂",
    "Agradecido por las pequeñas cosas de la vida.",
    "Viendo el mundo con otros ojos. 👁️",
    "Esto va directo a mi moodboard de inspiración. 📌",
    "No sabía que necesitaba ver esto hoy.",
    "Explorando rincones escondidos de la ciudad.",
    "La naturaleza siempre tiene los mejores colores. 🍃",
    "Un recuerdo más para la colección.",
    "Me rehúso a que se termine este día. 🌅",
    "El balance perfecto entre caos y tranquilidad.",
    "Capturando la esencia del momento.",
    "Detalles que enamoran. 💖",
    "Si pudiera vivir aquí, lo haría sin pensarlo."
];

for (let i = 42; i <= 60; i++) {
    PHOTO_POSTS.push({
        url: `https://picsum.photos/seed/gopocket_${i}_v2/800/800`,
        caption: GENERIC_CAPTIONS[i - 42]
    });
}

async function run() {
    console.log('🚀 Iniciando corrección final de textos y fotos...');
    
    // Obtener los 20 bots
    const { data: usersData } = await supabase.auth.admin.listUsers();
    if (!usersData) return;

    const bots = usersData.users.filter(u => u.email && u.email.includes('_v1@gopocket.com'));
    
    // Eliminar posts anteriores para limpiar "Mi vibra de hoy"
    for (const bot of bots) {
        await supabase.from('social_posts').delete().eq('user_id', bot.id);
    }
    console.log('✅ Posts anteriores eliminados.');

    // Shuffle both arrays to guarantee zero repetition
    const shuffledPhotos = [...PHOTO_POSTS].sort(() => 0.5 - Math.random());
    const shuffledTexts = [...TEXT_POSTS].sort(() => 0.5 - Math.random());

    const allInsertedPosts: any[] = [];
    let photoIndex = 0;
    let textIndex = 0;

    for (const bot of bots) {
        console.log(`[${bot.email}] Reconstruyendo perfil con textos únicos...`);
        for (let j = 0; j < 5; j++) {
            const date = new Date();
            date.setHours(date.getHours() - randomInt(1, 168));
            
            const hasMedia = j < 3;
            let mediaUrl = null;
            let text = "";

            if (hasMedia) {
                const photoObj = shuffledPhotos[photoIndex++];
                mediaUrl = photoObj.url;
                text = photoObj.caption;
            } else {
                text = shuffledTexts[textIndex++];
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

    console.log(`\n✅ Creados ${allInsertedPosts.length} posts con fotos y frases 100% acordes y únicas.`);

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
