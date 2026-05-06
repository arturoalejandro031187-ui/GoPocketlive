'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import {
    Target, Gift, Zap, Star, Shield, Users, Camera, Mic,
    Crown, Rocket, TrendingUp, Trophy, Heart, Wallet, ShoppingBag, Palette, Sparkles, Check,
    Eye, ThumbsUp, Headphones
} from 'lucide-react';
import Link from 'next/link';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { VideoFilters } from '@/components/studio/VideoFilters';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VoiceYoutubeMixer } from '@/components/live/VoiceYoutubeMixer';
import { WallpaperUploader } from '@/components/studio/WallpaperUploader';
import { ScreenSharePanel } from '@/components/studio/ScreenSharePanel';
import { DeviceSelector } from '@/components/live/DeviceSelector';
import { HostAccessPanel } from '@/components/meeting/HostAccessPanel';

interface StreamerToolbarProps {
    sessionId: string;
    isHost: boolean;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    activeTab?: string | null;
    onTabChange?: (tab: any) => void;
    onCheckout?: (item: { id?: string; giftId?: string; planId?: string; kind?: 'purchase' | 'gift' | 'subscription' | 'skin'; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean; message?: string }) => void;
    onVideoFilterChange?: (filter: string) => void;
    onProcessedAudioStream?: (stream: MediaStream | null) => void;
    localAudioStream?: MediaStream | null;
    onWallpaperChange?: (url: string | null) => void;
    youtubeVideoId?: string | null;
    onYouTubeVideoIdChange?: (id: string | null) => void;
    isYouTubeOnlyAudio?: boolean;
    onToggleYouTubeOnlyAudio?: () => void;
    isMonitoring?: boolean;
    onToggleMonitoring?: () => void;
    onPlaySound?: (sound: string) => void;
    mixerVoiceVolume?: number;
    mixerVoiceMuted?: boolean;
    onMixerVoiceVolume?: (v: number) => void;
    onMixerVoiceMuteToggle?: () => void;
    mixerYoutubeVolume?: number;
    mixerYoutubeMuted?: boolean;
    onMixerYoutubeVolume?: (v: number) => void;
    onMixerYoutubeMuteToggle?: () => void;
    /** Misma lógica que podcast/masterclass: fuente que ven los espectadores + dispositivos locales */
    activeCameraId?: string | null;
    onActiveCameraChange?: (id: string | null) => void;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export function StreamerToolbar({
    sessionId, isHost, voiceRequests, onApproveVoice, onPromote, activeTab, onTabChange, onCheckout,
    onVideoFilterChange, onProcessedAudioStream, localAudioStream, onWallpaperChange,
    youtubeVideoId, onYouTubeVideoIdChange, isYouTubeOnlyAudio, onToggleYouTubeOnlyAudio,
    isMonitoring, onToggleMonitoring, onPlaySound,
    mixerVoiceVolume = 100, mixerVoiceMuted = false, onMixerVoiceVolume, onMixerVoiceMuteToggle,
    mixerYoutubeVolume = 100, mixerYoutubeMuted = false, onMixerYoutubeVolume, onMixerYoutubeMuteToggle,
    activeCameraId = null,
    onActiveCameraChange,
}: StreamerToolbarProps) {
    const [localTab, setLocalTab] = useState<'mision' | 'gifts' | 'stats' | 'participants' | 'skins' | 'acceso' | 'studio'>(isHost ? 'mision' : 'gifts');
    const [realAudioLevel, setRealAudioLevel] = useState(0);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animFrameRef = useRef<number>(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const globalAudioCtxRef = useRef<AudioContext | null>(null);

    // Dynamic VU & Spectrum Logic
    useEffect(() => {
        if (!localAudioStream) {
            setRealAudioLevel(0);
            return;
        }

        let ctx = globalAudioCtxRef.current;
        if (!ctx) {
            ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            globalAudioCtxRef.current = ctx;
        }
        if (ctx.state === 'suspended') ctx.resume();

        const source = ctx.createMediaStreamSource(localAudioStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const update = () => {
            analyser.getByteFrequencyData(dataArray);
            
            // VU Level
            const avg = dataArray.reduce((s, v) => s + v, 0) / dataArray.length;
            setRealAudioLevel(Math.min(100, (avg / 128) * 100));

            // Canvas Visualization
            if (canvasRef.current) {
                const canvas = canvasRef.current;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    const width = canvas.width;
                    const height = canvas.height;
                    ctx.clearRect(0, 0, width, height);

                    const barWidth = (width / dataArray.length) * 2;
                    let x = 0;

                    for (let i = 0; i < dataArray.length; i++) {
                        const barHeight = (dataArray[i] / 255) * height;
                        // Design specific to Streamer mode (Cyan/Pink gradient)
                        ctx.fillStyle = `rgba(6, 182, 212, ${0.3 + (dataArray[i] / 255)})`; // Cyan
                        ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);
                        x += barWidth;
                    }
                }
            }

            animFrameRef.current = requestAnimationFrame(update);
        };
        update();

        return () => {
            cancelAnimationFrame(animFrameRef.current);
            ctx.close();
        };
    }, [localAudioStream]);

    const tab = activeTab || localTab;
    const setTab = (t: any) => {
        if (onTabChange) onTabChange(t);
        else setLocalTab(t);
    };

    // Recent Gifts Feed & Mission Data
    const [recentGifts, setRecentGifts] = useState<{id: string, user: string, gift: string, emoji: string, time: string, price: number, message?: string | null}[]>([]);
    const [missionProgress, setMissionProgress] = useState(0);
    const [userBalance, setUserBalance] = useState<number | null>(null);
    const [selectedGift, setSelectedGift] = useState<any>(null);
    const [giftMessage, setGiftMessage] = useState('');
    const [giftCatalog, setGiftCatalog] = useState<{ id: string; name: string; emoji: string; price_coins: number }[]>([]);
    const [topDonor, setTopDonor] = useState<{ user: string; total: number } | null>(null);
    const [subPlans, setSubPlans] = useState<{ id: string; title: string; price_coins: number; benefits?: string }[]>([]);
    const [selectedPlan, setSelectedPlan] = useState<any>(null);
    const [isFollowing, setIsFollowing] = useState(false);
    const [followerCount, setFollowerCount] = useState(0);
    const [skins, setSkins] = useState<{ id: string; name: string; price_coins: number; is_owned: boolean }[]>([]);
    const [activeSkinId, setActiveSkinId] = useState<string | null>(null);
    const [viewerCount, setViewerCount] = useState(0);
    const [peakViewers, setPeakViewers] = useState(0);
    const [reactionCount, setReactionCount] = useState(0);
    const [missionText, setMissionText] = useState('Si llegamos a la meta → ¡Sorteo entre los participantes!');
    const [missionGoalValue, setMissionGoalValue] = useState(5000);
    const [missionReward, setMissionReward] = useState('5 suscripciones Pro');
    const [editingMission, setEditingMission] = useState(false);
    const [missionActive, setMissionActive] = useState(true);
    const missionGoal = missionGoalValue;

    const fetchBalance = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            const { data } = await supabaseLiveBrowser.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
            if (data) setUserBalance(data.balance);
        }
    }, []);

    // Load mission config from DB
    useEffect(() => {
        if (!sessionId) return;
        (async () => {
            try {
                const { data } = await supabaseLiveBrowser.from('live_sessions').select('mission_text, mission_goal, mission_reward, mission_active').eq('id', sessionId).single();
                if (data) {
                    if (data.mission_text) setMissionText(data.mission_text);
                    if (data.mission_goal) setMissionGoalValue(data.mission_goal);
                    if (data.mission_reward) setMissionReward(data.mission_reward);
                    if (data.mission_active !== null && data.mission_active !== undefined) setMissionActive(data.mission_active);
                }
            } catch { }
        })();
    }, [sessionId]);

    // Listen for balance changes (after any purchase)
    useEffect(() => {
        const handler = () => fetchBalance();
        window.addEventListener('wallet-balance-changed', handler);
        return () => window.removeEventListener('wallet-balance-changed', handler);
    }, [fetchBalance]);

    useEffect(() => {
        if (!sessionId) return;

        fetchBalance();

        const loadGifts = async () => {
            const res = await fetchWithTimeout(`/api/live/gifts?session_id=${sessionId}`);
            const data = await res.json();
            if (data.ok) {
                setRecentGifts(data.gifts);
                const total = data.gifts.reduce((acc: number, g: any) => acc + g.price, 0);
                setMissionProgress(total);
            }
        };

        const loadCatalog = async () => {
            try {
                const res = await fetchWithTimeout('/api/live/gift-catalog');
                const data = await res.json();
                if (data.ok) setGiftCatalog(data.gifts || []);
            } catch (e) {
                console.error('[GiftCatalog] load failed:', e);
                logClientUiIssue({ eventType: 'ui_streamer_gift_catalog_error' });
            }
        };

        const loadLeaderboard = async () => {
            try {
                const res = await fetchWithTimeout(`/api/live/leaderboard?session_id=${sessionId}`);
                const data = await res.json();
                if (data?.ok && data?.top?.length) {
                    setTopDonor({ user: data.top[0].user, total: data.top[0].total_coins });
                } else {
                    setTopDonor(null);
                }
            } catch {
                setTopDonor(null);
            }
        };

        const loadFollowState = async () => {
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                const headers: any = {};
                if (authSession?.access_token) headers['Authorization'] = `Bearer ${authSession.access_token}`;
                const res = await fetchWithTimeout(`/api/live/follow?session_id=${sessionId}`, { headers });
                const data = await res.json();
                if (data?.ok) {
                    setIsFollowing(data.following || false);
                    setFollowerCount(data.follower_count || 0);
                }
            } catch { /* noop */ }
        };

        const loadSkins = async () => {
            if (!isHost) return;
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                const token = authSession?.access_token;
                const res = await fetchWithTimeout('/api/live/skins', {
                    headers: token ? { 'Authorization': `Bearer ${token}` } : {}
                });
                const data = await res.json();
                if (data.ok) setSkins(data.skins);
            } catch (e) { console.error('[Skins] Load failed:', e); }
        };

        const loadActiveSkin = async () => {
            const { data } = await supabaseLiveBrowser.from('live_sessions').select('active_skin_id').eq('id', sessionId).maybeSingle();
            if (data) setActiveSkinId(data.active_skin_id);
        };

        loadGifts();
        loadCatalog();
        loadLeaderboard();
        loadFollowState();
        loadSkins();
        loadActiveSkin();

        // Real-time subscription for new gifts (tabla normalizada)
        const channel = supabase
            .channel(`gifts-${sessionId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'live_gift_events',
                filter: `session_id=eq.${sessionId}`
            }, async (payload) => {
                const ev = payload.new as any;
                if (!ev || ev.status !== 'ok') return;
                // Recarga rápida del feed (simple y consistente)
                try { await Promise.all([loadGifts(), loadLeaderboard()]); } catch { /* noop */ }
            })
            .subscribe();

        return () => { channel.unsubscribe(); };
    }, [sessionId]);

    const handleActivateSkin = async (skinId: string | null) => {
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const token = authSession?.access_token;
            const res = await fetchWithTimeout('/api/live/skins/activate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({ session_id: sessionId, skin_id: skinId })
            });
            const data = await res.json();
            if (data.ok) {
                setActiveSkinId(skinId);
                // Notify LiveSkinWrapper instantly
                window.dispatchEvent(new CustomEvent('skin-activated', { detail: { skinId } }));
            } else {
                console.error('Error activating skin:', data.error);
            }
        } catch (e) { console.error('[Skin Activation] Error:', e); }
    };

    const handlePurchaseSkin = async (skin: any) => {
        if (!confirm(`¿Comprar ${skin.name} por $${skin.price_coins} MXN?`)) return;
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const token = authSession?.access_token;
            const res = await fetchWithTimeout('/api/live/skins/purchase', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({ skin_id: skin.id, session_id: sessionId })
            });
            const data = await res.json();
            if (data.ok) {
                alert('¡Skin comprada con éxito!');
                // Update local state
                setSkins(prev => prev.map(s => s.id === skin.id ? { ...s, is_owned: true } : s));
                setActiveSkinId(skin.id);
                // Refresh balance
                window.dispatchEvent(new CustomEvent('wallet-balance-changed'));
                fetchBalance();
            } else {
                alert(`Error: ${data.error}`);
            }
        } catch (e: any) {
            logClientUiIssue({ eventType: 'ui_streamer_skin_purchase_error' });
            alert('Error al procesar la compra');
            console.error('[SkinPurchase]', e);
        }
    };

    // Real-time views & reactions via Supabase Realtime DB subscription
    useEffect(() => {
        if (!sessionId) return;
        let active = true;

        // Initial fetch
        const fetchOnce = async () => {
            try {
                const { data } = await supabaseLiveBrowser
                    .from('live_sessions')
                    .select('viewer_count, reaction_score')
                    .eq('id', sessionId)
                    .single();
                if (data && active) {
                    setViewerCount(data.viewer_count || 0);
                    setPeakViewers(prev => Math.max(prev, data.viewer_count || 0));
                    setReactionCount(data.reaction_score || 0);
                }
            } catch { }
        };
        fetchOnce();

        // Subscribe to real-time changes on this session row
        const channel = supabaseLiveBrowser
            .channel(`stats-${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (payload) => {
                    if (!active) return;
                    const row = payload.new as any;
                    setViewerCount(row.viewer_count || 0);
                    setPeakViewers(prev => Math.max(prev, row.viewer_count || 0));
                    setReactionCount(row.reaction_score || 0);
                }
            )
            .subscribe();

        return () => { active = false; supabaseLiveBrowser.removeChannel(channel); };
    }, [sessionId]);

    const formatNumber = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toString();

    const stats = [
        { label: 'Vistas Ahora', value: viewerCount.toLocaleString(), icon: <Eye className="w-3.5 h-3.5 text-cyan-400" />, trend: `máx ${peakViewers}` },
        { label: 'Total Vistas', value: formatNumber(peakViewers), icon: <Users className="w-3.5 h-3.5 text-blue-400" />, trend: 'acumulado' },
        { label: 'Reacciones', value: formatNumber(reactionCount), icon: <Heart className="w-3.5 h-3.5 text-rose-400" />, trend: reactionCount > 0 ? `+${reactionCount}` : '0' },
    ];

    const tabs = [
        { id: 'mision' as const, l: '🎯 Misión', icon: <Target className="w-3.5 h-3.5" /> },
        { id: 'gifts' as const, l: '🎁 Regalos', icon: <Gift className="w-3.5 h-3.5" /> },
        ...(isHost ? [{ id: 'acceso' as const, l: '🔐 Acceso', icon: <Shield className="w-3.5 h-3.5" /> }] : []),
        ...(isHost ? [{ id: 'studio' as const, l: '🎬 Estudio', icon: <Camera className="w-3.5 h-3.5" /> }] : []),
        ...(isHost ? [{ id: 'skins' as const, l: '🎨 Diseño', icon: <Palette className="w-3.5 h-3.5" /> }] : []),
        ...(isHost ? [{ id: 'stats' as const, l: '📊 Stats', icon: <TrendingUp className="w-3.5 h-3.5" /> }] : []),
        ...(isHost ? [{ id: 'participants' as const, l: '👥 Personas', icon: <Users className="w-3.5 h-3.5" /> }] : []),
    ];

    return (
        <div className="flex flex-col h-full bg-[#0a0a0c]">
            {/* Professional Streamer Studio Header */}
            {isHost && (
                <div className="p-4 border-b border-white/10 bg-gradient-to-br from-[#120024] to-transparent">
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <h2 className="text-[11px] font-black text-white tracking-[0.2em] uppercase opacity-90 italic">STREAM PRO STUDIO</h2>
                            <p className="text-[9px] text-cyan-400 font-bold uppercase tracking-tighter flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse" /> Live Monitoring
                            </p>
                        </div>
                        {isMonitoring && (
                            <div className="bg-pink-600/20 px-2 py-0.5 rounded border border-pink-500/30 flex items-center gap-1">
                                <Headphones className="w-2.5 h-2.5 text-pink-400" />
                                <span className="text-[8px] text-pink-400 font-bold uppercase tracking-tight">Return ON</span>
                            </div>
                        )}
                    </div>

                    {/* Real-time Spectrum Visualizer */}
                    <div className="h-10 bg-black/40 rounded-lg overflow-hidden border border-white/5 relative">
                        <canvas ref={canvasRef} width={320} height={40} className="w-full h-full" />
                        {!localAudioStream && (
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-[8px] text-gray-700 font-bold uppercase tracking-widest">Mic Signal Missing</span>
                            </div>
                        )}
                    </div>
                    
                    {/* Compact VU Meter */}
                    <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1 h-1 bg-gray-950 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-cyan-500 via-fuchsia-500 to-red-500 transition-all duration-75"
                                style={{ width: `${realAudioLevel}%` }} />
                        </div>
                        <span className="text-[9px] font-mono text-gray-600 w-8 text-right tabular-nums">{Math.round(realAudioLevel)}%</span>
                    </div>
                </div>
            )}
            {/* Tabs */}
            <div className="flex border-b border-white/5 overflow-x-auto flex-shrink-0 hide-scrollbar bg-black/20">
                {tabs.map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex-1 flex items-center justify-center gap-2 px-3 py-3 text-[10px] font-black uppercase tracking-wider transition-all border-b-2 ${
                            tab === t.id 
                                ? 'text-purple-400 border-purple-500 bg-purple-500/5' 
                                : 'text-gray-500 border-transparent hover:text-gray-300 hover:bg-white/5'
                        }`}>
                        {t.icon}
                        <span className="hidden sm:inline">{t.l.split(' ')[1]}</span>
                    </button>
                ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 live-scroll">
                {tab === 'mision' ? (
                    <div className="space-y-4">
                        <div className="bg-gradient-to-br from-purple-600/20 to-cyan-600/10 border border-purple-500/30 rounded-2xl p-4 shadow-xl">
                            <div className="flex items-center justify-between mb-3">
                                <h4 className="text-white text-xs font-black uppercase tracking-widest flex items-center gap-2">
                                    <Trophy className="w-4 h-4 text-yellow-500" /> Misión Global
                                </h4>
                                <div className="flex items-center gap-2">
                                    {isHost && !editingMission && (
                                        <button onClick={() => setEditingMission(true)}
                                            className="text-[9px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20 hover:bg-cyan-500/20 transition-all">✏️ Editar</button>
                                    )}
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${missionActive ? 'text-purple-400 bg-purple-500/10 border-purple-500/20' : 'text-gray-500 bg-gray-500/10 border-gray-500/20'}`}>
                                        {missionActive ? 'Activa' : 'Inactiva'}
                                    </span>
                                </div>
                            </div>

                            {editingMission && isHost ? (
                                <div className="space-y-3">
                                    <div>
                                        <label className="text-[9px] text-gray-500 font-bold uppercase tracking-widest">Descripción de la misión</label>
                                        <textarea value={missionText} onChange={e => setMissionText(e.target.value)}
                                            className="w-full mt-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-[11px] focus:outline-none focus:border-purple-500/50 resize-none"
                                            rows={2} placeholder="Ej: Si llegamos a la meta..."
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="text-[9px] text-gray-500 font-bold uppercase tracking-widest">Meta ($)</label>
                                            <input type="number" value={missionGoalValue} onChange={e => setMissionGoalValue(Number(e.target.value) || 0)}
                                                className="w-full mt-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-[11px] focus:outline-none focus:border-purple-500/50"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[9px] text-gray-500 font-bold uppercase tracking-widest">Recompensa</label>
                                            <input type="text" value={missionReward} onChange={e => setMissionReward(e.target.value)}
                                                className="w-full mt-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-[11px] focus:outline-none focus:border-purple-500/50"
                                                placeholder="Ej: 5 suscripciones Pro"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input type="checkbox" checked={missionActive} onChange={e => setMissionActive(e.target.checked)}
                                                className="w-4 h-4 rounded border-white/20 bg-black/40 text-purple-500 focus:ring-purple-500" />
                                            <span className="text-[10px] text-gray-400 font-bold">Misión activa</span>
                                        </label>
                                        <div className="flex gap-2">
                                            <button onClick={() => setEditingMission(false)}
                                                className="text-[10px] font-bold text-gray-400 bg-white/5 px-3 py-1.5 rounded-lg hover:bg-white/10 transition-all">Cancelar</button>
                                            <button onClick={async () => {
                                                await supabaseLiveBrowser.from('live_sessions').update({
                                                    mission_text: missionText,
                                                    mission_goal: missionGoalValue,
                                                    mission_reward: missionReward,
                                                    mission_active: missionActive,
                                                }).eq('id', sessionId);
                                                setEditingMission(false);
                                            }}
                                                className="text-[10px] font-bold text-white bg-purple-500 px-3 py-1.5 rounded-lg hover:bg-purple-600 transition-all flex items-center gap-1">
                                                <Check className="w-3 h-3" /> Guardar
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-gray-300 text-[11px] mb-3 leading-relaxed">
                                    {missionText} {missionGoalValue > 0 && <>→ Meta: <span className="text-white font-bold">${missionGoalValue.toLocaleString()}</span></>}
                                    {missionReward && <> 🎁 <span className="text-yellow-400 font-bold">{missionReward}</span></>}
                                </p>
                            )}

                            {!editingMission && (
                                <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-bold">
                                        <span className="text-purple-300">${missionProgress.toLocaleString()}</span>
                                        <span className="text-gray-500">Objetivo: ${missionGoal.toLocaleString()}</span>
                                    </div>
                                    <div className="w-full h-3 bg-black/40 rounded-full overflow-hidden border border-white/5 shadow-inner p-0.5">
                                        <div
                                            className="h-full bg-gradient-to-r from-purple-500 via-cyan-500 to-emerald-500 rounded-full transition-all duration-1000 relative"
                                            style={{ width: `${Math.min((missionProgress / (missionGoal || 1)) * 100, 100)}%` }}
                                        >
                                            <div className="absolute top-0 right-0 bottom-0 w-2 bg-white/30 animate-pulse" />
                                        </div>
                                    </div>
                                    <p className="text-center text-[9px] text-gray-500 font-medium italic">Faltan ${Math.max(0, missionGoal - missionProgress).toLocaleString()} para la meta</p>
                                </div>
                            )}
                        </div>

                        {/* Top 5 Donors Leaderboard — Animated */}
                        {(() => {
                            const donorMap = new Map<string, { user: string; total: number; lastGift: string; lastEmoji: string }>();
                            recentGifts.forEach(g => {
                                const existing = donorMap.get(g.user);
                                if (existing) {
                                    existing.total += g.price;
                                    existing.lastGift = g.gift;
                                    existing.lastEmoji = g.emoji;
                                } else {
                                    donorMap.set(g.user, { user: g.user, total: g.price, lastGift: g.gift, lastEmoji: g.emoji });
                                }
                            });
                            const top5 = Array.from(donorMap.values()).sort((a, b) => b.total - a.total).slice(0, 5);
                            const medals = ['👑', '🥈', '🥉', '4️⃣', '5️⃣'];

                            return (
                                <div className="rounded-2xl p-3 border border-yellow-500/20 bg-gradient-to-b from-yellow-500/5 via-transparent to-purple-500/5 relative overflow-hidden">
                                    {/* Shimmer overlay */}
                                    <div className="absolute inset-0 pointer-events-none"
                                        style={{
                                            background: 'linear-gradient(105deg, transparent 40%, rgba(255,215,0,0.06) 45%, rgba(255,215,0,0.12) 50%, rgba(255,215,0,0.06) 55%, transparent 60%)',
                                            animation: 'shimmer 3s ease-in-out infinite',
                                            backgroundSize: '200% 100%',
                                        }} />
                                    <style>{`
                                        @keyframes shimmer { 0%,100% { background-position: 200% 0; } 50% { background-position: -200% 0; } }
                                        @keyframes slideInLeft { from { opacity:0; transform: translateX(-20px); } to { opacity:1; transform: translateX(0); } }
                                        @keyframes goldPulse { 0%,100% { box-shadow: 0 0 8px rgba(255,215,0,0.3); } 50% { box-shadow: 0 0 20px rgba(255,215,0,0.6), 0 0 40px rgba(255,215,0,0.2); } }
                                        @keyframes crownBounce { 0%,100% { transform: scale(1) rotate(0deg); } 25% { transform: scale(1.2) rotate(-5deg); } 50% { transform: scale(1.15) rotate(5deg); } 75% { transform: scale(1.1) rotate(-3deg); } }
                                        @keyframes moneyPop { 0%,100% { transform: scale(1); } 50% { transform: scale(1.15); } }
                                        @keyframes emptyFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
                                    `}</style>
                                    <h5 className="text-[10px] font-black text-yellow-500 uppercase mb-3 tracking-widest flex items-center gap-1.5 relative z-10">
                                        <Trophy className="w-3.5 h-3.5" style={{ animation: 'crownBounce 2s ease-in-out infinite' }} /> Top 5 Donadores
                                    </h5>
                                    {top5.length === 0 ? (
                                        <div className="text-center py-4 relative z-10"
                                            style={{ animation: 'emptyFloat 3s ease-in-out infinite' }}>
                                            <p className="text-3xl mb-2">🎁</p>
                                            <p className="text-gray-400 text-[11px] font-bold">¡Sé el primero en donar!</p>
                                            <p className="text-gray-500 text-[9px] mt-0.5">Tu nombre aparecerá aquí ✨</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-2 relative z-10">
                                            {top5.map((d, i) => (
                                                <div key={d.user}
                                                    style={{
                                                        animation: `slideInLeft 0.5s ease-out ${i * 0.1}s both`,
                                                        ...(i === 0 ? { animation: `slideInLeft 0.5s ease-out both, goldPulse 2s ease-in-out infinite` } : {}),
                                                    }}
                                                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all ${
                                                        i === 0 ? 'border-yellow-500/50 bg-gradient-to-r from-yellow-500/15 via-yellow-500/5 to-transparent'
                                                        : i === 1 ? 'border-gray-400/30 bg-gradient-to-r from-gray-400/10 to-transparent'
                                                        : i === 2 ? 'border-orange-600/30 bg-gradient-to-r from-orange-600/10 to-transparent'
                                                        : 'border-white/5 bg-white/5'
                                                    }`}>
                                                    <span className="text-sm flex-shrink-0"
                                                        style={i === 0 ? { animation: 'crownBounce 2s ease-in-out infinite', display: 'inline-block' } : {}}>
                                                        {medals[i]}
                                                    </span>
                                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-black border-2 flex-shrink-0 ${
                                                        i === 0 ? 'bg-gradient-to-br from-yellow-400 to-orange-500 text-black border-yellow-500/50 shadow-lg shadow-yellow-500/30'
                                                        : i === 1 ? 'bg-gradient-to-br from-gray-300 to-gray-500 text-black border-gray-400/50 shadow-md'
                                                        : i === 2 ? 'bg-gradient-to-br from-orange-400 to-orange-700 text-white border-orange-500/50 shadow-md'
                                                        : 'bg-white/10 text-white border-white/10'
                                                    }`}>
                                                        {d.user.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className={`text-[10px] font-bold truncate ${i === 0 ? 'text-yellow-300' : 'text-white'}`}>{d.user}</p>
                                                        <p className="text-gray-400 text-[9px]">
                                                            envió <span className="text-purple-400 font-bold">{d.lastEmoji} {d.lastGift}</span>
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg flex-shrink-0"
                                                        style={{
                                                            background: i === 0 ? 'linear-gradient(135deg, rgba(234,179,8,0.2), rgba(245,158,11,0.15))' : 'rgba(16,185,129,0.1)',
                                                            border: `1px solid ${i === 0 ? 'rgba(234,179,8,0.3)' : 'rgba(16,185,129,0.2)'}`,
                                                            animation: i === 0 ? 'moneyPop 2s ease-in-out infinite' : undefined,
                                                        }}>
                                                        <span className="text-[10px]">💰</span>
                                                        <span className={`text-[10px] font-black ${i === 0 ? 'text-yellow-400' : 'text-emerald-400'}`}>
                                                            ${d.total.toLocaleString()}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {/* Motivational CTA for non-hosts */}
                                    {!isHost && top5.length > 0 && (
                                        <p className="text-center text-[9px] text-purple-400 font-bold mt-3 relative z-10"
                                            style={{ animation: 'emptyFloat 3s ease-in-out infinite 1s' }}>
                                            🔥 ¡Dona y sube en el ranking!
                                        </p>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Seguir al Streamer */}
                        {!isHost && (
                            <div className="bg-gradient-to-br from-pink-600/10 to-purple-600/10 rounded-2xl p-3 border border-pink-500/20">
                                <div className="flex items-center justify-between">
                                    <h5 className="text-[10px] font-black text-pink-400 uppercase tracking-widest flex items-center gap-1.5">
                                        <Heart className="w-3 h-3" /> Seguir Streamer
                                    </h5>
                                    <span className="text-[9px] text-gray-500">{followerCount} seguidores</span>
                                </div>
                                <button
                                    onClick={async () => {
                                        const { data: { session: authSession } } = await supabase.auth.getSession();
                                        if (!authSession?.access_token) { alert('Inicia sesión para seguir'); return; }
                                        const res = await fetchWithTimeout('/api/live/follow', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authSession.access_token}` },
                                            body: JSON.stringify({ session_id: sessionId })
                                        });
                                        const data = await res.json();
                                        if (data.ok) {
                                            setIsFollowing(data.following);
                                            setFollowerCount(data.follower_count ?? followerCount + (data.following ? 1 : -1));
                                        }
                                    }}
                                    className={`mt-2 w-full font-black text-[10px] py-2.5 rounded-xl transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-1.5 ${
                                        isFollowing
                                            ? 'bg-white/10 text-gray-300 border border-white/10 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30'
                                            : 'bg-gradient-to-r from-pink-500 to-purple-600 text-white hover:from-pink-400 hover:to-purple-500'
                                    }`}
                                >
                                    {isFollowing ? (
                                        <><Check className="w-3.5 h-3.5" /> Siguiendo</>
                                    ) : (
                                        <><Heart className="w-3.5 h-3.5" /> Seguir</>
                                    )}
                                </button>
                                {!isFollowing && (
                                    <p className="text-[9px] text-gray-500 text-center mt-1.5">🔔 Te notificaremos por email cuando haga Live</p>
                                )}
                            </div>
                        )}
                        {isHost && (
                            <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
                                <div className="flex items-center justify-between">
                                    <h5 className="text-[10px] font-black text-pink-400 uppercase tracking-widest flex items-center gap-1.5">
                                        <Heart className="w-3 h-3" /> Seguidores
                                    </h5>
                                    <span className="text-white text-[14px] font-black">{followerCount}</span>
                                </div>
                                <p className="text-[9px] text-gray-500 mt-1">Los seguidores recibirán un email cuando inicies un Live</p>
                            </div>
                        )}
                    </div>
                ) : tab === 'gifts' ? (
                    <div className="space-y-4">
                        {/* TikTok Style Gifts Grid for Spectators */}
                        {!isHost && (
                            <div className="bg-gray-800/40 rounded-2xl border border-white/5 overflow-hidden mb-4">
                                <div className="p-3 border-b border-white/5 flex items-center justify-between bg-white/5">
                                    <h4 className="text-white text-xs font-bold flex items-center gap-2">
                                        <ShoppingBag className="w-3.5 h-3.5 text-pink-500" /> Tienda
                                    </h4>
                                    {userBalance !== null && (
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] text-gray-400">Saldo:</span>
                                            <span className="text-emerald-400 text-[11px] font-black">${userBalance.toLocaleString()}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="p-3">
                                    <div className="grid grid-cols-4 gap-2 mb-3">
                                        {giftCatalog.map(g => (
                                            <button key={g.id}
                                                onClick={() => setSelectedGift({ giftId: g.id, emoji: g.emoji, name: g.name, price: g.price_coins })}
                                                className={`flex flex-col items-center gap-1 rounded-xl p-2 transition-all active:scale-95 ${
                                                    selectedGift?.name === g.name 
                                                        ? 'bg-pink-500/20 border border-pink-500 shadow-[0_0_10px_rgba(233,30,99,0.1)]' 
                                                        : 'bg-white/5 border border-transparent hover:bg-white/10'
                                                }`}>
                                                <span className="text-xl drop-shadow-md">{g.emoji}</span>
                                                <div className="flex items-center gap-0.5 mt-0.5">
                                                    <span className="text-emerald-400 text-[9px] font-black">${g.price_coins}</span>
                                                </div>
                                            </button>
                                        ))}
                                    </div>

                                    {/* 💬 Mensaje Super Chat */}
                                    <div className="mb-3">
                                        <label className="text-[10px] text-gray-400 font-bold mb-1 block">💬 Envía un mensaje al Streamer</label>
                                        <input
                                            type="text"
                                            value={giftMessage}
                                            onChange={e => setGiftMessage(e.target.value)}
                                            placeholder="Tu mensaje aparecerá en pantalla..."
                                            maxLength={200}
                                            className="w-full bg-black/40 border border-pink-500/30 rounded-xl px-3 py-2 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-pink-500 focus:ring-1 focus:ring-pink-500/30 transition-all"
                                            style={{ textShadow: giftMessage ? '0 0 6px rgba(236,72,153,0.3)' : 'none' }}
                                        />
                                        <p className="text-[9px] text-gray-600 mt-0.5 text-right">{giftMessage.length}/200</p>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <Link href="/dashboard/monedero" className="flex-shrink-0 flex items-center gap-1.5 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white px-3 py-2 rounded-xl transition-all text-[10px] font-bold border border-white/5">
                                            <Wallet className="w-3.5 h-3.5 text-emerald-500" /> +
                                        </Link>
                                        <button 
                                            disabled={!selectedGift}
                                            onClick={() => {
                                                if (!selectedGift) return;
                                                if (!onCheckout) {
                                                    alert('No se pudo iniciar el pago. Recarga la página e inicia sesión de nuevo.');
                                                    console.error('[StreamerToolbar] onCheckout no definido al enviar regalo');
                                                    return;
                                                }
                                                onCheckout({ ...selectedGift, isGift: true, kind: 'gift' as any, message: giftMessage.trim() || undefined });
                                                setGiftMessage('');
                                            }}
                                            className="flex-1 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:opacity-50 disabled:grayscale text-white font-black text-[10px] py-2.5 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-pink-600/20 uppercase tracking-widest flex items-center justify-center gap-2">
                                            {selectedGift ? `Enviar ${selectedGift.name} AHORA` : 'Elegir REGALO'}
                                            {selectedGift && <Zap className="w-3.5 h-3.5 fill-current" />}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                                <Gift className="w-4 h-4 text-purple-400" /> Historial de Regalos
                            </h4>
                            <div className="h-px flex-1 mx-3 bg-white/5" />
                            <span className="text-[9px] font-black text-purple-400 tabular-nums">LIVE</span>
                        </div>

                        <div className="space-y-2">
                            {recentGifts.map(g => (
                                <div key={g.id} className="bg-white/5 hover:bg-white/10 rounded-2xl p-3 border border-white/5 transition-all group cursor-default">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-cyan-500/10 flex items-center justify-center text-xl shadow-inner border border-white/5 transition-transform group-hover:scale-110">
                                            {g.emoji}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between items-baseline mb-0.5">
                                                <p className="text-white text-[11px] font-bold truncate">{g.user}</p>
                                                <span className="text-[8px] text-gray-500 font-medium">{g.time}</span>
                                            </div>
                                            <p className="text-[10px] text-gray-400">Envió un <span className="text-purple-400 font-bold">{g.gift}</span></p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-emerald-400 text-[11px] font-black underline decoration-emerald-500/30 underline-offset-4">${g.price}</p>
                                        </div>
                                    </div>
                                    {g.message && (
                                        <div className="mt-1.5 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-2.5 py-1.5">
                                            <p className="text-yellow-200 text-[10px] italic">💬 &quot;{g.message}&quot;</p>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                ) : tab === 'stats' ? (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-3">
                            {stats.map(s => (
                                <div key={s.label} className="bg-white/5 rounded-2xl p-4 border border-white/5 flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10 shadow-lg">
                                        {s.icon}
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-gray-500 text-[10px] font-black uppercase tracking-widest mb-0.5">{s.label}</p>
                                        <div className="flex items-baseline gap-2">
                                            <p className="text-white text-xl font-black tabular-nums tracking-tighter">{s.value}</p>
                                            <span className="text-emerald-400 text-[10px] font-bold">{s.trend}</span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="bg-purple-900/10 border border-purple-500/20 rounded-2xl p-4">
                            <h5 className="text-[10px] font-black text-purple-400 uppercase mb-3 flex items-center gap-2">
                                <TrendingUp className="w-3.5 h-3.5" /> Rendimiento de la Sesión
                            </h5>
                            <div className="h-24 flex items-end gap-1 px-1">
                                {[35, 65, 45, 80, 55, 90, 70, 85, 60, 40].map((h, i) => (
                                    <div 
                                        key={i} 
                                        className="flex-1 bg-purple-500/30 hover:bg-purple-500 transition-all rounded-t-sm"
                                        style={{ height: `${h}%` }}
                                    />
                                ))}
                            </div>
                            <div className="flex justify-between mt-2 text-[8px] text-gray-500 font-bold uppercase tracking-tighter">
                                <span>Inicio</span>
                                <span>Ahora</span>
                            </div>
                        </div>
                    </div>
                ) : tab === 'acceso' && isHost ? (
                    <div className="space-y-3 min-h-[min(280px,45vh)]">
                        <HostAccessPanel sessionId={sessionId} isHost={isHost} />
                    </div>
                ) : tab === 'studio' && isHost ? (
                    <div className="space-y-4">
                        {/* Header */}
                        <div className="text-center">
                            <h3 className="text-white text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                <Camera className="w-4 h-4 text-cyan-400" />
                                Estudio
                            </h3>
                            <p className="text-gray-500 text-[10px] mt-0.5">Cámaras, filtros de imagen y voz</p>
                        </div>

                        {/* ── Qué cámara y micrófono usas para transmitir (igual que otras pantallas) ── */}
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-emerald-400 font-black uppercase tracking-widest flex items-center gap-1.5">
                                    <Camera className="w-3 h-3" />
                                    <Mic className="w-3 h-3" />
                                    Transmitir con
                                </span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            <p className="text-[10px] text-gray-500 mb-3">
                                Elige la cámara y el micrófono que envías al live; si conectas móvil por QR, aquí eliges qué fuente ven los espectadores.
                            </p>
                            <DeviceSelector
                                sessionId={sessionId}
                                activeCameraId={activeCameraId}
                                onActiveCameraChange={onActiveCameraChange}
                            />
                        </div>

                        {/* ── Cámaras Adicionales (QR) ──────────────────── */}
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest">📱 Cámaras</span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            <QRCameraManager sessionId={sessionId} compact />
                        </div>

                        {/* ── Wallpaper de Fondo ───────────────────────── */}
                        <div>
                            <h4 className="text-[10px] font-black text-purple-400 uppercase tracking-widest flex items-center gap-2">
                                🖼️ Fondo de Cámaras
                            </h4>
                            <div className="h-px bg-white/5" />
                            <WallpaperUploader key={`wall-${sessionId}`} sessionId={sessionId} onWallpaperChange={onWallpaperChange} />
                            <div className="h-px bg-white/5" />
                        </div>

                        {/* ── Compartir Pantalla ──────────────────────── */}
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest">🖥️ Compartir Pantalla</span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            <ScreenSharePanel />
                        </div>

                        {/* ── Filtros de Imagen ─────────────────────────── */}
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-purple-400 font-black uppercase tracking-widest">✨ Filtros de Imagen</span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            <VideoFilters
                                onFilterChange={(f) => onVideoFilterChange?.(f)}
                                compact
                            />
                        </div>

                        {/* ── Mezcladora + Ecualizador ────────────────── */}
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-pink-400 font-black uppercase tracking-widest">🎤 Filtros de Voz</span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            {isHost && onMixerVoiceVolume && onMixerVoiceMuteToggle && onMixerYoutubeVolume && onMixerYoutubeMuteToggle && (
                                <>
                                    <VoiceYoutubeMixer
                                        voiceVolume={mixerVoiceVolume}
                                        voiceMuted={mixerVoiceMuted}
                                        onVoiceVolume={onMixerVoiceVolume}
                                        onVoiceMuteToggle={onMixerVoiceMuteToggle}
                                        onVoiceSolo={() => {
                                            if (mixerVoiceMuted) onMixerVoiceMuteToggle();
                                            if (!mixerYoutubeMuted) onMixerYoutubeMuteToggle();
                                        }}
                                        youtubeActive={!!youtubeVideoId}
                                        youtubeVolume={mixerYoutubeVolume}
                                        youtubeMuted={mixerYoutubeMuted}
                                        onYoutubeVolume={onMixerYoutubeVolume}
                                        onYoutubeMuteToggle={onMixerYoutubeMuteToggle}
                                        onYoutubeSolo={() => {
                                            if (mixerYoutubeMuted) onMixerYoutubeMuteToggle();
                                            if (!mixerVoiceMuted) onMixerVoiceMuteToggle();
                                        }}
                                        compact
                                    />
                                    <div className="h-px bg-white/5 my-3" />
                                </>
                            )}
                            <AudioEqualizer
                                stream={localAudioStream || undefined}
                                onProcessedStream={(s) => onProcessedAudioStream?.(s)}
                                compact
                                voiceVolume={isHost ? mixerVoiceVolume : undefined}
                                voiceMuted={isHost ? mixerVoiceMuted : undefined}
                                onVoiceVolumeChange={isHost ? onMixerVoiceVolume : undefined}
                                hideVoiceOutputSlider={isHost && !!onMixerVoiceVolume}
                            />
                            <button
                                onClick={() => onToggleMonitoring?.()}
                                className={`w-full mt-2 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${isMonitoring ? 'bg-pink-600 text-white animate-pulse' : 'bg-white/5 text-gray-500 hover:bg-white/10'}`}
                            >
                                <Headphones className="w-4 h-4" /> {isMonitoring ? 'Desactivar Monitoreo' : 'Activar Monitoreo (Oír Voz)'}
                            </button>
                            <div className="h-px bg-white/5" />
                        </div>

                        {/* YouTube al Aire oculto por el momento */}
                        {false && (
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <div className="h-px flex-1 bg-white/5" />
                                <span className="text-[10px] text-orange-400 font-black uppercase tracking-widest">📺 YouTube al Aire</span>
                                <div className="h-px flex-1 bg-white/5" />
                            </div>
                            <div className="space-y-2">
                                <input
                                    value={youtubeVideoId || ''}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        const getYoutubeId = (url: string) => {
                                            const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
                                            const match = url.match(regExp);
                                            return (match && match[2].length === 11) ? match[2] : url;
                                        };
                                        onYouTubeVideoIdChange?.(getYoutubeId(val));
                                    }}
                                    placeholder="ID o URL de YouTube..."
                                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
                                />
                                {youtubeVideoId && (
                                    <button
                                        onClick={() => onToggleYouTubeOnlyAudio?.()}
                                        className={`w-full py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${isYouTubeOnlyAudio ? 'bg-orange-600 text-white' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}
                                    >
                                        {isYouTubeOnlyAudio ? '🎧 Solo Música (Ocultar Video)' : '📺 Mostrar Video y Audio'}
                                    </button>
                                )}
                            </div>
                        </div>
                        )}
                    </div>
                ) : tab === 'participants' ? (
                    <div className="h-full -m-4">
                        <ParticipantsPanelWithData
                            isHost={isHost}
                            sessionId={sessionId}
                            onClose={() => setTab('mision')}
                            onPromote={onPromote}
                            voiceRequests={voiceRequests}
                            onApproveVoice={onApproveVoice}
                        />
                    </div>
                ) : tab === 'skins' && isHost ? (
                    <div className={`space-y-4 p-4 -m-4 min-h-full transition-all duration-500 ${
                        activeSkinId === 'rgb-neon' ? 'bg-gradient-to-b from-fuchsia-950/40 via-cyan-950/20 to-black' :
                        activeSkinId === 'cyberpunk' ? 'bg-gradient-to-b from-cyan-950/40 via-fuchsia-950/20 to-[#030012]' :
                        activeSkinId === 'gold' ? 'bg-gradient-to-b from-yellow-950/40 via-amber-950/20 to-[#0c0a00]' :
                        activeSkinId === 'ultra-instinct' ? 'bg-gradient-to-b from-indigo-950/40 via-violet-950/20 to-[#030108]' :
                        ''
                    }`}>
                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                                <Palette className="w-4 h-4 text-pink-500" /> Skins de Sala
                            </h4>
                            <div className="h-px flex-1 mx-3 bg-white/5" />
                        </div>

                        <div className="grid grid-cols-1 gap-3">
                            {/* Skin Estándar (Gratis siempre) */}
                            <button 
                                onClick={() => handleActivateSkin(null)}
                                className={`flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                                    !activeSkinId 
                                        ? 'bg-white/10 border-white/20 ring-2 ring-emerald-500/30' 
                                        : 'bg-white/5 border-transparent opacity-60 hover:opacity-100'
                                }`}>
                                <div className="w-10 h-10 rounded-xl bg-gray-700 flex items-center justify-center text-white"><Sparkles className="w-5 h-5" /></div>
                                <div className="flex-1 text-left">
                                    <p className="text-white text-xs font-bold">Estándar</p>
                                    <p className="text-gray-500 text-[10px]">Diseño original</p>
                                </div>
                                {!activeSkinId && <Check className="w-4 h-4 text-emerald-500" />}
                            </button>

                            {/* Skins del catálogo */}
                            {skins.map(s => {
                                const skinColors: Record<string, { bg: string; border: string; icon: string; badge: string; badgeText: string }> = {
                                    'rgb-neon': { bg: 'from-fuchsia-500/15 to-cyan-500/15', border: 'border-fuchsia-500/40', icon: '🌈', badge: 'bg-fuchsia-500/20 text-fuchsia-400', badgeText: 'Premium' },
                                    'cyberpunk': { bg: 'from-cyan-500/15 to-fuchsia-500/15', border: 'border-cyan-500/40', icon: '🏙️', badge: 'bg-cyan-500/20 text-cyan-400', badgeText: 'Premium' },
                                    'gold': { bg: 'from-yellow-500/15 to-amber-500/15', border: 'border-yellow-500/40', icon: '👑', badge: 'bg-yellow-500/20 text-yellow-400', badgeText: 'Premium' },
                                    'ultra-instinct': { bg: 'from-indigo-500/15 to-violet-500/15', border: 'border-indigo-500/40', icon: '⚡', badge: 'bg-indigo-500/20 text-indigo-400', badgeText: 'Legendary' },
                                };
                                const colors = skinColors[s.id] || { bg: 'from-pink-500/15 to-purple-500/15', border: 'border-pink-500/40', icon: '🎨', badge: 'bg-pink-500/20 text-pink-400', badgeText: 'Premium' };
                                const isActive = activeSkinId === s.id;

                                return (
                                    <div key={s.id} className={`p-3 rounded-2xl border transition-all flex items-center gap-3 ${
                                        isActive ? `bg-gradient-to-r ${colors.bg} ${colors.border} ring-2 ring-white/10` : 'bg-white/5 border-transparent hover:bg-white/8'
                                    }`}>
                                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${colors.bg} flex items-center justify-center text-xl`}>{colors.icon}</div>
                                        <div className="flex-1 text-left">
                                            <div className="flex items-center gap-2">
                                                <p className="text-white text-xs font-bold">{s.name}</p>
                                                <span className={`text-[8px] ${colors.badge} px-1.5 py-0.5 rounded-full font-black uppercase`}>{colors.badgeText}</span>
                                            </div>
                                            <p className="text-gray-500 text-[10px]">Efectos globales en sala</p>
                                        </div>
                                        
                                        {s.is_owned ? (
                                            <button 
                                                onClick={() => handleActivateSkin(s.id)}
                                                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all ${
                                                    isActive 
                                                        ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
                                                        : 'bg-white/10 text-gray-400 hover:bg-white/20'
                                                }`}>
                                                {isActive ? '✓ Activa' : 'Activar'}
                                            </button>
                                        ) : (
                                            <button 
                                                onClick={() => handlePurchaseSkin(s)}
                                                className="bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 active:scale-95">
                                                <Wallet className="w-3 h-3" /> ${s.price_coins}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : null}
            </div>
            
            {/* Host Quick Actions Footer */}
            {isHost && (
                <div className="p-4 border-t border-white/5 bg-black/40 backdrop-blur-md">
                    <button className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs py-3 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-purple-600/20 uppercase tracking-widest flex items-center justify-center gap-2">
                        <Rocket className="w-4 h-4" /> Lanzar Alerta de Suscripción
                    </button>
                </div>
            )}
        </div>
    );
}
