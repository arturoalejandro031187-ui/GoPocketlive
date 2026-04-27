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
        <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] relative overflow-hidden">
            {/* Ambient glow */}
            <div className="pointer-events-none absolute inset-0">
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl" />
                <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-orange-500/15 rounded-full blur-3xl" />
            </div>

            <div className="relative z-10 max-w-6xl mx-auto px-4 py-8">

                {/* ── Header ──────────────────────────────────────────── */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
                                <Smile className="w-5 h-5 text-white" />
                            </div>
                            <h1 className="text-2xl font-black text-white tracking-tight">Tienda de Emojis</h1>
                            <span className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-[10px] font-bold uppercase tracking-widest">Beta</span>
                        </div>
                        <p className="text-sm text-white/50 ml-[3.25rem]">Packs de reacciones, stickers y temas digitales para tus lives</p>
                    </div>
                    {/* Balance */}
                    <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-4 py-2.5 backdrop-blur-sm">
                        <span className="text-yellow-400 text-lg">🪙</span>
                        <div>
                            <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Tu saldo</p>
                            <p className="text-lg font-black text-yellow-400 leading-none">
                                {gocoins == null ? '—' : gocoins.toLocaleString()}
                                <span className="text-xs text-white/40 ml-1 font-normal">GoCoins</span>
                            </p>
                        </div>
                    </div>
                </div>

                {/* ── Featured Banner (Pack Chetitos) ────────────────── */}
                <div
                    className="relative rounded-3xl overflow-hidden mb-8 cursor-pointer group"
                    onClick={() => setSelectedPack(PACK_HUSKY_KAWAII)}
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-orange-600 via-red-500 to-amber-500 opacity-95" />
                    <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 80% 50%, rgba(255,255,255,0.12) 0%, transparent 60%)' }} />
                    <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
                        {/* Imagen principal del pack */}
                        <div className="relative shrink-0 group-hover:scale-105 transition-transform duration-300 drop-shadow-2xl">
                            <Image
                                src="/emojis/husky-kawaii/HUSKY KAWAI LETRERO.jpg"
                                alt="Pack Husky Kawaii"
                                width={120}
                                height={80}
                                className="object-contain rounded-xl"
                            />
                        </div>
                        <div className="text-center sm:text-left flex-1">
                            <div className="flex items-center justify-center sm:justify-start gap-2 mb-2">
                                <span className="bg-white/25 text-white text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full">✨ DESTACADO</span>
                                <span className="bg-white/25 text-white text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full">🆕 NUEVO</span>
                            </div>
                            <h2 className="text-3xl font-black text-white drop-shadow-sm mb-1">Pack Husky Kawaii</h2>
                            <p className="text-white/85 text-sm mb-4 max-w-md">¡Los huskies más tiernos han llegado! 6 expresiones Kawaii para derretir corazones en tus lives. 🐾✨</p>
                            {/* Preview de todos los emojis del pack */}
                            <div className="flex flex-wrap gap-3 mb-6">
                                {PACK_HUSKY_KAWAII.reactions.map((r, i) => (
                                    <EmojiThumb key={i} reaction={r} size="sm" />
                                ))}
                            </div>
                            <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap">
                                <div className="flex items-center gap-2 bg-white/20 rounded-full px-4 py-2 backdrop-blur-sm">
                                    <span className="text-yellow-200 text-sm">🪙</span>
                                    <span className="text-white font-black text-xl">{PACK_HUSKY_KAWAII.price_coins}</span>
                                    <span className="text-white/70 text-xs">GoCoins</span>
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleBuy(PACK_HUSKY_KAWAII); }}
                                    disabled={ownedPacks.has(PACK_HUSKY_KAWAII.id) || purchasing === PACK_HUSKY_KAWAII.id}
                                    className="flex items-center gap-2 bg-white text-blue-600 font-bold text-sm px-6 py-2.5 rounded-full hover:bg-blue-50 transition-all shadow-lg disabled:opacity-60 active:scale-95"
                                >
                                    {ownedPacks.has(PACK_HUSKY_KAWAII.id) ? (
                                        <><Check className="w-4 h-4" /> Obtenido</>
                                    ) : purchasing === PACK_HUSKY_KAWAII.id ? (
                                        <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        <><ShoppingCart className="w-4 h-4" /> Comprar Pack</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── App Android (descarga directa) ─────────────────── */}
                {androidApp && (
                    <div className="mb-8 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/40 to-[#1a1730] overflow-hidden">
                        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                            <div className="flex items-center gap-3 shrink-0">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                                    <Smartphone className="w-6 h-6 text-emerald-300" />
                                </div>
                                <div>
                                    <h2 className="text-white font-bold text-lg leading-tight">App GoPocket (Android)</h2>
                                    <p className="text-emerald-200/70 text-xs mt-0.5">Instala la app oficial desde aquí</p>
                                </div>
                            </div>
                            <div className="flex-1 min-w-0">
                                {androidApp.available && androidApp.download_url ? (
                                    <>
                                        <p className="text-white/90 text-sm mb-1">
                                            Versión{' '}
                                            <span className="font-bold text-emerald-300">{androidApp.version_name}</span>
                                            {androidApp.version_code != null && (
                                                <span className="text-white/50 text-xs ml-1">({androidApp.version_code})</span>
                                            )}
                                        </p>
                                        {androidApp.file_size_bytes != null && (
                                            <p className="text-white/40 text-[11px] mb-2">
                                                Tamaño aprox.{' '}
                                                {(androidApp.file_size_bytes / (1024 * 1024)).toFixed(1)} MB
                                            </p>
                                        )}
                                        {androidApp.release_notes && (
                                            <p className="text-white/55 text-xs line-clamp-2 mb-3">{androidApp.release_notes}</p>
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
                        <Search className="w-4 h-4 text-white/30 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar packs..."
                            className="w-full bg-white/8 border border-white/10 rounded-2xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-orange-400/50 backdrop-blur-sm"
                        />
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                            <button
                                key={key}
                                onClick={() => setCategory(key)}
                                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold transition-all ${category === key
                                    ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30'
                                    : 'bg-white/8 text-white/60 border border-white/10 hover:bg-white/15'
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
                                className="group relative bg-white/5 border border-white/10 rounded-2xl overflow-hidden cursor-pointer hover:border-white/25 hover:bg-white/8 transition-all duration-200 hover:shadow-xl hover:shadow-black/30 hover:-translate-y-0.5"
                            >
                                {/* Gradient banner */}
                                <div className={`h-28 bg-gradient-to-br ${pack.gradient} relative flex items-center justify-center overflow-hidden`}>
                                    {pack.preview_image ? (
                                        <Image
                                            src={pack.preview_image}
                                            alt={pack.name}
                                            width={60}
                                            height={60}
                                            className="object-contain drop-shadow-xl group-hover:scale-110 transition-transform duration-200"
                                        />
                                    ) : (
                                        <span className="text-[2.25rem] drop-shadow-lg group-hover:scale-110 transition-transform duration-200 select-none">
                                            {pack.preview_emoji}
                                        </span>
                                    )}
                                    {pack.is_new && (
                                        <span className="absolute top-2 left-2 bg-white/25 backdrop-blur-sm text-white text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full">
                                            Nuevo
                                        </span>
                                    )}
                                    {owned && (
                                        <div className="absolute top-2 right-2 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center shadow-lg">
                                            <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                                        </div>
                                    )}
                                </div>

                                {/* Info */}
                                <div className="p-4">
                                    <div className="flex items-start justify-between gap-2 mb-1">
                                        <h3 className="text-sm font-bold text-white truncate">{pack.name}</h3>
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${rarity.color} ${rarity.bg} border ${rarity.border}`}>
                                            {rarity.label}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-white/50 line-clamp-2 mb-3 leading-relaxed">{pack.description}</p>

                                    {/* Reactions preview */}
                                    <div className="flex items-center gap-1 mb-3 overflow-hidden">
                                        {pack.reactions.slice(0, 6).map((r, i) => (
                                            <div key={i} title={r.name} className="w-[21px] h-[21px] flex items-center justify-center bg-white/10 rounded-lg hover:bg-white/20 transition-colors shrink-0 overflow-hidden">
                                                {r.image ? (
                                                    <Image src={r.image} alt={r.name} width={18} height={18} className="object-contain" />
                                                ) : (
                                                    <span className="text-xs">{r.emoji.charAt(0)}</span>
                                                )}
                                            </div>
                                        ))}
                                        {pack.reactions.length > 6 && (
                                            <div className="w-[21px] h-[21px] flex items-center justify-center text-[9px] font-bold text-white/50 bg-white/5 rounded-lg shrink-0">
                                                +{pack.reactions.length - 6}
                                            </div>
                                        )}
                                    </div>

                                    {/* Price + Buy */}
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1">
                                            <span className="text-yellow-400 text-sm">🪙</span>
                                            <span className="text-yellow-400 font-black text-sm">{pack.price_coins}</span>
                                        </div>
                                        <button
                                            onClick={e => { e.stopPropagation(); handleBuy(pack); }}
                                            disabled={owned || buying}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${owned
                                                ? 'bg-green-500/15 text-green-400 border border-green-500/30 cursor-default'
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
                <div className="bg-white/4 border border-white/8 rounded-2xl p-6 text-center">
                    <Sparkles className="w-8 h-8 text-purple-400 mx-auto mb-3" />
                    <h3 className="text-white font-bold mb-1">Más packs en camino</h3>
                    <p className="text-white/40 text-sm">Nuevas colecciones cada semana. Fondos de pantalla interactivos, temas de sala y packs animados.</p>
                </div>
            </div>

            {/* ── Modal de detalle ─────────────────────────────────────── */}
            {selectedPack && (
                <div
                    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
                    onClick={() => setSelectedPack(null)}
                >
                    <div
                        className="w-full max-w-md bg-[#1a1730] border border-white/10 rounded-3xl overflow-hidden shadow-2xl"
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
                            <p className="text-white/60 text-sm mb-4 text-center">{selectedPack.description}</p>

                            {/* Reactions grid — imágenes 3D estilo sticker */}
                            <div className="grid grid-cols-4 gap-4 mb-6">
                                {selectedPack.reactions.map((r, i) => (
                                    <div key={i} className="flex flex-col items-center gap-2">
                                        <EmojiThumb reaction={r} size="lg" />
                                        <span className="text-[10px] text-white/50 font-bold uppercase tracking-tight text-center truncate w-full">{r.name.replace('Capi ', '')}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Tags */}
                            <div className="flex flex-wrap gap-1.5 mb-5 justify-center">
                                {selectedPack.tags.map(t => (
                                    <span key={t} className="px-2 py-0.5 bg-white/8 rounded-full text-[10px] text-white/50 font-medium">#{t}</span>
                                ))}
                            </div>

                            {/* Buy CTA */}
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5 bg-white/6 rounded-xl px-4 py-3 flex-1 justify-center">
                                    <span className="text-yellow-400 text-lg">🪙</span>
                                    <span className="text-yellow-400 font-black text-xl">{selectedPack.price_coins}</span>
                                    <span className="text-white/40 text-xs">GoCoins</span>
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
                                className="w-full mt-3 text-white/30 text-xs hover:text-white/60 transition-colors py-2"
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
