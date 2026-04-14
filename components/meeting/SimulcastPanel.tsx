'use client';

import { useState } from 'react';
import { Radio, ExternalLink, Copy, Check, Trash2, Plus, Loader2, AlertTriangle } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// SimulcastPanel — Stream simultaneously to Facebook, TikTok, YouTube, etc.
// Uses LiveKit Egress RTMP output to restream to multiple RTMP destinations.
// Each destination gets the session link overlaid so viewers can join GoPocket.
// ═══════════════════════════════════════════════════════════════════════════════

interface RtmpDestination {
    id: string;
    platform: 'facebook' | 'tiktok' | 'youtube' | 'twitch' | 'custom';
    name: string;
    rtmpUrl: string;
    streamKey: string;
    status: 'idle' | 'starting' | 'live' | 'error';
    error?: string;
}

const PLATFORMS = [
    { id: 'facebook', name: 'Facebook Live', color: '#1877F2', rtmpBase: 'rtmps://live-api-s.facebook.com:443/rtmp/' },
    { id: 'tiktok', name: 'TikTok Live', color: '#000', rtmpBase: 'rtmp://push.tiktokv.com/live/' },
    { id: 'youtube', name: 'YouTube Live', color: '#FF0000', rtmpBase: 'rtmp://a.rtmp.youtube.com/live2/' },
    { id: 'twitch', name: 'Twitch', color: '#9146FF', rtmpBase: 'rtmp://live.twitch.tv/app/' },
    { id: 'custom', name: 'RTMP Custom', color: '#666', rtmpBase: '' },
] as const;

interface SimulcastPanelProps {
    sessionId: string;
    isHost: boolean;
}

export function SimulcastPanel({ sessionId, isHost }: SimulcastPanelProps) {
    const [destinations, setDestinations] = useState<RtmpDestination[]>([]);
    const [showAdd, setShowAdd] = useState(false);
    const [selectedPlatform, setSelectedPlatform] = useState<string>('facebook');
    const [streamKey, setStreamKey] = useState('');
    const [customUrl, setCustomUrl] = useState('');
    const [copied, setCopied] = useState(false);

    if (!isHost) return null;

    const liveUrl = typeof window !== 'undefined' ? `${window.location.origin}/live/${sessionId}` : '';

    const addDestination = () => {
        if (!streamKey && selectedPlatform !== 'custom') return;
        if (selectedPlatform === 'custom' && !customUrl) return;

        const platform = PLATFORMS.find(p => p.id === selectedPlatform)!;
        const rtmpUrl = selectedPlatform === 'custom' ? customUrl : platform.rtmpBase;

        const newDest: RtmpDestination = {
            id: `dest-${Date.now()}`,
            platform: selectedPlatform as any,
            name: platform.name,
            rtmpUrl,
            streamKey: selectedPlatform === 'custom' ? '' : streamKey,
            status: 'idle',
        };

        setDestinations(prev => [...prev, newDest]);
        setStreamKey('');
        setCustomUrl('');
        setShowAdd(false);
    };

    const removeDestination = (id: string) => {
        setDestinations(prev => prev.filter(d => d.id !== id));
    };

    const startSimulcast = async (dest: RtmpDestination) => {
        setDestinations(prev =>
            prev.map(d => d.id === dest.id ? { ...d, status: 'starting' as const } : d)
        );

        try {
            const fullUrl = dest.streamKey ? `${dest.rtmpUrl}${dest.streamKey}` : dest.rtmpUrl;
            const res = await fetch('/api/egress/rtmp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session_id: sessionId,
                    rtmp_url: fullUrl,
                    destination_id: dest.id,
                }),
            });
            const data = await res.json();
            if (data.ok) {
                setDestinations(prev =>
                    prev.map(d => d.id === dest.id ? { ...d, status: 'live' as const } : d)
                );
            } else {
                setDestinations(prev =>
                    prev.map(d => d.id === dest.id ? { ...d, status: 'error' as const, error: data.error } : d)
                );
            }
        } catch (e: any) {
            setDestinations(prev =>
                prev.map(d => d.id === dest.id ? { ...d, status: 'error' as const, error: e.message } : d)
            );
        }
    };

    const stopSimulcast = async (dest: RtmpDestination) => {
        try {
            await fetch('/api/egress/rtmp', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ destination_id: dest.id, session_id: sessionId }),
            });
        } catch { }
        setDestinations(prev =>
            prev.map(d => d.id === dest.id ? { ...d, status: 'idle' as const } : d)
        );
    };

    const copyLiveLink = () => {
        navigator.clipboard.writeText(liveUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1.5">
                <Radio className="w-3 h-3" /> Simulcast
            </h4>

            {/* Info: GoPocket Live link for overlays */}
            <div className="bg-gradient-to-r from-pink-900/20 to-purple-900/20 rounded-xl p-3 border border-pink-500/20">
                <p className="text-[10px] text-gray-400 mb-1 font-bold">ENLACE PARA TUS VIEWERS</p>
                <p className="text-[9px] text-gray-500 mb-2">
                    Comparte este enlace en la descripción de tus streams para que los viewers visiten GoPocket Live
                </p>
                <div className="flex gap-1.5">
                    <code className="flex-1 text-[10px] text-pink-400 font-mono truncate bg-black/30 rounded-lg px-2.5 py-2">{liveUrl}</code>
                    <button onClick={copyLiveLink} className="px-2.5 py-2 bg-pink-600/20 text-pink-400 rounded-lg text-[10px] font-bold hover:bg-pink-600/30">
                        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                </div>
            </div>

            {/* Destinations */}
            {destinations.length > 0 && (
                <div className="space-y-1.5">
                    {destinations.map(dest => {
                        const platform = PLATFORMS.find(p => p.id === dest.platform);
                        return (
                            <div key={dest.id} className={`flex items-center gap-2 rounded-xl p-2.5 border ${dest.status === 'live' ? 'bg-green-500/10 border-green-500/20' :
                                    dest.status === 'error' ? 'bg-red-500/10 border-red-500/20' :
                                        'bg-white/5 border-white/10'
                                }`}>
                                <div className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black text-white"
                                    style={{ backgroundColor: platform?.color || '#666' }}>
                                    {dest.name[0]}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-white text-[11px] font-bold truncate">{dest.name}</p>
                                    <p className="text-[9px] text-gray-500">
                                        {dest.status === 'live' ? '🔴 Transmitiendo' :
                                            dest.status === 'starting' ? '⏳ Iniciando...' :
                                                dest.status === 'error' ? `❌ ${dest.error}` : 'Listo'}
                                    </p>
                                </div>
                                {dest.status === 'idle' && (
                                    <button onClick={() => startSimulcast(dest)}
                                        className="text-[10px] font-bold bg-green-600/20 text-green-400 px-2.5 py-1 rounded-lg hover:bg-green-600/30">
                                        Iniciar
                                    </button>
                                )}
                                {dest.status === 'starting' && (
                                    <Loader2 className="w-4 h-4 text-yellow-400 animate-spin" />
                                )}
                                {dest.status === 'live' && (
                                    <button onClick={() => stopSimulcast(dest)}
                                        className="text-[10px] font-bold bg-red-600/20 text-red-400 px-2.5 py-1 rounded-lg hover:bg-red-600/30">
                                        Detener
                                    </button>
                                )}
                                {dest.status !== 'starting' && (
                                    <button onClick={() => removeDestination(dest.id)} className="text-gray-600 hover:text-red-400">
                                        <Trash2 className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Destination */}
            {showAdd ? (
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                        {PLATFORMS.map(p => (
                            <button key={p.id} onClick={() => setSelectedPlatform(p.id)}
                                className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition-all ${selectedPlatform === p.id
                                        ? 'text-white border border-white/30'
                                        : 'bg-white/5 text-gray-500 border border-transparent hover:text-gray-300'
                                    }`}
                                style={selectedPlatform === p.id ? { backgroundColor: p.color + '40' } : {}}>
                                {p.name}
                            </button>
                        ))}
                    </div>

                    {selectedPlatform === 'custom' ? (
                        <input value={customUrl} onChange={e => setCustomUrl(e.target.value)}
                            placeholder="rtmp://your-server.com/live/key"
                            className="w-full bg-black/40 text-white text-xs rounded-lg px-3 py-2 border border-white/10 font-mono" />
                    ) : (
                        <input value={streamKey} onChange={e => setStreamKey(e.target.value)}
                            placeholder={`Stream Key de ${PLATFORMS.find(p => p.id === selectedPlatform)?.name}`}
                            className="w-full bg-black/40 text-white text-xs rounded-lg px-3 py-2 border border-white/10 font-mono"
                            type="password" />
                    )}

                    <div className="flex gap-1.5">
                        <button onClick={addDestination}
                            disabled={selectedPlatform === 'custom' ? !customUrl : !streamKey}
                            className="flex-1 bg-green-600 disabled:bg-gray-700 text-white text-xs font-bold py-2 rounded-lg">
                            Agregar
                        </button>
                        <button onClick={() => { setShowAdd(false); setStreamKey(''); }}
                            className="px-3 bg-white/10 text-gray-400 text-xs font-bold py-2 rounded-lg hover:text-white">
                            Cancelar
                        </button>
                    </div>
                </div>
            ) : (
                <button onClick={() => setShowAdd(true)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-white/5 border border-dashed border-white/20 text-gray-400 hover:text-white hover:border-white/40 transition-all">
                    <Plus className="w-3.5 h-3.5" /> Agregar plataforma
                </button>
            )}

            {/* Warning */}
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-2.5 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-[9px] text-yellow-400/80">
                    El simulcast consume ancho de banda adicional del servidor. Recomendamos máximo 2 destinos simultáneos.
                </p>
            </div>
        </div>
    );
}
