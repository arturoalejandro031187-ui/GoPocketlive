'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase/client';
import {
    Smile, Sparkles, ShoppingCart, Check,
    Search, Crown, Smartphone, Download
} from 'lucide-react';

/* ─── Catálogo local (base de datos en Supabase + seed hardcoded) ─────────── */

interface EmojiReaction {
    emoji: string;
    name: string;
    image?: string; // ruta a /public/emojis/...
}

interface EmojiPack {
    id: string;
    name: string;
    description: string;
    category: 'reacciones' | 'temas' | 'fondos' | 'stickers';
    price_coins: number;
    preview_emoji: string;
    preview_image?: string;  // imagen real del pack
    reactions: EmojiReaction[];
    tags: string[];
    is_featured?: boolean;
    is_new?: boolean;
    rarity: 'común' | 'raro' | 'épico' | 'legendario';
    gradient: string;
}

/* Pack Husky Kawaii — 6 huskies tiernos */
const PACK_HUSKY_KAWAII: EmojiPack = {
    id: 'husky-kawaii-v1',
    name: 'Husky Kawaii',
    description: '¡Los huskies más tiernos han llegado! 6 expresiones Kawaii para derretir corazones en tus lives. 🐾✨',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐶',
    preview_image: '/emojis/husky-kawaii/HUSKY KAWAI LETRERO.jpg',
    is_featured: true,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-blue-400 via-indigo-300 to-cyan-500',
    tags: ['husky', 'kawaii', 'perritos', 'cute', 'nuevo'],
    reactions: [
        { name: 'Husky Dormido',    emoji: '😴', image: '/emojis/husky-kawaii/DORMIDO.png' },
        { name: 'Husky Feliz',      emoji: '😄', image: '/emojis/husky-kawaii/FELIZ.png' },
        { name: 'Husky Amigos',     emoji: '🫂', image: '/emojis/husky-kawaii/FRIENDS.png' },
        { name: 'Husky Invierno',   emoji: '❄️', image: '/emojis/husky-kawaii/INVERNAL.png' },
        { name: 'Husky Jugando',    emoji: '⚽', image: '/emojis/husky-kawaii/JUGANDO.png' },
        { name: 'Husky Hola',       emoji: '👋', image: '/emojis/husky-kawaii/KONICHIGUA.png' },
    ],
};

/* Pack Tortuga Kawaii — 6 tortugas tiernas */
const PACK_TORTUGA_KAWAII: EmojiPack = {
    id: 'tortuga-kawaii-v1',
    name: 'Tortuga Kawaii',
    description: '¡Las tortuguitas más adorables han llegado! 6 expresiones Kawaii para dar calma y alegría a tus lives. 🐢🌊',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐢',
    preview_image: '/emojis/tortuga-kawaii/LETRERO VISTA PREVIA ANUNCIO.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-emerald-400 via-teal-300 to-cyan-500',
    tags: ['tortuga', 'kawaii', 'ocean', 'cute', 'nuevo'],
    reactions: [
        { name: 'Tortuga Playa',    emoji: '🏖️', image: '/emojis/tortuga-kawaii/BEACH.png' },
        { name: 'Tortuga Dormida',  emoji: '😴', image: '/emojis/tortuga-kawaii/DURMIENDO.png' },
        { name: 'Tortuga Feliz',    emoji: '😊', image: '/emojis/tortuga-kawaii/FELIZ.png' },
        { name: 'Tortuga Amigos',   emoji: '🫂', image: '/emojis/tortuga-kawaii/FRIENDS.png' },
        { name: 'Tortuga Jugando',  emoji: '⚽', image: '/emojis/tortuga-kawaii/JUGANDO.png' },
        { name: 'Tortuga Hola',     emoji: '👋', image: '/emojis/tortuga-kawaii/OHAYO.png' },
    ],
};

/* Pack Tortuga Kawaii 2 — 6 tortugas nuevas (Chef, Artista, etc) */
const PACK_TORTUGA_KAWAII_2: EmojiPack = {
    id: 'tortuga-kawaii-v2',
    name: 'Tortuga Kawaii 2',
    description: '¡La aventura continúa! 6 nuevas expresiones de tortuguitas: chef, artista, viajera y más para tus momentos especiales. 🐢✨',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐢',
    preview_image: '/emojis/tortuga-kawaii-2/LETRERO - VISTA PREVIA ANUNCIO.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-cyan-400 via-sky-300 to-indigo-500',
    tags: ['tortuga', 'kawaii', 'adventure', 'chef', 'nuevo'],
    reactions: [
        { name: 'Tortuga Artista',  emoji: '🎨', image: '/emojis/tortuga-kawaii-2/ARTISTA.png' },
        { name: 'Tortuga Chef',     emoji: '👩‍🍳', image: '/emojis/tortuga-kawaii-2/BAKING.png' },
        { name: 'Tortuga Viajera',  emoji: '⛺', image: '/emojis/tortuga-kawaii-2/EXPLORADOR.png' },
        { name: 'Tortuga Shopping', emoji: '🛍️', image: '/emojis/tortuga-kawaii-2/SHOPPING.png' },
        { name: 'Tortuga Story',    emoji: '📖', image: '/emojis/tortuga-kawaii-2/STORYTIME.png' },
        { name: 'Tortuga Ramen',    emoji: '🍜', image: '/emojis/tortuga-kawaii-2/YUMMY RAMEN.png' },
    ],
};

/* Pack Dragon Kawaii — 8 dragones míticos */
const PACK_DRAGON_KAWAII: EmojiPack = {
    id: 'dragon-kawaii-v1',
    name: 'Dragon Kawaii',
    description: '¡Desata el poder de la ternura! 8 dragones míticos con expresiones adorables para incendiar tus lives de emoción. 🐉🔥',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐉',
    preview_image: '/emojis/dragon-kawaii/LETRERO - ANUNCIO PUBLICIDAD.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-orange-500 via-red-400 to-rose-600',
    tags: ['dragon', 'kawaii', 'fuego', 'mitico', 'nuevo'],
    reactions: [
        { name: 'Dragon Amor',      emoji: '❤️', image: '/emojis/dragon-kawaii/AMOR.png' },
        { name: 'Dragon Dormido',   emoji: '😴', image: '/emojis/dragon-kawaii/DURMIENDO.png' },
        { name: 'Dragon Feliz',     emoji: '😊', image: '/emojis/dragon-kawaii/FELIZ.png' },
        { name: 'Dragon Guiño',     emoji: '😉', image: '/emojis/dragon-kawaii/GUINO.png' },
        { name: 'Dragon Hola',      emoji: '👋', image: '/emojis/dragon-kawaii/HOLA.png' },
        { name: 'Dragon Seguro',    emoji: '🛡️', image: '/emojis/dragon-kawaii/SEGURO.png' },
        { name: 'Dragon Super',     emoji: '🤩', image: '/emojis/dragon-kawaii/SUPER FELIZ.png' },
        { name: 'Dragon Triste',    emoji: '😢', image: '/emojis/dragon-kawaii/TRISTE.png' },
    ],
};

/* Pack Peach Kawaii — 8 melocotones adorables */
const PACK_PEACH_KAWAII: EmojiPack = {
    id: 'peach-kawaii-v1',
    name: 'Peach Kawaii',
    description: '¡Dulcifica tus lives! 8 expresiones de melocotones súper tiernos para repartir amor y alegría en cada transmisión. 🍑✨',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🍑',
    preview_image: '/emojis/peach-kawaii/LETRERO - ANUNCIO PUBLICACION.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-rose-400 via-pink-300 to-orange-400',
    tags: ['peach', 'kawaii', 'melocoton', 'cute', 'nuevo'],
    reactions: [
        { name: 'Peach Adorable',   emoji: '🥺', image: '/emojis/peach-kawaii/ADORABLE.png' },
        { name: 'Peach Dormido',    emoji: '😴', image: '/emojis/peach-kawaii/DORMIDO.png' },
        { name: 'Peach Enamorado',  emoji: '😍', image: '/emojis/peach-kawaii/ENAMORADO.png' },
        { name: 'Peach Enojado',    emoji: '😠', image: '/emojis/peach-kawaii/ENOJADO.png' },
        { name: 'Peach Feliz',      emoji: '😊', image: '/emojis/peach-kawaii/FELIZ.png' },
        { name: 'Peach Paz',        emoji: '✌️', image: '/emojis/peach-kawaii/PAZ Y AMOR.png' },
        { name: 'Peach Saludo',     emoji: '👋', image: '/emojis/peach-kawaii/SALUDO.png' },
        { name: 'Peach Super',      emoji: '🤩', image: '/emojis/peach-kawaii/SUPER FELIZ.png' },
    ],
};

/* Pack Gatos Anime — 10 michis anime */
const PACK_GATOS_ANIME: EmojiPack = {
    id: 'gatos-anime-v1',
    name: 'Gatos Anime',
    description: '¡Los michis más expresivos del anime! 10 stickers de gatitos adorables con un estilo artístico único para tus momentos más divertidos. 🐱✨',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐱',
    preview_image: '/emojis/gatos-anime/LETRERO - PUBLICIDAD.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-violet-400 via-purple-300 to-fuchsia-500',
    tags: ['cat', 'anime', 'michi', 'kawaii', 'nuevo'],
    reactions: [
        { name: 'Gato Amor',        emoji: '❤️', image: '/emojis/gatos-anime/AMOR.png' },
        { name: 'Gato Contento',    emoji: '😊', image: '/emojis/gatos-anime/CONTENTO.png' },
        { name: 'Gato Relax',       emoji: '😌', image: '/emojis/gatos-anime/DESCANSANDO.png' },
        { name: 'Gato Dormido',     emoji: '😴', image: '/emojis/gatos-anime/DORMIDO.png' },
        { name: 'Gato Esperando',   emoji: '⏳', image: '/emojis/gatos-anime/ESPERANDO.png' },
        { name: 'Gato Guiño',       emoji: '😉', image: '/emojis/gatos-anime/GUINO.png' },
        { name: 'Gato Jugueton',    emoji: '🐈', image: '/emojis/gatos-anime/JUGUETON.png' },
        { name: 'Gato Sorpresa',    emoji: '😲', image: '/emojis/gatos-anime/SORPRENDIDO.png' },
        { name: 'Gato Super',       emoji: '🤩', image: '/emojis/gatos-anime/SUPER FELIZ.png' },
        { name: 'Gato Vuelta',      emoji: '🔄', image: '/emojis/gatos-anime/VUELTA.png' },
    ],
};

/* Pack Mapache Kawaii — 8 mapachitos aventureros */
const PACK_MAPACHE_KAWAII: EmojiPack = {
    id: 'mapache-kawaii-v1',
    name: 'Mapache Kawaii',
    description: '¡Los mapaches más traviesos y tiernos! 8 stickers de mapachitos artistas, exploradores y amantes de las plantas. 🦝✨',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🦝',
    preview_image: '/emojis/mapache-kawaii/LETRERO PUBLICIDAD ANUNCIO.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-slate-400 via-gray-300 to-zinc-500',
    tags: ['raccoon', 'mapache', 'kawaii', 'aventura', 'nuevo'],
    reactions: [
        { name: 'Mapache Artista',  emoji: '🎨', image: '/emojis/mapache-kawaii/ARTISTA.png' },
        { name: 'Mapache Sueños',   emoji: '😴', image: '/emojis/mapache-kawaii/DULCES_SUENOS.png' },
        { name: 'Mapache Viajero',  emoji: '⛺', image: '/emojis/mapache-kawaii/EXPLORADOR.png' },
        { name: 'Mapache Cumple',   emoji: '🎂', image: '/emojis/mapache-kawaii/FELIZ CUMPLE.png' },
        { name: 'Mapache Fruta',    emoji: '🍎', image: '/emojis/mapache-kawaii/FRUTA.png' },
        { name: 'Mapache Hola',     emoji: '👋', image: '/emojis/mapache-kawaii/HOLA AMIGO.png' },
        { name: 'Mapache Lector',   emoji: '📖', image: '/emojis/mapache-kawaii/LECTOR.png' },
        { name: 'Mapache Plantas',  emoji: '🪴', image: '/emojis/mapache-kawaii/PLANTLOVER.png' },
    ],
};

/* Pack Delfin Kawaii — 8 delfines saltarines */
const PACK_DELFIN_KAWAII: EmojiPack = {
    id: 'delfin-kawaii-v1',
    name: 'Delfin Kawaii',
    description: '¡Sumérgete en la diversión! 8 delfines adorables con todas las emociones que necesitas para tus transmisiones acuáticas. 🐬🌊',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🐬',
    preview_image: '/emojis/delfin-kawaii/Gemini_Generated_Image_6n422a6n422a6n42.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-blue-400 via-cyan-300 to-sky-500',
    tags: ['dolphin', 'delfin', 'kawaii', 'mar', 'nuevo'],
    reactions: [
        { name: 'Delfin Cansado',   emoji: '😫', image: '/emojis/delfin-kawaii/CANSADO.png' },
        { name: 'Delfin Feliz',     emoji: '😊', image: '/emojis/delfin-kawaii/DELFIN FELIZ.png' },
        { name: 'Delfin Divertido', emoji: '🥳', image: '/emojis/delfin-kawaii/DIVERTIDO.png' },
        { name: 'Delfin Amor',      emoji: '😍', image: '/emojis/delfin-kawaii/ENAMORADO.png' },
        { name: 'Delfin Enojo',     emoji: '😠', image: '/emojis/delfin-kawaii/ENOJADO.png' },
        { name: 'Delfin Nervios',   emoji: '😰', image: '/emojis/delfin-kawaii/NERVIOSO.png' },
        { name: 'Delfin Sorpresa',  emoji: '😲', image: '/emojis/delfin-kawaii/SORPRENDIDO.png' },
        { name: 'Delfin Triste',    emoji: '😢', image: '/emojis/delfin-kawaii/TRISTE.png' },
    ],
};

/* Pack Estrella Kawaii — 8 estrellitas de mar */
const PACK_ESTRELLA_KAWAII: EmojiPack = {
    id: 'estrella-kawaii-v1',
    name: 'Estrella Kawaii',
    description: '¡Ilumina tus transmisiones! 8 adorables estrellas de mar con emociones brillantes para compartir bajo el mar. 🌟🌊',
    category: 'stickers',
    price_coins: 350,
    preview_emoji: '🌟',
    preview_image: '/emojis/estrella-kawaii/LETRERO - PUBICACION ANUNCIO.jpg',
    is_featured: false,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-amber-300 via-yellow-400 to-orange-400',
    tags: ['estrella', 'mar', 'kawaii', 'ocean', 'nuevo'],
    reactions: [
        { name: 'Estrella Amor',      emoji: '😍', image: '/emojis/estrella-kawaii/AMOR.png' },
        { name: 'Estrella Susto',     emoji: '😨', image: '/emojis/estrella-kawaii/ASUSTADO.png' },
        { name: 'Estrella Dormida',   emoji: '😴', image: '/emojis/estrella-kawaii/DURMIENDO.png' },
        { name: 'Estrella Enojo',     emoji: '😠', image: '/emojis/estrella-kawaii/ENOJO.png' },
        { name: 'Estrella Feliz',     emoji: '😊', image: '/emojis/estrella-kawaii/FELIZ.png' },
        { name: 'Estrella Triste',    emoji: '😭', image: '/emojis/estrella-kawaii/LLORANDO.png' },
        { name: 'Estrella Risa',      emoji: '🤣', image: '/emojis/estrella-kawaii/RISA.png' },
        { name: 'Estrella Super',     emoji: '🤩', image: '/emojis/estrella-kawaii/SUPER FELIZ.png' },
    ],
};

/* Pack Chetitos — 12 emojis crunchies y picantes */
const PACK_CHETITOS: EmojiPack = {
    id: 'chetitos-pack-v1',
    name: 'Pack Chetitos',
    description: '¡El sabor más picante ha llegado! 12 emojis crunchies y picantes para darle fuego a tus lives. 🔥🌶️',
    category: 'reacciones',
    price_coins: 499,
    preview_emoji: '🔥',
    preview_image: '/emojis/chetitos/chetito_lit.png',
    is_featured: true,
    is_new: true,
    rarity: 'épico',
    gradient: 'from-orange-600 via-red-500 to-amber-500',
    tags: ['picante', 'mexico', 'crunch', 'nuevo'],
    reactions: [
        { name: 'Amor Crunch',   emoji: '😍', image: '/emojis/chetitos/chetito_love.png' },
        { name: 'Crunch Extremo', emoji: '😆', image: '/emojis/chetitos/chetito_crunch_extreme.png' },
        { name: 'Encendido',     emoji: '🔥', image: '/emojis/chetitos/chetito_lit.png' },
        { name: 'Enchilado',     emoji: '🥵', image: '/emojis/chetitos/chetito_spicy.png' },
        { name: 'Enpolvado',     emoji: '🌫️', image: '/emojis/chetitos/chetito_powdered.png' },
        { name: 'Estrella',      emoji: '⭐', image: '/emojis/chetitos/chetito_star.png' },
        { name: 'Feliz Polvo',   emoji: '😊', image: '/emojis/chetitos/chetito_happy_dust.png' },
        { name: 'Flaming',       emoji: '🌶️', image: '/emojis/chetitos/chetito_flaming.png' },
        { name: 'Manos Polvo',   emoji: '🙌', image: '/emojis/chetitos/chetito_hands_dust.png' },
        { name: 'Papas Bien',    emoji: '👍', image: '/emojis/chetitos/chetito_good.png' },
        { name: 'Paws',          emoji: '🐾', image: '/emojis/chetitos/chetito_paws.png' },
        { name: 'Paz y Amor',    emoji: '✌️', image: '/emojis/chetitos/chetito_peace_love.png' },
    ],
};

/* Pack Capibaras — 12 emojis con imágenes personalizadas */
const PACK_CAPIBARAS: EmojiPack = {
    id: 'capybaras-pack-v1',
    name: 'Capibaras',
    description: 'El pack más zen de la plataforma. 12 emojis únicos con las criaturas más tranquilas del planeta 🦫',
    category: 'reacciones',
    price_coins: 499,
    preview_emoji: '🦫',
    preview_image: '/emojis/capibaras/capy_happy.png',
    is_featured: false,
    is_new: false,
    rarity: 'épico',
    gradient: 'from-amber-400 via-orange-400 to-yellow-500',
    tags: ['viral', 'zen', 'kawaii', 'animales'],
    reactions: [
        { emoji: '😄', name: 'Capi Feliz',      image: '/emojis/capibaras/capy_happy.png' },
        { emoji: '😂', name: 'Capi Lol',         image: '/emojis/capibaras/capy_laughing.png' },
        { emoji: '❤️', name: 'Capi Amor',        image: '/emojis/capibaras/capy_love.png' },
        { emoji: '😡', name: 'Capi Bravo',       image: '/emojis/capibaras/capy_angry.png' },
        { emoji: '🤔', name: 'Capi Pensativo',   image: '/emojis/capibaras/capy_thinking.png' },
        { emoji: '😕', name: 'Capi Confundido',  image: '/emojis/capibaras/capy_confused.png' },
        { emoji: '😎', name: 'Capi Cool',        image: '/emojis/capibaras/capy_cool.png' },
        { emoji: '😴', name: 'Capi ZZZ',         image: '/emojis/capibaras/capy_sleeping.png' },
        { emoji: '😱', name: 'Capi Shock',       image: '/emojis/capibaras/capy_surprised.png' },
        { emoji: '😉', name: 'Capi Guiño',       image: '/emojis/capibaras/capy_wink.png' },
        { emoji: '🎉', name: 'Capi Fiesta',      image: '/emojis/capibaras/capy_party.png' },
        { emoji: '😢', name: 'Capi Tristón',     image: '/emojis/capibaras/capy_sad.png' },
    ],
};

const LOCAL_PACKS: EmojiPack[] = [
    PACK_HUSKY_KAWAII,
    PACK_TORTUGA_KAWAII,
    PACK_TORTUGA_KAWAII_2,
    PACK_DRAGON_KAWAII,
    PACK_PEACH_KAWAII,
    PACK_GATOS_ANIME,
    PACK_MAPACHE_KAWAII,
    PACK_DELFIN_KAWAII,
    PACK_ESTRELLA_KAWAII,
    PACK_CHETITOS,
    {
        id: 'cat-pack-v1',
        name: 'Caty Kawaii',
        description: '¡Los gatitos más adorables han llegado! 16 expresiones Kawaii para derretir corazones en tus lives. 🐾✨',
        category: 'stickers',
        price_coins: 499,
        preview_emoji: '🐱',
        preview_image: '/emojis/cats/cat_happy.png',
        is_new: true,
        rarity: 'épico',
        gradient: 'from-pink-400 via-rose-300 to-purple-500', // Más vibrante
        tags: ['kawaii', 'gatos', 'cute', 'aesthetic', 'nuevo'],
        reactions: [
            { name: 'Gatito Feliz',     emoji: '😄', image: '/emojis/cats/cat_happy.png' },
            { name: 'Gatito Risa',      emoji: '😂', image: '/emojis/cats/cat_laughing.png' },
            { name: 'Gatito Triste',    emoji: '😢', image: '/emojis/cats/cat_sad.png' },
            { name: 'Gatito Llanto',    emoji: '😭', image: '/emojis/cats/cat_crying.png' },
            { name: 'Gatito Furia',     emoji: '😡', image: '/emojis/cats/cat_angry.png' },
            { name: 'Gatito Amor',      emoji: '❤️', image: '/emojis/cats/cat_love.png' },
            { name: 'Gatito Cool',      emoji: '😎', image: '/emojis/cats/cat_cool.png' },
            { name: 'Gatito Sudor',     emoji: '😅', image: '/emojis/cats/cat_sweat.png' },
            { name: 'Gatito Sonrojo',   emoji: '😊', image: '/emojis/cats/cat_blush.png' },
            { name: 'Gatito Blank',     emoji: '😐', image: '/emojis/cats/cat_blank.png' },
            { name: 'Gatito Guiño',     emoji: '😉', image: '/emojis/cats/cat_wink.png' },
            { name: 'Gatito Preocupado', emoji: '😟', image: '/emojis/cats/cat_worried.png' },
            { name: 'Gatito Shock',     emoji: '😱', image: '/emojis/cats/cat_shock.png' },
            { name: 'Gatito Payaso',    emoji: '🤡', image: '/emojis/cats/cat_clown.png' },
            { name: 'Gatito Fantasma',  emoji: '👻', image: '/emojis/cats/cat_ghost.png' },
            { name: 'Gatito Fiesta',    emoji: '🎉', image: '/emojis/cats/cat_party.png' },
        ],
    },
    PACK_CAPIBARAS,
    {
        id: 'neon-vibes-v1',
        name: 'Neon Vibes',
        description: 'Reacciones de neón para streamers y gamers. Ilumina tus lives con estilo.',
        category: 'reacciones',
        price_coins: 250,
        preview_emoji: '⚡',
        is_new: true,
        rarity: 'raro',
        gradient: 'from-purple-500 via-pink-500 to-cyan-500',
        tags: ['gamer', 'neon', 'streamer'],
        reactions: [
            { emoji: '⚡😤', name: 'Neon Rage' },
            { emoji: '⚡🔥', name: 'Neon Fire' },
            { emoji: '⚡❄️', name: 'Neon Ice' },
            { emoji: '⚡💜', name: 'Neon Love' },
            { emoji: '⚡😈', name: 'Neon Evil' },
            { emoji: '⚡👾', name: 'Neon Alien' },
        ],
    },
    {
        id: 'luxury-gold-v1',
        name: 'Luxury Gold',
        description: 'Para los MVP de tus lives. Reacciones premium bañadas en oro.',
        category: 'reacciones',
        price_coins: 500,
        preview_emoji: '👑',
        rarity: 'legendario',
        gradient: 'from-yellow-400 via-amber-500 to-orange-600',
        tags: ['premium', 'lujo', 'exclusivo'],
        reactions: [
            { emoji: '👑❤️', name: 'Royal Love' },
            { emoji: '👑💎', name: 'Royal Diamond' },
            { emoji: '👑🔥', name: 'Royal Fire' },
            { emoji: '👑😂', name: 'Royal LOL' },
        ],
    },
    {
        id: 'gatitos-3d-v1',
        name: 'Gatitos 3D',
        description: '12 gatos adorables en calidad 3D premium. Los m\u00e1s kawaii de la plataforma.',
        category: 'stickers',
        price_coins: 499,
        preview_emoji: '🐱',
        preview_image: '/emojis/gatitos/gato_feliz.png',
        is_new: true,
        rarity: '\u00e9pico',
        gradient: 'from-pink-400 via-rose-400 to-fuchsia-500',
        tags: ['kawaii', 'gatos', 'cute', '3d'],
        reactions: [
            { emoji: '😄', name: 'Gato Feliz',      image: '/emojis/gatitos/gato_feliz.png' },
            { emoji: '😂', name: 'Gato Risa',         image: '/emojis/gatitos/gato_risa.png' },
            { emoji: '❤️', name: 'Gato Amor',         image: '/emojis/gatitos/gato_amor.png' },
            { emoji: '😡', name: 'Gato Enojado',      image: '/emojis/gatitos/gato_enojado.png' },
            { emoji: '😢', name: 'Gato Triste',       image: '/emojis/gatitos/gato_triste.png' },
            { emoji: '😎', name: 'Gato Cool',         image: '/emojis/gatitos/gato_cool.png' },
            { emoji: '😴', name: 'Gato Dormido',      image: '/emojis/gatitos/gato_dormido.png' },
            { emoji: '😱', name: 'Gato Shock',        image: '/emojis/gatitos/gato_sorprendido.png' },
            { emoji: '😉', name: 'Gato Gui\u00f1o',        image: '/emojis/gatitos/gato_guino.png' },
            { emoji: '🤔', name: 'Gato Pensativo',    image: '/emojis/gatitos/gato_pensativo.png' },
            { emoji: '🎉', name: 'Gato Fiesta',       image: '/emojis/gatitos/gato_fiesta.png' },
            { emoji: '🔥', name: 'Gato Fuego',        image: '/emojis/gatitos/gato_fuego.png' },
        ],
    },
    {
        id: 'pixel-pack-v1',
        name: 'Pixel Retro',
        description: '\u00a1Vuelve a lo retro! 16 reacciones en estilo pixel-art cl\u00e1sicas para tus lives. Alta nostalgia garantizada. \ud83c\udfae',
        category: 'reacciones',
        price_coins: 499,
        preview_emoji: '\ud83d\udc7e',
        preview_image: '/emojis/pixel/pixel_smile.png',
        is_new: true,
        rarity: '\u00e9pico',
        gradient: 'from-green-500 via-emerald-500 to-blue-600',
        tags: ['retro', 'pixel', 'arcade', 'gaming'],
        reactions: [
            { emoji: '\ud83d\ude42', name: 'Pixel Smile',      image: '/emojis/pixel/pixel_smile.png' },
            { emoji: '\ud83d\ude04', name: 'Pixel Grin',       image: '/emojis/pixel/pixel_laughing.png' },
            { emoji: '\u2639\ufe0f', name: 'Pixel Sad',        image: '/emojis/pixel/pixel_sad.png' },
            { emoji: '\ud83d\ude22', name: 'Pixel Cry',        image: '/emojis/pixel/pixel_crying.png' },
            { emoji: '\ud83d\ude21', name: 'Pixel Rage',       image: '/emojis/pixel/pixel_angry.png' },
            { emoji: '\ud83d\ude0d', name: 'Pixel Love',       image: '/emojis/pixel/pixel_love.png' },
            { emoji: '\ud83d\ude0e', name: 'Pixel Cool',       image: '/emojis/pixel/pixel_cool.png' },
            { emoji: '\ud83d\ude05', name: 'Pixel Sweat',      image: '/emojis/pixel/pixel_sweating.png' },
            { emoji: '\ud83d\ude0a', name: 'Pixel Blush',      image: '/emojis/pixel/pixel_blush.png' },
            { emoji: '\ud83d\ude10', name: 'Pixel Blank',      image: '/emojis/pixel/pixel_blank.png' },
            { emoji: '\ud83d\ude09', name: 'Pixel Wink',       image: '/emojis/pixel/pixel_wink.png' },
            { emoji: '\ud83d\ude1f', name: 'Pixel Worried',    image: '/emojis/pixel/pixel_worried.png' },
            { emoji: '\ud83d\ude02', name: 'Pixel LOL',        image: '/emojis/pixel/pixel_joy.png' },
            { emoji: '\ud83e\udd21', name: 'Pixel Clown',      image: '/emojis/pixel/pixel_clown.png' },
            { emoji: '\ud83d\udc7b', name: 'Pixel Ghost',      image: '/emojis/pixel/pixel_ghost.png' },
            { emoji: '\ud83d\ude31', name: 'Pixel Shock',      image: '/emojis/pixel/pixel_shock.png' },
        ],
    },
    {
        id: 'kawaii-yellow-v1',
        name: 'Kawaii Faces',
        description: '18 expresiones adorables con estilo de pegatina. ¡Ideales para darle un toque tierno a tus publicaciones! ✨',
        category: 'stickers',
        price_coins: 499,
        preview_emoji: '😊',
        preview_image: '/emojis/kawaii-yellow/kawaii_happy.png',
        is_new: true,
        rarity: 'épico',
        gradient: 'from-yellow-300 via-amber-200 to-orange-400',
        tags: ['kawaii', 'sticker', 'yellow', 'cute', 'nuevo'],
        reactions: [
            { name: 'Feliz', image: '/emojis/kawaii-yellow/kawaii_happy.png', emoji: '😊' },
            { name: 'Risa', image: '/emojis/kawaii-yellow/kawaii_laugh.png', emoji: '😂' },
            { name: 'Lengua', image: '/emojis/kawaii-yellow/kawaii_wink_tongue.png', emoji: '😜' },
            { name: 'Amor', image: '/emojis/kawaii-yellow/kawaii_love.png', emoji: '😍' },
            { name: 'Shock', image: '/emojis/kawaii-yellow/kawaii_shock.png', emoji: '😱' },
            { name: 'Triste', image: '/emojis/kawaii-yellow/kawaii_sad.png', emoji: '😢' },
            { name: 'Sorpresa', image: '/emojis/kawaii-yellow/kawaii_surprise.png', emoji: '😮' },
            { name: 'Llanto', image: '/emojis/kawaii-yellow/kawaii_crying.png', emoji: '😭' },
            { name: 'Sueño', image: '/emojis/kawaii-yellow/kawaii_sleep.png', emoji: '😴' },
            { name: 'Tímido', image: '/emojis/kawaii-yellow/kawaii_shy.png', emoji: '😊' },
            { name: 'Beso', image: '/emojis/kawaii-yellow/kawaii_kiss.png', emoji: '😘' },
            { name: 'Giggle', image: '/emojis/kawaii-yellow/kawaii_giggle.png', emoji: '🤭' },
            { name: 'Confundido', image: '/emojis/kawaii-yellow/kawaii_confused.png', emoji: '😕' },
            { name: 'Wink 2', image: '/emojis/kawaii-yellow/kawaii_wink_tongue_alt.png', emoji: '😉' },
            { name: 'Estrellas', image: '/emojis/kawaii-yellow/kawaii_excited.png', emoji: '🤩' },
            { name: 'Sonrojo', image: '/emojis/kawaii-yellow/kawaii_blush.png', emoji: '🥰' },
            { name: 'Duda', image: '/emojis/kawaii-yellow/kawaii_doubt.png', emoji: '🤨' },
            { name: 'Secreto', image: '/emojis/kawaii-yellow/kawaii_hidden_giggle.png', emoji: '🤭' },
        ],
    },
    {
        id: 'kawaii-cats-pack-v1',
        name: 'Gatitos Kawaii Pro',
        description: 'La colección definitiva. 18 expresiones de gatitos adorables sin fondo, tamaño emoji real, listos para inundar el chat de ternura.🐾',
        category: 'stickers',
        price_coins: 599,
        preview_emoji: '😸',
        preview_image: '/emojis/kawaii-cats/cat_happy.png',
        is_new: true,
        rarity: 'legendario',
        gradient: 'from-pink-300 via-purple-300 to-indigo-400',
        tags: ['kawaii', 'gatos', 'cute', 'nuevo', 'pro'],
        reactions: [
            { name: 'Gatito Feliz',     emoji: '😄', image: '/emojis/kawaii-cats/cat_happy.png' },
            { name: 'Gatito Risa',      emoji: '😂', image: '/emojis/kawaii-cats/cat_laugh.png' },
            { name: 'Gatito Guiño',     emoji: '😉', image: '/emojis/kawaii-cats/cat_wink.png' },
            { name: 'Gatito Amor',      emoji: '😍', image: '/emojis/kawaii-cats/cat_love.png' },
            { name: 'Gatito Shock',     emoji: '😱', image: '/emojis/kawaii-cats/cat_shock.png' },
            { name: 'Gatito Triste',    emoji: '😢', image: '/emojis/kawaii-cats/cat_sad.png' },
            { name: 'Gatito Sorpresa',  emoji: '😮', image: '/emojis/kawaii-cats/cat_surprise.png' },
            { name: 'Gatito Llanto',    emoji: '😭', image: '/emojis/kawaii-cats/cat_crying.png' },
            { name: 'Gatito ZZZ',       emoji: '😴', image: '/emojis/kawaii-cats/cat_sleep.png' },
            { name: 'Gatito Tímido',    emoji: '😊', image: '/emojis/kawaii-cats/cat_shy.png' },
            { name: 'Gatito Beso',      emoji: '😘', image: '/emojis/kawaii-cats/cat_kiss.png' },
            { name: 'Gatito Jijiji',    emoji: '🤭', image: '/emojis/kawaii-cats/cat_giggle.png' },
            { name: 'Gatito Confuso',   emoji: '😕', image: '/emojis/kawaii-cats/cat_confused.png' },
            { name: 'Gatito Enojado',   emoji: '😡', image: '/emojis/kawaii-cats/cat_angry.png' },
            { name: 'Gatito Wow',       emoji: '🤩', image: '/emojis/kawaii-cats/cat_excited.png' },
            { name: 'Gatito Sonrojo',   emoji: '🥰', image: '/emojis/kawaii-cats/cat_blush.png' },
            { name: 'Gatito Duda',      emoji: '🤨', image: '/emojis/kawaii-cats/cat_doubt.png' },
            { name: 'Gatito Cool',      emoji: '😏', image: '/emojis/kawaii-cats/cat_smirk.png' },
        ],
    },
];

/* Helper: renderiza imagen o emoji de fallback con estilo de sticker premium */
function EmojiThumb({ reaction, size = 'md', animate = true }: { reaction: EmojiReaction; size?: 'sm' | 'md' | 'lg', animate?: boolean }) {
    const dims = size === 'lg' ? 63 : size === 'md' ? 36 : 24;
    const borderSize = size === 'lg' ? 'border-4' : 'border-2';
    
    if (reaction.image) {
        const isSticker = reaction.image.includes('/emojis/');
        return (
            <div className={`relative flex items-center justify-center shrink-0 ${animate ? 'hover:scale-115 transition-transform duration-200' : ''}`}
                 style={{ width: dims + (isSticker ? 10 : 0), height: dims + (isSticker ? 10 : 0) }}>
                <Image
                    src={reaction.image}
                    alt={reaction.name}
                    width={dims + (isSticker ? 10 : 0)}
                    height={dims + (isSticker ? 10 : 0)}
                    className="object-contain"
                />
                {!isSticker && (
                    <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/30 pointer-events-none rounded-full" />
                )}
            </div>
        );
    }
    return <span style={{ fontSize: dims * 0.5 }}>{reaction.emoji.charAt(0)}</span>;
}

const RARITY_CONFIG = {
    común: { label: 'Común', color: 'text-gray-500', bg: 'bg-gray-100', border: 'border-gray-200' },
    raro: { label: 'Raro', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
    épico: { label: 'Épico', color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200' },
    legendario: { label: 'Legendario', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-300' },
};

const CATEGORY_LABELS: Record<string, string> = {
    todos: 'Todos',
    reacciones: 'Reacciones',
    stickers: 'Stickers',
    temas: 'Temas',
    fondos: 'Fondos',
};

export default function TiendaEmojisPage() {
    const [session, setSession] = useState<any>(null);
    const [gocoins, setGocoins] = useState<number | null>(null);
    const [ownedPacks, setOwnedPacks] = useState<Set<string>>(new Set());
    const [selectedPack, setSelectedPack] = useState<EmojiPack | null>(null);
    const [category, setCategory] = useState<string>('todos');
    const [search, setSearch] = useState('');
    const [purchasing, setPurchasing] = useState<string | null>(null);
    const [purchaseSuccess, setPurchaseSuccess] = useState<string | null>(null);
    const [heroIndex, setHeroIndex] = useState(0);

    const HERO_PACKS = [PACK_HUSKY_KAWAII, PACK_TORTUGA_KAWAII, PACK_TORTUGA_KAWAII_2, PACK_DRAGON_KAWAII, PACK_PEACH_KAWAII, PACK_GATOS_ANIME, PACK_MAPACHE_KAWAII, PACK_DELFIN_KAWAII, PACK_ESTRELLA_KAWAII];

    type AndroidPublic = {
        available: boolean;
        version_name?: string;
        version_code?: number;
        download_url?: string;
        file_size_bytes?: number | null;
        release_notes?: string | null;
        published_at?: string;
    };
    const [androidApp, setAndroidApp] = useState<AndroidPublic | null>(null);

    /* ── Auth, balance y packs comprados ──────────────────────── */
    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setSession(data.session);
            if (data.session?.access_token) {
                const token = data.session.access_token;
                fetchBalance(token);
                fetchOwnedPacks(token);
            }
        });
    }, []);

    /* ── Hero Carousel Timer ─────────────────────────────────── */
    useEffect(() => {
        const timer = setInterval(() => {
            setHeroIndex(prev => (prev + 1) % HERO_PACKS.length);
        }, 8000); // 8 segundos por slide
        return () => clearInterval(timer);
    }, [HERO_PACKS.length]);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/mobile-app/android')
            .then(r => r.json())
            .then((data: AndroidPublic) => {
                if (!cancelled) setAndroidApp(data);
            })
            .catch(() => {
                if (!cancelled) setAndroidApp({ available: false });
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const fetchBalance = async (token: string) => {
        try {
            const res = await fetch('/api/wallet/gocoins', {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.balance != null) setGocoins(Math.floor(data.balance));
        } catch { /* silencioso */ }
    };

    const fetchOwnedPacks = async (token: string) => {
        try {
            const res = await fetch('/api/emojis/owned', {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.pack_ids) setOwnedPacks(new Set<string>(data.pack_ids));
        } catch { /* silencioso */ }
    };

    /* ── Filtro ─────────────────────────────────────────────────── */
    const filtered = LOCAL_PACKS.filter(p => {
        const matchCat = category === 'todos' || p.category === category;
        const q = search.toLowerCase();
        const matchQ = !q || p.name.toLowerCase().includes(q) || p.tags.some(t => t.includes(q));
        return matchCat && matchQ;
    });

    /* ── Compra real con GoCoins ─────────────────────────────── */
    const handleBuy = async (pack: EmojiPack) => {
        if (!session?.access_token) {
            alert('Inicia sesión para comprar');
            return;
        }
        if (ownedPacks.has(pack.id)) return;
        if (purchasing) return;

        setPurchasing(pack.id);
        try {
            const res = await fetch('/api/emojis/purchase', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'authorization': `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ pack_id: pack.id }),
            });
            const data = await res.json();

            if (!res.ok) {
                if (data.code === 'INSUFFICIENT_GOCOINS') {
                    alert(`GoCoins insuficientes 🪙\nTienes ${data.balance ?? gocoins} GoCoins y el pack cuesta ${pack.price_coins}.`);
                } else {
                    alert(data.error || 'Error al procesar la compra');
                }
                return;
            }

            setOwnedPacks(prev => new Set([...prev, pack.id]));
            if (data.new_balance != null) {
                setGocoins(data.new_balance);
            } else {
                setGocoins(c => Math.max(0, (c ?? 0) - pack.price_coins));
            }
            setPurchaseSuccess(pack.id);
            setTimeout(() => setPurchaseSuccess(null), 3000);

        } catch {
            alert('Error de red. Verifica tu conexión e inténtalo de nuevo.');
        } finally {
            setPurchasing(null);
        }
    };

    return (
        <div className="min-h-screen bg-[#f8fafc] relative overflow-hidden">
            {/* Ambient glow — more subtle for light mode */}
            <div className="pointer-events-none absolute inset-0">
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-100 rounded-full blur-3xl" />
                <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-orange-100 rounded-full blur-3xl" />
            </div>

            <div className="relative z-10 max-w-6xl mx-auto px-4 py-8">

                {/* ── Header ──────────────────────────────────────────── */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
                                <Smile className="w-5 h-5 text-white" />
                            </div>
                            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Tienda de Emojis</h1>
                            <span className="px-2 py-0.5 rounded-full bg-orange-100 border border-orange-200 text-orange-600 text-[10px] font-bold uppercase tracking-widest">Beta</span>
                        </div>
                        <p className="text-sm text-slate-500 ml-[3.25rem]">Packs de reacciones, stickers y temas digitales para tus lives</p>
                    </div>
                    {/* Balance */}
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-sm">
                        <span className="text-yellow-500 text-lg">🪙</span>
                        <div>
                            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Tu saldo</p>
                            <p className="text-lg font-black text-slate-900 leading-none">
                                {gocoins == null ? '—' : gocoins.toLocaleString()}
                                <span className="text-xs text-slate-400 ml-1 font-normal">GoCoins</span>
                            </p>
                        </div>
                    </div>
                </div>

                {/* ── Hero Carousel ─────────────────────────────────── */}
                <div className="relative group mb-12">
                    {HERO_PACKS.map((pack, idx) => (
                        <div
                            key={pack.id}
                            className={`transition-all duration-1000 ease-in-out ${heroIndex === idx
                                ? 'opacity-100 translate-x-0 relative'
                                : 'opacity-0 translate-x-12 absolute inset-0 pointer-events-none'
                                }`}
                        >
                            <div
                                className="relative rounded-[2rem] overflow-hidden cursor-pointer shadow-2xl shadow-blue-500/10 border border-white"
                                onClick={() => setSelectedPack(pack)}
                            >
                                {/* Background decoration */}
                                <div className={`absolute inset-0 bg-gradient-to-br ${idx === 0 ? 'from-blue-50 via-indigo-50 to-white' : idx === 1 ? 'from-emerald-50 via-teal-50 to-white' : idx === 2 ? 'from-cyan-50 via-sky-50 to-white' : idx === 3 ? 'from-orange-50 via-rose-50 to-white' : idx === 4 ? 'from-rose-50 via-pink-50 to-white' : idx === 5 ? 'from-violet-50 via-purple-50 to-white' : idx === 6 ? 'from-slate-50 via-gray-50 to-white' : idx === 7 ? 'from-blue-50 via-cyan-50 to-white' : 'from-amber-50 via-yellow-50 to-white'}`} />
                                <div className={`absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l ${idx === 0 ? 'from-blue-100/50' : idx === 1 ? 'from-emerald-100/50' : idx === 2 ? 'from-cyan-100/50' : idx === 3 ? 'from-orange-100/50' : idx === 4 ? 'from-rose-100/50' : idx === 5 ? 'from-violet-100/50' : idx === 6 ? 'from-slate-100/50' : idx === 7 ? 'from-blue-100/50' : 'from-amber-100/50'} to-transparent`} />

                                <div className="relative z-10 flex flex-col lg:flex-row items-stretch min-h-[400px]">
                                    {/* Image Side (Large) */}
                                    <div className="lg:w-3/5 relative overflow-hidden flex items-center justify-center p-4 sm:p-8">
                                        <div className="relative w-full h-full min-h-[250px] hover:scale-[1.02] transition-transform duration-700 ease-out">
                                            <Image
                                                src={pack.preview_image!}
                                                alt={pack.name}
                                                fill
                                                className={`object-contain rounded-2xl ${idx === 0
                                                    ? 'drop-shadow-[0_20px_50px_rgba(59,130,246,0.3)]'
                                                    : idx === 1
                                                        ? 'drop-shadow-[0_20px_50px_rgba(16,185,129,0.3)]'
                                                        : idx === 2
                                                            ? 'drop-shadow-[0_20px_50px_rgba(34,197,94,0.3)]'
                                                            : idx === 3
                                                                ? 'drop-shadow-[0_20px_50px_rgba(244,63,94,0.3)]'
                                                                : idx === 4
                                                                    ? 'drop-shadow-[0_20px_50px_rgba(251,113,133,0.3)]'
                                                                    : idx === 5
                                                                        ? 'drop-shadow-[0_20px_50px_rgba(168,85,247,0.3)]'
                                                                        : idx === 6
                                                                            ? 'drop-shadow-[0_20px_50px_rgba(100,116,139,0.3)]'
                                                                            : idx === 7
                                                                                ? 'drop-shadow-[0_20px_50px_rgba(59,130,246,0.3)]'
                                                                                : 'drop-shadow-[0_20px_50px_rgba(245,158,11,0.3)]'
                                                    }`}
                                                priority={idx === 0}
                                            />
                                        </div>
                                    </div>

                                    {/* Content Side */}
                                    <div className="lg:w-2/5 p-8 lg:p-12 flex flex-col justify-center bg-white/40 backdrop-blur-md border-t lg:border-t-0 lg:border-l border-white/60">
                                        <div className="flex items-center gap-2 mb-4">
                                            <span className={`${idx === 0 ? 'bg-blue-600 shadow-blue-500/30' : idx === 1 ? 'bg-emerald-600 shadow-emerald-500/30' : idx === 2 ? 'bg-cyan-600 shadow-cyan-500/30' : idx === 3 ? 'bg-orange-600 shadow-orange-500/30' : idx === 4 ? 'bg-rose-600 shadow-rose-500/30' : idx === 5 ? 'bg-purple-600 shadow-purple-500/30' : idx === 6 ? 'bg-slate-600 shadow-slate-500/30' : idx === 7 ? 'bg-blue-600 shadow-blue-500/30' : 'bg-amber-500 shadow-amber-500/30'} text-white text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1.5 rounded-full shadow-lg`}>
                                                {idx === 0 ? 'Lo más tierno' : idx === 1 ? 'Calma y Color' : idx === 2 ? 'Nuevas Aventuras' : idx === 3 ? 'Poder Mítico' : idx === 4 ? 'Dulzura Total' : idx === 5 ? 'Estilo Anime' : idx === 6 ? 'Travesuras' : idx === 7 ? 'Mundo Marino' : 'Brillo Marino'}
                                            </span>
                                            <span className="bg-orange-100 text-orange-600 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1.5 rounded-full">
                                                Nuevo
                                            </span>
                                        </div>

                                        <h2 className="text-4xl sm:text-5xl font-black text-slate-900 leading-tight mb-4 tracking-tight">
                                            Pack <br />
                                            <span className={`text-transparent bg-clip-text bg-gradient-to-r ${idx === 0 ? 'from-blue-600 to-indigo-600' : idx === 1 ? 'from-emerald-600 to-teal-600' : idx === 2 ? 'from-cyan-600 to-indigo-600' : idx === 3 ? 'from-orange-600 to-rose-600' : idx === 4 ? 'from-rose-600 to-pink-600' : idx === 5 ? 'from-purple-600 to-violet-600' : idx === 6 ? 'from-slate-600 to-gray-600' : idx === 7 ? 'from-blue-600 to-cyan-600' : 'from-amber-500 to-orange-500'}`}>
                                                {pack.name}
                                            </span>
                                        </h2>

                                        <p className="text-slate-600 text-lg mb-8 leading-relaxed font-medium">
                                            {pack.description}
                                        </p>

                                        <div className="flex flex-wrap items-center gap-4 mt-auto">
                                            <div className="flex items-center gap-2 bg-white border border-slate-100 rounded-2xl px-6 py-4 shadow-sm">
                                                <span className="text-yellow-600 text-2xl">🪙</span>
                                                <div className="flex flex-col">
                                                    <span className="text-2xl font-black text-slate-900 leading-none">{pack.price_coins}</span>
                                                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">GoCoins</span>
                                                </div>
                                            </div>

                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleBuy(pack); }}
                                                disabled={ownedPacks.has(pack.id) || purchasing === pack.id}
                                                className={`flex-1 min-w-[180px] flex items-center justify-center gap-3 bg-gradient-to-r ${idx === 0 ? 'from-blue-600 to-indigo-600 shadow-blue-600/20' : idx === 1 ? 'from-emerald-600 to-teal-600 shadow-emerald-600/20' : idx === 2 ? 'from-cyan-600 to-indigo-600 shadow-cyan-600/20' : idx === 3 ? 'from-orange-600 to-rose-600 shadow-orange-600/20' : idx === 4 ? 'from-rose-600 to-pink-600 shadow-rose-600/20' : idx === 5 ? 'from-purple-600 to-violet-600 shadow-purple-600/20' : idx === 6 ? 'from-slate-600 to-gray-600 shadow-slate-600/20' : idx === 7 ? 'from-blue-600 to-cyan-600 shadow-blue-600/20' : 'from-amber-500 to-orange-500 shadow-amber-500/20'} text-white font-black text-lg py-5 rounded-2xl transition-all shadow-xl active:scale-95 disabled:opacity-60`}
                                            >
                                                {ownedPacks.has(pack.id) ? (
                                                    <><Check className="w-6 h-6" /> ¡Ya es tuyo!</>
                                                ) : purchasing === pack.id ? (
                                                    <span className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin" />
                                                ) : (
                                                    <><ShoppingCart className="w-6 h-6" /> Comprar ahora</>
                                                )}
                                            </button>
                                        </div>

                                        {/* Mini preview tags */}
                                        <div className="mt-8 flex gap-2">
                                            {pack.reactions.slice(0, 4).map((r, i) => (
                                                <div key={i} className="w-10 h-10 rounded-xl bg-white border border-slate-50 flex items-center justify-center shadow-sm">
                                                    <Image src={r.image!} alt={r.name} width={30} height={30} className="object-contain" />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    {/* Navigation Dots */}
                    <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-20">
                        {HERO_PACKS.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setHeroIndex(i)}
                                className={`h-2 rounded-full transition-all duration-300 ${heroIndex === i ? 'w-8 bg-blue-600' : 'w-2 bg-slate-300 hover:bg-slate-400'
                                    }`}
                            />
                        ))}
                    </div>
                </div>

                {/* ── App Android (descarga directa) ─────────────────── */}
                {androidApp && (
                    <div className="mb-8 rounded-2xl border border-emerald-100 bg-white shadow-sm overflow-hidden">
                        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                            <div className="flex items-center gap-3 shrink-0">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                    <Smartphone className="w-6 h-6 text-emerald-600" />
                                </div>
                                <div>
                                    <h2 className="text-slate-900 font-bold text-lg leading-tight">App GoPocket (Android)</h2>
                                    <p className="text-emerald-600/70 text-xs mt-0.5">Instala la app oficial desde aquí</p>
                                </div>
                            </div>
                            <div className="flex-1 min-w-0">
                                {androidApp.available && androidApp.download_url ? (
                                    <>
                                        <p className="text-slate-700 text-sm mb-1">
                                            Versión{' '}
                                            <span className="font-bold text-emerald-600">{androidApp.version_name}</span>
                                            {androidApp.version_code != null && (
                                                <span className="text-slate-400 text-xs ml-1">({androidApp.version_code})</span>
                                            )}
                                        </p>
                                        {androidApp.file_size_bytes != null && (
                                            <p className="text-slate-400 text-[11px] mb-2">
                                                Tamaño aprox.{' '}
                                                {(androidApp.file_size_bytes / (1024 * 1024)).toFixed(1)} MB
                                            </p>
                                        )}
                                        {androidApp.release_notes && (
                                            <p className="text-slate-500 text-xs line-clamp-2 mb-3">{androidApp.release_notes}</p>
                                        )}
                                        <a
                                            href={androidApp.download_url}
                                            download
                                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm px-5 py-2.5 shadow-lg shadow-emerald-900/40 transition-colors"
                                        >
                                            <Download className="w-4 h-4" />
                                            Descargar APK
                                        </a>
                                    </>
                                ) : (
                                    <p className="text-white/50 text-sm">
                                        Pronto podrás descargar la app desde aquí. Vuelve más tarde.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Filtros + Buscador ───────────────────────────────── */}
                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar packs..."
                            className="w-full bg-white border border-slate-200 rounded-2xl pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-orange-400/50 shadow-sm"
                        />
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                            <button
                                key={key}
                                onClick={() => setCategory(key)}
                                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold transition-all ${category === key
                                    ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                    }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── Grid de Packs ───────────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-8">
                    {filtered.map(pack => {
                        const owned = ownedPacks.has(pack.id);
                        const buying = purchasing === pack.id;
                        const success = purchaseSuccess === pack.id;
                        const rarity = RARITY_CONFIG[pack.rarity];

                        return (
                            <div
                                key={pack.id}
                                onClick={() => setSelectedPack(pack)}
                                className="group relative bg-white border border-slate-200 rounded-2xl overflow-hidden cursor-pointer hover:border-orange-200 hover:shadow-xl transition-all duration-200 hover:-translate-y-0.5"
                            >
                                {/* Gradient banner — larger for 'letrero' style images */}
                                <div className={`h-48 bg-gradient-to-br ${pack.gradient} relative flex items-center justify-center overflow-hidden`}>
                                    {pack.preview_image ? (
                                        <div className="relative w-full h-full group-hover:scale-105 transition-transform duration-500">
                                            <Image
                                                src={pack.preview_image}
                                                alt={pack.name}
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                    ) : (
                                        <span className="text-[3rem] drop-shadow-lg group-hover:scale-110 transition-transform duration-200 select-none">
                                            {pack.preview_emoji}
                                        </span>
                                    )}
                                    {/* Overlay for legibility of badges if needed */}
                                    <div className="absolute inset-0 bg-black/5 pointer-events-none" />
                                    
                                    {pack.is_new && (
                                        <span className="absolute top-3 left-3 bg-blue-600/90 backdrop-blur-sm text-white text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-lg shadow-lg">
                                            Nuevo
                                        </span>
                                    )}
                                    {owned && (
                                        <div className="absolute top-3 right-3 w-7 h-7 bg-green-500 rounded-full flex items-center justify-center shadow-lg border-2 border-white">
                                            <Check className="w-4 h-4 text-white" strokeWidth={3} />
                                        </div>
                                    )}
                                </div>

                                {/* Info */}
                                <div className="p-4">
                                    <div className="flex items-start justify-between gap-2 mb-1">
                                        <h3 className="text-sm font-bold text-slate-900 truncate">{pack.name}</h3>
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${rarity.color} ${rarity.bg} border ${rarity.border}`}>
                                            {rarity.label}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 line-clamp-2 mb-3 leading-relaxed">{pack.description}</p>

                                    {/* Reactions preview */}
                                    <div className="flex items-center gap-1 mb-3 overflow-hidden">
                                        {pack.reactions.slice(0, 6).map((r, i) => (
                                            <div key={i} title={r.name} className="w-[21px] h-[21px] flex items-center justify-center bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors shrink-0 overflow-hidden">
                                                {r.image ? (
                                                    <Image src={r.image} alt={r.name} width={18} height={18} className="object-contain" />
                                                ) : (
                                                    <span className="text-xs">{r.emoji.charAt(0)}</span>
                                                )}
                                            </div>
                                        ))}
                                        {pack.reactions.length > 6 && (
                                            <div className="w-[21px] h-[21px] flex items-center justify-center text-[9px] font-bold text-slate-400 bg-slate-50 rounded-lg shrink-0">
                                                +{pack.reactions.length - 6}
                                            </div>
                                        )}
                                    </div>

                                    {/* Price + Buy */}
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1">
                                            <span className="text-yellow-600 text-sm">🪙</span>
                                            <span className="text-yellow-600 font-black text-sm">{pack.price_coins}</span>
                                        </div>
                                        <button
                                            onClick={e => { e.stopPropagation(); handleBuy(pack); }}
                                            disabled={owned || buying}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${owned
                                                ? 'bg-green-50 text-green-600 border border-green-100 cursor-default'
                                                : 'bg-orange-500 text-white hover:bg-orange-400 shadow-md shadow-orange-500/20 active:scale-95'
                                                } disabled:opacity-60`}
                                        >
                                            {owned ? (
                                                <><Check className="w-3 h-3" />Obtenido</>
                                            ) : buying ? (
                                                <span className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                                            ) : success ? (
                                                <><Check className="w-3 h-3" />¡Listo!</>
                                            ) : (
                                                <><ShoppingCart className="w-3 h-3" />Comprar</>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* ── Próximamente ─────────────────────────────────────── */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
                    <Sparkles className="w-8 h-8 text-purple-500 mx-auto mb-3" />
                    <h3 className="text-slate-900 font-bold mb-1">Más packs en camino</h3>
                    <p className="text-slate-500 text-sm">Nuevas colecciones cada semana. Fondos de pantalla interactivos, temas de sala y packs animados.</p>
                </div>
            </div>

            {/* ── Modal de detalle ─────────────────────────────────────── */}
            {selectedPack && (
                <div
                    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
                    onClick={() => setSelectedPack(null)}
                >
                    <div
                        className="w-full max-w-md bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className={`bg-gradient-to-br ${selectedPack.gradient} p-8 flex flex-col items-center`}>
                            <span className="text-[54px] leading-none drop-shadow-2xl mb-3 select-none">{selectedPack.preview_emoji}</span>
                            <h2 className="text-2xl font-black text-white">{selectedPack.name}</h2>
                            <span className="text-white/80 text-xs mt-1 capitalize">{selectedPack.rarity} · {selectedPack.reactions.length} reacciones</span>
                        </div>

                        {/* Body */}
                        <div className="p-5">
                            <p className="text-slate-600 text-sm mb-4 text-center">{selectedPack.description}</p>

                            {/* Reactions grid — imágenes 3D estilo sticker */}
                            <div className="grid grid-cols-4 gap-4 mb-6">
                                {selectedPack.reactions.map((r, i) => (
                                    <div key={i} className="flex flex-col items-center gap-2">
                                        <EmojiThumb reaction={r} size="lg" />
                                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tight text-center truncate w-full">{r.name.replace('Capi ', '')}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Tags */}
                            <div className="flex flex-wrap gap-1.5 mb-5 justify-center">
                                {selectedPack.tags.map(t => (
                                    <span key={t} className="px-2 py-0.5 bg-slate-100 rounded-full text-[10px] text-slate-500 font-medium">#{t}</span>
                                ))}
                            </div>

                            {/* Buy CTA */}
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5 bg-slate-50 rounded-xl px-4 py-3 flex-1 justify-center border border-slate-100">
                                    <span className="text-yellow-600 text-lg">🪙</span>
                                    <span className="text-yellow-600 font-black text-xl">{selectedPack.price_coins}</span>
                                    <span className="text-slate-400 text-xs">GoCoins</span>
                                </div>
                                <button
                                    onClick={() => handleBuy(selectedPack)}
                                    disabled={ownedPacks.has(selectedPack.id) || purchasing === selectedPack.id}
                                    className="flex-[2] flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold py-3 rounded-xl text-sm hover:from-orange-400 hover:to-amber-400 transition-all shadow-lg shadow-orange-600/30 disabled:opacity-50"
                                >
                                    {ownedPacks.has(selectedPack.id) ? (
                                        <><Check className="w-4 h-4" /> Ya lo tienes</>
                                    ) : purchasing === selectedPack.id ? (
                                        <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        <><ShoppingCart className="w-4 h-4" /> Comprar Pack</>
                                    )}
                                </button>
                            </div>

                            <button
                                onClick={() => setSelectedPack(null)}
                                className="w-full mt-3 text-slate-400 text-xs hover:text-slate-600 transition-colors py-2"
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
