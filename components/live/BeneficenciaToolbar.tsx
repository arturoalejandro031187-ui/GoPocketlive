'use client';

import { useState } from 'react';
import {
    Heart, Gift, Users, Camera, Plus, X, HeartHandshake, 
    HandHeart, TrendingUp, History, Target, Crown
} from 'lucide-react';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VideoFilters } from '@/components/studio/VideoFilters';

interface BeneficenciaToolbarProps {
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

export function BeneficenciaToolbar({
    sessionId, isHost, voiceRequests, onApproveVoice, onPromote, activeTab, onTabChange,
    localAudioStream, onProcessedAudioStream, onVideoFilterChange
}: BeneficenciaToolbarProps) {
    type ToolbarTab = 'causa' | 'donaciones' | 'participants' | 'estudio';
    const [localTab, setLocalTab] = useState<ToolbarTab>('causa');

    const tab = (activeTab || localTab) as ToolbarTab;
    const setTab = (t: ToolbarTab) => {
        if (onTabChange) onTabChange(t);
        else setLocalTab(t);
    };

    // Donation Stats
    const [goalCurrent] = useState(35000);
    const goalTarget = 100000;
    const [recentDonations] = useState([
        { id: '1', user: 'María G.', amount: 500, time: 'Hace 2m', msg: 'Para los árboles' },
        { id: '2', user: 'Carlos R.', amount: 100, time: 'Hace 5m', msg: '¡Gran causa!' },
        { id: '3', user: 'Ana P.', amount: 1000, time: 'Hace 10m', msg: 'Suerte con la meta' },
    ]);

    const tabs = [
        { id: 'causa' as const, l: '❤️ Causa' },
        { id: 'donaciones' as const, l: '🎁 Donaciones' },
        { id: 'participants' as const, l: '👥 Personas' },
        ...(isHost ? [{ id: 'estudio' as const, l: '🎬 Estudio' }] : []),
    ];

    return (
        <div className="flex flex-col h-full">
            {/* Tabs */}
            <div className="flex border-b border-white/10 overflow-x-auto flex-shrink-0">
                {tabs.map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex-shrink-0 px-3 py-2.5 text-[10px] font-bold transition-all ${tab === t.id ? 'text-rose-400 border-b-2 border-rose-400' : 'text-gray-500 hover:text-gray-300'}`}>
                        {t.l}
                    </button>
                ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 live-scroll">
                {tab === 'causa' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Target className="w-3 h-3" /> Estado de la Meta
                        </h4>
                        <div className="bg-rose-900/20 rounded-xl p-4 border border-rose-800/30 text-center space-y-2">
                            <p className="text-rose-300 text-3xl font-black">${goalCurrent.toLocaleString()}</p>
                            <p className="text-rose-400/60 text-[10px] uppercase tracking-widest font-bold">Recaudado de ${goalTarget.toLocaleString()}</p>
                            
                            <div className="relative w-full h-3 bg-black/40 rounded-full overflow-hidden mt-2">
                                <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500 to-pink-500 rounded-full transition-all duration-1000" style={{ width: `${(goalCurrent / goalTarget) * 100}%` }} />
                            </div>
                            <p className="text-[10px] text-rose-300/80 font-bold">{Math.round((goalCurrent / goalTarget) * 100)}% Completado</p>
                        </div>

                        <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2">
                            <h5 className="text-[10px] font-black text-white/40 uppercase tracking-widest">Detalles de la Causa</h5>
                            <p className="text-xs text-gray-300 leading-relaxed">
                                Reforestación masiva en zonas afectadas por incendios. Cada $100 MXN representan 5 árboles plantados y cuidados por un año.
                            </p>
                            <div className="flex items-center gap-2 pt-2">
                                <div className="p-2 bg-rose-500/10 rounded-lg"><HeartHandshake className="w-4 h-4 text-rose-400" /></div>
                                <div className="flex-1">
                                    <p className="text-[10px] font-bold text-white">Impacto Actual</p>
                                    <p className="text-[9px] text-gray-500">1,750 árboles asegurados</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-1 px-2 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                            <p className="text-[10px] text-amber-400 font-bold flex items-center gap-2">
                                <Crown className="w-3 h-3" /> ¡Meta del día!
                            </p>
                            <p className="text-[9px] text-amber-500/70 mt-0.5">Si llegamos al 50% hoy, un donador anónimo duplicará lo recaudado.</p>
                        </div>
                    </>
                ) : tab === 'donaciones' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <History className="w-3 h-3" /> Donaciones Recientes
                        </h4>
                        <div className="space-y-2">
                            {recentDonations.map(d => (
                                <div key={d.id} className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                                        <HandHeart className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-center mb-0.5">
                                            <h5 className="text-xs font-bold text-white truncate">{d.user}</h5>
                                            <span className="text-rose-400 text-xs font-black">${d.amount}</span>
                                        </div>
                                        <p className="text-[10px] text-gray-400 italic">"{d.msg}"</p>
                                        <p className="text-[9px] text-gray-600 mt-1">{d.time}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button className="w-full py-2 text-[10px] font-bold text-gray-500 hover:text-white transition-colors">
                            Ver historial completo →
                        </button>
                    </>
                ) : tab === 'participants' ? (
                    <div className="h-full -m-3">
                        <ParticipantsPanelWithData
                            isHost={isHost}
                            sessionId={sessionId}
                            onClose={() => setTab('causa')}
                            onPromote={onPromote}
                            voiceRequests={voiceRequests}
                            onApproveVoice={onApproveVoice}
                        />
                    </div>
                ) : tab === 'estudio' ? (
                    <div className="space-y-4">
                        <div className="text-center">
                            <h3 className="text-white text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                <Camera className="w-4 h-4 text-rose-400" />
                                Estudio
                            </h3>
                            <p className="text-gray-500 text-[10px] mt-0.5">Panel de Control de Transmisión</p>
                        </div>
                        <QRCameraManager sessionId={sessionId} compact />
                        
                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-rose-400 uppercase tracking-widest">🎙️ Control de Audio</h4>
                        <AudioEqualizer 
                            stream={localAudioStream ?? null} 
                            onProcessedStream={onProcessedAudioStream} 
                        />

                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-rose-400 uppercase tracking-widest">🎨 Filtros de Video</h4>
                        <VideoFilters onFilterChange={(filter) => onVideoFilterChange?.(filter)} />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
