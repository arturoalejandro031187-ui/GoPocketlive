'use client';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase/client';
import { Loader2, ShoppingBag } from 'lucide-react';

const BASE_EMOJIS = ['😀', '😂', '😍', '😭', '🙏', '🔥', '❤️', '✨', '👍', '🎉', '😊', '🙌', '👀', '💯', '🤔', '😎'];

/** Catálogo de packs: mapeo de pack_id → reacciones con imagen */
const PACK_IMAGES: Record<string, { name: string; reactions: { name: string; image: string; emoji: string }[] }> = {
    'capybaras-pack-v1': {
        name: 'Capibaras',
        reactions: [
            { name: 'Capi Feliz',      emoji: '😄', image: '/emojis/capibaras/capy_happy.png' },
            { name: 'Capi Lol',         emoji: '😂', image: '/emojis/capibaras/capy_laughing.png' },
            { name: 'Capi Amor',        emoji: '❤️', image: '/emojis/capibaras/capy_love.png' },
            { name: 'Capi Bravo',       emoji: '😡', image: '/emojis/capibaras/capy_angry.png' },
            { name: 'Capi Pensativo',   emoji: '🤔', image: '/emojis/capibaras/capy_thinking.png' },
            { name: 'Capi Confundido',  emoji: '😕', image: '/emojis/capibaras/capy_confused.png' },
            { name: 'Capi Cool',        emoji: '😎', image: '/emojis/capibaras/capy_cool.png' },
            { name: 'Capi ZZZ',         emoji: '😴', image: '/emojis/capibaras/capy_sleeping.png' },
            { name: 'Capi Shock',       emoji: '😱', image: '/emojis/capibaras/capy_surprised.png' },
            { name: 'Capi Guiño',       emoji: '😉', image: '/emojis/capibaras/capy_wink.png' },
            { name: 'Capi Fiesta',      emoji: '🎉', image: '/emojis/capibaras/capy_party.png' },
            { name: 'Capi Tristón',     emoji: '😢', image: '/emojis/capibaras/capy_sad.png' },
        ],
    },
    'gatitos-3d-v1': {
        name: 'Gatitos 3D',
        reactions: [
            { name: 'Gato Feliz',     emoji: '😄', image: '/emojis/gatitos/gato_feliz.png' },
            { name: 'Gato Risa',      emoji: '😂', image: '/emojis/gatitos/gato_risa.png' },
            { name: 'Gato Amor',      emoji: '❤️', image: '/emojis/gatitos/gato_amor.png' },
            { name: 'Gato Enojado',   emoji: '😡', image: '/emojis/gatitos/gato_enojado.png' },
            { name: 'Gato Triste',    emoji: '😢', image: '/emojis/gatitos/gato_triste.png' },
            { name: 'Gato Cool',      emoji: '😎', image: '/emojis/gatitos/gato_cool.png' },
            { name: 'Gato Dormido',   emoji: '😴', image: '/emojis/gatitos/gato_dormido.png' },
            { name: 'Gato Shock',     emoji: '😱', image: '/emojis/gatitos/gato_sorprendido.png' },
            { name: 'Gato Guiño',     emoji: '😉', image: '/emojis/gatitos/gato_guino.png' },
            { name: 'Gato Pensativo', emoji: '🤔', image: '/emojis/gatitos/gato_pensativo.png' },
            { name: 'Gato Fiesta',    emoji: '🎉', image: '/emojis/gatitos/gato_fiesta.png' },
            { name: 'Gato Fuego',     emoji: '🔥', image: '/emojis/gatitos/gato_fuego.png' },
        ],
    },
    'pixel-pack-v1': {
        name: 'Pixel Retro',
        reactions: [
            { name: 'Pixel Smile',      emoji: '\ud83d\ude42', image: '/emojis/pixel/pixel_smile.png' },
            { name: 'Pixel Grin',       emoji: '\ud83d\ude04', image: '/emojis/pixel/pixel_laughing.png' },
            { name: 'Pixel Sad',        emoji: '\u2639\ufe0f', image: '/emojis/pixel/pixel_sad.png' },
            { name: 'Pixel Cry',        emoji: '\ud83d\ude22', image: '/emojis/pixel/pixel_crying.png' },
            { name: 'Pixel Rage',       emoji: '\ud83d\ude21', image: '/emojis/pixel/pixel_angry.png' },
            { name: 'Pixel Love',       emoji: '\ud83d\ude0d', image: '/emojis/pixel/pixel_love.png' },
            { name: 'Pixel Cool',       emoji: '\ud83d\ude0e', image: '/emojis/pixel/pixel_cool.png' },
            { name: 'Pixel Sweat',      emoji: '\ud83d\ude05', image: '/emojis/pixel/pixel_sweating.png' },
            { name: 'Pixel Blush',      emoji: '\ud83d\ude0a', image: '/emojis/pixel/pixel_blush.png' },
            { name: 'Pixel Blank',      emoji: '\ud83d\ude10', image: '/emojis/pixel/pixel_blank.png' },
            { name: 'Pixel Wink',       emoji: '\ud83d\ude09', image: '/emojis/pixel/pixel_wink.png' },
            { name: 'Pixel Worried',    emoji: '\ud83d\ude1f', image: '/emojis/pixel/pixel_worried.png' },
            { name: 'Pixel LOL',        emoji: '\ud83d\ude02', image: '/emojis/pixel/pixel_joy.png' },
            { name: 'Pixel Clown',      emoji: '\ud83e\udd21', image: '/emojis/pixel/pixel_clown.png' },
            { name: 'Pixel Ghost',      emoji: '\ud83d\udc7b', image: '/emojis/pixel/pixel_ghost.png' },
            { name: 'Pixel Shock',      emoji: '\ud83d\ude31', image: '/emojis/pixel/pixel_shock.png' },
        ],
    },
    'cat-pack-v1': {
        name: 'Caty Kawaii',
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
    'chetitos-pack-v1': {
        name: 'Pack Chetitos',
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
    },
    'kawaii-cats-pack-v1': {
        name: 'Gatitos Kawaii Pro',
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
};

export function PremiumEmojiPicker({
    onSelectEmoji,
    onSelectSticker,
}: {
    onSelectEmoji: (emoji: string) => void;
    onSelectSticker: (url: string) => void;
}) {
    const [ownedPackIds, setOwnedPackIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchOwned = async () => {
            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const token = sessionData.session?.access_token;
                if (!token) { setLoading(false); return; }

                const res = await fetch('/api/emojis/owned', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (data.pack_ids) setOwnedPackIds(data.pack_ids);
            } catch (e) {
                console.error('[PremiumEmojiPicker] fetchOwned', e);
            } finally {
                setLoading(false);
            }
        };
        fetchOwned();
    }, []);

    // Reacciones de todos los packs que tiene el usuario, que existen en nuestro catálogo
    const ownedReactions = ownedPackIds
        .flatMap(packId => PACK_IMAGES[packId]?.reactions ?? []);

    return (
        <div className="bg-white border border-gray-100 shadow-2xl rounded-2xl p-3 w-[300px] flex flex-col gap-2 max-h-[400px] overflow-y-auto">
            {/* Emojis base */}
            <div className="grid grid-cols-8 gap-0.5">
                {BASE_EMOJIS.map(em => (
                    <button
                        key={em}
                        onClick={(e) => { e.preventDefault(); onSelectEmoji(em); }}
                        className="w-6 h-6 flex items-center justify-center hover:bg-gray-100 rounded-lg text-base transition-colors"
                    >
                        {em}
                    </button>
                ))}
            </div>

            {/* Packs comprados */}
            {loading ? (
                <div className="flex justify-center p-2">
                    <Loader2 className="w-4 h-4 text-gray-300 animate-spin" />
                </div>
            ) : ownedReactions.length > 0 ? (
                <div className="pt-2 border-t border-gray-100">
                    <p className="text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-2 px-1">
                        ✨ Mis Emojis Premium
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                        {ownedReactions.map((r, i) => (
                            <button
                                key={i}
                                onClick={(e) => { e.preventDefault(); onSelectSticker(r.image); }}
                                className="aspect-square flex flex-col items-center justify-center gap-1 bg-orange-50 rounded-xl hover:bg-orange-100 hover:scale-105 transition-all p-1.5 outline-none focus:ring-2 focus:ring-orange-300"
                                title={r.name}
                            >
                                <div className="relative w-[30px] h-[30px] rounded-full bg-white shadow-md border-2 border-white overflow-hidden">
                                    <Image
                                        src={r.image}
                                        alt={r.name}
                                        width={30}
                                        height={30}
                                        className="object-cover scale-110"
                                    />
                                </div>
                                <span className="text-[8px] text-gray-500 font-medium truncate w-full text-center leading-tight">
                                    {r.name.replace('Capi ', '')}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="pt-2 border-t border-gray-100 text-center py-3">
                    <ShoppingBag className="w-5 h-5 text-gray-300 mx-auto mb-1" />
                    <p className="text-[10px] text-gray-400">
                        Compra packs en la{' '}
                        <a href="/dashboard/tienda-emojis" className="text-orange-500 font-bold hover:underline">
                            Tienda de Emojis
                        </a>
                    </p>
                </div>
            )}
        </div>
    );
}
