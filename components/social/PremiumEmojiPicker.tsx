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
                        className="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded-lg text-lg transition-colors"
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
                                <div className="relative w-10 h-10 rounded-full bg-white shadow-md border-2 border-white overflow-hidden">
                                    <Image
                                        src={r.image}
                                        alt={r.name}
                                        width={40}
                                        height={40}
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
