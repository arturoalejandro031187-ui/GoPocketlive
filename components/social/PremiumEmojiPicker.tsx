'use client';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase/client';
import { Loader2, ShoppingBag } from 'lucide-react';

const BASE_EMOJIS = [
    // Smileys & Emotion
    '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', 
    '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', 
    '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', 
    '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', 
    '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', 
    '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', 
    '💀', '👽', '👾', '🤖',
    // Hands & Body
    '👋', '🤚', '🖐', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', 
    '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💅', 
    '🤳', '💪', '🦵', '🦶', '👂', '🦻', '👃', '🧠', '🦷', '🦴', '👀', '👁', '👅', '👄', '💋', '🩸',
    // Hearts & Symbols
    '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', 
    '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉', '☸️', '✡️', '🔯', '🕎', '☯️', '♈️', '♉️', '♊️', '♋️',
    // Nature & Animals
    '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', 
    '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', 
    '🦄', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🦟', '🦗', '🕷', '🕸', '🦂', '🐢', '🐍', '🦎', '🦖',
    // Food & Drink
    '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', 
    '🍅', '🍆', '🥑', '🥦', '🥬', '🥒', '🌶', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', 
    '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🌭', '🍔', '🍟', '🍕',
    // Misc
    '⚽️', '🏀', '🏈', '⚾️', '🎾', '🚗', '🚕', '🚙', '📱', '💻', '📷', '🔥', '✨', '🌟', '💫', '💥', '💯', '💦'
];

import { 
    PACK_IMAGES, 
    formatPremiumEmojiShortcode 
} from '@/lib/social/premiumEmojis';

export function PremiumEmojiPicker({
    onSelectEmoji,
    onSelectSticker,
    onSelectPremiumShortcode,
}: {
    onSelectEmoji: (emoji: string) => void;
    onSelectSticker: (url: string) => void;
    onSelectPremiumShortcode?: (shortcode: string) => void;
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
            ) : ownedPackIds.some(pid => PACK_IMAGES[pid]) ? (
                <div className="pt-2 border-t border-gray-100">
                    <p className="text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-2 px-1">
                        ✨ Mis Emojis Premium
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                        {ownedPackIds.flatMap(packId => 
                            (PACK_IMAGES[packId]?.reactions ?? []).map((r, i) => (
                                <button
                                    key={`${packId}-${i}`}
                                    onClick={(e) => { 
                                        e.preventDefault(); 
                                        onSelectSticker(r.image); 
                                    }}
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
                            ))
                        )}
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
