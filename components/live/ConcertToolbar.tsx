'use client';

import { useState } from 'react';
import {
    ListMusic, ShoppingBag, Heart, Plus, X, Play, Gift,
    Music, Star, Crown, DollarSign, Camera
} from 'lucide-react';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VideoFilters } from '@/components/studio/VideoFilters';

interface SetlistItem { id: string; title: string; played: boolean; }
interface MerchItem { id: string; name: string; price: number; emoji: string; sold: number; }

interface ConcertToolbarProps {
    sessionId: string;
    isHost: boolean;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    activeTab?: string | null;
    onTabChange?: (tab: any) => void;
    
    // Studio Controls
    localAudioStream?: MediaStream | null;
    onProcessedAudioStream?: (stream: MediaStream) => void;
    onVideoFilterChange?: (filter: string) => void;
}

export function ConcertToolbar({
    sessionId, isHost, voiceRequests, onApproveVoice, onPromote, activeTab, onTabChange,
    localAudioStream, onProcessedAudioStream, onVideoFilterChange
}: ConcertToolbarProps) {
    const [localTab, setLocalTab] = useState<'setlist' | 'merch' | 'propinas' | 'participants' | 'estudio'>('setlist');

    const tab = activeTab || localTab;
    const setTab = (t: any) => {
        if (onTabChange) onTabChange(t);
        else setLocalTab(t);
    };

    // Setlist
    const [setlist, setSetlist] = useState<SetlistItem[]>([
        { id: '1', title: 'Canción de apertura', played: false },
        { id: '2', title: 'Hit principal', played: false },
        { id: '3', title: 'Acústico especial', played: false },
        { id: '4', title: 'Cover sorpresa', played: false },
        { id: '5', title: 'Encore / Final', played: false },
    ]);
    const [newSong, setNewSong] = useState('');

    // Merch
    const [merch] = useState<MerchItem[]>([
        { id: '1', name: 'Playera edición concierto', price: 450, emoji: '👕', sold: 0 },
        { id: '2', name: 'Póster firmado', price: 250, emoji: '🖼️', sold: 0 },
        { id: '3', name: 'Sticker Pack', price: 80, emoji: '✨', sold: 0 },
    ]);

    // Tips
    const [tips, setTips] = useState<{ user: string; amount: number; emoji: string }[]>([]);
    const [totalTips, setTotalTips] = useState(0);

    const addSong = () => {
        if (!newSong.trim()) return;
        setSetlist(p => [...p, { id: Date.now().toString(), title: newSong, played: false }]);
        setNewSong('');
    };

    const markPlayed = (id: string) => {
        setSetlist(p => p.map(s => s.id === id ? { ...s, played: !s.played } : s));
    };

    const reactions = [
        { emoji: '🔥', label: 'Fuego' },
        { emoji: '❤️', label: 'Corazón' },
        { emoji: '🎸', label: 'Guitarra' },
        { emoji: '👏', label: 'Aplausos' },
        { emoji: '🤘', label: 'Rock' },
        { emoji: '💎', label: 'Diamante' },
    ];

    const tipAmounts = [
        { amount: 10, emoji: '☕' },
        { amount: 50, emoji: '🍺' },
        { amount: 100, emoji: '🎸' },
        { amount: 500, emoji: '💎' },
    ];

    const tabs = [
        { id: 'setlist' as const, l: '🎵 Setlist' },
        { id: 'merch' as const, l: '🛍️ Merch' },
        { id: 'propinas' as const, l: '💰 Propinas' },
        { id: 'participants' as const, l: '👥 Personas' },
        ...(isHost ? [{ id: 'estudio' as const, l: '🎬 Estudio' }] : []),
    ];

    return (
        <div className="flex flex-col h-full">
            {/* Tabs */}
            <div className="flex border-b border-white/10 overflow-x-auto flex-shrink-0">
                {tabs.map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex-shrink-0 px-3 py-2.5 text-[10px] font-bold transition-all ${tab === t.id ? 'text-pink-400 border-b-2 border-pink-400' : 'text-gray-500 hover:text-gray-300'}`}>
                        {t.l}
                    </button>
                ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 live-scroll">
                {tab === 'setlist' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <ListMusic className="w-3 h-3" /> Setlist del concierto
                        </h4>
                        <div className="bg-pink-900/20 rounded-xl p-3 border border-pink-800/30 text-center">
                            <p className="text-pink-300 text-lg font-bold">
                                {setlist.filter(s => s.played).length} / {setlist.length} canciones
                            </p>
                            <p className="text-pink-400/60 text-[10px]">
                                {setlist.find(s => !s.played)?.title || 'Todas tocadas 🎉'}
                            </p>
                        </div>
                        <div className="space-y-1">
                            {setlist.map((s, i) => (
                                <button key={s.id} onClick={() => isHost && markPlayed(s.id)}
                                    className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 transition-all ${s.played
                                        ? 'bg-pink-600/10 border border-pink-500/20 text-pink-400 line-through opacity-60'
                                        : 'bg-white/5 text-white border border-transparent'
                                        }`}>
                                    <span className="text-[10px] font-bold w-5">{i + 1}</span>
                                    <Music className="w-3 h-3 flex-shrink-0" />
                                    <span className="text-xs flex-1">{s.title}</span>
                                    {s.played && <span className="text-[10px]">✓</span>}
                                </button>
                            ))}
                        </div>
                        {isHost && (
                            <div className="flex gap-2">
                                <input value={newSong} onChange={e => setNewSong(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addSong()}
                                    placeholder="Agregar canción..."
                                    className="flex-1 bg-white/5 text-white text-xs rounded-lg px-3 py-2 border border-white/10" />
                                <button onClick={addSong} className="bg-pink-600 text-white p-2 rounded-lg">
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Reactions */}
                        <h4 className="text-xs font-bold text-gray-400 uppercase mt-2">Reacciones</h4>
                        <div className="grid grid-cols-3 gap-1.5">
                            {reactions.map(r => (
                                <button key={r.emoji}
                                    className="bg-white/5 hover:bg-white/10 rounded-xl p-2 text-center transition-all active:scale-90">
                                    <span className="text-lg">{r.emoji}</span>
                                    <p className="text-[8px] text-gray-500 mt-0.5">{r.label}</p>
                                </button>
                            ))}
                        </div>
                    </>
                ) : tab === 'merch' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <ShoppingBag className="w-3 h-3" /> Merchandising
                        </h4>
                        {merch.map(m => (
                            <div key={m.id} className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-center gap-3">
                                <span className="text-2xl">{m.emoji}</span>
                                <div className="flex-1">
                                    <h5 className="text-xs font-semibold text-white">{m.name}</h5>
                                    <p className="text-pink-400 text-xs font-bold">${m.price} MXN</p>
                                </div>
                                <button className="bg-pink-600 hover:bg-pink-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all">
                                    Comprar
                                </button>
                            </div>
                        ))}
                    </>
                ) : tab === 'propinas' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Gift className="w-3 h-3" /> Enviar propina
                        </h4>
                        <div className="bg-gradient-to-br from-yellow-900/20 to-orange-900/20 rounded-xl p-3 border border-yellow-700/30 text-center">
                            <p className="text-yellow-300 text-2xl font-bold">${totalTips} MXN</p>
                            <p className="text-yellow-400/60 text-[10px]">Total recaudado</p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {tipAmounts.map(t => (
                                <button key={t.amount}
                                    onClick={() => { setTips(p => [...p, { user: 'Tú', amount: t.amount, emoji: t.emoji }]); setTotalTips(p => p + t.amount); }}
                                    className="bg-white/5 hover:bg-white/10 rounded-xl p-3 text-center border border-white/10 transition-all active:scale-95">
                                    <span className="text-xl">{t.emoji}</span>
                                    <p className="text-white text-xs font-bold mt-1">${t.amount}</p>
                                </button>
                            ))}
                        </div>
                        {tips.length > 0 && (
                            <div className="space-y-1 mt-2">
                                {tips.slice(-5).reverse().map((t, i) => (
                                    <div key={i} className="bg-white/5 rounded-lg px-3 py-1.5 flex items-center gap-2">
                                        <span>{t.emoji}</span>
                                        <span className="text-[10px] text-gray-400 flex-1">{t.user}</span>
                                        <span className="text-xs text-yellow-400 font-bold">${t.amount}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                ) : tab === 'participants' ? (
                    <div className="h-full -m-3">
                        <ParticipantsPanelWithData
                            isHost={isHost}
                            sessionId={sessionId}
                            onClose={() => setTab('setlist')}
                            onPromote={onPromote}
                            voiceRequests={voiceRequests}
                            onApproveVoice={onApproveVoice}
                        />
                    </div>
                ) : tab === 'estudio' ? (
                    <div className="space-y-4">
                        <div className="text-center">
                            <h3 className="text-white text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                <Camera className="w-4 h-4 text-cyan-400" />
                                Estudio
                            </h3>
                            <p className="text-gray-500 text-[10px] mt-0.5">Agrega cámaras QR flotantes</p>
                        </div>
                        <QRCameraManager sessionId={sessionId} compact />
                        
                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">🎙️ Control de Audio</h4>
                        <AudioEqualizer 
                            stream={localAudioStream ?? null} 
                            onProcessedStream={onProcessedAudioStream} 
                        />

                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">🎨 Filtros de Video</h4>
                        <VideoFilters onFilterChange={(filter) => onVideoFilterChange?.(filter)} />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
