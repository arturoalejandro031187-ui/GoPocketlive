'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Loader2 } from 'lucide-react';

const EMOJIS = ['😀', '😂', '😍', '😭', '🙏', '🔥', '❤️', '✨', '👍', '🎉', '😊', '🙌', '👀', '💯', '🤔', '😎'];

export function PremiumEmojiPicker({ 
    onSelectEmoji, 
    onSelectSticker 
}: { 
    onSelectEmoji: (emoji: string) => void, 
    onSelectSticker: (url: string) => void 
}) {
    const [skins, setSkins] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchSkins = async () => {
            try {
                const { data: session } = await supabase.auth.getSession();
                const token = session.session?.access_token;
                if (!token) { setLoading(false); return; }

                const res = await fetch('/api/live/skins', {
                    headers: { authorization: `Bearer ${token}` }
                });
                const data = await res.json();
                if (res.ok && data.skins) {
                    setSkins(data.skins.filter((s:any) => s.is_owned && s.type === 'emoji_pack'));
                }
            } catch (e) {
                console.error('Error fetching skins', e);
            } finally {
                setLoading(false);
            }
        };
        fetchSkins();
    }, []);

    return (
        <div className="bg-white border border-gray-100 shadow-2xl rounded-2xl p-2 w-[280px] flex flex-col gap-2">
            <div className="grid grid-cols-8 gap-0.5">
                {EMOJIS.map(em => (
                    <button key={em} onClick={(e) => { e.preventDefault(); onSelectEmoji(em); }} className="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded-lg text-lg transition-colors">
                        {em}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="flex justify-center p-2"><Loader2 className="w-4 h-4 text-gray-300 animate-spin" /></div>
            ) : skins.length > 0 ? (
                <div className="pt-2 border-t border-gray-100 max-h-[160px] overflow-y-auto">
                    <p className="text-[10px] font-extrabold text-pink-500 uppercase tracking-widest mb-2 px-1">Exclusivos</p>
                    <div className="grid grid-cols-4 gap-1">
                        {skins.map(skin => (
                            <button 
                                key={skin.id} 
                                onClick={(e) => { e.preventDefault(); onSelectSticker(skin.url); }}
                                className="aspect-square bg-gray-50 rounded-xl hover:bg-pink-50 cursor-pointer overflow-hidden p-1.5 transition-colors outline-none focus:ring-2 focus:ring-pink-300"
                                title={skin.name}
                            >
                                <img src={skin.url} className="w-full h-full object-contain hover:scale-110 transition-transform drop-shadow-sm" alt="Sticker" loading="lazy" />
                            </button>
                        ))}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
