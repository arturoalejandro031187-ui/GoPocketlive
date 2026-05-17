'use client';

import { useState, useEffect, useRef, useCallback, useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { supabase, supabaseLive } from '@/lib/supabase/multi-client';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import {
    Radio, Users, Send, ShoppingBag, ArrowLeft,
    ExternalLink, WifiOff, UserPlus, UserCheck, Smile, X, RefreshCw,
    VolumeX, Volume2, Ban, UserX, Ticket, Copy, Check, MessageSquare, HelpCircle, Eye, EyeOff, Trash2,
    BarChart2, Pencil, PhoneOff, Video, VideoOff, MoreVertical, Mic, MicOff, Music, Star,
    TrendingUp, Wallet, Download, Clock, Shield, Gift, Heart, Flame, Zap, Crown, Trophy,
    FileText, Upload, Lock, Timer, Plus, Award, BookOpen, ChevronRight, ChevronLeft, ChevronDown,
    ShoppingCart, AlertTriangle, Target, Headphones, MessageCircle, ThumbsUp, CalendarPlus,
    Presentation, ScreenShare, Hand, Smartphone, User, Maximize2, Monitor, GripVertical, Settings, History, Sparkles, AppWindow,
    Briefcase, Megaphone, BarChart3, AlertCircle, SlidersHorizontal, PanelRightOpen, CircleDot,
} from 'lucide-react';
import {
    LiveKitRoom,
    useTracks,
    useLocalParticipant,
    VideoTrack,
    RoomAudioRenderer,
    useMaybeRoomContext,
    useConnectionState,
    useParticipants,
} from '@livekit/components-react';
import '@livekit/components-styles';
import { Track, RoomEvent, ConnectionState } from 'livekit-client';
import dynamic from 'next/dynamic';
import { LiveAdManager } from '@/components/LiveAdManager';
import ShareLiveButton from '@/components/ShareLiveButton';
import { ConnectionGuardOverlay } from '@/components/live/ConnectionGuard';
import { MeetingToolbar } from '@/components/meeting/MeetingToolbar';
import { ViewerLeaveLiveButton } from '@/components/meeting/ViewerLeaveLiveButton';
import { MeetingToolsPanel } from '@/components/meeting/MeetingToolsPanel';
import { ParticipantsPanel } from '@/components/meeting/ParticipantsPanel';
import { QAPollPanel } from '@/components/meeting/QAPollPanel';
import { WhiteboardPanel } from '@/components/meeting/WhiteboardPanel';
import { PDFReaderPanel } from '@/components/meeting/PDFReaderPanel';
import { LiveSubtitles } from '@/components/meeting/LiveSubtitles';
import { MeetingVideoLayout } from '@/components/meeting/MeetingVideoLayout';
import { MasterclassToolbar } from '@/components/live/MasterclassToolbar';
import { ConcertToolbar } from '@/components/live/ConcertToolbar';
import { PodcastToolbar, type PodcastToolbarVariant } from '@/components/live/PodcastToolbar';
import { DeviceSelector } from '@/components/live/DeviceSelector';
import { BeneficenciaTopDonorsStrip, BeneficenciaDonorsLeaderboard, DonorAmountDisplay } from '@/components/live/BeneficenciaDonors';
import { PodcastVideoOverlay, useQROverlaySlot } from '@/components/live/PodcastVideoOverlay';
import { StreamerToolbar } from '@/components/live/StreamerToolbar';
import { ScreenShareBridge } from '@/components/meeting/ScreenShareControls';
import { HostStateBroadcaster, HostStateReceiver, type HostUIState, type SoundboardAudio, type GamePrize } from '@/components/meeting/HostStateBroadcaster';
import { LocalAudioExtractor } from '@/components/meeting/LocalAudioExtractor';
import { AudioTrackReplacer } from '@/components/meeting/AudioTrackReplacer';
import { MonitoringOutput } from '@/components/meeting/MonitoringOutput';
import type { ShareMode } from '@/components/meeting/ScreenShareManager';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { VideoFilters } from '@/components/studio/VideoFilters';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VoiceYoutubeMixer } from '@/components/live/VoiceYoutubeMixer';
import { WallpaperUploader } from '@/components/studio/WallpaperUploader';
import { PodcastOverlayUploader } from '@/components/studio/PodcastOverlayUploader';
import { VideoOverlayLayer } from '@/components/live/VideoOverlayLayer';
import type { VideoOverlayItem } from '@/lib/video-overlay-types';
import { parsePodcastVideoOverlays } from '@/lib/video-overlay-types';
import { AccessGateOverlay } from '@/components/live/AccessGateOverlay';
import { HostAccessControlBar } from '@/components/live/HostAccessControlBar';
import { HostAccessPanel } from '@/components/meeting/HostAccessPanel';
import { LoginPromptModal } from '@/components/live/LoginPromptModal';
import { LocalRecorder } from '@/components/meeting/LocalRecorder';
import { VoiceParticipantsGrid } from '@/components/meeting/VoiceParticipantsGrid';
import { LiveSkinWrapper } from '@/components/live/LiveSkinWrapper';
import { GoPocketLiveBrand } from '@/components/live/GoPocketLiveBrand';
import { FloatingYouTubePlayer } from '@/components/meeting/FloatingPresenter';
import { SyncedYouTubePlayer } from '@/components/meeting/SyncedYouTubePlayer';
import { LoteriaHostPanel } from '@/components/live/overlays/LoteriaHostPanel';
import { BingoHostPanel } from '@/components/live/overlays/BingoHostPanel';
import { LoteriaViewerOverlay } from '@/components/live/overlays/LoteriaViewerOverlay';
import { LoteriaSpectatorPanel } from '@/components/live/overlays/LoteriaSpectatorPanel';
import { BingoSpectatorPanel } from '@/components/live/overlays/BingoSpectatorPanel';
import { BingoFullStage } from '@/components/live/overlays/BingoFullStage';
import { LoteriaFullStage } from '@/components/live/overlays/LoteriaFullStage';
import { BoardVideoLayout } from '@/components/live/overlays/BoardVideoLayout';
import {
    RifaSorteoFullStage,
    type RifaSorteoOverlay,
    type RifaSorteoTicket,
    type RifaSorteoWinRule,
} from '@/components/live/overlays/RifaSorteoFullStage';
import { cartonBoardKeyFromSeed, pickUniqueCartonSeed, simpleHash, isLoteriaPlayerFinished } from '@/components/live/overlays/loteriaBoardSeed';
import { bingoBoardKeyFromSeed, pickUniqueBingoSeed, isBingoPlayerFinished, buildBingoRankedRows } from '@/components/live/overlays/bingoBoardSeed';
import { formatMoney } from '@/lib/utils/format';
import { redirectToLivePreviewAfterEnd } from '@/lib/live/postEndRedirect';
import { resolveHlsPlaybackUrl } from '@/lib/hls/resolveHlsPlaybackUrl';
import { moderateLiveChatMessage } from '@/lib/live/liveChatMessageModerate';
import { liveChatAvatarSrc, liveChatDisplayName } from '@/lib/live/liveChatProfileDisplay';
import { resolveGiftMediaUrl } from '@/lib/gifts/resolveGiftMediaUrl';
import { GOCOINS_GIFT_MAX } from '@/lib/gocoins/packages';
import { extractProfileUserIdFromLiveKitIdentity, liveKitHostIdentityForRoom } from '@/lib/live/livekitIdentity';
import ServicioLiveRoom from './ServicioLiveRoom';
import BlackjackLiveRoom from './BlackjackLiveRoom';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { ProfileSwitcher } from '@/components/business/ProfileSwitcher';

// HLS Player para streams vía OBS (cargado dinámicamente para evitar SSR issues)
const HLSPlayer = dynamic(() => import('@/components/HLSPlayer'), { ssr: false });

/** Sonidos sintéticos para la ruleta de rifa (Web Audio API, sin archivos). */
let rifaRouletteAudioCtx: AudioContext | null = null;
function getRifaRouletteAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        if (!rifaRouletteAudioCtx || rifaRouletteAudioCtx.state === 'closed') {
            rifaRouletteAudioCtx = new AC();
        }
        return rifaRouletteAudioCtx;
    } catch {
        return null;
    }
}
function playRifaRouletteTick(elapsedRatio: number) {
    const ctx = getRifaRouletteAudioContext();
    if (!ctx) return;
    void ctx.resume().catch(() => {});
    const t0 = ctx.currentTime;
    const pitch = 480 + (1 - Math.min(1, elapsedRatio)) * 420;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, t0);
    const vol = 0.055 + (1 - Math.min(1, elapsedRatio)) * 0.05;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g.gain.linearRampToValueAtTime(0.0001, t0 + 0.042);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.05);
}
function playRifaRouletteWin() {
    const ctx = getRifaRouletteAudioContext();
    if (!ctx) return;
    void ctx.resume().catch(() => {});
    const t0 = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((freq, i) => {
        const startAt = t0 + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startAt);
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.linearRampToValueAtTime(0.1, startAt + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.32);
    });
}

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface ChatMessage {
    id: string; message: string; created_at: string; user_id?: string; business_profile_id?: string;
    is_hidden?: boolean;
    deleted_at?: string | null;
    profiles: { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null; store_logo_url?: string | null; store_name?: string | null; is_business?: boolean } | null;
}
interface LiveSession {
    id: string; title: string; status: string; viewer_count: number;
    product_ids: string[]; host_id: string; started_at?: string;
    broadcast_mode?: 'browser' | 'obs' | 'browser-hls' | null;
    egress_hls_url?: string | null;
    is_free_session?: boolean;
    profiles: { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null; store_logo_url?: string | null; store_name?: string | null } | null;
    event_type?: string; 
    egress_id?: string | null;
    active_skin_id?: string | null;
    price?: number;
    access_type?: string;
    /** Sala por código: valor generado al crear / actualizar sesión */
    access_code?: string | null;
    user_name?: string;
    event_config?: any;
    /** Beneficencia: texto de la causa y meta en MXN (sync por realtime) */
    beneficencia_cause_text?: string | null;
    beneficencia_goal_mxn?: number | string | null;
    /** Barra de meta en overlay de video (host la controla) */
    beneficencia_show_goal_bar?: boolean | null;
    /** Estudio podcast/beneficencia: logo visible para espectadores (persistido + realtime) */
    studio_logo_url?: string | null;
}
interface Product { id: string; title: string; price: number; images: string[] }
interface FloatEmoji { id: number; emoji: string; x: number }

/** Normaliza event_type desde API/DB (ej. venta-live → venta_live, mayúsculas → minúsculas). */
function normalizeLiveEventType(t: string | null | undefined): string {
    if (t == null || typeof t !== 'string') return '';
    return t.trim().toLowerCase().replace(/-/g, '_');
}

const FILTERS = [
    { id: 'none', label: 'Normal', css: 'none' },
    { id: 'beauty', label: '✨ Belleza', css: 'url(#soft-skin) brightness(1.08) contrast(0.92) saturate(1.1)' },
    { id: 'vivid', label: '🎨 Vívido', css: 'saturate(1.7) brightness(1.06) contrast(1.06)' },
    { id: 'cold', label: '❄️ Frío', css: 'hue-rotate(10deg) saturate(1.2) brightness(1.05)' },
    { id: 'warm', label: '☀️ Cálido', css: 'sepia(0.25) saturate(1.3) brightness(1.06)' },
    { id: 'bw', label: '⬛ B&N', css: 'grayscale(1) contrast(1.2)' },
];

// ── Flash Coupon Banner (polls every 10s for active coupons) ─────────────────
function FlashCouponBanner({ sessionId }: { sessionId: string }) {
    const [coupon, setCoupon] = useState<{ code: string; discount_type: string; discount_value: number; expires_at: string } | null>(null);
    const [secs, setSecs] = useState(0);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let gone = false;
        const poll = async () => {
            try {
                const r = await fetch(`/api/live/coupons?session_id=${sessionId}`);
                const d = await r.json();
                const active = (d.coupons || []).find((c: any) => new Date(c.expires_at).getTime() > Date.now());
                if (!gone) setCoupon(active || null);
            } catch { }
        };
        poll();
        const i = setInterval(poll, 10000);
        return () => { gone = true; clearInterval(i); };
    }, [sessionId]);

    useEffect(() => {
        if (!coupon) return;
        const tick = () => setSecs(Math.max(0, Math.floor((new Date(coupon.expires_at).getTime() - Date.now()) / 1000)));
        tick();
        const i = setInterval(tick, 1000);
        return () => clearInterval(i);
    }, [coupon?.expires_at]);

    if (!coupon || secs <= 0) return null;

    const m = Math.floor(secs / 60), s = secs % 60;
    const label = coupon.discount_type === 'percent' ? `${coupon.discount_value}% OFF` : `-$${coupon.discount_value}`;

    return (
        <div className="flex-shrink-0 mx-3 mt-1">
            <div className="flex items-center gap-2.5 bg-gradient-to-r from-red-600/20 to-orange-600/20 border border-red-500/25 rounded-xl px-3 py-2">
                <Ticket className="w-4 h-4 text-red-400 shrink-0" />
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="text-white text-xs font-black">{label}</span>
                        <span className="font-mono text-[11px] font-bold bg-white/10 text-white px-2 py-0.5 rounded">{coupon.code}</span>
                    </div>
                    <p className="text-[10px] text-red-300 mt-0.5">
                        Expira en {String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
                    </p>
                </div>
                <button
                    onClick={() => { navigator.clipboard.writeText(coupon.code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                    className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition-all ${copied ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                    {copied ? <><Check className="w-3 h-3" /> Copiado</> : <><Copy className="w-3 h-3" /> Copiar</>}
                </button>
            </div>
        </div>
    );
}

// ── Featured Product Banner (subscribes to featured_product_id changes) ──────
function FeaturedProductBanner({ sessionId, products }: { sessionId: string; products: { id: string; title: string; price: number; images: string[] }[] }) {
    const [featuredId, setFeaturedId] = useState<string | null>(null);

    useEffect(() => {
        // Initial load
        supabaseLive.from('live_sessions').select('featured_product_id').eq('id', sessionId).single()
            .then(({ data }) => { if (data?.featured_product_id) setFeaturedId(data.featured_product_id); });

        // Subscribe to changes
        const ch = supabaseLive.channel(`featured:${sessionId}`)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (p: any) => { if ('featured_product_id' in p.new) setFeaturedId(p.new.featured_product_id || null); })
            .subscribe();
        return () => { supabaseLive.removeChannel(ch); };
    }, [sessionId]);

    const product = featuredId ? products.find(p => p.id === featuredId) : null;
    if (!product) return null;

    return (
        <div className="flex-shrink-0 mx-3 mt-1 animate-in fade-in duration-300">
            <Link href={`/listings/${product.id}`} target="_blank"
                className="flex items-center gap-3 bg-gradient-to-r from-red-600/15 to-orange-600/10 border border-red-500/20 rounded-xl px-3 py-2.5 hover:border-red-500/40 transition-all group">
                <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-800 flex-shrink-0">
                    {product.images?.[0] ? (
                        <img src={product.images[0]} alt="" className="w-full h-full object-cover" />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center"><ShoppingBag className="w-5 h-5 text-gray-600" /></div>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[9px] font-black text-red-400 uppercase tracking-wider">★ Destacado</span>
                    </div>
                    <p className="text-white text-xs font-semibold truncate">{product.title}</p>
                    <p className="text-red-400 text-xs font-black">${product.price?.toLocaleString('es-MX')}</p>
                </div>
                <div className="shrink-0 bg-red-600 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg group-hover:bg-red-500 transition-colors">
                    Comprar →
                </div>
            </Link>
        </div>
    );
}

function getViewerId(sid: string): string {
    const key = `live_viewer_id_${sid}`;
    const createUuid = () => {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            const bytes = crypto.getRandomValues(new Uint8Array(16));
            bytes[6] = (bytes[6] & 0x0f) | 0x40;
            bytes[8] = (bytes[8] & 0x3f) | 0x80;
            const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
            return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
        }
        return `00000000-0000-4000-8000-${Date.now().toString(16).slice(-12).padStart(12, '0')}`;
    };
    let id = sessionStorage.getItem(key);
    if (!id) { id = createUuid(); sessionStorage.setItem(key, id); }
    return id;
}

const QUICK_EMOJIS = [
    '😊', '😂', '🤣', '❤️', '😍', '🥰', '😘', '😁', '🎉', '🔥',
    '👏', '💯', '🙌', '✅', '💪', '🙏', '😎', '👍', '💰', '🛍️',
    '😮', '🤩', '😱', '💃', '🎁', '✨', '⭐', '💫', '🏆', '📦',
    '🤔', '👀', '💬', '🎶', '💜', '💕', '💖', '😢', '😅', '🤑',
];

// Reacciones TikTok — al presionar el botón sale un emoji aleatorio de esta lista
const TIKTOK_EMOJIS = ['❤️', '🔥', '😍', '👏', '💯', '😂', '🎉', '💕', '✨', '🙌'];

// ─── Emoji Picker ─────────────────────────────────────────────────────────────
function EmojiPicker({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) {
    return (
        <div className="absolute bottom-full mb-2 left-0 z-50 bg-gray-800 rounded-2xl shadow-2xl ring-1 ring-white/10 p-3 w-64">
            <div className="flex items-center justify-between mb-2">
                <span className="text-gray-400 text-xs font-semibold">Emojis</span>
                <button onClick={onClose}><X className="w-4 h-4 text-gray-500" /></button>
            </div>
            <div className="grid grid-cols-8 gap-1">
                {QUICK_EMOJIS.map(e => (
                    <button key={e} onClick={() => { onPick(e); }}
                        className="text-xl p-1 rounded-lg hover:bg-gray-700 active:scale-110 transition-transform touch-manipulation">{e}</button>
                ))}
            </div>
        </div>
    );
}

// ─── Botón de desbloqueo de audio (política autoplay del navegador) ───────────
/** Solo montar dentro de LiveKitReadyGate (evita #310 y “No room provided”). */
function AudioUnlockOverlay() {
    const room = useMaybeRoomContext();
    const [needsUnlock, setNeedsUnlock] = useState(false);

    useLayoutEffect(() => {
        if (!room) {
            setNeedsUnlock(false);
            return;
        }
        setNeedsUnlock(!room.canPlaybackAudio);
        const onStatus = () => setNeedsUnlock(!room.canPlaybackAudio);
        room.on(RoomEvent.AudioPlaybackStatusChanged, onStatus);
        return () => { room.off(RoomEvent.AudioPlaybackStatusChanged, onStatus); };
    }, [room]);

    if (!room) return null;

    if (!needsUnlock) return null;

    const handleUnlock = async () => {
        try {
            // LiveKit's own audio unlock
            await room!.startAudio();

            // Additional iOS Safari unlock: resume AudioContext + play silent audio
            try {
                const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
                if (ctx.state === 'suspended') await ctx.resume();
            } catch {}

            // Resume all paused audio/video elements
            document.querySelectorAll('audio, video').forEach((el: any) => {
                try { if (el.paused) el.play(); } catch {}
            });
        } catch (e) {
            console.error('[AudioUnlock] Error:', e);
        }
    };

    return (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[10001]">
            <button
                onClick={handleUnlock}
                className="flex flex-col items-center gap-3 bg-black/70 backdrop-blur-md text-white px-8 py-6 rounded-3xl shadow-2xl border border-white/10 hover:bg-black/80 active:scale-95 transition-all group"
            >
                <div className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center shadow-lg shadow-red-600/40 animate-pulse group-hover:scale-110 transition-transform">
                    <Volume2 className="w-8 h-8 text-white" />
                </div>
                <div className="flex flex-col items-center">
                    <span className="text-sm font-black uppercase tracking-widest">Activar Audio</span>
                    <span className="text-[10px] text-white/60 font-medium">Toca para escuchar la sesión</span>
                </div>
            </button>
        </div>
    );
}

// ─── Audio that follows the active camera ─────────────────────────────────────
function ActiveCameraAudio({ activeCamIdentity }: { activeCamIdentity: string | null }) {
    const room = useMaybeRoomContext();
    const tracks = useTracks([Track.Source.Microphone], { onlySubscribed: false, room }) as any[];
    const remoteAudio = tracks.filter(t => !t.participant.isLocal && t.publication?.kind === Track.Kind.Audio);
    const audioRef = useRef<HTMLAudioElement>(null);

    // Pick audio from the active camera's participant, fallback to first
    const activeAudio = activeCamIdentity
        ? (remoteAudio.find(t => t.participant.identity === activeCamIdentity) || remoteAudio[0] || null)
        : (remoteAudio[0] || null);

    useEffect(() => {
        if (!activeAudio?.publication?.track || !audioRef.current) return;
        const mediaTrack = activeAudio.publication.track.mediaStreamTrack;
        if (!mediaTrack) return;
        const stream = new MediaStream([mediaTrack]);
        audioRef.current.srcObject = stream;
        audioRef.current.play().catch(() => { });
    }, [activeAudio]);

    return <audio ref={audioRef} autoPlay playsInline />;
}

// Modo de visualización de cámara extra: celular (frame completo) o pantalla (llenar)
export type CameraDisplayMode = 'phone' | 'screen';

/** Video principal: sin bandas en escritorio salvo modo «Celular» (contain). */
function liveMainVideoObjectFit(
    mode: CameraDisplayMode | null | undefined,
    isMobile: boolean | null | undefined,
): 'contain' | 'cover' {
    if (mode === 'phone') return 'contain';
    if (mode === 'screen') return 'cover';
    if (isMobile === true) return 'contain';
    return 'cover';
}

/**
 * Elige la cámara a mostrar: identidad exacta, luego mismo user_id de perfil que la identidad elegida,
 * y en espectadores sin elección explícita prioriza la cámara del host (no cam2-) sobre otras remotas.
 */
function pickDisplayedCameraTrack(args: {
    allCameraTracks: any[];
    remoteCameraTracks: any[];
    effectiveCamId: string | null;
    hostProfileUserId: string | null | undefined;
    isOwnStream: boolean;
}): any | null {
    const { allCameraTracks, remoteCameraTracks, effectiveCamId, hostProfileUserId, isOwnStream } = args;
    const preferNonCam2 = !effectiveCamId || !String(effectiveCamId).startsWith('cam2-');

    const tryList = (list: any[]): any | null => {
        if (!list.length) return null;
        if (effectiveCamId) {
            const exact = list.find((t: any) => t.participant?.identity === effectiveCamId);
            if (exact) return exact;
            const anchor = extractProfileUserIdFromLiveKitIdentity(effectiveCamId);
            if (anchor) {
                const same = list.filter(
                    (t: any) => extractProfileUserIdFromLiveKitIdentity(t.participant?.identity) === anchor,
                );
                if (same.length === 1) return same[0];
                if (same.length > 1) {
                    if (preferNonCam2) {
                        const main = same.find((t: any) => !String(t.participant?.identity || '').startsWith('cam2-'));
                        if (main) return main;
                    }
                    return same[0];
                }
            }
            return null;
        }
        if (!isOwnStream && hostProfileUserId) {
            const hostCams = list.filter(
                (t: any) => extractProfileUserIdFromLiveKitIdentity(t.participant?.identity) === hostProfileUserId,
            );
            if (hostCams.length === 1) return hostCams[0];
            if (hostCams.length > 1) {
                const main = hostCams.find((t: any) => !String(t.participant?.identity || '').startsWith('cam2-'));
                if (main) return main;
                return hostCams[0];
            }
        }
        return null;
    };

    const fromAll = tryList(allCameraTracks);
    if (fromAll) return fromAll;
    const fromRemote = tryList(remoteCameraTracks);
    if (fromRemote) return fromRemote;
    // Host: nunca forzar la primera cámara remota si el id elegido aún no matchea (p. ej. iOS: publicación local tarda);
    // el fallback a cámara local en LiveVideo debe aplicar. Espectador: último recurso útil.
    if (effectiveCamId && !isOwnStream) return remoteCameraTracks[0] ?? null;
    if (!isOwnStream) return remoteCameraTracks[0] ?? null;
    return null;
}

// ─── Video LiveKit (DENTRO del único LiveKitRoom) ─────────────────────────────
function LiveVideo({
    hostAvatar, hostName, sessionTitle, isLive, className, sessionId, isConcert, isOwnStream,
    isCamOn, isMicOn, cameraOnly, broadcastMode, hlsUrl, videoFilter, wallpaperUrl,
    cameraWallpaperEnabled: cameraWallpaperEnabledProp,
    hostCameraOn: hostCameraOnProp,
    cameraDisplayMode: cameraDisplayModeProp,
    isMobile,
    activeCameraIdentity: activeCameraIdentityProp,
    hostProfileUserId,
    podcastVideoOverlays,
    onPodcastVideoOverlaysChange,
}: {
    hostAvatar?: string | null; hostName: string; sessionTitle: string;
    isLive: boolean; className?: string; sessionId: string; isConcert?: boolean;
    isOwnStream?: boolean; isCamOn?: boolean; isMicOn?: boolean;
    cameraOnly?: boolean; broadcastMode?: string | null; hlsUrl?: string | null;
    videoFilter?: string;
    wallpaperUrl?: string | null;
    /** Si es false, no se aplica imagen de fondo aunque haya URL. */
    cameraWallpaperEnabled?: boolean;
    /** Cámara del anfitrión encendida: si true, se oculta el fondo (solo aplica con URL y fondo activado). */
    hostCameraOn?: boolean;
    /** Host override: cómo mostrar la cámara (celular = frame completo, pantalla = llenar). Si no se pasa, se usa metadata del participante. */
    cameraDisplayMode?: CameraDisplayMode | null;
    /** Si estamos en dispositivo móvil — para portal de cámara QR sobre header */
    isMobile?: boolean;
    /** Cámara que se emite al aire (host: estado local; espectador: HostState / hg:state). Fuente inmediata sin depender solo de Supabase realtime. */
    activeCameraIdentity?: string | null;
    /** Perfil del host (live_sessions.host_id): alinea identidad LiveKit `uuid-sala` con selección/DB en UUID plano. */
    hostProfileUserId?: string | null;
    /** Podcast/beneficencia: PNG encima del video (posición %). */
    podcastVideoOverlays?: VideoOverlayItem[] | null;
    onPodcastVideoOverlaysChange?: (items: VideoOverlayItem[]) => void;
}) {
    // Siempre el mismo número de hooks (#310): nunca try/catch alrededor de hooks de LiveKit.
    const room = useMaybeRoomContext();
    const tracks = useTracks(
        [Track.Source.Camera, Track.Source.ScreenShare, Track.Source.Unknown],
        { onlySubscribed: false, room }
    ) as any[];
    const { localParticipant } = useLocalParticipant({ room });
    const connectionState = useConnectionState(room);
    const qrOverlaySlotEl = useQROverlaySlot();

    // Filter video tracks. If host, we include local tracks so they can see themselves.
    const videoTracks = tracks.filter((t: any) => t.publication?.kind === Track.Kind.Video);
    // When cameraOnly is true (PiP mode), exclude screen share tracks
    const filteredVideoTracks = cameraOnly
        ? videoTracks.filter(t => t.source !== Track.Source.ScreenShare)
        : videoTracks;
    const remoteTracks = filteredVideoTracks.filter(t => !t.participant.isLocal);
    
    // In OBS mode, prioritize the remote track even for the host
    const isOBS = broadcastMode === 'obs';

    const [activeCamIdentity, setActiveCamIdentity] = useState<string | null>(null);
    const [overrideCamIdentity, setOverrideCamIdentity] = useState<string | null>(null);
    const [activeFilterId, setActiveFilterId] = useState(videoFilter || 'none');
    /** Posiciones de cámaras QR flotantes (arrastrables): identity -> { x, y } en px relativos al contenedor */
    const [qrCamPositions, setQrCamPositions] = useState<Record<string, { x: number; y: number }>>({});
    const qrCamContainerRef = useRef<HTMLDivElement>(null);
    /** Host: un solo republish si la cámara no llega a publicarse (iOS / pizarra). */
    const hostCamStuckRecoveryRef = useRef(false);
    const [secs, setSecs] = useState(0);
    const [buffering, setBuffering] = useState(false);

    // Sync activeFilterId from videoFilter prop (viewers receive it via HostStateReceiver)
    useEffect(() => {
        if (videoFilter && videoFilter !== activeFilterId) {
            setActiveFilterId(videoFilter);
        }
    }, [videoFilter]);

    useEffect(() => {
        if (!room) return;
        
        // Force subscription to all remote video tracks (Critical for platform parity)
        const forceSubscribe = () => {
            tracks.forEach((track: any) => {
                if (!track?.publication) return;
                const isLocal = !!track.participant?.isLocal;
                const shouldSubscribe = isOwnStream ? true : !isLocal;
                if (track.publication && !track.publication.isSubscribed && shouldSubscribe) {
                    console.log(`[LiveVideo] Force subscribing to ${track.source}...`, { isLocal, shouldSubscribe });
                    (track.publication as any).setSubscribed?.(true);
                }
            });
        };

        const onMetadataChanged = (metadata: string | undefined, participant: any) => {
            // Apply filter if it's the host or if we don't know the host but they are remote
            if (!participant.isLocal) {
                try {
                    const data = JSON.parse(metadata || '{}');
                    if (data.filterId) setActiveFilterId(data.filterId);
                } catch { }
            }
        };

        room.on(RoomEvent.TrackPublished, forceSubscribe);
        room.on(RoomEvent.ParticipantMetadataChanged, onMetadataChanged);
        forceSubscribe(); // Initial check

        return () => {
            room.off(RoomEvent.TrackPublished, forceSubscribe);
            room.off(RoomEvent.ParticipantMetadataChanged, onMetadataChanged);
        };
    }, [room, tracks, isOwnStream]);

    // activeFilterId ahora contiene directamente el CSS string del filtro (no un ID)
    // VideoFilters envía strings como 'grayscale(1) contrast(1.1)' o 'none'
    const activeFilterCss = activeFilterId && activeFilterId !== 'none' ? activeFilterId : 'none';

    // Cámara al aire: el padre es la fuente de verdad (host: activeCameraId; espectador: remoteHostState.activeCameraIdentity)
    useEffect(() => {
        setActiveCamIdentity(activeCameraIdentityProp ?? null);
    }, [activeCameraIdentityProp]);

    // Pick the track:
    // 1. Explicit selection (local OR remote) — includes "Mi computadora" (local track)
    // 2. First remote camera (auto, no explicit selection)
    // KEY FIX: filteredVideoTracks includes ALL tracks, so searching it finds local tracks too
    const effectiveCamId = overrideCamIdentity || activeCamIdentity;
    /** Si el host eligió «Cámara en vivo», solo esa señal (sin PiP ni cámaras QR extra). */
    const explicitLiveCamPick = Boolean(effectiveCamId);

    // Separate screen share tracks from camera tracks (remote only)
    const screenShareTracks = remoteTracks.filter(t => t.source === Track.Source.ScreenShare);
    const cameraTracks = remoteTracks.filter(t => t.source !== Track.Source.ScreenShare);
    // All camera tracks (local + remote) for explicit selection lookup
    const allCameraTracks = filteredVideoTracks.filter(
        (t: any) => t.source === Track.Source.Camera
    );

    // Pick screen share if available (highest priority for main view)
    const screenShareTrack = screenShareTracks[0] || null;

    let remoteTrack = pickDisplayedCameraTrack({
        allCameraTracks,
        remoteCameraTracks: cameraTracks,
        effectiveCamId,
        hostProfileUserId,
        isOwnStream: !!isOwnStream,
    });

    // Host: si aún no hay track mostrable, usar la cámara local (preview).
    // En móvil es frecuente que activeCameraId / DB llegue antes que la publicación LiveKit;
    // antes NO hacíamos fallback si explicitLiveCamPick → pantalla negra "Conectando al live..." sin fin.
    if (!remoteTrack && isOwnStream && !isOBS) {
        remoteTrack = filteredVideoTracks.find((t: any) => t.participant.isLocal) || null;

        if (!remoteTrack && localParticipant) {
            const pub = localParticipant.getTrackPublication(Track.Source.Camera);
            if (pub?.videoTrack) {
                remoteTrack = {
                    participant: localParticipant,
                    publication: pub,
                    source: Track.Source.Camera
                };
            }
        }
    }

    // Sincronizar mic/cámara con LiveKit: host siempre; espectadores cuando tienen permiso (Permitir hablar)
    const canPublish = !!localParticipant?.permissions?.canPublish;
    const shouldSyncMedia = isOwnStream || canPublish;

    useEffect(() => {
        if (!localParticipant || !shouldSyncMedia) return;

        if (isOwnStream) {
            // Host: filtros + activación robusta de cámara.
            // Algunos drivers/webcams fallan con 1080p60 y dejan preview en negro.
            if (activeFilterId !== videoFilter && videoFilter) {
                setActiveFilterId(videoFilter);
                try {
                    const currentMeta = JSON.parse(localParticipant.metadata || '{}');
                    localParticipant.setMetadata(JSON.stringify({ ...currentMeta, filterId: videoFilter }));
                } catch {
                    localParticipant.setMetadata(JSON.stringify({ filterId: videoFilter }));
                }
            }
            if (isCamOn) {
                const camPub = localParticipant.getTrackPublication(Track.Source.Camera) as { track?: unknown } | undefined;
                const alreadyHasVideo = !!camPub?.track;
                // Si LiveKitRoom ya publicó video, no volver a setCameraEnabled con perfil duro: en iOS/Safari
                // puede cortar el track y dejar PiP en "Conectando al live..." hasta recargar.
                if (alreadyHasVideo) {
                    // noop — solo metadata/filtro arriba
                } else {
                    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
                    const isMobileUA = /iPhone|iPad|iPod|Android/i.test(ua);
                    if (isMobileUA) {
                        localParticipant
                            .setCameraEnabled(true, { facingMode: 'user' } as any, {
                                simulcast: false,
                                videoEncoding: { maxBitrate: 2_500_000, maxFramerate: 30 },
                            })
                            .catch((e) => {
                                console.warn('[LiveVideo] Mobile camera options failed, minimal enable:', e);
                                return localParticipant.setCameraEnabled(true).catch((fallbackErr) => {
                                    console.error('[LiveVideo] mobile setCameraEnabled failed:', fallbackErr);
                                });
                            });
                    } else {
                        localParticipant
                            .setCameraEnabled(
                                true,
                                {
                                    resolution: { width: 1280, height: 720, frameRate: 30 },
                                    facingMode: 'user',
                                } as any,
                                {
                                    simulcast: false,
                                    videoEncoding: { maxBitrate: 4_000_000, maxFramerate: 30 },
                                },
                            )
                            .catch((e) => {
                                console.warn('[LiveVideo] HQ camera profile failed, falling back to default constraints:', e);
                                return localParticipant.setCameraEnabled(true).catch((fallbackErr) => {
                                    console.error('[LiveVideo] fallback setCameraEnabled failed:', fallbackErr);
                                });
                            });
                    }
                }
            } else {
                localParticipant.setCameraEnabled(false).catch((e) => console.error('[LiveVideo] setCameraEnabled(false) failed:', e));
            }
        } else {
            // Espectador con permiso: solo activar/desactivar según estado
            localParticipant.setCameraEnabled(!!isCamOn).catch(e => console.error('[LiveVideo] setCameraEnabled failed:', e));
        }

        if (typeof isMicOn === 'boolean' && localParticipant.isMicrophoneEnabled !== isMicOn) {
            localParticipant.setMicrophoneEnabled(isMicOn).catch(e => console.error('[LiveVideo] setMicrophoneEnabled failed:', e));
        }
    }, [isOwnStream, localParticipant, shouldSyncMedia, isCamOn, isMicOn, videoFilter, activeFilterId]);

    useEffect(() => {
        if (remoteTrack) hostCamStuckRecoveryRef.current = false;
    }, [remoteTrack]);

    useEffect(() => {
        if (!isCamOn) hostCamStuckRecoveryRef.current = false;
    }, [isCamOn]);

    useEffect(() => {
        if (!isOwnStream || !isCamOn || isOBS || !localParticipant || !room) return;
        if (remoteTrack) return;
        if (connectionState !== ConnectionState.Connected) return;
        if (hostCamStuckRecoveryRef.current) return;
        const tid = window.setTimeout(() => {
            if (hostCamStuckRecoveryRef.current) return;
            const pub = localParticipant.getTrackPublication(Track.Source.Camera);
            if (pub?.track) return;
            hostCamStuckRecoveryRef.current = true;
            console.warn('[LiveVideo] Host camera publish recovery (no track after wait)');
            void localParticipant
                .setCameraEnabled(false)
                .then(() => localParticipant.setCameraEnabled(true).catch(() => {}))
                .catch(() => {});
        }, 6000);
        return () => window.clearTimeout(tid);
    }, [isOwnStream, isCamOn, isOBS, localParticipant, room, connectionState, remoteTrack]);

    // Force-subscribe to the active track (iOS Safari fix)
    useEffect(() => {
        if (remoteTrack?.publication && !remoteTrack.publication.isSubscribed) {
            (remoteTrack.publication as any).setSubscribed?.(true);
        }
    }, [remoteTrack]);

    useEffect(() => {
        if (!room) return;
        const applyBuffer = () => {
            try {
                const pc = (room as any).engine?.pcManager?.subscriber?.pc as RTCPeerConnection | undefined;
                if (!pc) return;
                pc.getReceivers().forEach(r => {
                    if ('jitterBufferTarget' in r) {
                        const target = r.track?.kind === 'video' ? 2000 : 1200; // 2s video, 1.2s audio — evita cortes
                        if ((r as any).jitterBufferTarget !== target) {
                            (r as any).jitterBufferTarget = target;
                        }
                    }
                });
            } catch { }
        };
        applyBuffer();
        const i = setInterval(applyBuffer, 10000); // Poll every 10s is enough
        return () => clearInterval(i);
    }, [room, remoteTrack]);

    useEffect(() => {
        if (connectionState === ConnectionState.Reconnecting) {
            setBuffering(true);
            return;
        }
        if (!remoteTrack) { setBuffering(false); return; }

        const pub = remoteTrack.publication;
        const checkMuted = () => {
            // Solo buferizar si el video está explícitamente sin suscripción o la conexión está fatal.
            // No buferizar si solo el audio está muteado (común en podcasts).
            if (pub?.isSubscribed === false) {
                setBuffering(true);
            } else {
                setBuffering(false);
            }
        };
        checkMuted();
        const i = setInterval(checkMuted, 2000);
        return () => clearInterval(i);
    }, [remoteTrack, connectionState]);

    useEffect(() => {
        if (remoteTrack) {
            setSecs(0);
            return;
        }
        if (
            connectionState === ConnectionState.Connecting ||
            connectionState === ConnectionState.Reconnecting
        ) {
            setSecs(0);
            return;
        }
        const t = setInterval(() => setSecs((s) => s + 1), 1000);
        return () => clearInterval(t);
    }, [!!remoteTrack, connectionState]);

    // Cámaras QR (cam2-*) solo en modo «sin elección explícita»; si ya hay activeCameraIdentity, una sola fuente al aire
    const qrCamTracks = explicitLiveCamPick
        ? []
        : cameraTracks
              .filter(
                  (t: any) =>
                      t.participant.identity.startsWith('cam2-') &&
                      t.participant.identity !== (remoteTrack?.participant?.identity || '') &&
                      t.source === Track.Source.Camera
              )
              .sort((a: any, b: any) => a.participant.identity.localeCompare(b.participant.identity))
              .slice(0, 2);

    // Posiciones por defecto para cámaras QR flotantes. En móvil: abajo para no tapar Compartir/Seguir
    useLayoutEffect(() => {
        const container = qrCamContainerRef.current;
        if (!container || qrCamTracks.length === 0) return;
        const rect = container.getBoundingClientRect();
        const camWidth = 240;
        const camHeight = 135;
        const gap = 16;
        const pad = 16;
        setQrCamPositions(prev => {
            let changed = false;
            const next = { ...prev };
            qrCamTracks.forEach((t: any, i: number) => {
                const id = t.participant.identity;
                if (next[id]) return;
                const x = Math.max(0, rect.width - camWidth - pad);
                const y = isMobile
                    ? Math.max(0, rect.height - pad - (i + 1) * (camHeight + gap))
                    : pad + i * (camHeight + gap);
                next[id] = { x, y };
                changed = true;
            });
            return changed ? next : prev;
        });
    }, [isMobile, qrCamTracks.length, qrCamTracks.map((t: any) => t.participant.identity).join(',')]);

    // Encuadre: «Celular» = frame completo (contain); «Pantalla» / auto en escritorio = llenar (cover, sin bandas laterales).
    const mainVideoObjectFit = liveMainVideoObjectFit(cameraDisplayModeProp, isMobile);
    const videoFitClass = mainVideoObjectFit === 'cover' ? 'object-cover' : 'object-contain';
    const cameraStyle = { objectFit: mainVideoObjectFit, backgroundColor: 'transparent' as const };

    const cameraWallpaperOn = cameraWallpaperEnabledProp !== false;
    const hostCamOn = hostCameraOnProp !== false;
    // Host: siempre ve el fondo detrás del video (contain / preview). Espectadores: solo con cámara del host apagada.
    const effectiveWallpaperUrl =
        cameraWallpaperOn && wallpaperUrl
            ? (isOwnStream || !hostCamOn ? wallpaperUrl : null)
            : null;

    return (
        <div
            className={`w-full h-full min-h-0 min-w-0 overflow-hidden relative bg-black ${className ?? ''}`}
            style={
                effectiveWallpaperUrl
                    ? {
                        backgroundImage: `url(${effectiveWallpaperUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat',
                    }
                    : undefined
            }
        >
            {/* En modo OBS: el gameplay (HLS) siempre es la capa base.
                Las cámaras QR/LiveKit se muestran como overlay para no "pausar" OBS al conectarlas. */}
            {isOBS && hlsUrl ? (
                <>
                    <div className="absolute inset-0 min-h-0 min-w-0">
                        <HLSPlayer
                            src={hlsUrl}
                            className="w-full h-full"
                            autoPlay={true}
                            muted={isOwnStream} // host: evitar eco
                        />
                    </div>

                    {/* Overlay: cámara LiveKit (si existe) */}
                    {remoteTrack && (
                        <div className="absolute bottom-4 right-4 w-[260px] h-[180px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl z-40 bg-black/40 backdrop-blur-sm">
                            <VideoTrack
                                trackRef={remoteTrack}
                                className="w-full h-full object-contain bg-transparent"
                                style={{ ...cameraStyle, filter: activeFilterCss !== 'none' ? activeFilterCss : undefined }}
                                {...{ playsInline: true } as any}
                            />
                            <div className="absolute bottom-2 left-2 z-50 flex items-center gap-1.5 bg-black/70 backdrop-blur-sm rounded-full px-2.5 py-1">
                                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                                <span className="text-white text-[10px] font-bold">📱 Cámara</span>
                            </div>
                        </div>
                    )}
                </>
            ) : remoteTrack || screenShareTrack ? (
                <>
                    {/* Main view: Screen share if available, otherwise camera */}
                    {screenShareTrack ? (
                        <>
                            <VideoTrack
                                trackRef={screenShareTrack}
                                className="w-full h-full object-contain bg-transparent"
                                style={cameraStyle}
                            />
                            {/* Camera as PiP overlay */}
                            {remoteTrack && (
                                <div className="absolute bottom-4 right-4 w-[160px] h-[120px] rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl z-30 bg-black">
                                    <VideoTrack
                                        trackRef={remoteTrack}
                                        className="w-full h-full object-contain bg-transparent"
                                        style={{ objectFit: 'contain', backgroundColor: 'transparent', filter: activeFilterCss !== 'none' ? activeFilterCss : undefined }}
                                    />
                                </div>
                            )}
                        </>
                    ) : (
                        <div className={`w-full h-full flex items-center justify-center ${effectiveWallpaperUrl ? '' : 'bg-black'}`}>
                            {(() => {
                                const totalCams = 1 + qrCamTracks.length;

                                // Si no hay cámaras QR, renderizar fullscreen normal
                                if (totalCams === 1) {
                                    const letterboxHostWallpaper =
                                        !!isOwnStream &&
                                        !!effectiveWallpaperUrl &&
                                        mainVideoObjectFit === 'contain';
                                    const letterboxAspect =
                                        cameraDisplayModeProp === 'phone' || isMobile === true ? '9/16' : '16/9';
                                    if (letterboxHostWallpaper) {
                                        return (
                                            <div className="flex h-full w-full items-center justify-center overflow-hidden bg-transparent">
                                                <div
                                                    className="max-h-full max-w-full overflow-hidden bg-transparent"
                                                    style={{ aspectRatio: letterboxAspect }}
                                                >
                                                    <VideoTrack
                                                        trackRef={remoteTrack!}
                                                        className="h-full w-full max-h-full max-w-full bg-transparent object-contain"
                                                        style={{
                                                            ...cameraStyle,
                                                            objectFit: 'contain',
                                                            filter: activeFilterCss !== 'none' ? activeFilterCss : undefined,
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    }
                                    return (
                                        <VideoTrack
                                            trackRef={remoteTrack!}
                                            className={`w-full h-full max-w-full max-h-full bg-transparent ${videoFitClass}`}
                                            style={{ ...cameraStyle, filter: activeFilterCss !== 'none' ? activeFilterCss : undefined }}
                                        />
                                    );
                                }

                                // Multi-camera Floating: Principal full-screen + QR cámaras como overlays flotantes y arrastrables
                                // Si hay slot (podcast), portal para que quede encima del panel; si no, inline
                                const qrOverlayContent = (
                                    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 180 }}>
                                        <AnimatePresence>
                                            {qrCamTracks.map((qrTrack, i) => {
                                                const id = qrTrack.participant.identity;
                                                const pos = qrCamPositions[id];
                                                return (
                                                    <motion.div
                                                        key={id}
                                                        initial={{ opacity: 0, x: 50, scale: 0.8 }}
                                                        animate={{ opacity: 1, x: 0, scale: 1 }}
                                                        exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
                                                        drag
                                                        dragMomentum={false}
                                                        dragElastic={0}
                                                        dragConstraints={qrCamContainerRef}
                                                        onDragEnd={(e) => {
                                                            const container = qrCamContainerRef.current;
                                                            const el = (e.target as HTMLElement)?.closest?.('[data-qr-cam]');
                                                            if (!container || !el) return;
                                                            const cRect = container.getBoundingClientRect();
                                                            const eRect = el.getBoundingClientRect();
                                                            setQrCamPositions(prev => ({
                                                                ...prev,
                                                                [id]: {
                                                                    x: Math.max(0, Math.min(cRect.width - eRect.width, eRect.left - cRect.left)),
                                                                    y: Math.max(0, Math.min(cRect.height - eRect.height, eRect.top - cRect.top)),
                                                                },
                                                            }));
                                                        }}
                                                        data-qr-cam
                                                        className="relative w-[180px] sm:w-[240px] aspect-video rounded-2xl overflow-hidden border border-white/20 shadow-2xl group bg-black/20 backdrop-blur-sm touch-none pointer-events-auto cursor-grab active:cursor-grabbing"
                                                        style={{
                                                            position: 'absolute',
                                                            touchAction: 'none',
                                                            zIndex: 200 + i,
                                                            ...(pos
                                                                ? { left: pos.x, top: pos.y }
                                                                : isMobile
                                                                    ? { right: 16, bottom: 100 + i * (102 + 16) }
                                                                    : { right: 16, top: 16 + i * (135 + 16) }
                                                            ),
                                                        }}
                                                    >
                                                        <div className="absolute top-1.5 left-1.5 z-[60] flex items-center gap-1.5 bg-black/60 backdrop-blur-sm rounded-lg px-1.5 py-0.5 border border-white/10 cursor-grab active:cursor-grabbing">
                                                            <GripVertical className="w-3 h-3 text-white/60" />
                                                            <span className="text-white text-[9px] font-bold">CÁMARA {i + 2} · Mover</span>
                                                        </div>
                                                        <VideoTrack
                                                            trackRef={qrTrack}
                                                            className="w-full h-full object-contain bg-transparent"
                                                            style={cameraStyle}
                                                        />
                                                        <div className="absolute inset-0 border border-blue-500/20 rounded-2xl pointer-events-none group-hover:border-blue-400/40 transition-colors" />
                                                    </motion.div>
                                                );
                                            })}
                                        </AnimatePresence>
                                    </div>
                                );
                                return (
                                    <div ref={qrCamContainerRef} className="relative w-full h-full overflow-hidden transition-all duration-500">
                                        {/* Cámara Principal (Full Screen) */}
                                        <div className="absolute inset-0 z-0">
                                            <VideoTrack
                                                trackRef={remoteTrack!}
                                                className={`w-full h-full bg-transparent transition-all duration-700 ${videoFitClass}`}
                                                style={{ ...cameraStyle, filter: activeFilterCss !== 'none' ? activeFilterCss : undefined }}
                                            />
                                            <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 bg-black/40 backdrop-blur-md rounded-full px-2 py-0.5 border border-white/5">
                                                <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                                                <span className="text-white text-[9px] font-bold uppercase tracking-wider opacity-60">En vivo</span>
                                            </div>
                                        </div>
                                        {/* Overlays QR: portal encima del panel (podcast) o inline (meet/tv) */}
                                        {qrOverlaySlotEl ? createPortal(qrOverlayContent, qrOverlaySlotEl) : qrOverlayContent}
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                    {buffering && (
                        <div
                            className={`absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 transition-all ${
                                effectiveWallpaperUrl ? 'bg-black/50' : 'bg-black'
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <GoPocketLiveBrand variant="splash" />
                            </div>
                            <div className="flex items-center gap-2 text-white/75">
                                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                                <p className="text-sm font-bold">Cargando...</p>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                (
                    <div
                        className={`w-full h-full flex flex-col items-center justify-center px-4 text-center ${
                            effectiveWallpaperUrl
                                ? 'bg-black/40 backdrop-blur-sm'
                                : 'bg-gradient-to-br from-gray-800 to-gray-900'
                        }`}
                    >
                        {hostAvatar
                            ? <img src={hostAvatar} alt="" className="w-20 h-20 rounded-full ring-4 ring-red-500/40 object-cover mb-3" />
                            : <div className="w-20 h-20 rounded-full bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center text-white text-3xl font-bold ring-4 ring-red-500/40 mb-3">{hostName.charAt(0)}</div>
                        }
                        <h2 className="text-white font-bold text-base">{hostName}</h2>
                        <p className="text-gray-400 text-sm mt-1">{sessionTitle}</p>
                        {isLive && (secs < 75
                            ? <p className="text-gray-500 text-[10px] mt-3 animate-pulse">
                                {isOBS ? 'Esperando señal de OBS...' : 
                                 broadcastMode === 'browser-hls' ? '🎥 Procesando señal de cine (Alta Fidelidad)...' : 
                                 'Conectando al live...'}
                              </p>
                            : <div className="mt-3 flex flex-col items-center gap-2">
                                <p className="text-gray-500 text-[10px]">
                                    {isOBS ? 'OBS no está transmitiendo' : 
                                     broadcastMode === 'browser-hls' ? 'Optimizando video de alta resolución... ya casi listo.' : 
                                     'Sin video por el momento'}
                                </p>
                                <button onClick={() => window.location.reload()}
                                    className="flex items-center gap-1.5 bg-red-500/20 text-red-400 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-red-500/30 active:scale-95">
                                    <RefreshCw className="w-3 h-3" /> Reintentar
                                </button>
                            </div>
                        )}
                    </div>
                )
            )}
            {/* Reconnecting banner */}
            {connectionState === ConnectionState.Reconnecting && (
                <div className="absolute top-12 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 bg-black/70 backdrop-blur-sm text-white text-xs font-semibold px-4 py-2 rounded-full">
                    <WifiOff className="w-3.5 h-3.5 text-orange-400" /> Reconectando...
                </div>
            )}
            {/* Multi-Angle Switcher (Concerts only) */}
            {isLive && isConcert && remoteTracks.length > 1 && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2 z-40 flex flex-col gap-3">
                    <div className="bg-black/60 backdrop-blur-md rounded-2xl p-2 border border-white/10 flex flex-col gap-2">
                        {remoteTracks.map((t, idx) => {
                            const isSelected = (overrideCamIdentity || activeCamIdentity) === t.participant.identity || (!overrideCamIdentity && !activeCamIdentity && idx === 0);
                            return (
                                <button
                                    key={t.participant.identity}
                                    onClick={() => setOverrideCamIdentity(t.participant.identity)}
                                    className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center text-[10px] font-black transition-all ${isSelected ? 'bg-pink-500 border-pink-400 text-white scale-110 shadow-lg shadow-pink-500/30' : 'bg-black/40 border-white/10 text-white/40 hover:bg-white/10 hover:border-white/20'}`}
                                    title={t.participant.name || 'Cámara'}
                                >
                                    {idx === 0 ? 'LIVE' : `CAM${idx + 1}`}
                                </button>
                            );
                        })}
                        {overrideCamIdentity && (
                            <button
                                onClick={() => setOverrideCamIdentity(null)}
                                className="mt-2 text-[8px] text-pink-400 font-bold uppercase tracking-tighter hover:text-pink-300"
                            >
                                Sincronizar
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* PNG sobre el video (podcast / beneficencia) — host: arrastrar / redimensionar */}
            {podcastVideoOverlays != null && podcastVideoOverlays.length > 0 && (
                <VideoOverlayLayer
                    overlays={podcastVideoOverlays}
                    editable={!!isOwnStream && !!onPodcastVideoOverlaysChange}
                    onChange={onPodcastVideoOverlaysChange}
                />
            )}

            {/* Professional Quality Badge (HD+ BytePlus Style) */}
            <div className="absolute top-4 left-4 z-50 flex items-center gap-2 bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 shadow-lg">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                <span className="text-[10px] text-white font-black uppercase tracking-widest">HD+ 1080p</span>
            </div>
        </div>
    );
}

// ── PocketCash Wallet Badge ──────────────────────────────────────────────────
function PocketCashBadge() {
    const [balance, setBalance] = useState(0);
    const [show, setShow] = useState(false);

    const fetchBalance = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) {
                setShow(false);
                return;
            }
            const r = await fetch('/api/bridge/wallet/balance', {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const d = await r.json();
            if (d.ok) {
                setBalance(d.balance || 0);
                setShow(true);
            }
        } catch (e) {
            console.error('[PocketCashBadge] Balance fetch fail:', e);
        }
    }, []);

    useEffect(() => { fetchBalance(); }, [fetchBalance]);

    // Listen for wallet balance changes (after gifts/purchases)
    useEffect(() => {
        const handler = () => fetchBalance();
        window.addEventListener('wallet-balance-changed', handler);
        // Also refresh on tab focus
        const visHandler = () => { if (document.visibilityState === 'visible') fetchBalance(); };
        document.addEventListener('visibilitychange', visHandler);
        return () => {
            window.removeEventListener('wallet-balance-changed', handler);
            document.removeEventListener('visibilitychange', visHandler);
        };
    }, [fetchBalance]);

    if (!show) return null;
    return (
        <Link href="/dashboard/monedero" target="_blank" className="group flex items-center gap-1.5 bg-gradient-to-r from-emerald-600/20 to-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-2.5 py-1.5 rounded-lg backdrop-blur-sm hover:from-emerald-600/30 hover:to-emerald-500/20 hover:border-emerald-400/50 transition-all cursor-pointer">
            <Wallet className="w-3.5 h-3.5" />
            <span>{formatMoney(balance)}</span>
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black group-hover:bg-emerald-500/40 group-hover:text-white transition-all group-hover:scale-110">+</span>
        </Link>
    );
}

// ── One-Click Checkout Modal ────────────────────────────────────────────────
function OneClickCheckoutModal({ isOpen, onClose, item, sessionId, onConfirm }: {
    isOpen: boolean; onClose: () => void;
    item: { id?: string; giftId?: string; planId?: string; kind?: 'purchase' | 'gift' | 'subscription' | 'rifa'; name: string; price: number; description?: string; emoji?: string; isGift?: boolean; message?: string; totalTickets?: number; prefillTicketNumber?: number; giftQuantity?: number; giftUnitPrice?: number } | null;
    sessionId: string;
    onConfirm: () => void;
}) {
    const [processing, setProcessing] = useState(false);
    const [rifaName, setRifaName] = useState('');
    const [rifaTicket, setRifaTicket] = useState<number | ''>('');
    const [rifaAvailableTickets, setRifaAvailableTickets] = useState<number[]>([]);
    const [loadingRifaTickets, setLoadingRifaTickets] = useState(false);
    const isFreeRifa = item?.kind === 'rifa' && Number(item?.price || 0) <= 0;

    useEffect(() => {
        if (!isOpen || !item || item.kind !== 'rifa' || !sessionId) return;
        let cancelled = false;
        const loadRifaAvailability = async () => {
            setLoadingRifaTickets(true);
            try {
                let totalTickets = Number(item.totalTickets || 100);
                const cfgRes = await fetch(`/api/live/rifa-config?session_id=${encodeURIComponent(sessionId)}`);
                if (cfgRes.ok) {
                    const cfgPayload = await cfgRes.json().catch(() => ({}));
                    const cfgTotal = Number(cfgPayload?.config?.total_tickets);
                    if (Number.isFinite(cfgTotal) && cfgTotal > 0) totalTickets = cfgTotal;
                }
                const soldRes = await fetch(`/api/live/rifa-tickets?session_id=${encodeURIComponent(sessionId)}`);
                const soldPayload = await soldRes.json().catch(() => ({}));
                const sold = soldRes.ok && Array.isArray(soldPayload?.tickets) ? soldPayload.tickets : [];
                const soldSet = new Set((sold || []).map((t: any) => Number(t.ticket_number)).filter((n) => Number.isFinite(n) && n > 0));
                const available: number[] = [];
                for (let i = 1; i <= totalTickets; i += 1) {
                    if (!soldSet.has(i)) available.push(i);
                }
                if (!cancelled) {
                    setRifaAvailableTickets(available);
                    const pref = item.prefillTicketNumber;
                    if (Number.isFinite(pref) && pref! > 0 && available.includes(Number(pref))) {
                        setRifaTicket(Number(pref));
                    } else {
                        setRifaTicket(available[0] ?? '');
                    }
                }
            } catch {
                if (!cancelled) {
                    setRifaAvailableTickets([]);
                    setRifaTicket('');
                }
            } finally {
                if (!cancelled) setLoadingRifaTickets(false);
            }
        };
        void loadRifaAvailability();
        return () => { cancelled = true; };
    }, [isOpen, item, sessionId]);

    const handlePayment = async () => {
        if (!item || !sessionId) {
            console.error('[Checkout] Missing item or sessionId:', { item, sessionId });
            alert('Error: Datos de la compra incompletos');
            return;
        }
        
        console.log('[Checkout] Initiating payment for:', item.name, 'Price:', item.price);
        setProcessing(true);
        
        try {
            // Obtener el token directamente para asegurar frescura
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            
            if (!token) {
                console.error('[Checkout] No session token found');
                alert('Tu sesión ha expirado. Por favor, vuelve a iniciar sesión.');
                setProcessing(false);
                return;
            }

            const isSubscription = item.kind === 'subscription';
            const isRifa = item.kind === 'rifa';
            if (isRifa && isFreeRifa) {
                alert('La rifa gratuita se gestiona con «Pedir participar» en la boletera. El anfitrión debe aprobar tu solicitud.');
                setProcessing(false);
                return;
            }
            if (isRifa) {
                if (!rifaName.trim()) {
                    alert('Escribe tu nombre para la rifa');
                    setProcessing(false);
                    return;
                }
                if (!Number.isFinite(Number(rifaTicket)) || Number(rifaTicket) <= 0) {
                    alert('Selecciona un número de boleto disponible');
                    setProcessing(false);
                    return;
                }
            }
            const endpoint = '/api/live/purchase';
            
            console.log('[Checkout] Calling endpoint:', endpoint, isSubscription ? '(subscription)' : '');
            
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    product_id: item.id || null,
                    amount: item.price,
                    item_name: item.name,
                    description: item.description,
                    emoji: item.emoji || null,
                    is_gift: item.isGift || false,
                    gift_id: item.isGift ? (item.giftId || null) : null,
                    message: item.message || null,
                    ticket_number: isRifa ? Number(rifaTicket) : undefined,
                    buyer_name: isRifa ? rifaName.trim() : undefined,
                    kind: isRifa ? 'rifa' : (isSubscription ? 'subscription' : undefined),
                    ...(item.isGift && item.giftId
                        ? (() => {
                              const rawQ = Math.floor(Number(item.giftQuantity));
                              const q = Number.isFinite(rawQ) && rawQ > 0 ? rawQ : 1;
                              return { quantity: Math.min(999, Math.max(1, q)) };
                          })()
                        : {}),
                }),
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                console.error('[Checkout] Server responded with error:', res.status, errorData);
                throw new Error(errorData.error || `Error del servidor (${res.status})`);
            }

            const data = await res.json();
            console.log('[Checkout] Success response:', data);

            if (data.ok) {
                alert(isFreeRifa ? '¡Registro exitoso! Ya participas en la lotería.' : '¡Pago exitoso! Gracias por tu compra.');
                window.dispatchEvent(new CustomEvent('wallet-balance-changed'));
                if (item.isGift) window.dispatchEvent(new CustomEvent('gocoins-balance-changed'));
                onConfirm();
                onClose();
            } else {
                alert(`Error: ${data.error || 'No se pudo completar el pago'}`);
            }
        } catch (err: any) {
            console.error('[Checkout] Critical error:', err);
            alert(`Error procesando el pago: ${err.message || 'Verifica tu conexión'}`);
        } finally {
            setProcessing(false);
        }
    };

    if (!isOpen || !item) return null;
    return (
        <div className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div className="w-full max-w-md bg-gray-900/95 backdrop-blur-xl border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 animate-in slide-in-from-bottom duration-300 shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-white font-bold text-lg">Confirmar compra</h3>
                    <button onClick={onClose} className="p-1 hover:bg-white/10 rounded-full"><X className="w-5 h-5 text-gray-400" /></button>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 mb-4 border border-white/5">
                    <p className="text-white font-semibold">{item.name}</p>
                    {item.description && <p className="text-gray-400 text-sm mt-1">{item.description}</p>}
                    {item.isGift && item.giftQuantity && item.giftQuantity > 1 && typeof item.giftUnitPrice === 'number' ? (
                        <p className="text-gray-500 text-[11px] mt-1">
                            {item.giftQuantity}× a {item.giftUnitPrice.toLocaleString('es-MX')} GoCoins / ud.
                        </p>
                    ) : null}
                    <p className="text-emerald-400 text-2xl font-black mt-2">
                        {isFreeRifa ? (
                            'Gratis'
                        ) : item.isGift ? (
                            <>
                                {item.price.toLocaleString('es-MX')}{' '}
                                <span className="text-sm text-gray-500">GoCoins</span>
                            </>
                        ) : (
                            <>
                                ${item.price.toLocaleString('es-MX')}{' '}
                                <span className="text-sm text-gray-500">MXN</span>
                            </>
                        )}
                    </p>
                </div>
                {item.kind === 'rifa' && (
                    <div className="bg-sky-950/30 rounded-2xl p-4 mb-4 border border-sky-500/20 space-y-3">
                        <div>
                            <label className="text-[11px] font-black uppercase tracking-wider text-sky-300/90 block mb-1.5">Tu nombre</label>
                            <input
                                value={rifaName}
                                onChange={(e) => setRifaName(e.target.value)}
                                placeholder="Ej: Alejandro"
                                className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-white text-sm outline-none"
                                maxLength={80}
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-black uppercase tracking-wider text-sky-300/90 block mb-1.5">Número disponible</label>
                            {loadingRifaTickets ? (
                                <p className="text-xs text-sky-100/60">Cargando números...</p>
                            ) : rifaAvailableTickets.length === 0 ? (
                                <p className="text-xs text-rose-300">No hay boletos disponibles.</p>
                            ) : (
                                <select
                                    value={rifaTicket}
                                    onChange={(e) => setRifaTicket(Number(e.target.value))}
                                    className="w-full bg-black/30 border border-white/15 rounded-xl px-3 py-2 text-white text-sm outline-none"
                                >
                                    {rifaAvailableTickets.map((n) => (
                                        <option key={n} value={n}>Boleto #{String(n).padStart(4, '0')}</option>
                                    ))}
                                </select>
                            )}
                        </div>
                    </div>
                )}
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
                    <Shield className="w-3.5 h-3.5" />{' '}
                    {isFreeRifa
                        ? 'Registro seguro para participación gratuita'
                        : item.isGift
                          ? 'Se descontará de tu saldo GoCoins'
                          : 'Pago seguro con PocketCash / Mercado Pago'}
                </div>
                <button onClick={handlePayment}
                    disabled={processing || (item.kind === 'rifa' && (!rifaAvailableTickets.length || loadingRifaTickets))}
                    className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white rounded-2xl font-bold transition-all active:scale-95 disabled:opacity-60 shadow-lg shadow-emerald-600/20">
                    {processing ? '⏳ Procesando...' : isFreeRifa ? 'Participar gratis' : item.isGift ? `Pagar ${item.price.toLocaleString('es-MX')} GoCoins` : `Pagar $${item.price.toLocaleString('es-MX')} MXN`}
                </button>
            </div>
        </div>
    );
}

// ── Gift History Panel (Admin sidebar — REGALOS tab) ─────────────────────────
function GiftHistoryPanel({ sessionId, hideAmounts = false }: { sessionId: string; hideAmounts?: boolean }) {
    const [gifts, setGifts] = useState<any[]>([]);
    const [total, setTotal] = useState(0);

    useEffect(() => {
        if (!sessionId) return;
        const poll = async () => {
            try {
                const res = await fetch(`/api/live/gifts?session_id=${sessionId}`);
                const data = await res.json();
                if (data?.ok && Array.isArray(data.gifts)) {
                    setGifts(data.gifts);
                    setTotal(data.gifts.reduce((s: number, g: any) => s + (g.price || 0), 0));
                }
            } catch { }
        };
        poll();
        const id = setInterval(poll, 3000);
        return () => clearInterval(id);
    }, [sessionId]);

    const fmt = (iso: string) => {
        try { return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); }
        catch { return ''; }
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <h4 className="text-white text-xs font-black flex items-center gap-2">
                    🎁 HISTORIAL DE REGALOS
                </h4>
                <div className="flex items-center gap-2">
                    {hideAmounts ? (
                        <span className="text-[10px] font-black text-rose-300/90 uppercase tracking-wide">Gracias por apoyar</span>
                    ) : (
                        <DonorAmountDisplay
                            hideAmounts={false}
                            emoji="🎁"
                            amountMxn={total}
                            className="text-emerald-400 text-[11px] font-black"
                        />
                    )}
                    <span className="bg-red-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse">LIVE</span>
                </div>
            </div>
            {gifts.length === 0 ? (
                <p className="text-gray-500 text-xs text-center py-4">Aún no hay regalos</p>
            ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto live-scroll">
                    {gifts.map((g: any) => (
                        <div key={g.id} className="bg-white/5 rounded-xl p-3 border border-white/5">
                            {hideAmounts ? (
                                <div className="min-w-0 space-y-1">
                                    <p className="text-white text-[11px] font-bold leading-snug break-words">{g.user}</p>
                                    <p className="text-[9px] text-sky-200/90 leading-snug break-words">
                                        {(typeof g.userLocation === 'string' && g.userLocation.trim()) ||
                                            'Sin ubicación en perfil'}
                                    </p>
                                    {g.time && <p className="text-[9px] text-gray-600">{fmt(g.time)}</p>}
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center gap-3">
                                        <span className="text-2xl">{g.emoji || '🎁'}</span>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-white text-[11px] font-bold truncate">{g.user}</p>
                                            <p className="text-gray-500 text-[9px]">
                                                Envió un <span className="text-pink-400">{g.gift}</span>
                                                {g.time && <span className="ml-1 text-gray-600">{fmt(g.time)}</span>}
                                            </p>
                                        </div>
                                        <DonorAmountDisplay
                                            hideAmounts={false}
                                            emoji={g.emoji || '🎁'}
                                            amountMxn={Number(g.price) || 0}
                                            className="text-emerald-400 text-xs font-black shrink-0"
                                        />
                                    </div>
                                    {g.message && (
                                        <div className="mt-1.5 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-2.5 py-1.5">
                                            <p className="text-yellow-200 text-[10px] italic">💬 &quot;{g.message}&quot;</p>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/** URLs de video de regalo (overlay estilo TikTok sobre el live). */
function isGiftVideoMediaUrl(url: string): boolean {
    const path = url.split('?')[0].toLowerCase();
    return path.endsWith('.webm') || path.endsWith('.mp4') || path.endsWith('.mov') || path.endsWith('.m4v');
}

// ── Live Gift Overlay (alerts/combos) ─────────────────────────────────────────
function LiveGiftOverlay({ sessionId }: { sessionId: string }) {
    const [alerts, setAlerts] = useState<{ id: string; user: string; gift: string; emoji: string; coins: number; combo: number; ts: number; message?: string | null }[]>([]);
    const [videoQueue, setVideoQueue] = useState<{ id: string; src: string }[]>([]);
    const seenIdsRef = useRef<Set<string>>(new Set());
    const seenVideoIdsRef = useRef<Set<string>>(new Set());
    const initializedRef = useRef(false);

    const currentVideo = videoQueue[0] ?? null;

    const advanceVideoQueue = useCallback(() => {
        setVideoQueue(q => q.slice(1));
    }, []);

    const tryEnqueueGiftVideo = useCallback((eventId: string, rawSrc: string | null | undefined) => {
        const resolved =
            typeof rawSrc === 'string' && rawSrc.trim()
                ? resolveGiftMediaUrl(rawSrc.trim())
                : null;
        if (!resolved || !isGiftVideoMediaUrl(resolved)) return;
        const vid = String(eventId);
        if (seenVideoIdsRef.current.has(vid)) return;
        seenVideoIdsRef.current.add(vid);
        setVideoQueue(q => [...q, { id: vid, src: resolved }]);
    }, []);

    useEffect(() => {
        const onLiveGiftVideo = (e: Event) => {
            const d = (e as CustomEvent<{ id?: string; src?: string }>).detail;
            if (!d?.id || !d?.src) return;
            tryEnqueueGiftVideo(d.id, d.src);
        };
        window.addEventListener('live-gift-video', onLiveGiftVideo as EventListener);
        return () => window.removeEventListener('live-gift-video', onLiveGiftVideo as EventListener);
    }, [tryEnqueueGiftVideo]);

    useEffect(() => {
        if (!currentVideo) return;
        const safety = window.setTimeout(advanceVideoQueue, 45000);
        return () => window.clearTimeout(safety);
    }, [currentVideo?.id, advanceVideoQueue]);

    const showGiftAlert = useCallback((g: { id: string; user: string; gift: string; emoji: string; price: number; message?: string | null; mediaUrl?: string | null }) => {
        const gId = String(g.id);
        if (seenIdsRef.current.has(gId)) return;
        seenIdsRef.current.add(gId);

        tryEnqueueGiftVideo(gId, g.mediaUrl ?? null);

        const user = g.user || 'Un Fan';
        const gift = g.gift || 'Regalo';
        const emoji = g.emoji || '🎁';
        const coins = Number(g.price || 0);
        const ts = Date.now();

        setAlerts(prev => {
            const existingIdx = prev.findIndex(a => a.user === user && a.gift === gift);
            if (existingIdx !== -1) {
                const updated = [...prev];
                updated[existingIdx] = { ...updated[existingIdx], combo: updated[existingIdx].combo + 1, ts };
                return updated;
            }
            return [{ id: gId, user, gift, emoji, coins, combo: 1, ts, message: g.message || null }, ...prev].slice(0, 3);
        });

        // Refresh wallet badge
        window.dispatchEvent(new Event('wallet-balance-changed'));

        setTimeout(() => {
            setAlerts(prev => prev.filter(a => a.id !== gId));
        }, 10000);
    }, [tryEnqueueGiftVideo]);

    useEffect(() => {
        if (!sessionId) return;

        // ─── Polling via API route (bypasses RLS, usa admin — nombres correctos) ───
        const poll = async () => {
            try {
                const res = await fetch(`/api/live/gifts?session_id=${sessionId}`);
                const data = await res.json();
                if (!data?.ok || !Array.isArray(data.gifts)) return;

                // Al montar, ignoramos el historial existente para no spamear banners.
                if (!initializedRef.current) {
                    for (const g of data.gifts) {
                        if (g?.id) seenIdsRef.current.add(String(g.id));
                    }
                    initializedRef.current = true;
                    return;
                }

                // API returns newest first, process oldest first
                const sorted = [...data.gifts].reverse();
                for (const g of sorted) {
                    showGiftAlert(g);
                }
            } catch {
                console.error('[LiveGiftOverlay][poll] fetch failed');
            }
        };

        // Dispara inmediatamente y luego cada 1.5 segundos
        poll();
        const interval = setInterval(poll, 1500);

        return () => clearInterval(interval);
    }, [sessionId, showGiftAlert]);

    if (!alerts.length && !currentVideo) return null;

    return (
        <>
            {/* ═══ Video de regalo (alpha / WebM) — centro, estilo TikTok ═══ */}
            <AnimatePresence mode="wait">
                {currentVideo && (
                    <motion.div
                        key={currentVideo.id}
                        initial={{ opacity: 0, scale: 0.88 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ type: 'spring', damping: 22, stiffness: 280 }}
                        className="fixed inset-0 z-[99990] pointer-events-none flex items-center justify-center"
                    >
                        <video
                            src={currentVideo.src}
                            autoPlay
                            muted
                            playsInline
                            className="max-h-[90vh] w-auto max-w-[min(94vw,560px)] object-contain [mix-blend-mode:screen]"
                            style={{ filter: 'drop-shadow(0 12px 40px rgba(0,0,0,0.55))', backgroundColor: 'transparent' }}
                            onEnded={advanceVideoQueue}
                            onError={advanceVideoQueue}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ═══ ALERTA NEÓN — Sobre el video, esquina inferior izquierda ═══ */}
            <div className="fixed bottom-56 left-4 z-[100000] pointer-events-none max-w-[420px]">
                <AnimatePresence>
                    {alerts.map((a, i) => (
                        <motion.div
                            key={`neon-${a.id}-${a.combo}`}
                            initial={{ opacity: 0, x: -120, scale: 0.7 }}
                            animate={{ 
                                opacity: 1, 
                                scale: 1,
                                x: [null, 0, -5, 5, -4, 4, -2, 2, 0],
                            }}
                            exit={{ opacity: 0, x: -60, scale: 0.9 }}
                            transition={{ 
                                type: 'spring', damping: 14, stiffness: 180,
                                x: { duration: 0.9, times: [0, 0.35, 0.45, 0.55, 0.62, 0.69, 0.78, 0.88, 1] }
                            }}
                            className="mb-3"
                        >
                            <div className="relative flex items-center gap-4 rounded-full px-5 py-3 overflow-hidden backdrop-blur-2xl bg-gradient-to-r from-[#1a0b2e]/90 via-[#310a4a]/90 to-[#12082b]/90 border border-fuchsia-400/30 ring-1 ring-inset ring-purple-400/20 shadow-[0_0_40px_rgba(192,38,211,0.6)] group">
                                {/* Spotlight animado detrás */}
                                <div className="absolute top-0 left-0 w-[150%] h-[150%] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-fuchsia-500/20 via-transparent to-transparent opacity-60 animate-[spin_4s_linear_infinite] -translate-x-1/4 -translate-y-1/4" />
                                {/* Premium Shine sweep */}
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent flex" style={{ animation: 'shimmer 2s ease-in-out infinite' }} />

                                {/* Emoji Animado con aura celestial */}
                                <motion.div
                                    initial={{ scale: 0, rotate: -20 }}
                                    animate={{ scale: [0, 1.4, 1.1], rotate: [-20, 15, 0] }}
                                    transition={{ duration: 0.7, type: 'spring', bounce: 0.5 }}
                                    className="relative flex-shrink-0 z-10"
                                >
                                    <div className="absolute inset-0 bg-yellow-400/30 blur-xl rounded-full animate-pulse" />
                                    <span className="text-[44px] drop-shadow-[0_0_15px_rgba(255,215,0,0.8)] block leading-none relative z-10">{a.emoji}</span>
                                </motion.div>

                                {/* Info y Textos */}
                                <div className="relative z-10 flex-1 min-w-0 flex flex-col justify-center">
                                    <motion.h3
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className="text-[17px] font-black uppercase tracking-widest truncate leading-tight bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 text-transparent bg-clip-text"
                                        style={{ filter: 'drop-shadow(0px 2px 4px rgba(0,0,0,0.8)) drop-shadow(0px 0px 8px rgba(251,191,36,0.5))' }}
                                    >
                                        {a.user}
                                    </motion.h3>

                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ delay: 0.15 }}
                                        className="flex items-center gap-1.5 mt-0.5"
                                    >
                                        <span className="text-white/70 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.2em]">
                                            envió
                                        </span>
                                        <span className="text-cyan-300 font-black text-xs sm:text-[13px] uppercase tracking-wider drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]">
                                            {a.gift}
                                        </span>
                                    </motion.div>

                                    {/* Mensaje Premium del Super Chat */}
                                    {a.message && (
                                        <motion.p
                                            initial={{ opacity: 0, y: 5 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: 0.25 }}
                                            className="text-white/95 text-[11px] sm:text-xs font-bold italic mt-1.5 bg-black/40 px-2.5 py-1 rounded-r-xl rounded-bl-xl inline-block self-start border border-white/10 shadow-[0_4px_10px_rgba(0,0,0,0.3)] backdrop-blur-sm"
                                        >
                                            <span className="opacity-70 mr-1 text-[10px]">💬</span> &quot;{a.message}&quot;
                                        </motion.p>
                                    )}
                                </div>

                                {/* Combo neón */}
                                {a.combo > 1 && (
                                    <motion.div
                                        key={`combo-${a.combo}`}
                                        initial={{ scale: 0.3 }}
                                        animate={{ scale: [2, 1.2] }}
                                        className="absolute -top-2 -right-2 bg-gradient-to-br from-yellow-400 to-orange-500 text-black font-black text-lg rounded-full w-10 h-10 flex items-center justify-center shadow-lg border-2 border-yellow-300 z-20"
                                        style={{ boxShadow: '0 0 15px rgba(234,179,8,0.8)' }}
                                    >
                                        x{a.combo}
                                    </motion.div>
                                )}
                            </div>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>

            {/* CSS Animations for neon effects */}
            <style jsx global>{`
                @keyframes neonPulse {
                    0%, 100% { box-shadow: 0 0 15px rgba(236,72,153,0.5), 0 0 40px rgba(168,85,247,0.3), inset 0 1px 0 rgba(255,255,255,0.08); }
                    50% { box-shadow: 0 0 25px rgba(236,72,153,0.7), 0 0 60px rgba(168,85,247,0.5), 0 0 80px rgba(6,182,212,0.2), inset 0 1px 0 rgba(255,255,255,0.12); }
                }
                @keyframes neonBorderShift {
                    0% { background-position: 0% 50%; }
                    100% { background-position: 300% 50%; }
                }
            `}</style>
        </>
    );
}

// ── Donation Encouragement Overlay (flotante sobre el video, como streamer) ─────
function DonationEncouragementOverlay({ visible, hostName }: { visible: boolean; hostName?: string }) {
    if (!visible) return null;
    const handleClick = () => window.dispatchEvent(new CustomEvent('open-viewer-tools'));
    return (
        <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed bottom-24 right-4 z-[99999] pointer-events-auto flex items-center gap-2 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 border-2 border-pink-400/50 text-white text-sm font-black px-4 py-2.5 rounded-full shadow-xl shadow-pink-600/30 transition-all active:scale-95 hover:scale-105"
            onClick={handleClick}
            style={{ boxShadow: '0 0 25px rgba(236,72,153,0.5)' }}
        >
            <Gift className="w-5 h-5" />
            <span>¡Apoya{hostName ? ` a ${hostName}` : ''}! Envía un regalo 💝</span>
        </motion.button>
    );
}

const TikTokAnimations = () => (
    <style jsx global>{`
        @keyframes shimmer {
            100% { left: 200%; }
        }
    `}</style>
);

// ── Floating Emojis Canvas ──────────────────────────────────────────────────
function FloatingEmojiCanvas({ sessionId }: { sessionId: string }) {
    const [emojis, setEmojis] = useState<{ id: string; char: string; x: number; delay: number }[]>([]);

    useEffect(() => {
        if (!sessionId) return;
        const channel = supabase
            .channel(`floating-gifts-${sessionId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'live_gift_events',
                filter: `session_id=eq.${sessionId}`
            }, async (payload) => {
                const ev = payload.new as any;
                if (!ev || ev.status !== 'ok') return;

                const { data } = await supabaseLive
                    .from('gift_catalog')
                    .select('emoji, media_url')
                    .eq('id', ev.gift_id)
                    .maybeSingle();
                const char = data?.emoji || '🎁';
                const rawMedia = data?.media_url;
                const resolvedVideo =
                    typeof rawMedia === 'string' && rawMedia.trim()
                        ? resolveGiftMediaUrl(rawMedia.trim())
                        : null;
                if (resolvedVideo && isGiftVideoMediaUrl(resolvedVideo)) {
                    window.dispatchEvent(
                        new CustomEvent('live-gift-video', { detail: { id: String(ev.id), src: resolvedVideo } })
                    );
                }

                // Trigger Naruto seal animation (if fire skin active)
                window.dispatchEvent(new CustomEvent('gift-received'));
                
                // Generar ráfaga de emojis
                const burst = Array.from({ length: 15 }).map((_, i) => ({
                    id: `${ev.id}-${i}`,
                    char,
                    x: 20 + Math.random() * 60, // 20% a 80% del ancho
                    delay: Math.random() * 0.5
                }));

                setEmojis(prev => [...prev, ...burst]);
                setTimeout(() => {
                    setEmojis(prev => prev.filter(e => !burst.find(b => b.id === e.id)));
                }, 3000);
            })
            .subscribe();

        return () => { channel.unsubscribe(); };
    }, [sessionId]);

    return (
        <div className="absolute inset-0 z-[100] pointer-events-none overflow-hidden">
            <AnimatePresence>
                {emojis.map(e => (
                    <motion.span
                        key={e.id}
                        initial={{ y: '110%', x: `${e.x}%`, opacity: 0, scale: 0.5 }}
                        animate={{ 
                            y: '-20%', 
                            x: [`${e.x}%`, `${e.x + (Math.random() * 10 - 5)}%`, `${e.x}%`],
                            opacity: [0, 1, 1, 0],
                            scale: [0.5, 1.2, 1, 0.8],
                            rotate: [0, Math.random() * 360] 
                        }}
                        transition={{ duration: 2.5, delay: e.delay, ease: "easeOut" }}
                        className="absolute text-3xl drop-shadow-[0_0_10px_rgba(255,255,255,0.4)]"
                    >
                        {e.char}
                    </motion.span>
                ))}
            </AnimatePresence>
        </div>
    );
}

// ── Viewer: Masterclass / Curso Tools ────────────────────────────────────────
function ViewerMasterclassTools({ sessionId, cwData, onCheckout }: {
    sessionId: string;
    cwData: { visible: boolean; name: string; price: number; description: string; link: string };
    onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void
}) {
    const [resources] = useState([
        { name: 'Presentación completa.pdf', size: '2.4 MB' },
        { name: 'Plantilla de ejercicios.xlsx', size: '580 KB' },
        { name: 'Guía de estudio.pdf', size: '1.1 MB' },
    ]);
    const [superQ, setSuperQ] = useState('');
    const [qSent, setQSent] = useState(false);

    // Use synced data if available and visible
    const widgetName = cwData.visible && cwData.name ? cwData.name : 'Certificado Oficial';
    const widgetPrice = cwData.visible ? cwData.price : 299;
    const widgetDesc = cwData.visible && cwData.description ? cwData.description : 'Certificación al completar la clase';

    return (
        <div className="space-y-3">
            {/* Dynamic Widget/Certificate Banner */}
            <button onClick={() => onCheckout({ 
                name: widgetName, 
                price: widgetPrice, 
                description: widgetDesc,
                link: cwData.visible ? cwData.link : undefined
            })}
                className="w-full flex items-center gap-3 bg-gradient-to-r from-amber-600/20 to-yellow-600/10 border border-amber-500/30 rounded-xl px-3 py-3 hover:border-amber-400/50 transition-all group">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center"><Award className="w-5 h-5 text-amber-400" /></div>
                <div className="flex-1 text-left">
                    <p className="text-amber-300 text-xs font-bold">{widgetName}</p>
                    <p className="text-gray-400 text-[10px] truncate max-w-[150px]">{widgetDesc}</p>
                </div>
                <span className="text-amber-400 text-sm font-black">${widgetPrice}</span>
            </button>
            {/* Resources */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><Download className="w-3.5 h-3.5 text-purple-400" /> Recursos de la clase</h4>
                {resources.map((r, i) => (
                    <button key={i} className="w-full flex items-center gap-2 text-left py-1.5 hover:bg-white/5 rounded-lg px-2 transition-colors">
                        <FileText className="w-3.5 h-3.5 text-gray-500" />
                        <span className="text-white text-xs flex-1 truncate">{r.name}</span>
                        <span className="text-gray-500 text-[10px]">{r.size}</span>
                        <Download className="w-3 h-3 text-purple-400" />
                    </button>
                ))}
            </div>
            {/* Super Pregunta */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><Zap className="w-3.5 h-3.5 text-yellow-400" /> Super Pregunta <span className="text-yellow-400 text-[10px]">$20 MXN</span></h4>
                {qSent ? (
                    <div className="flex items-center gap-2 text-emerald-400 text-xs py-2"><Check className="w-4 h-4" /> El profesor está viendo tu pregunta</div>
                ) : (
                    <div className="flex gap-2">
                        <input value={superQ} onChange={e => setSuperQ(e.target.value)} placeholder="Tu pregunta prioritaria..."
                            className="flex-1 bg-gray-800 text-white text-xs rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-yellow-500" />
                        <button onClick={() => { if (superQ.trim()) { setQSent(true); onCheckout({ name: 'Super Pregunta', price: 20, description: superQ }); } }}
                            className="bg-yellow-500 text-black text-xs font-bold px-3 rounded-lg hover:bg-yellow-400"><Send className="w-3.5 h-3.5" /></button>
                    </div>
                )}
            </div>
        </div>
    );
}

// ── Viewer: Concierto Tools ──────────────────────────────────────────────────
function ViewerConciertoTools({ products, onCheckout }: { products: { id: string; title: string; price: number; images: string[] }[]; onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void }) {
    const hypeGifts = [
        { emoji: '👏', name: 'Aplausos', price: 10 },
        { emoji: '🔥', name: 'Fuego', price: 25 },
        { emoji: '🎸', name: 'Guitarra', price: 50 },
        { emoji: '💎', name: 'Diamante', price: 100 },
        { emoji: '👑', name: 'Corona', price: 250 },
        { emoji: '🏆', name: 'Trofeo', price: 500 },
    ];
    const [selectedSize, setSelectedSize] = useState<Record<string, string>>({});
    const sizes = ['XS', 'S', 'M', 'L', 'XL'];
    return (
        <div className="space-y-3">
            {/* Hype Gifts */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><Gift className="w-3.5 h-3.5 text-pink-400" /> Hype Gifts</h4>
                <div className="grid grid-cols-3 gap-1.5">
                    {hypeGifts.map(g => (
                        <button key={g.name} onClick={() => onCheckout({ name: g.name, price: g.price, description: `Gift: ${g.emoji} ${g.name}` })}
                            className="flex flex-col items-center gap-1 bg-gradient-to-b from-white/5 to-transparent border border-white/5 rounded-xl p-2 hover:border-pink-500/40 hover:from-pink-500/10 transition-all active:scale-95">
                            <span className="text-2xl">{g.emoji}</span>
                            <span className="text-[10px] text-gray-400">{g.name}</span>
                            <span className="text-pink-400 text-[10px] font-bold">${g.price}</span>
                        </button>
                    ))}
                </div>
            </div>
            {/* Merch Stand */}
            {products.length > 0 && (
                <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                    <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><ShoppingBag className="w-3.5 h-3.5 text-pink-400" /> Merch Oficial</h4>
                    <div className="space-y-2">
                        {products.slice(0, 3).map(p => (
                            <div key={p.id} className="flex gap-3 bg-white/5 rounded-xl p-2 border border-white/5">
                                <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0">
                                    {p.images?.[0] ? <img src={p.images[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-gray-800" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-white text-xs font-semibold truncate">{p.title}</p>
                                    <p className="text-pink-400 text-xs font-bold">${p.price}</p>
                                    <div className="flex gap-1 mt-1">
                                        {sizes.map(s => (
                                            <button key={s} onClick={() => setSelectedSize(prev => ({ ...prev, [p.id]: s }))}
                                                className={`text-[9px] px-1.5 py-0.5 rounded ${selectedSize[p.id] === s ? 'bg-pink-500 text-white' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>{s}</button>
                                        ))}
                                    </div>
                                </div>
                                <button onClick={() => onCheckout({ name: p.title, price: p.price, description: `Talla: ${selectedSize[p.id] || 'M'}` })}
                                    className="self-center bg-pink-600 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg hover:bg-pink-500">
                                    <ShoppingCart className="w-3 h-3" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ── Viewer: Despacho Tools ───────────────────────────────────────────────────
function ViewerDespachoTools({ sessionId, onCheckout }: { sessionId: string; onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void }) {
    const [files, setFiles] = useState<{ name: string; size: string }[]>([]);
    const [timeLeft, setTimeLeft] = useState(900); // 15 min
    const [showExtend, setShowExtend] = useState(false);
    useEffect(() => {
        const t = setInterval(() => {
            setTimeLeft(prev => {
                if (prev <= 120) setShowExtend(true);
                return Math.max(0, prev - 1);
            });
        }, 1000);
        return () => clearInterval(t);
    }, []);
    const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return (
        <div className="space-y-3">
            {/* Session Timer */}
            <div className="bg-gradient-to-r from-indigo-600/20 to-indigo-500/10 border border-indigo-500/30 rounded-xl p-3 text-center">
                <p className="text-indigo-300 text-[10px] font-bold uppercase tracking-wider mb-1">Tiempo de sesión</p>
                <p className={`text-3xl font-black font-mono ${timeLeft <= 120 ? 'text-red-400 animate-pulse' : 'text-white'}`}>{formatTime(timeLeft)}</p>
                <p className="text-gray-500 text-[10px] mt-1">min restantes</p>
            </div>
            {/* Extend Button */}
            {showExtend && (
                <button onClick={() => onCheckout({ name: 'Extender Sesión +15min', price: 300, description: '15 minutos adicionales de consulta' })}
                    className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold text-sm py-3 rounded-xl animate-pulse transition-all active:scale-95">
                    <Plus className="w-4 h-4" /> Agregar +15 min · $300 MXN
                </button>
            )}
            {/* Secure File Vault */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><Lock className="w-3.5 h-3.5 text-indigo-400" /> Tus Documentos <Shield className="w-3 h-3 text-emerald-500" /></h4>
                {files.length === 0 ? (
                    <label className="flex flex-col items-center gap-2 py-4 border-2 border-dashed border-white/10 rounded-xl cursor-pointer hover:border-indigo-500/40 transition-colors">
                        <Upload className="w-6 h-6 text-gray-500" />
                        <span className="text-gray-400 text-xs">Arrastra o toca para subir</span>
                        <input type="file" className="hidden" onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) setFiles(prev => [...prev, { name: f.name, size: `${(f.size / 1024).toFixed(0)} KB` }]);
                        }} />
                    </label>
                ) : (
                    <div className="space-y-1">
                        {files.map((f, i) => (
                            <div key={i} className="flex items-center gap-2 bg-white/5 rounded-lg p-2">
                                <Lock className="w-3 h-3 text-emerald-500" />
                                <span className="text-white text-xs flex-1 truncate">{f.name}</span>
                                <span className="text-gray-500 text-[10px]">{f.size}</span>
                            </div>
                        ))}
                        <label className="flex items-center justify-center gap-1 text-indigo-400 text-xs py-2 cursor-pointer hover:text-indigo-300">
                            <Plus className="w-3 h-3" /> Agregar documento
                            <input type="file" className="hidden" onChange={e => {
                                const f = e.target.files?.[0];
                                if (f) setFiles(prev => [...prev, { name: f.name, size: `${(f.size / 1024).toFixed(0)} KB` }]);
                            }} />
                        </label>
                    </div>
                )}
            </div>
            <div className="flex items-center gap-2 text-[10px] text-emerald-500 px-1">
                <Shield className="w-3 h-3" /> Cifrado extremo a extremo · E2EE
            </div>
        </div>
    );
}

// ── Viewer: Rifa Tools ───────────────────────────────────────────────────────
function ViewerRifaTools({
    sessionId,
    onCheckout,
    /** Datos públicos de la sesión (API / estado padre). RLS suele bloquear SELECT directo a live_sessions para anónimos. */
    liveSessionSnapshot,
    currentUserId,
    /** Si el live es tipo rifa, mostramos la boletera aunque el host aún no haya guardado premio/fotos (para «pedir participar»). */
    isRifaLive,
}: {
    sessionId: string;
    onCheckout: (item: any) => void;
    liveSessionSnapshot?: { price?: number | null; event_config?: Record<string, unknown> | null } | null;
    currentUserId?: string | null;
    isRifaLive?: boolean;
}) {
    /** Luces perimetrales sin Framer en bucle (evita parpadeos / capas enormes en móvil). */
    const FeriaBulbs = ({ count = 24 }: { count?: number }) => (
        <div className="pointer-events-none absolute inset-0 z-0 rounded-2xl overflow-hidden">
            {Array.from({ length: count }).map((_, i) => {
                const a = (i / count) * Math.PI * 2;
                const x = 50 + Math.cos(a) * 49;
                const y = 50 + Math.sin(a) * 49;
                const colors = ['#22c55e', '#f59e0b', '#ec4899', '#3b82f6', '#a855f7', '#06b6d4'];
                const c = colors[i % colors.length];
                return (
                    <span
                        key={`bulb-${i}`}
                        className="absolute w-[6px] h-[6px] rounded-full opacity-80 motion-reduce:opacity-60 motion-reduce:animate-none animate-rifa-bulb"
                        style={{
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            background: c,
                            boxShadow: `0 0 8px ${c}, 0 0 14px rgba(255,255,255,0.2)`,
                            animationDelay: `${(i % 10) * 0.14}s`,
                        }}
                    />
                );
            })}
            <div
                aria-hidden
                className="absolute inset-[3px] rounded-2xl opacity-40 motion-reduce:opacity-30"
                style={{ boxShadow: '0 0 18px rgba(236,72,153,0.14), 0 0 22px rgba(59,130,246,0.1)' }}
            />
        </div>
    );

    const FeriaRifaFrame = ({ children, className }: { children: React.ReactNode; className?: string }) => (
        <div className={`relative isolate rounded-2xl overflow-hidden ${className ?? ''}`}>
            <FeriaBulbs />
            <div className="pointer-events-none absolute inset-0 z-[1] rounded-2xl border-2 border-fuchsia-400/35" />
            <div className="relative z-[2] min-h-0">{children}</div>
        </div>
    );

    const [tickets, setTickets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [sessionData, setSessionData] = useState<any>(null);
    const [rifaConfig, setRifaConfig] = useState<Record<string, unknown>>({});
    const [carouselIdx, setCarouselIdx] = useState(0);
    const [viewerRifaTab, setViewerRifaTab] = useState<'info' | 'available'>('info');
    const [viewerTicketSearch, setViewerTicketSearch] = useState('');
    const [luckyDisplay, setLuckyDisplay] = useState('');
    const [luckyPick, setLuckyPick] = useState<number | null>(null);
    const [luckySpinning, setLuckySpinning] = useState(false);
    const [luckySoundEnabled, setLuckySoundEnabled] = useState(true);
    const luckySpinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const fmtTicket = (n: number | string) => String(Number(n) || 0).padStart(4, '0');
    const [rifaParticipation, setRifaParticipation] = useState<{
        id: string;
        status: string;
        buyer_name?: string;
        ticket_number?: number | null;
        created_at?: string;
    } | null>(null);
    const [rifaRequestName, setRifaRequestName] = useState('');
    const [rifaRequestedTicket, setRifaRequestedTicket] = useState<number | null>(null);
    const [rifaRequestBusy, setRifaRequestBusy] = useState(false);

    useEffect(() => {
        return () => {
            if (luckySpinTimerRef.current) {
                window.clearTimeout(luckySpinTimerRef.current);
                luckySpinTimerRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!sessionId) return;
        const load = async () => {
            const { data: s } = await supabaseLive.from('live_sessions').select('price').eq('id', sessionId).maybeSingle();
            setSessionData(s);
            try {
                const cfgRes = await fetch(`/api/live/rifa-config?session_id=${encodeURIComponent(sessionId)}`);
                const cfgPayload = await cfgRes.json().catch(() => ({}));
                setRifaConfig(cfgRes.ok && cfgPayload?.config && typeof cfgPayload.config === 'object' ? cfgPayload.config : {});
            } catch {
                setRifaConfig({});
            }
            try {
                const tRes = await fetch(`/api/live/rifa-tickets?session_id=${encodeURIComponent(sessionId)}`);
                const tPayload = await tRes.json().catch(() => ({}));
                if (tRes.ok && Array.isArray(tPayload?.tickets)) setTickets(tPayload.tickets);
            } catch {
                /* noop */
            }
            try {
                if (currentUserId) {
                    const { data: authSess } = await supabase.auth.getSession();
                    const tok = authSess?.session?.access_token;
                    if (tok) {
                        const pr = await fetch(
                            `/api/live/rifa-participation?session_id=${encodeURIComponent(sessionId)}&scope=mine`,
                            { headers: { Authorization: `Bearer ${tok}` } }
                        );
                        const prPayload = await pr.json().catch(() => ({}));
                        if (pr.ok && prPayload?.request && typeof prPayload.request === 'object') {
                            const r = prPayload.request as {
                                id: string;
                                status: string;
                                buyer_name?: string;
                                ticket_number?: number | null;
                                created_at?: string;
                            };
                            setRifaParticipation(r);
                        } else {
                            setRifaParticipation(null);
                        }
                    } else {
                        setRifaParticipation(null);
                    }
                } else {
                    setRifaParticipation(null);
                }
            } catch {
                setRifaParticipation(null);
            }
            setLoading(false);
        };
        load();
        const poll = window.setInterval(() => void load(), 4000);
        const sessionSub = supabaseLive
            .channel(`rifa_session:${sessionId}`)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` }, load)
            .subscribe();
        return () => {
            window.clearInterval(poll);
            supabaseLive.removeChannel(sessionSub);
        };
    }, [sessionId, currentUserId]);

    const articleImagesForCarousel = useMemo(() => {
        const ecSnap = liveSessionSnapshot?.event_config && typeof liveSessionSnapshot.event_config === 'object'
            ? liveSessionSnapshot.event_config
            : {};
        const ecDb = rifaConfig && typeof rifaConfig === 'object' ? rifaConfig : {};
        // Si hay lectura directa a BD, preferirla sobre snapshot potencialmente stale.
        const cfg = { ...ecSnap, ...ecDb };
        return Array.isArray(cfg.rifa_article_images)
            ? (cfg.rifa_article_images as string[]).filter((u) => typeof u === 'string' && u.trim())
            : [];
    }, [liveSessionSnapshot, rifaConfig]);

    useEffect(() => {
        setCarouselIdx(0);
    }, [articleImagesForCarousel.join('|')]);

    useEffect(() => {
        if (articleImagesForCarousel.length <= 1) return;
        const n = articleImagesForCarousel.length;
        const id = window.setInterval(() => {
            setCarouselIdx((i) => (i + 1) % n);
        }, 4800);
        return () => window.clearInterval(id);
    }, [articleImagesForCarousel.length]);

    useEffect(() => {
        if (viewerRifaTab !== 'available') {
            setLuckyPick(null);
            setLuckyDisplay('');
            setLuckySpinning(false);
            if (luckySpinTimerRef.current) {
                window.clearTimeout(luckySpinTimerRef.current);
                luckySpinTimerRef.current = null;
            }
        }
    }, [viewerRifaTab]);

    if (loading) return <div className="text-sky-200/50 text-xs animate-pulse text-center py-4">Cargando boletera...</div>;

    const ecSnap = liveSessionSnapshot?.event_config && typeof liveSessionSnapshot.event_config === 'object'
        ? liveSessionSnapshot.event_config
        : {};
    const ecDb = rifaConfig && typeof rifaConfig === 'object' ? rifaConfig : {};
    // Si hay lectura directa a BD, preferirla sobre snapshot potencialmente stale.
    const config = { ...ecSnap, ...ecDb };
    const price =
        liveSessionSnapshot != null && liveSessionSnapshot.price != null && liveSessionSnapshot.price !== ''
            ? Number(liveSessionSnapshot.price)
            : Number(sessionData?.price ?? 0);
    const isFreeRifa = price <= 0;
    const prizeDesc = typeof config.prize_description === 'string' ? config.prize_description.trim() : '';
    const total = typeof config.total_tickets === 'number' ? config.total_tickets : Number(config.total_tickets) || 100;
    const articleImages = articleImagesForCarousel;
    const dynamics = typeof config.rifa_dynamics === 'string' ? config.rifa_dynamics : '';
    const rules = typeof config.rifa_rules === 'string' ? config.rifa_rules : '';
    const drawAt = typeof config.rifa_draw_at === 'string' ? config.rifa_draw_at : '';
    const prizesByPlace = Array.isArray(config.rifa_prizes_by_place)
        ? (config.rifa_prizes_by_place as Array<{ place?: number; title?: string; imageUrl?: string }>)
              .map((p) => ({
                  place: Number(p?.place || 0),
                  title: String(p?.title || ''),
                  imageUrl: typeof p?.imageUrl === 'string' ? p.imageUrl : '',
              }))
              .filter((p) => p.place > 0 && (p.title.trim() || !!(p.imageUrl || '').trim()))
              .sort((a, b) => a.place - b.place)
        : [];
    const prize =
        prizeDesc ||
        (prizesByPlace[0]?.title?.trim() ? prizesByPlace[0].title.trim() : '') ||
        (prizesByPlace[0]?.imageUrl ? 'Premio principal (ver detalle abajo)' : '') ||
        'Premio por definir';
    const hasAnyRifaConfig =
        prizeDesc.length > 0 ||
        articleImages.length > 0 ||
        dynamics.trim().length > 0 ||
        rules.trim().length > 0 ||
        drawAt.trim().length > 0 ||
        prizesByPlace.length > 0 ||
        config.total_tickets != null;
    // Sin datos de premio/fotos: ocultar salvo que el evento sea rifa (así siempre ven «pedir participar»).
    if (!hasAnyRifaConfig && !isRifaLive) return null;
    const totalTicketsNumber = Number.isFinite(Number(total)) && Number(total) > 0 ? Number(total) : 100;
    const soldNumbers = new Set(
        tickets
            .map((t: any) => Number(t?.ticket_number || 0))
            .filter((n: number) => Number.isFinite(n) && n > 0)
    );
    const myRifaTicketNumbers = currentUserId
        ? [...tickets]
              .map((t: any) => ({
                  n: Number(t?.ticket_number || 0),
                  uid: String(t?.buyer_id || t?.user_id || '').trim(),
              }))
              .filter((x) => x.uid === currentUserId && Number.isFinite(x.n) && x.n > 0)
              .map((x) => x.n)
              .sort((a, b) => a - b)
        : [];
    const hasRifaTicket = myRifaTicketNumbers.length > 0;
    const availableNumbers = Array.from({ length: totalTicketsNumber }, (_, i) => i + 1).filter((n) => !soldNumbers.has(n));
    // No usar useMemo aquí: está después de `if (loading) return` y violaría reglas de hooks (React #310).
    const qRaw = viewerTicketSearch.replace(/\D/g, '');
    const availableNumbersFiltered = !qRaw
        ? availableNumbers
        : availableNumbers.filter(
              (n) => fmtTicket(n).includes(qRaw.padStart(4, '0')) || fmtTicket(n).includes(qRaw)
          );

    const runLuckySpin = () => {
        const pool = availableNumbersFiltered.length > 0 ? availableNumbersFiltered : availableNumbers;
        if (!pool.length) return;
        const finalPick = pool[Math.floor(Math.random() * pool.length)];
        setLuckyPick(null);
        setLuckySpinning(true);
        if (luckySpinTimerRef.current) {
            window.clearTimeout(luckySpinTimerRef.current);
            luckySpinTimerRef.current = null;
        }
        const start = Date.now();
        const totalDuration = 3200;
        /** Evita decenas de setState/s con gradiente+clip: menos repintados (parpadeo en móvil). */
        let lastPaintAt = 0;
        const tick = () => {
            const elapsed = Date.now() - start;
            const progress = Math.min(1, elapsed / totalDuration);
            if (elapsed < totalDuration - 340) {
                const next = fmtTicket(pool[Math.floor(Math.random() * pool.length)]);
                const now = Date.now();
                if (now - lastPaintAt >= 110) {
                    lastPaintAt = now;
                    setLuckyDisplay(next);
                }
                if (luckySoundEnabled) playRifaRouletteTick(progress);
                const eased = progress * progress;
                const delay = Math.min(230, 22 + eased * 205);
                luckySpinTimerRef.current = window.setTimeout(tick, delay);
            } else {
                setLuckyDisplay(fmtTicket(finalPick));
                setLuckyPick(finalPick);
                if (isFreeRifa) {
                    setRifaRequestedTicket(finalPick);
                }
                setLuckySpinning(false);
                luckySpinTimerRef.current = null;
                if (luckySoundEnabled) playRifaRouletteWin();
            }
        };
        tick();
    };

    const trustCustom = typeof config.rifa_trust_description === 'string' ? config.rifa_trust_description.trim() : '';
    const trustParagraph =
        trustCustom ||
        'Participa con tranquilidad: cada boleto queda registrado de forma ordenada y el sorteo se anuncia en vivo con claridad. Tu compra queda en la lista oficial de participantes y refuerza la transparencia del evento.';

    const safeIdx = articleImages.length > 0 ? Math.min(carouselIdx, articleImages.length - 1) : 0;

    const goPrev = () => {
        if (articleImages.length === 0) return;
        setCarouselIdx((i) => (i - 1 + articleImages.length) % articleImages.length);
    };
    const goNext = () => {
        if (articleImages.length === 0) return;
        setCarouselIdx((i) => (i + 1) % articleImages.length);
    };

    const submitRifaParticipationRequest = async () => {
        if (!rifaRequestName.trim()) {
            alert('Escribe tu nombre para la rifa');
            return;
        }
        const ticketForRequest =
            rifaRequestedTicket != null && availableNumbers.includes(rifaRequestedTicket)
                ? rifaRequestedTicket
                : availableNumbers[0] ?? null;
        if (ticketForRequest == null) {
            alert('No hay números de boleto disponibles');
            return;
        }
        setRifaRequestBusy(true);
        try {
            const { data: authSess } = await supabase.auth.getSession();
            const tok = authSess?.session?.access_token;
            if (!tok) {
                alert('Inicia sesión para pedir participar');
                return;
            }
            const res = await fetch('/api/live/rifa-participation/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({
                    session_id: sessionId,
                    buyer_name: rifaRequestName.trim(),
                    ticket_number: ticketForRequest,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(typeof payload?.error === 'string' ? payload.error : `Error (${res.status})`);
            }
            if (payload?.request) setRifaParticipation(payload.request);
        } catch (e: any) {
            alert(e?.message || 'No se pudo enviar la solicitud');
        } finally {
            setRifaRequestBusy(false);
        }
    };

    return (
        <div className="rounded-2xl overflow-hidden border border-sky-500/25 bg-gradient-to-br from-slate-950 via-blue-950/55 to-slate-950 shadow-xl shadow-blue-950/30">
            {isRifaLive && !hasAnyRifaConfig && (
                <div className="px-3 py-2.5 bg-amber-500/15 border-b border-amber-400/25 text-[10px] text-amber-50/95 text-center leading-relaxed">
                    Completa el premio y fotos en <strong className="text-white">Gestión de Rifa</strong> cuando puedas. Mientras
                    tanto, en la pestaña <strong className="text-white">Info</strong> puedes <strong className="text-white">pedir participar</strong>{' '}
                    (el anfitrión debe autorizar).
                </div>
            )}
            {/* Imagen principal grande arriba */}
            <div className="relative min-h-[280px] sm:min-h-[340px] border-b border-sky-500/25 bg-gradient-to-b from-blue-950/80 to-slate-950/90">
                {articleImages.length > 0 ? (
                    <div className="relative h-full min-h-[280px] sm:min-h-[340px]">
                        <AnimatePresence mode="wait">
                            <motion.img
                                key={articleImages[safeIdx]}
                                src={articleImages[safeIdx]}
                                alt=""
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.35 }}
                                className="absolute inset-0 w-full h-full object-cover"
                            />
                        </AnimatePresence>
                        <div className="absolute inset-0 ring-1 ring-inset ring-white/10 pointer-events-none" />
                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/95 to-transparent pointer-events-none" />
                        {articleImages.length > 1 && (
                            <>
                                <button
                                    type="button"
                                    onClick={goPrev}
                                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 text-sky-200 border border-sky-500/30 flex items-center justify-center hover:bg-slate-900/90 transition-colors"
                                    aria-label="Foto anterior"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={goNext}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 text-sky-200 border border-sky-500/30 flex items-center justify-center hover:bg-slate-900/90 transition-colors"
                                    aria-label="Foto siguiente"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                                <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1">
                                    {articleImages.map((url, i) => (
                                        <button
                                            key={`dot-${url}-${i}`}
                                            type="button"
                                            onClick={() => setCarouselIdx(i)}
                                            className={`h-1.5 rounded-full transition-all ${i === safeIdx ? 'w-5 bg-sky-400' : 'w-1.5 bg-white/25 hover:bg-white/40'}`}
                                            aria-label={`Ir a foto ${i + 1}`}
                                        />
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center px-4 py-10 min-h-[280px] sm:min-h-[340px]">
                        <div className="w-14 h-14 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-center mb-3">
                            <Ticket className="w-7 h-7 text-sky-400/70" />
                        </div>
                        <p className="text-[11px] font-semibold text-sky-100/90 leading-snug">
                            Pronto verás aquí las fotos del premio en carrusel.
                        </p>
                        <p className="text-[10px] text-sky-200/45 mt-1.5 leading-relaxed">
                            El anfitrión puede subir hasta 6 imágenes desde la gestión de rifa.
                        </p>
                    </div>
                )}
            </div>

            {/* Bloques apilados debajo de la imagen */}
            <div className="min-w-0 p-4 sm:p-5 space-y-3.5">
                {isFreeRifa && (
                    <div className="rounded-xl border-2 border-emerald-400/45 bg-gradient-to-b from-emerald-950/55 via-slate-900/90 to-slate-950 px-3.5 py-3.5 space-y-2.5 shadow-[0_0_28px_rgba(16,185,129,0.18)]">
                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                            Solicitar participación
                        </p>
                        <p className="text-[10px] text-emerald-100/75 leading-snug">
                            <strong className="text-white">Elige el número</strong> que quieres, escribe tu nombre y envía. El
                            anfitrión debe <strong className="text-white">aprobar</strong> para que quede registrado. Solo una
                            solicitud pendiente a la vez.
                        </p>
                        {!currentUserId ? (
                            <p className="text-[11px] text-sky-100/90 text-center leading-relaxed py-1">
                                <strong className="text-white">Inicia sesión</strong> para pedir participar.
                            </p>
                        ) : rifaParticipation?.status === 'pending' ? (
                            <div className="text-center space-y-1 py-0.5">
                                <p className="text-[11px] text-amber-200 font-bold">Solicitud en cola — esperando al anfitrión</p>
                                <p className="text-[10px] text-slate-300/90 leading-relaxed">
                                    Cuando la apruebe o rechace, podrás enviar otra. Esta ventana se actualiza sola.
                                </p>
                                {rifaParticipation.buyer_name ? (
                                    <p className="text-[10px] text-slate-500">Nombre en solicitud: {rifaParticipation.buyer_name}</p>
                                ) : null}
                                {rifaParticipation.ticket_number != null && Number(rifaParticipation.ticket_number) > 0 ? (
                                    <p className="text-[11px] font-black text-emerald-300 tabular-nums">
                                        Boleto solicitado: #{fmtTicket(Number(rifaParticipation.ticket_number))}
                                    </p>
                                ) : null}
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {rifaParticipation?.status === 'rejected' ? (
                                    <p className="text-[10px] text-rose-200/90 text-center leading-relaxed">
                                        La última solicitud no fue aprobada. Puedes enviar otra con el mismo u otro nombre.
                                    </p>
                                ) : null}
                                {hasRifaTicket ? (
                                    <div className="rounded-lg border border-emerald-500/30 bg-black/35 px-2.5 py-2">
                                        <p className="text-[9px] font-black uppercase tracking-wider text-emerald-300/90 mb-1">
                                            Tus boletos ya asignados
                                        </p>
                                        <p className="text-[12px] font-black text-white tabular-nums tracking-wide">
                                            {myRifaTicketNumbers.map((n) => `#${fmtTicket(n)}`).join(' · ')}
                                        </p>
                                        <p className="text-[9px] text-slate-400 mt-1">
                                            Para otro número, envía otra solicitud abajo.
                                        </p>
                                    </div>
                                ) : null}
                                {rifaParticipation?.status === 'approved' && !hasRifaTicket ? (
                                    <p className="text-[11px] text-emerald-200/90 text-center py-1">
                                        Autorizado — sincronizando tu boleto…
                                    </p>
                                ) : (
                                    <>
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black uppercase tracking-wider text-emerald-200/90 block">
                                                Número de boleto deseado
                                            </label>
                                            {availableNumbers.length === 0 ? (
                                                <p className="text-[11px] text-amber-200/90">No quedan números libres.</p>
                                            ) : (
                                                <select
                                                    value={
                                                        rifaRequestedTicket != null &&
                                                        availableNumbers.includes(rifaRequestedTicket)
                                                            ? String(rifaRequestedTicket)
                                                            : String(availableNumbers[0])
                                                    }
                                                    onChange={(e) => setRifaRequestedTicket(Number(e.target.value))}
                                                    className="w-full bg-black/50 border border-emerald-500/35 rounded-lg px-2 py-2.5 text-white text-[12px] font-bold tabular-nums outline-none focus:ring-1 focus:ring-emerald-400/50"
                                                >
                                                    {availableNumbers.map((n) => (
                                                        <option key={`req-ticket-${n}`} value={String(n)}>
                                                            #{fmtTicket(n)} — disponible
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                        <input
                                            value={rifaRequestName}
                                            onChange={(e) => setRifaRequestName(e.target.value)}
                                            placeholder={
                                                hasRifaTicket
                                                    ? 'Nombre para la siguiente solicitud (puede ser el mismo)'
                                                    : 'Tu nombre para la lista del anfitrión'
                                            }
                                            className="w-full bg-black/40 border border-emerald-500/25 rounded-lg px-2.5 py-2.5 text-white text-[12px] outline-none placeholder:text-slate-500"
                                        />
                                        <button
                                            type="button"
                                            disabled={rifaRequestBusy || availableNumbers.length === 0}
                                            onClick={() => void submitRifaParticipationRequest()}
                                            className="w-full py-3.5 rounded-xl text-sm font-black tracking-widest text-emerald-950 bg-gradient-to-r from-emerald-300 to-teal-300 hover:from-emerald-200 hover:to-teal-200 border border-emerald-100/50 shadow-lg disabled:opacity-50"
                                        >
                                            {rifaRequestBusy
                                                ? 'Enviando…'
                                                : hasRifaTicket
                                                  ? 'SOLICITAR OTRO NÚMERO'
                                                  : 'ENVIAR SOLICITUD'}
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}
                <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg p-1">
                    <button
                        type="button"
                        onClick={() => setViewerRifaTab('info')}
                        className={`flex-1 py-1.5 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                            viewerRifaTab === 'info' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                        }`}
                    >
                        Info
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewerRifaTab('available')}
                        className={`flex-1 py-1.5 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                            viewerRifaTab === 'available' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                        }`}
                    >
                        Disponibles ({availableNumbers.length})
                    </button>
                </div>
                {viewerRifaTab === 'available' && (
                    <FeriaRifaFrame>
                    <div className="relative overflow-hidden rounded-xl border border-sky-500/30 bg-gradient-to-b from-indigo-950/70 via-slate-900/80 to-slate-950/85 px-3.5 py-3.5 space-y-2 shadow-[0_0_24px_rgba(59,130,246,0.22)]">
                        <div
                            aria-hidden
                            className="pointer-events-none absolute -top-8 -left-8 w-28 h-28 rounded-full bg-fuchsia-500/18 blur-xl opacity-50 motion-reduce:opacity-35"
                        />
                        <div
                            aria-hidden
                            className="pointer-events-none absolute -bottom-8 -right-6 w-28 h-28 rounded-full bg-cyan-400/18 blur-xl opacity-50 motion-reduce:opacity-35"
                        />
                        <p className="relative text-[10px] font-black uppercase tracking-wider text-sky-200/95 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                            Boletos disponibles
                        </p>
                        <input
                            value={viewerTicketSearch}
                            onChange={(e) => setViewerTicketSearch(e.target.value)}
                            inputMode="numeric"
                            placeholder="Buscar número (ej: 0032)"
                            className="relative w-full bg-black/40 border border-cyan-400/25 rounded-lg px-2.5 py-2 text-white text-[11px] outline-none placeholder:text-slate-500"
                        />
                        <div className="relative rounded-xl border border-fuchsia-500/30 bg-gradient-to-b from-fuchsia-950/40 via-slate-900/80 to-slate-950/90 px-3 py-3 flex flex-col items-stretch gap-2.5 shadow-[0_0_20px_rgba(217,70,239,0.12)]">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-[9px] font-black uppercase tracking-widest text-fuchsia-200/90 flex items-center gap-1 min-w-0">
                                    <Target className="w-3 h-3 shrink-0" /> Número al azar
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setLuckySoundEnabled((v) => !v)}
                                    className="shrink-0 p-1 rounded-md border border-fuchsia-500/25 bg-black/30 text-fuchsia-200/90 hover:bg-fuchsia-950/50 transition-colors"
                                    title={luckySoundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
                                    aria-label={luckySoundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
                                >
                                    {luckySoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                            <div className="relative rounded-lg overflow-hidden border border-white/12 bg-black/55 shadow-[inset_0_2px_12px_rgba(0,0,0,0.45)]">
                                <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-b from-black/70 to-transparent z-10" />
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2 bg-gradient-to-t from-black/70 to-transparent z-10" />
                                <div
                                    aria-hidden
                                    className={`pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent,transparent_6px,rgba(244,114,182,0.25)_6px,rgba(244,114,182,0.25)_7px)] ${luckySpinning ? 'opacity-[0.05]' : 'opacity-[0.1]'}`}
                                />
                                <div
                                    className={`relative z-[1] text-center text-3xl sm:text-[2.125rem] font-black tabular-nums min-h-[2.85rem] flex items-center justify-center tracking-[0.12em] py-1 ${
                                        luckySpinning
                                            ? 'text-white/90'
                                            : luckyDisplay
                                              ? 'text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300 drop-shadow-[0_0_12px_rgba(192,132,252,0.28)]'
                                              : 'text-slate-600'
                                    }`}
                                >
                                    {luckySpinning
                                        ? luckyDisplay || '····'
                                        : luckyDisplay || '— — — —'}
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={luckySpinning || availableNumbers.length === 0}
                                onClick={runLuckySpin}
                                className="w-full py-2 rounded-lg text-[10px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-fuchsia-600 to-rose-600 hover:from-fuchsia-500 hover:to-rose-500 border border-fuchsia-400/35 disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                            >
                                {luckySpinning ? 'Girando…' : 'Girar ruleta'}
                            </button>
                            {luckyPick != null && !luckySpinning && !isFreeRifa && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        onCheckout({
                                            name: `Boleto de Rifa: ${prize}`,
                                            price,
                                            description: `Participación en el sorteo de: ${prize}`,
                                            kind: 'rifa',
                                            totalTickets: total,
                                            prefillTicketNumber: luckyPick,
                                        })
                                    }
                                    className="w-full py-2 rounded-lg text-[10px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-400/30 transition-all active:scale-[0.98]"
                                >
                                    Comprar boleto #{fmtTicket(luckyPick)}
                                </button>
                            )}
                            {luckyPick != null && !luckySpinning && isFreeRifa && (
                                <p className="text-[10px] text-sky-200/80 text-center leading-relaxed px-1">
                                    Rifa gratuita: ve a la pestaña <strong className="text-white">Info</strong> y pulsa <strong className="text-white">Pedir participar</strong>. El anfitrión debe autorizar tu entrada.
                                </p>
                            )}
                        </div>
                        {availableNumbers.length === 0 ? (
                            <p className="relative text-[11px] text-slate-400">No hay boletos disponibles.</p>
                        ) : availableNumbersFiltered.length === 0 ? (
                            <p className="relative text-[11px] text-slate-400">No hay coincidencias para ese número.</p>
                        ) : (
                            <div className="relative max-h-44 overflow-y-auto live-scroll pr-1 grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                                {availableNumbersFiltered.map((n) => (
                                    <span
                                        key={`viewer-available-${n}`}
                                        className="text-[10px] text-sky-50 bg-gradient-to-b from-sky-500/20 to-indigo-500/20 border border-cyan-300/35 rounded-md px-2 py-1 text-center font-black tabular-nums hover:border-cyan-200/50 hover:shadow-[0_0_10px_rgba(56,189,248,0.35)] transition-shadow"
                                    >
                                        {fmtTicket(n)}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                    </FeriaRifaFrame>
                )}
                {viewerRifaTab === 'info' && (
                    <>
                <FeriaRifaFrame>
                <div className="rounded-xl border border-sky-500/30 bg-gradient-to-b from-slate-900/70 to-slate-950/70 px-3.5 py-3.5 shadow-[0_8px_24px_rgba(8,47,73,0.28)]">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-sky-400/90 flex items-center gap-2 mb-1.5">
                        <Ticket className="w-3.5 h-3.5" /> Gran rifa
                    </p>
                    <h4 className="text-white text-sm font-bold leading-tight mb-2">{prize}</h4>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                        <span className="text-sky-300 font-bold tabular-nums">{isFreeRifa ? 'Entrada gratis' : `Precio: $${price} MXN`}</span>
                        <span className="text-slate-400 tabular-nums">{tickets.length} / {total} vendidos</span>
                    </div>
                </div>
                </FeriaRifaFrame>

                <div className="rounded-xl border border-sky-500/25 bg-gradient-to-b from-blue-950/45 to-slate-950/65 px-3.5 py-3 shadow-[0_8px_20px_rgba(2,6,23,0.4)]">
                    <p className="text-[9px] font-black uppercase tracking-widest text-sky-300/90 mb-1.5 flex items-center gap-1">
                        <Shield className="w-3 h-3" /> Transparencia y confianza
                    </p>
                    <p className="text-[11px] text-sky-100/80 leading-relaxed">{trustParagraph}</p>
                </div>

                {!isFreeRifa && (
                    <button
                        type="button"
                        onClick={() =>
                            onCheckout({
                                name: `Boleto de Rifa: ${prize}`,
                                price,
                                description: `Participación en el sorteo de: ${prize}`,
                                kind: 'rifa',
                                totalTickets: total,
                            })
                        }
                        className="w-full py-3.5 rounded-xl text-xs font-black tracking-widest text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 border border-sky-300/35 shadow-[0_12px_26px_rgba(30,64,175,0.42)] transition-all active:scale-[0.98]"
                    >
                        COMPRAR BOLETO
                    </button>
                )}
                {isFreeRifa && (
                    <p className="text-[10px] text-center text-sky-300/80 px-1">
                        La entrada gratuita es con el recuadro verde <strong className="text-emerald-200">arriba</strong> (autorización del anfitrión).
                    </p>
                )}

                {(dynamics || rules || drawAt) && (
                    <div className="rounded-xl border border-slate-500/35 bg-gradient-to-b from-slate-900/65 to-slate-950/70 p-3.5 space-y-3">
                        {drawAt && (
                            <div>
                                <p className="text-[10px] font-black text-sky-400/90 uppercase tracking-widest mb-1">Fecha del sorteo</p>
                                <p className="text-xs text-white/85">{new Date(drawAt).toLocaleString('es-MX')}</p>
                            </div>
                        )}
                        {dynamics && (
                            <div>
                                <p className="text-[10px] font-black text-sky-400/90 uppercase tracking-widest mb-1">Dinámica</p>
                                <p className="text-xs text-white/85 whitespace-pre-wrap">{dynamics}</p>
                            </div>
                        )}
                        {rules && (
                            <div>
                                <p className="text-[10px] font-black text-sky-400/90 uppercase tracking-widest mb-1">Reglas</p>
                                <p className="text-xs text-white/85 whitespace-pre-wrap">{rules}</p>
                            </div>
                        )}
                    </div>
                )}

                {prizesByPlace.length > 0 && (
                    <div className="rounded-xl border border-slate-500/35 bg-gradient-to-b from-slate-900/65 to-slate-950/70 p-3.5 space-y-2">
                        <h5 className="text-[10px] font-black text-sky-400/90 uppercase tracking-widest">Premios por lugar</h5>
                        <div className="space-y-2">
                            {prizesByPlace.map((p) => (
                                <div key={`place-${p.place}`} className="flex items-center gap-2 bg-blue-950/30 rounded-lg border border-sky-500/20 p-2.5">
                                    <div className="w-8 h-8 rounded-md bg-sky-600/30 text-sky-200 text-xs font-black flex items-center justify-center shrink-0">#{p.place}</div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs text-white font-bold truncate">{p.title.trim() || 'Premio (imagen)'}</p>
                                    </div>
                                    {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-12 h-12 rounded-md object-cover border border-sky-500/20 shrink-0" /> : null}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="rounded-xl border border-slate-500/35 bg-gradient-to-b from-slate-900/60 to-slate-950/75 p-3.5">
                    <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                        <History className="w-3 h-3 text-sky-500/70" /> Últimos boletos
                    </h5>
                    <div className="space-y-1.5">
                        {tickets.slice(-5).reverse().map((t, i) => (
                            <div key={i} className="flex items-center justify-between text-[10px]">
                                <span className="text-white/80 font-medium tabular-nums">Ticket #{fmtTicket(t.ticket_number)}</span>
                                <span className="text-slate-500 truncate max-w-[100px]">{t.buyer_name || 'Alguien'}</span>
                            </div>
                        ))}
                        {tickets.length === 0 && <p className="text-[10px] text-slate-600 text-center py-2">Nadie ha comprado aún</p>}
                    </div>
                </div>
                    </>
                )}
            </div>
        </div>
    );
}

// ── Streamer: Rifa Tools ─────────────────────────────────────────────────────
function StreamerRifaTools({
    sessionId,
    onOpenSorteoTab,
}: {
    sessionId: string;
    /** Abre herramientas → pestaña Sorteo (panel blanco con bolas / reglas / logos). */
    onOpenSorteoTab?: () => void;
}) {
    const FeriaBulbs = ({ count = 24 }: { count?: number }) => (
        <div className="pointer-events-none absolute inset-0 z-0 rounded-2xl overflow-hidden">
            {Array.from({ length: count }).map((_, i) => {
                const a = (i / count) * Math.PI * 2;
                const x = 50 + Math.cos(a) * 49;
                const y = 50 + Math.sin(a) * 49;
                const colors = ['#22c55e', '#f59e0b', '#ec4899', '#3b82f6', '#a855f7', '#06b6d4'];
                const c = colors[i % colors.length];
                return (
                    <span
                        key={`bulb-host-${i}`}
                        className="absolute w-[6px] h-[6px] rounded-full opacity-80 motion-reduce:opacity-60 motion-reduce:animate-none animate-rifa-bulb"
                        style={{
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            background: c,
                            boxShadow: `0 0 8px ${c}, 0 0 14px rgba(255,255,255,0.2)`,
                            animationDelay: `${(i % 10) * 0.14}s`,
                        }}
                    />
                );
            })}
            <div
                aria-hidden
                className="absolute inset-[3px] rounded-2xl opacity-40 motion-reduce:opacity-30"
                style={{ boxShadow: '0 0 18px rgba(236,72,153,0.14), 0 0 22px rgba(59,130,246,0.1)' }}
            />
        </div>
    );

    const FeriaRifaFrame = ({ children }: { children: React.ReactNode }) => (
        <div className="relative isolate rounded-2xl overflow-hidden">
            <FeriaBulbs />
            <div className="pointer-events-none absolute inset-0 z-[1] rounded-2xl border-2 border-fuchsia-400/35" />
            <div className="relative z-[2] min-h-0">{children}</div>
        </div>
    );

    const [totalTickets, setTotalTickets] = useState('100');
    const [prize, setPrize] = useState('');
    const [dynamics, setDynamics] = useState('');
    const [rules, setRules] = useState('');
    const [trustDescription, setTrustDescription] = useState('');
    const [drawDate, setDrawDate] = useState('');
    const [drawTime, setDrawTime] = useState('20:00');
    const [articleImages, setArticleImages] = useState<string[]>([]);
    const [prizesByPlace, setPrizesByPlace] = useState<Array<{ place: number; title: string; imageUrl: string }>>([
        { place: 1, title: '', imageUrl: '' },
    ]);
    const [saving, setSaving] = useState(false);
    const [uploadingMain, setUploadingMain] = useState(false);
    const [uploadingPrizePlace, setUploadingPrizePlace] = useState<number | null>(null);
    const [tickets, setTickets] = useState<any[]>([]);
    const [rifaTicketsError, setRifaTicketsError] = useState<string | null>(null);
    const [drawing, setDrawing] = useState(false);
    const [winner, setWinner] = useState<any>(null);
    const [ticketViewTab, setTicketViewTab] = useState<'available' | 'sold'>('available');
    const [soldSearch, setSoldSearch] = useState('');
    const fmtTicket = (n: number | string) => String(Number(n) || 0).padStart(4, '0');
    const [participationRequests, setParticipationRequests] = useState<
        Array<{ id: string; user_id: string; buyer_name: string; ticket_number?: number | null; created_at?: string }>
    >([]);

    const totalTicketsNumber = useMemo(() => {
        const n = Number(totalTickets || 0);
        return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }, [totalTickets]);

    const soldTicketsSorted = useMemo(
        () =>
            [...tickets]
                .map((t: any) => ({
                    ticket_number: Number(t.ticket_number || 0),
                    buyer_name: String(t.buyer_name || 'Sin nombre'),
                    created_at: t.created_at ? String(t.created_at) : '',
                }))
                .filter((t) => t.ticket_number > 0)
                .sort((a, b) => a.ticket_number - b.ticket_number),
        [tickets]
    );

    const soldTicketsFiltered = useMemo(() => {
        const q = soldSearch.trim().toLowerCase();
        if (!q) return soldTicketsSorted;
        return soldTicketsSorted.filter((t) => t.buyer_name.toLowerCase().includes(q));
    }, [soldTicketsSorted, soldSearch]);

    const fmtTicketTime = (iso?: string) => {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '';
        }
    };

    const availableTickets = useMemo(() => {
        if (totalTicketsNumber <= 0) return [] as number[];
        const soldSet = new Set(soldTicketsSorted.map((t) => t.ticket_number));
        const out: number[] = [];
        for (let i = 1; i <= totalTicketsNumber; i += 1) {
            if (!soldSet.has(i)) out.push(i);
        }
        return out;
    }, [totalTicketsNumber, soldTicketsSorted]);

    const loadTickets = useCallback(async () => {
        if (!sessionId) return;
        try {
            const tRes = await fetch(`/api/live/rifa-tickets?session_id=${encodeURIComponent(sessionId)}`);
            const tPayload = await tRes.json().catch(() => ({}));
            if (tRes.ok && Array.isArray(tPayload?.tickets)) {
                setTickets(tPayload.tickets);
                setRifaTicketsError(null);
            } else {
                setRifaTicketsError(typeof tPayload?.error === 'string' ? tPayload.error : `No se cargaron ventas (${tRes.status})`);
            }
        } catch (e: any) {
            setRifaTicketsError(e?.message || 'Error de red al cargar boletos');
        }
    }, [sessionId]);

    const loadParticipationRequests = useCallback(async () => {
        if (!sessionId) return;
        try {
            const { data: authData } = await supabase.auth.getSession();
            const token = authData?.session?.access_token;
            if (!token) return;
            const res = await fetch(
                `/api/live/rifa-participation?session_id=${encodeURIComponent(sessionId)}&scope=pending`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const payload = await res.json().catch(() => ({}));
            if (res.ok && Array.isArray(payload?.requests)) {
                setParticipationRequests(payload.requests);
            }
        } catch {
            /* noop */
        }
    }, [sessionId]);

    useEffect(() => {
        if (!sessionId) return;
        const loadConfig = async () => {
            const { data: s } = await supabaseLive.from('live_sessions').select('price').eq('id', sessionId).maybeSingle();
            let cfg: Record<string, any> = {};
            try {
                const cfgRes = await fetch(`/api/live/rifa-config?session_id=${encodeURIComponent(sessionId)}`);
                const cfgPayload = await cfgRes.json().catch(() => ({}));
                cfg = cfgRes.ok && cfgPayload?.config && typeof cfgPayload.config === 'object' ? cfgPayload.config : {};
            } catch {
                cfg = {};
            }
            if (s) {
                setTotalTickets(String(cfg?.total_tickets || 100));
                setPrize(String(cfg?.prize_description || ''));
                setDynamics(String(cfg?.rifa_dynamics || ''));
                setRules(String(cfg?.rifa_rules || ''));
                setTrustDescription(String(cfg?.rifa_trust_description || ''));
                const rawDrawAt = typeof cfg?.rifa_draw_at === 'string' ? cfg.rifa_draw_at : '';
                if (rawDrawAt) {
                    const [dPart, tPartRaw] = rawDrawAt.split('T');
                    const tPart = (tPartRaw || '').slice(0, 5);
                    setDrawDate(dPart || '');
                    setDrawTime(tPart || '20:00');
                } else {
                    setDrawDate('');
                    setDrawTime('20:00');
                }
                setArticleImages(Array.isArray(cfg?.rifa_article_images) ? cfg.rifa_article_images.filter(Boolean).slice(0, 6) : []);
                setPrizesByPlace(
                    Array.isArray(cfg?.rifa_prizes_by_place) && cfg.rifa_prizes_by_place.length > 0
                        ? cfg.rifa_prizes_by_place
                              .map((p: any) => ({
                                  place: Number(p?.place || 0),
                                  title: String(p?.title || ''),
                                  imageUrl: String(p?.imageUrl || ''),
                              }))
                              .filter((p: any) => p.place > 0)
                              .sort((a: any, b: any) => a.place - b.place)
                        : [{ place: 1, title: '', imageUrl: '' }]
                );
            }
        };
        void loadConfig();
        void loadTickets();
        void loadParticipationRequests();
        const poll = window.setInterval(() => {
            void loadTickets();
            void loadParticipationRequests();
        }, 2000);
        /** Proyecto Live puede ser distinto al de Auth: las filas viven en `supabaseLive`. */
        const sessionSub = supabaseLive
            .channel(`rifa_host_session:${sessionId}`)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` }, () => {
                void loadConfig();
                void loadTickets();
                void loadParticipationRequests();
            })
            .subscribe();
        const ticketsSub = supabaseLive
            .channel(`rifa_host_tickets:${sessionId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_rifa_tickets', filter: `session_id=eq.${sessionId}` },
                () => {
                    void loadTickets();
                    void loadParticipationRequests();
                }
            )
            .subscribe();
        return () => {
            window.clearInterval(poll);
            supabaseLive.removeChannel(sessionSub);
            supabaseLive.removeChannel(ticketsSub);
        };
    }, [sessionId, loadTickets, loadParticipationRequests]);

    const uploadImage = useCallback(async (file: File) => {
        const { data: authData } = await supabase.auth.getSession();
        const token = authData?.session?.access_token;
        if (!token) {
            throw new Error('Inicia sesión para subir imágenes.');
        }
        const formData = new FormData();
        formData.append('file', file);
        formData.append('sessionId', sessionId);
        const res = await fetch('/api/live/upload-resource', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(typeof data?.error === 'string' ? data.error : 'No se pudo subir imagen');
        }
        const u = String(data.url || '').trim();
        if (!u) throw new Error('La subida no devolvió URL.');
        return u;
    }, [sessionId]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const normalizedPrice = 0;
            const drawAt = drawDate ? `${drawDate}T${drawTime || '00:00'}` : null;
            const newConfig = {
                rifa_mode: 'free' as const,
                total_tickets: parseInt(totalTickets || '0'),
                prize_description: prize,
                rifa_dynamics: dynamics,
                rifa_rules: rules,
                rifa_trust_description: trustDescription.trim(),
                rifa_draw_at: drawAt,
                rifa_article_images: articleImages.slice(0, 6),
                rifa_prizes_by_place: prizesByPlace
                    .filter((p) => Number.isFinite(p.place) && p.place > 0 && (p.title.trim() || !!(p.imageUrl || '').trim()))
                    .map((p) => ({ place: Math.round(p.place), title: p.title.trim(), imageUrl: p.imageUrl || '' }))
                    .sort((a, b) => a.place - b.place),
            };
            const { data: authData } = await supabase.auth.getSession();
            const token = authData?.session?.access_token;
            const res = await fetch('/api/live/rifa-config', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    price: normalizedPrice,
                    event_config: newConfig,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload?.error || 'No se pudo guardar la configuración');
            alert('Configuración actualizada.');
        } catch (err: any) {
            console.error(err);
            alert(err?.message || 'No se pudo guardar la configuración');
        }
        setSaving(false);
    };

    const handleDraw = async () => {
        if (tickets.length === 0) return alert('¡Nadie ha comprado boletos todavía!');
        if (!confirm('¿Quieres realizar el sorteo y elegir al ganador ahora?')) return;
        setDrawing(true);
        setTimeout(async () => {
            const luckyWinner = tickets[Math.floor(Math.random() * tickets.length)];
            setWinner(luckyWinner);
            setDrawing(false);
            await supabaseLive.channel(`live_sync:${sessionId}`).send({
                type: 'broadcast',
                event: 'hg:state',
                payload: { rifa_winner: luckyWinner.buyer_name, rifa_winner_ticket: luckyWinner.ticket_number }
            });
        }, 3000);
    };

    const handleExportSoldTicketsCsv = () => {
        const rows = [...tickets]
            .map((t: any) => ({
                ticket_number: Number(t.ticket_number || 0),
                buyer_name: String(t.buyer_name || 'Sin nombre').replace(/"/g, '""'),
                created_at: t.created_at ? String(t.created_at) : '',
            }))
            .filter((t) => t.ticket_number > 0)
            .sort((a, b) => a.ticket_number - b.ticket_number);

        if (rows.length === 0) {
            alert('No hay boletos comprados para exportar.');
            return;
        }

        const csv = [
            'ticket_number,buyer_name,created_at',
            ...rows.map((r) => `${r.ticket_number},"${r.buyer_name}",${r.created_at}`),
        ].join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rifa-boletos-${sessionId}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    const parseImportedCsv = async (file: File): Promise<Array<{ ticket_number: number; buyer_name: string }>> => {
        const text = await file.text();
        const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
        if (lines.length <= 1) return [];

        const out: Array<{ ticket_number: number; buyer_name: string }> = [];
        for (let i = 1; i < lines.length; i += 1) {
            const line = lines[i];
            // Soporta formato exportado: ticket_number,"buyer_name",created_at
            const m = line.match(/^(\d+),"(.*)"(?:,.*)?$/);
            if (m) {
                out.push({ ticket_number: Number(m[1]), buyer_name: (m[2] || '').replace(/""/g, '"').trim() });
                continue;
            }
            // Fallback simple: ticket_number,buyer_name
            const parts = line.split(',');
            if (parts.length >= 2) {
                out.push({ ticket_number: Number(parts[0]), buyer_name: parts.slice(1).join(',').replace(/^"|"$/g, '').replace(/""/g, '"').trim() });
            }
        }
        return out.filter((r) => Number.isFinite(r.ticket_number) && r.ticket_number > 0 && !!r.buyer_name);
    };

    const handleImportSoldTicketsCsv = async (file: File, replace: boolean) => {
        try {
            const rows = await parseImportedCsv(file);
            if (rows.length === 0) {
                alert('El CSV no contiene filas válidas para importar.');
                return;
            }
            const { data: authData } = await supabase.auth.getSession();
            const token = authData?.session?.access_token;
            if (!token) {
                alert('Tu sesión expiró. Vuelve a iniciar sesión.');
                return;
            }

            const res = await fetch('/api/live/rifa-tickets/import', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    rows,
                    replace,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload?.error || 'No se pudo importar CSV');

            const maxImported = rows.reduce((m, r) => Math.max(m, r.ticket_number), 0);
            if (maxImported > Number(totalTickets || 0)) {
                setTotalTickets(String(maxImported));
            }
            await loadTickets();
            alert(`Importación ${replace ? 'con reemplazo' : 'sumando'} lista. Insertados: ${payload?.inserted ?? 0}. Omitidos: ${payload?.skipped ?? 0}.`);
        } catch (e: any) {
            alert(e?.message || 'Error importando CSV');
        }
    };

    const decideParticipationRequest = async (requestId: string, action: 'approve' | 'reject') => {
        try {
            const { data: authData } = await supabase.auth.getSession();
            const token = authData?.session?.access_token;
            if (!token) {
                alert('Tu sesión expiró. Vuelve a iniciar sesión.');
                return;
            }
            const res = await fetch('/api/live/rifa-participation/decide', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ request_id: requestId, action }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : `Error (${res.status})`);
            await loadTickets();
            await loadParticipationRequests();
        } catch (e: any) {
            alert(e?.message || 'No se pudo actualizar la solicitud');
        }
    };

    return (
        <div className="space-y-4">
            <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 space-y-3 ring-1 ring-amber-400/20">
                <h4 className="text-white text-xs font-black uppercase tracking-widest flex items-center justify-between gap-2 flex-wrap">
                    <span className="flex items-center gap-2 min-w-0">
                        <UserCheck className="w-4 h-4 text-amber-400 shrink-0" /> Autorizar participación (gratis)
                    </span>
                    {participationRequests.length > 0 ? (
                        <span className="text-[10px] font-black text-amber-950 bg-amber-300 px-2 py-0.5 rounded-full shrink-0">
                            {participationRequests.length} pendiente{participationRequests.length === 1 ? '' : 's'}
                        </span>
                    ) : null}
                </h4>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                    Cada fila muestra el <strong className="text-amber-100/90">número que pidió el espectador</strong>.{' '}
                    <strong className="text-amber-100/90">Aprobar</strong> registra ese boleto si sigue libre;{' '}
                    <strong className="text-amber-100/90">Rechazar</strong> cierra la solicitud.
                </p>
                {participationRequests.length === 0 ? (
                    <p className="text-[10px] text-slate-500">Nadie en cola por ahora.</p>
                ) : (
                    <div className="space-y-2">
                        {participationRequests.map((r) => (
                            <div
                                key={r.id}
                                className="flex flex-wrap items-center gap-2 justify-between bg-black/25 border border-white/10 rounded-lg px-2.5 py-2"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="text-[11px] text-white font-bold truncate">{r.buyer_name}</p>
                                    {r.ticket_number != null && Number(r.ticket_number) > 0 ? (
                                        <p className="text-[11px] font-black text-amber-200 tabular-nums mt-0.5">
                                            Pide boleto #{fmtTicket(Number(r.ticket_number))}
                                        </p>
                                    ) : null}
                                    <p className="text-[9px] text-slate-500 font-mono truncate">{r.user_id}</p>
                                </div>
                                <div className="flex gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => void decideParticipationRequest(r.id, 'approve')}
                                        className="text-[10px] font-black uppercase px-2.5 py-1 rounded-md bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/40"
                                    >
                                        Aprobar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void decideParticipationRequest(r.id, 'reject')}
                                        className="text-[10px] font-black uppercase px-2.5 py-1 rounded-md bg-rose-900/80 hover:bg-rose-800 text-rose-100 border border-rose-500/35"
                                    >
                                        Rechazar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="bg-indigo-600/10 border border-indigo-500/20 rounded-2xl p-4 space-y-4">
                <h4 className="text-white text-xs font-black uppercase tracking-widest flex items-center gap-2">
                    <Settings className="w-4 h-4 text-indigo-400" /> Ajustes de Rifa
                </h4>
                <div className="space-y-3">
                    <div>
                        <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Nombre del Premio</label>
                        <input value={prize} onChange={e => setPrize(e.target.value)} placeholder="Ej: PlayStation 5" className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none focus:border-indigo-500/50" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3 py-2.5">
                            <p className="text-[10px] font-black text-emerald-200/90 uppercase tracking-wider mb-0.5">Entrada</p>
                            <p className="text-xs font-bold text-white">Solo gratuita — los boletos no tienen costo en PocketCash.</p>
                            <p className="text-[10px] text-emerald-300/80 mt-1">El precio del live para esta rifa se guarda en <strong>$0</strong>.</p>
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Boletos Máx.</label>
                            <input type="number" value={totalTickets} onChange={e => setTotalTickets(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none" />
                        </div>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Fecha y hora del sorteo</label>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="date"
                                value={drawDate}
                                onChange={e => setDrawDate(e.target.value)}
                                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                            />
                            <input
                                type="time"
                                step={60}
                                value={drawTime}
                                onChange={e => setDrawTime(e.target.value)}
                                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Dinámica del sorteo</label>
                        <textarea value={dynamics} onChange={e => setDynamics(e.target.value)} rows={3} placeholder="Ej: compra boleto, comenta en chat..." className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none resize-y" />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Reglas del sorteo</label>
                        <textarea value={rules} onChange={e => setRules(e.target.value)} rows={4} placeholder="Ej: válido solo en MX, sin cambios..." className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none resize-y" />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-gray-500 uppercase block mb-1">Texto de confianza (opcional)</label>
                        <textarea
                            value={trustDescription}
                            onChange={(e) => setTrustDescription(e.target.value)}
                            rows={3}
                            placeholder="Mensaje breve para espectadores: transparencia, entrega del premio, etc. Si lo dejas vacío, se muestra un texto profesional por defecto."
                            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none resize-y"
                        />
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase">Fotos del artículo (máx. 6)</label>
                            <label className="text-[10px] font-bold text-indigo-300 cursor-pointer hover:text-indigo-200">
                                {uploadingMain ? 'Subiendo...' : 'Subir fotos'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={async (e) => {
                                        const files = Array.from(e.target.files || []);
                                        if (files.length === 0) return;
                                        const remaining = Math.max(0, 6 - articleImages.length);
                                        if (remaining <= 0) {
                                            alert('Ya tienes 6 fotos cargadas.');
                                            return;
                                        }
                                        setUploadingMain(true);
                                        try {
                                            const selected = files.slice(0, remaining);
                                            const urls = [];
                                            for (const file of selected) {
                                                const url = await uploadImage(file);
                                                if (url) urls.push(url);
                                            }
                                            setArticleImages((prev) => [...prev, ...urls].slice(0, 6));
                                        } catch (err) {
                                            console.error(err);
                                            alert('No se pudo subir una o más imágenes.');
                                        } finally {
                                            setUploadingMain(false);
                                            e.currentTarget.value = '';
                                        }
                                    }}
                                />
                            </label>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {articleImages.map((url, idx) => (
                                <div key={`${url}-${idx}`} className="relative">
                                    <img src={url} alt="" className="w-full h-20 object-cover rounded-lg border border-white/10" />
                                    <button
                                        type="button"
                                        onClick={() => setArticleImages((prev) => prev.filter((_, i) => i !== idx))}
                                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-[10px] font-black"
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase">Premios por lugar</label>
                            <button
                                type="button"
                                onClick={() => {
                                    const maxPlace = prizesByPlace.reduce((m, p) => Math.max(m, p.place || 0), 0);
                                    setPrizesByPlace((prev) => [...prev, { place: maxPlace + 1, title: '', imageUrl: '' }]);
                                }}
                                className="text-[10px] font-black text-indigo-300 hover:text-indigo-200"
                            >
                                + Agregar lugar
                            </button>
                        </div>
                        <div className="space-y-2">
                            {prizesByPlace.map((p, idx) => (
                                <div key={`prize-place-${idx}`} className="bg-black/25 border border-white/10 rounded-xl p-2.5 space-y-2">
                                    <div className="grid grid-cols-4 gap-2">
                                        <input
                                            type="number"
                                            min={1}
                                            value={p.place}
                                            onChange={(e) => {
                                                const v = Number(e.target.value || 0);
                                                setPrizesByPlace((prev) => prev.map((item, i) => i === idx ? { ...item, place: v } : item));
                                            }}
                                            className="col-span-1 bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-white text-xs outline-none"
                                        />
                                        <input
                                            type="text"
                                            value={p.title}
                                            onChange={(e) => setPrizesByPlace((prev) => prev.map((item, i) => i === idx ? { ...item, title: e.target.value } : item))}
                                            placeholder="Premio del lugar"
                                            className="col-span-3 bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-white text-xs outline-none"
                                        />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-12 h-12 rounded-md object-cover border border-white/10" /> : <div className="w-12 h-12 rounded-md border border-dashed border-white/20" />}
                                        <label className="text-[10px] font-black text-indigo-300 cursor-pointer hover:text-indigo-200">
                                            {uploadingPrizePlace === idx ? 'Subiendo...' : 'Subir foto'}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={async (e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;
                                                    setUploadingPrizePlace(idx);
                                                    try {
                                                        const url = await uploadImage(file);
                                                        setPrizesByPlace((prev) => prev.map((item, i) => i === idx ? { ...item, imageUrl: url } : item));
                                                    } catch (err) {
                                                        console.error(err);
                                                        alert('No se pudo subir la foto del premio.');
                                                    } finally {
                                                        setUploadingPrizePlace(null);
                                                        e.currentTarget.value = '';
                                                    }
                                                }}
                                            />
                                        </label>
                                        {p.imageUrl && (
                                            <button
                                                type="button"
                                                onClick={() => setPrizesByPlace((prev) => prev.map((item, i) => i === idx ? { ...item, imageUrl: '' } : item))}
                                                className="text-[10px] font-bold text-red-300 hover:text-red-200"
                                            >
                                                Quitar foto
                                            </button>
                                        )}
                                        {prizesByPlace.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setPrizesByPlace((prev) => prev.filter((_, i) => i !== idx))}
                                                className="ml-auto text-[10px] font-bold text-red-300 hover:text-red-200"
                                            >
                                                Eliminar
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                <button onClick={handleSave} disabled={saving} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-black tracking-widest text-white disabled:opacity-40">
                    {saving ? 'GUARDANDO...' : 'GUARDAR AJUSTES'}
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={handleExportSoldTicketsCsv}
                        className="w-full py-2 rounded-xl text-[11px] font-black tracking-wide text-indigo-100 bg-indigo-700/70 hover:bg-indigo-600 border border-indigo-400/30"
                    >
                        DESCARGAR LISTA (CSV)
                    </button>
                    <label className="w-full py-2 rounded-xl text-[11px] font-black tracking-wide text-emerald-100 bg-emerald-700/80 hover:bg-emerald-600 border border-emerald-400/40 text-center cursor-pointer shadow-[0_8px_20px_rgba(16,185,129,0.25)]">
                        SUBIR CSV (SUMAR)
                        <input
                            type="file"
                            accept=".csv,text/csv"
                            className="hidden"
                            onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                await handleImportSoldTicketsCsv(file, false);
                                e.currentTarget.value = '';
                            }}
                        />
                    </label>
                </div>
                <div className="grid grid-cols-1 gap-2">
                    <label className="w-full py-2 rounded-xl text-[11px] font-black tracking-wide text-rose-100 bg-rose-700/80 hover:bg-rose-600 border border-rose-400/40 text-center cursor-pointer shadow-[0_8px_20px_rgba(244,63,94,0.25)]">
                        SUBIR CSV (REEMPLAZAR TODO)
                        <input
                            type="file"
                            accept=".csv,text/csv"
                            className="hidden"
                            onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                await handleImportSoldTicketsCsv(file, true);
                                e.currentTarget.value = '';
                            }}
                        />
                    </label>
                </div>
            </div>

            <div className="bg-white/5 border border-white/5 rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <h4 className="text-white text-xs font-black uppercase tracking-widest">Boletos</h4>
                    <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg p-1">
                        <button
                            type="button"
                            onClick={() => setTicketViewTab('available')}
                            className={`px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                                ticketViewTab === 'available' ? 'bg-indigo-600 text-white' : 'text-gray-300 hover:text-white'
                            }`}
                        >
                            Disponibles ({availableTickets.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTicketViewTab('sold')}
                            className={`px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                                ticketViewTab === 'sold' ? 'bg-indigo-600 text-white' : 'text-gray-300 hover:text-white'
                            }`}
                        >
                            Comprados ({soldTicketsSorted.length})
                        </button>
                    </div>
                </div>
                {ticketViewTab === 'available' ? (
                    <div className="bg-black/20 border border-white/10 rounded-xl p-3">
                        {availableTickets.length === 0 ? (
                            <p className="text-[11px] text-gray-400">No hay números disponibles.</p>
                        ) : (
                            <div className="max-h-44 overflow-y-auto live-scroll pr-1 grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                                {availableTickets.map((n) => (
                                    <span key={`available-${n}`} className="text-[10px] text-indigo-200 bg-indigo-500/10 border border-indigo-400/20 rounded-md px-2 py-1 text-center font-bold">
                                        #{n}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="bg-black/20 border border-white/10 rounded-xl p-3">
                        <div className="mb-2.5">
                            <input
                                value={soldSearch}
                                onChange={(e) => setSoldSearch(e.target.value)}
                                placeholder="Buscar por nombre..."
                                className="w-full bg-black/35 border border-white/15 rounded-lg px-2.5 py-2 text-white text-[11px] outline-none"
                            />
                        </div>
                        {soldTicketsSorted.length === 0 ? (
                            <p className="text-[11px] text-gray-400">Aún no hay boletos comprados.</p>
                        ) : soldTicketsFiltered.length === 0 ? (
                            <p className="text-[11px] text-gray-400">No hay resultados para esa búsqueda.</p>
                        ) : (
                            <div className="max-h-52 overflow-y-auto live-scroll pr-1 space-y-1.5">
                                {soldTicketsFiltered.map((t) => (
                                    <div key={`sold-${t.ticket_number}`} className="flex items-center justify-between gap-2 text-[11px] bg-white/5 border border-white/10 rounded-lg px-2 py-1.5">
                                        <span className="text-white font-black shrink-0">#{fmtTicket(t.ticket_number)}</span>
                                        <span className="text-gray-300 truncate flex-1">{t.buyer_name}</span>
                                        <span className="text-gray-500 shrink-0 text-[10px]">{fmtTicketTime(t.created_at) || '--:--'}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="bg-white/5 border border-white/5 rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-white text-xs font-black uppercase tracking-widest flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-yellow-500" /> Sorteo Final
                    </h4>
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-bold text-indigo-400 bg-indigo-400/10 px-2 py-1 rounded-full">{tickets.length} ventas</span>
                        <button
                            type="button"
                            onClick={() => void loadTickets()}
                            className="text-[10px] font-black uppercase tracking-wide text-amber-200/90 hover:text-amber-100 border border-amber-500/30 rounded-lg px-2 py-1 bg-amber-950/40"
                            title="Sincronizar lista de boletos vendidos"
                        >
                            Actualizar
                        </button>
                    </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed rounded-xl border border-cyan-500/20 bg-cyan-950/20 px-3 py-2.5">
                    <span className="font-black uppercase tracking-wide text-cyan-200/95">Sorteo al público (bolas, lista y logos):</span>{' '}
                    arriba abre el menú desplegable <strong className="text-white">Panel de rifa</strong> (o &quot;Elegir herramienta&quot; en móvil), elige{' '}
                    <strong className="text-white">Sorteo</strong> y luego la vista para los espectadores. El botón de abajo te lleva directo a esa pestaña.
                </p>
                {onOpenSorteoTab && (
                    <button
                        type="button"
                        onClick={onOpenSorteoTab}
                        className="w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest border-2 border-cyan-400/50 bg-cyan-600/25 text-cyan-100 hover:bg-cyan-500/30 hover:border-cyan-300/60 transition-colors active:scale-[0.99]"
                    >
                        Ir a pestaña Sorteo
                    </button>
                )}
                {rifaTicketsError && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-100/95 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <span className="min-w-0">{rifaTicketsError}</span>
                        <button
                            type="button"
                            onClick={() => void loadTickets()}
                            className="shrink-0 text-[10px] font-black uppercase text-amber-950 bg-amber-300/90 hover:bg-amber-200 rounded-md px-2.5 py-1"
                        >
                            Reintentar
                        </button>
                    </div>
                )}
                {!rifaTicketsError && tickets.length === 0 && (
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                        El sorteo se habilita cuando haya al menos un boleto vendido o importado (CSV). Si acabas de vender, pulsa Actualizar o espera unos segundos.
                    </p>
                )}

                {winner ? (
                    <div className="bg-yellow-500/10 border border-yellow-400/30 rounded-xl p-5 text-center">
                        <Sparkles className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
                        <p className="text-[10px] text-yellow-400 font-bold uppercase tracking-widest">¡Ganador Elegido!</p>
                        <p className="text-xl text-white font-black my-1 uppercase">{winner.buyer_name}</p>
                        <p className="text-xs text-gray-500 font-mono">Boleto #{fmtTicket(winner.ticket_number)}</p>
                        <button onClick={() => setWinner(null)} className="mt-4 text-[9px] text-gray-600 hover:text-white font-bold uppercase transition-colors">Volver a sortear</button>
                    </div>
                ) : (
                    <button 
                        onClick={handleDraw} 
                        disabled={drawing || tickets.length === 0}
                        className={`w-full py-5 rounded-2xl flex flex-col items-center justify-center gap-2 transition-all ${drawing ? 'bg-yellow-600 animate-pulse' : 'bg-gradient-to-br from-yellow-600 to-amber-600 hover:from-yellow-500 hover:to-amber-500 shadow-lg shadow-yellow-600/20'} disabled:grayscale disabled:opacity-40`}
                    >
                        <Zap className={`w-5 h-5 text-white ${drawing ? 'animate-bounce' : ''}`} />
                        <span className="text-white text-[11px] font-black tracking-[0.2em] uppercase">
                            {drawing ? 'SORTEANDO GANADOR...' : 'LANZAR SORTEO'}
                        </span>
                    </button>
                )}
            </div>
        </div>
    );
}

// ── Viewer: Podcast Tools ────────────────────────────────────────────────────
function ViewerPodcastTools({ onCheckout }: { onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void }) {
    const [shoutoutName, setShoutoutName] = useState('');
    const [shoutoutSent, setShoutoutSent] = useState(false);
    const [queuePosition, setQueuePosition] = useState(0);
    return (
        <div className="relative rounded-2xl overflow-hidden border border-orange-500/15">
        <div className="space-y-3 p-2">
            <>
            {/* Audio Mode Badge */}
            <div className="flex items-center gap-2 bg-orange-500/10 border border-orange-500/20 rounded-xl px-3 py-2">
                <Headphones className="w-4 h-4 text-orange-400" />
                <span className="text-orange-300 text-xs font-semibold">Audio activo en segundo plano</span>
            </div>
            {/* Pizarra de Saludos */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2"><MessageCircle className="w-3.5 h-3.5 text-orange-400" /> Saludos al Aire <span className="text-orange-400 text-[10px]">$50 MXN</span></h4>
                {shoutoutSent ? (
                    <div className="text-center py-3">
                        <p className="text-orange-400 text-sm font-bold">🎙️ Estás en la fila</p>
                        <p className="text-white text-2xl font-black mt-1"># {queuePosition}</p>
                        <p className="text-gray-400 text-[10px] mt-1">El locutor te mencionará pronto</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <input value={shoutoutName} onChange={e => setShoutoutName(e.target.value)} placeholder="Tu nombre o mensaje..."
                            className="w-full bg-gray-800 text-white text-xs rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-orange-500" />
                        <button onClick={() => {
                            if (shoutoutName.trim()) {
                                setShoutoutSent(true);
                                setQueuePosition(Math.floor(Math.random() * 5) + 1);
                                onCheckout({ name: 'Saludo al aire', price: 50, description: `Saludo para: ${shoutoutName}` });
                            }
                        }} className="w-full bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold py-2.5 rounded-lg transition-all active:scale-95">
                            🎤 Enviar Saludo · $50
                        </button>
                    </div>
                )}
            </div>
            </>
        </div>
        </div>
    );
}

const MAX_VIEWER_GIFT_UNITS = 999;

function maxViewerGiftQtyLive(unitPrice: number, balance: number | null): number {
    const u = Math.max(1, Math.floor(unitPrice));
    const cap = Math.min(MAX_VIEWER_GIFT_UNITS, Math.floor(GOCOINS_GIFT_MAX / u));
    if (balance == null || !Number.isFinite(balance)) return Math.max(1, cap);
    if (balance < u) return 0;
    return Math.max(1, Math.min(cap, Math.floor(balance / u)));
}

/** Misión global (`live_sessions`): lectura pública vía `/api/live/mission` + Realtime (mismo origen que StreamerToolbar). */
type ViewerGlobalMissionState = {
    missionText: string | null;
    missionGoal: number | null;
    missionReward: string | null;
    missionActive: boolean;
    progress: number;
    goal: number;
};

/** Alineado con `/api/live/mission`: no usar `=== true` (Postgres/JSON puede mandar 1 o "t"). */
function parseMissionActivePayload(v: unknown): boolean {
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v === 1;
    if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        return s === 'true' || s === 't' || s === '1' || s === 'yes';
    }
    return Boolean(v);
}

function useViewerGlobalMission(sessionId: string | undefined, enabled: boolean): ViewerGlobalMissionState {
    const [missionText, setMissionText] = useState<string | null>(null);
    const [missionGoal, setMissionGoal] = useState<number | null>(null);
    const [missionReward, setMissionReward] = useState<string | null>(null);
    const [missionActive, setMissionActive] = useState(false);
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        if (!sessionId || !enabled) return;
        let cancelled = false;

        const applyMissionJson = (j: Record<string, unknown>) => {
            if (j.ok === false || (typeof j.error === 'string' && j.error.length > 0)) return;
            if (j.ok !== true && !Object.prototype.hasOwnProperty.call(j, 'mission_active') && !Object.prototype.hasOwnProperty.call(j, 'mission_text')) return;
            setMissionText(typeof j.mission_text === 'string' ? j.mission_text : null);
            const g = j.mission_goal;
            if (typeof g === 'number' && Number.isFinite(g)) setMissionGoal(g);
            else if (typeof g === 'string' && Number.isFinite(Number(g))) setMissionGoal(Number(g));
            else setMissionGoal(null);
            setMissionReward(typeof j.mission_reward === 'string' ? j.mission_reward : null);
            setMissionActive(parseMissionActivePayload(j.mission_active));
        };

        const loadMission = async () => {
            try {
                const res = await fetch(`/api/live/mission?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
                const j = (await res.json()) as Record<string, unknown>;
                if (!res.ok || cancelled) return;
                applyMissionJson(j);
            } catch {
                /* noop */
            }
        };

        const loadGiftsTotal = async () => {
            try {
                const res = await fetch(`/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
                const d = (await res.json()) as { ok?: boolean; gifts?: { price?: number }[] };
                if (!res.ok || cancelled || !d?.ok || !Array.isArray(d.gifts)) return;
                const total = d.gifts.reduce((acc, g) => acc + (Number(g?.price) || 0), 0);
                setProgress(total);
            } catch {
                /* noop */
            }
        };

        void loadMission();
        void loadGiftsTotal();

        const chSession = supabaseLiveBrowser
            .channel(`viewer-global-mission:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (payload) => {
                    const n = payload.new as Record<string, unknown>;
                    if (typeof n.mission_text === 'string') setMissionText(n.mission_text);
                    else if (n.mission_text === null) setMissionText(null);
                    if (typeof n.mission_goal === 'number' && Number.isFinite(n.mission_goal)) setMissionGoal(n.mission_goal);
                    else if (n.mission_goal === null) setMissionGoal(null);
                    if (typeof n.mission_reward === 'string') setMissionReward(n.mission_reward);
                    else if (n.mission_reward === null) setMissionReward(null);
                    if (Object.prototype.hasOwnProperty.call(n, 'mission_active')) {
                        setMissionActive(parseMissionActivePayload(n.mission_active));
                    }
                },
            )
            .subscribe();

        const chGifts = supabaseLiveBrowser
            .channel(`viewer-global-mission-gifts:${sessionId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'live_gift_events',
                    filter: `session_id=eq.${sessionId}`,
                },
                (payload) => {
                    const tx = payload.new as { status?: string; coins?: number };
                    if (tx?.status === 'ok') {
                        setProgress((p) => p + (tx.coins || 0));
                    }
                },
            )
            .subscribe();

        const pollMs = 8000;
        const pollId = window.setInterval(() => {
            void loadMission();
            void loadGiftsTotal();
        }, pollMs);

        return () => {
            cancelled = true;
            supabaseLiveBrowser.removeChannel(chSession);
            supabaseLiveBrowser.removeChannel(chGifts);
            window.clearInterval(pollId);
        };
    }, [sessionId, enabled]);

    const goal = Math.max(1, missionGoal != null && missionGoal > 0 ? missionGoal : 5000);
    return { missionText, missionGoal, missionReward, missionActive, progress, goal };
}

function ViewerMissionVideoOverlay({
    enabled,
    mission,
}: {
    enabled: boolean;
    mission: ViewerGlobalMissionState;
}) {
    if (!enabled || !mission.missionActive) return null;
    const pct = Math.min(100, (mission.progress / mission.goal) * 100);
    const remaining = Math.max(0, mission.goal - mission.progress);
    const desc =
        [mission.missionText?.trim(), mission.missionReward?.trim() ? `🎁 ${mission.missionReward.trim()}` : '']
            .filter(Boolean)
            .join(' ') || 'Misión comunitaria — apoya con GoCoins';

    return (
        <div
            className="pointer-events-none absolute left-2 right-2 top-[4.75rem] z-[85] mx-auto max-w-[min(100%,520px)] rounded-xl border border-white/15 bg-gradient-to-br from-purple-950/95 via-black/80 to-cyan-950/90 px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md sm:left-3 sm:right-3 sm:top-4 sm:mx-0 sm:max-w-none"
            role="status"
            aria-live="polite"
        >
            <div className="flex items-start gap-2">
                <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" aria-hidden />
                <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-black uppercase tracking-widest text-white/90">Misión global</p>
                    <p className="mt-0.5 line-clamp-3 text-[10px] leading-snug text-gray-200">{desc}</p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-white/10 bg-black/50">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-purple-500 via-cyan-500 to-emerald-500 transition-[width] duration-500"
                            style={{ width: `${pct}%` }}
                        />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[9px] font-bold tabular-nums text-white/85">
                        <span className="text-cyan-300">{mission.progress.toLocaleString('es-MX')} GC</span>
                        <span className="text-white/50">/ {mission.goal.toLocaleString('es-MX')} GC</span>
                    </div>
                    <p className="mt-0.5 text-center text-[8px] font-medium italic text-gray-500">
                        Faltan {remaining.toLocaleString('es-MX')} GC para la meta
                    </p>
                </div>
            </div>
        </div>
    );
}

// ── Viewer: Venta Live / Streamer Tools ──────────────────────────────────────
function ViewerVentaStreamerTools({
    products,
    sessionId,
    eventType,
    onCheckout,
    globalMission,
}: {
    products: { id: string; title: string; price: number; images: string[] }[];
    sessionId: string;
    eventType: string;
    onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void;
    /** Cuando el padre sincroniza misión (streamer/podcast espectador), respeta activación y textos de BD. */
    globalMission?: ViewerGlobalMissionState | null;
}) {
    const [cartCount, setCartCount] = useState(0);
    const [missionProgress, setMissionProgress] = useState(0);
    const [beneficenciaGoalMxn, setBeneficenciaGoalMxn] = useState<number | null>(null);
    const [metaFlash, setMetaFlash] = useState(false);
    const [userBalance, setUserBalance] = useState<number | null>(null);
    /** true = usuario no autenticado; el bridge exige Bearer y sin token no hay saldo */
    const [walletGuest, setWalletGuest] = useState(false);
    const [selectedGift, setSelectedGift] = useState<any>(null);
    const [giftSendQty, setGiftSendQty] = useState(1);
    const [giftMessage, setGiftMessage] = useState('');
    const [giftCatalog, setGiftCatalog] = useState<{ id: string; name: string; emoji: string; price_coins: number }[]>([]);
    const [giftCatalogLoading, setGiftCatalogLoading] = useState(true);
    const usesSyncedMission =
        (eventType === 'streamer' || eventType === 'podcast') && globalMission != null;
    const showGiftMissionCard =
        eventType === 'beneficencia' || !usesSyncedMission || Boolean(globalMission?.missionActive);
    const displayMissionProgress =
        usesSyncedMission && globalMission ? globalMission.progress : missionProgress;
    const resolvedMissionGoal =
        eventType === 'beneficencia'
            ? beneficenciaGoalMxn && beneficenciaGoalMxn > 0
                ? beneficenciaGoalMxn
                : 5000
            : usesSyncedMission && globalMission
              ? globalMission.goal
              : 5000;
    const isGiftLiveMode = eventType === 'streamer' || eventType === 'podcast' || eventType === 'beneficencia' || eventType === 'rifa';

    const fetchBalance = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) {
                setWalletGuest(true);
                setUserBalance(null);
                return;
            }
            setWalletGuest(false);
            const r = await fetch('/api/wallet/gocoins', {
                credentials: 'include',
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const d = await r.json();
            if (d.ok) setUserBalance(typeof d.balance === 'number' ? d.balance : Number(d.balance) || 0);
        } catch (e) {
            console.error('[Gifts] GoCoins balance fetch fail:', e);
        }
    }, []);

    useEffect(() => {
        const handler = () => fetchBalance();
        window.addEventListener('wallet-balance-changed', handler);
        window.addEventListener('gocoins-balance-changed', handler);
        return () => {
            window.removeEventListener('wallet-balance-changed', handler);
            window.removeEventListener('gocoins-balance-changed', handler);
        };
    }, [fetchBalance]);

    useEffect(() => {
        if (!sessionId) return;

        let cancelled = false;

        const applyGiftsPayload = (data: unknown) => {
            const d = data as { ok?: boolean; gifts?: { price?: number }[] } | null;
            if (!d?.ok || !Array.isArray(d.gifts)) return;
            const total = d.gifts.reduce((acc, g) => acc + (Number(g?.price) || 0), 0);
            setMissionProgress(total);
        };

        const loadGiftsTotal = async () => {
            try {
                const res = await fetch(`/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
                if (!res.ok || cancelled) return;
                applyGiftsPayload(await res.json());
            } catch {
                /* noop */
            }
        };

        const loadBeneficenciaGoal = async () => {
            if (eventType !== 'beneficencia') return;
            try {
                const r = await fetch(
                    `/api/live/beneficencia-session?session_id=${encodeURIComponent(sessionId)}`,
                    { cache: 'no-store' }
                );
                if (!r.ok || cancelled) return;
                const data = (await r.json()) as { beneficencia_goal_mxn?: unknown };
                if (cancelled) return;
                const raw = data.beneficencia_goal_mxn;
                const g = raw != null && raw !== '' ? Number(raw) : NaN;
                if (Number.isFinite(g) && g > 0) setBeneficenciaGoalMxn(g);
            } catch {
                /* noop */
            }
        };

        if (isGiftLiveMode) {
            void loadGiftsTotal();
            if (eventType === 'beneficencia') void loadBeneficenciaGoal();
        }

        fetchBalance();

        /** Mismo cliente que CAUSA / proyecto Live con JWT en navegador (supabaseLive sin sesión fallaba en móvil). */
        const channel = supabaseLiveBrowser
            .channel(`viewer-gifts-${sessionId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'live_gift_events',
                filter: `session_id=eq.${sessionId}`
            }, (payload) => {
                const tx = payload.new as { status?: string; coins?: number };
                if (tx?.status === 'ok' && isGiftLiveMode) {
                    setMissionProgress(prev => prev + (tx.coins || 0));
                    setMetaFlash(true);
                    window.setTimeout(() => setMetaFlash(false), 700);
                }
            })
            .subscribe();

        const goalChannel = eventType === 'beneficencia'
            ? supabaseLiveBrowser
                .channel(`benef-goal-viewer:${sessionId}`)
                .on(
                    'postgres_changes',
                    { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                    (payload) => {
                        const n = payload.new as { beneficencia_goal_mxn?: unknown };
                        const g = Number(n?.beneficencia_goal_mxn ?? NaN);
                        if (Number.isFinite(g) && g > 0) setBeneficenciaGoalMxn(g);
                    }
                )
                .subscribe()
            : null;

        const pollMs = 6500;
        const pollId =
            isGiftLiveMode
                ? window.setInterval(() => {
                      void loadGiftsTotal();
                      if (eventType === 'beneficencia') void loadBeneficenciaGoal();
                  }, pollMs)
                : 0;

        const onVisibility = () => {
            if (document.visibilityState !== 'visible' || !isGiftLiveMode) return;
            void loadGiftsTotal();
            if (eventType === 'beneficencia') void loadBeneficenciaGoal();
        };
        document.addEventListener('visibilitychange', onVisibility);

        setGiftCatalogLoading(true);
        fetch('/api/live/gift-catalog', { cache: 'no-store' })
            .then(r => r.json())
            .then(d => {
                if (d?.ok) setGiftCatalog(Array.isArray(d.gifts) ? d.gifts : []);
                else console.warn('[GiftCatalog] API no ok:', d?.error || d);
            })
            .catch((e) => console.warn('[GiftCatalog] fetch failed:', e))
            .finally(() => setGiftCatalogLoading(false));

        return () => {
            cancelled = true;
            supabaseLiveBrowser.removeChannel(channel);
            if (goalChannel) supabaseLiveBrowser.removeChannel(goalChannel);
            if (pollId) window.clearInterval(pollId);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [sessionId, eventType, isGiftLiveMode]);

    useEffect(() => {
        if (!selectedGift?.price) return;
        const unit = Math.max(1, Math.floor(Number(selectedGift.price)));
        const maxQ = maxViewerGiftQtyLive(unit, userBalance);
        setGiftSendQty((q) => {
            if (maxQ < 1) return Math.max(1, q);
            return Math.min(Math.max(1, q), maxQ);
        });
    }, [selectedGift?.giftId, selectedGift?.price, userBalance]);

    const selGiftUnit = selectedGift ? Math.max(1, Math.floor(Number(selectedGift.price))) : 0;
    const selGiftMaxQ = selectedGift && selGiftUnit > 0 ? maxViewerGiftQtyLive(selGiftUnit, userBalance) : 0;
    const selGiftCanSend = Boolean(selectedGift) && selGiftMaxQ >= 1 && giftSendQty >= 1 && giftSendQty <= selGiftMaxQ;

    return (
        <div className="space-y-3">
            {/* Mission Bar (Streamer / Podcast radio) o CTA de apoyo (resto de lives) */}
            {eventType !== 'rifa' && (
                isGiftLiveMode ? (
                    showGiftMissionCard ? (
                    <motion.div 
                        initial={false}
                        animate={{ 
                            boxShadow: metaFlash 
                                ? (eventType === 'beneficencia' ? '0 0 22px rgba(251,113,133,0.28), 0 0 36px rgba(45,212,191,0.08)' : '0 0 40px rgba(244,63,94,0.45)')
                                : (eventType === 'beneficencia' ? ['0 0 10px rgba(244,63,94,0.10)', '0 0 18px rgba(45,212,191,0.08)', '0 0 10px rgba(244,63,94,0.10)'] : '0 0 0px rgba(0,0,0,0)'),
                            borderColor: metaFlash ? (eventType === 'beneficencia' ? 'rgba(255,255,255,0.22)' : 'rgba(244,63,94,0.8)') : (eventType === 'beneficencia' ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.05)')
                        }}
                        transition={{ 
                            boxShadow: { duration: metaFlash ? 0.26 : 5.5, repeat: metaFlash ? 0 : Infinity, ease: 'easeInOut' },
                            borderColor: { duration: 0.4 }
                        }}
                        className={`rounded-xl relative overflow-hidden group shadow-2xl ${eventType === 'beneficencia' ? '' : 'p-3 border bg-gradient-to-br from-rose-900/90 to-rose-950/95 backdrop-blur-md'}`}
                    >
                        {eventType === 'beneficencia' && (
                            <>
                                <motion.div
                                    aria-hidden
                                    className="absolute inset-0 rounded-xl"
                                    style={{
                                        background:
                                            'linear-gradient(118deg, rgba(251,113,133,0.42), rgba(192,132,252,0.32), rgba(45,212,191,0.34), rgba(251,113,133,0.42))',
                                        backgroundSize: '240% 240%',
                                    }}
                                    animate={{
                                        backgroundPosition: metaFlash ? ['38% 42%', '62% 58%', '38% 42%'] : ['0% 48%', '100% 52%', '0% 48%'],
                                    }}
                                    transition={{
                                        duration: metaFlash ? 1.1 : 14,
                                        repeat: Infinity,
                                        ease: 'easeInOut',
                                    }}
                                />
                                <div className="absolute inset-[2px] rounded-[10px] bg-gradient-to-br from-red-950/98 via-red-900/96 to-zinc-950/98 backdrop-blur-md z-[1] border border-white/10" />
                            </>
                        )}
                        {eventType === 'beneficencia' && (
                            <motion.div 
                                animate={{ opacity: [0.08, 0.18, 0.08] }}
                                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                                className="absolute inset-0 z-[1] bg-gradient-to-r from-rose-500/10 via-transparent to-teal-400/8 blur-2xl pointer-events-none" 
                            />
                        )}

                        <div className={`relative z-10 ${eventType === 'beneficencia' ? 'p-3' : ''}`}>
                        <h4 className="text-white text-xs font-bold flex items-center gap-2 mb-2 relative z-10 drop-shadow-sm">
                            <motion.div
                                animate={eventType === 'beneficencia' ? { scale: [1, 1.05, 1], filter: ['drop-shadow(0 0 2px rgba(255,255,255,0.2))', 'drop-shadow(0 0 6px rgba(251,113,133,0.35))', 'drop-shadow(0 0 2px rgba(255,255,255,0.2))'] } : {}}
                                transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                            >
                                <Heart className={`w-3.5 h-3.5 ${eventType === 'beneficencia' ? 'text-white fill-white/90' : 'text-cyan-400'}`} />
                            </motion.div>
                            <span className={eventType === 'beneficencia' ? 'text-white tracking-wide' : ''}>
                                {eventType === 'beneficencia' ? 'META BENÉFICA EN VIVO' : usesSyncedMission ? 'Misión Global' : 'Misión Comunitaria'}
                            </span>
                        </h4>

                        <p className={`text-[10px] mb-2 leading-tight relative z-10 ${eventType === 'beneficencia' ? 'text-white/65' : 'text-gray-400'}`}>
                            {eventType === 'beneficencia'
                                ? 'Tu apoyo transforma vidas. ¡Cada donación nos acerca más!'
                                : usesSyncedMission && globalMission?.missionText?.trim()
                                  ? `${globalMission.missionText.trim()}${globalMission.missionReward?.trim() ? ` 🎁 ${globalMission.missionReward.trim()}` : ''}`
                                  : 'Si llegamos a $5,000 → ¡Sorteo exclusivo!'}
                        </p>

                        <div className={`relative w-full h-4 rounded-full overflow-hidden shadow-inner ${eventType === 'beneficencia' ? 'bg-black/55 border border-white/15' : 'bg-black/50 border border-white/10'}`}>
                            {/* Progressive Fill */}
                            <motion.div
                                className={`h-full rounded-full relative overflow-hidden ${eventType === 'beneficencia' ? '' : 'bg-gradient-to-r from-cyan-500 to-emerald-500'}`}
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.min(100, (displayMissionProgress / resolvedMissionGoal) * 100)}%` }}
                                transition={{ type: 'spring', stiffness: 42, damping: 18 }}
                            >
                                {eventType === 'beneficencia' ? (
                                    <>
                                        <div className="absolute inset-0 bg-gradient-to-r from-rose-900 via-rose-500 to-amber-50/95" />
                                        <motion.div
                                            className="absolute inset-0 opacity-[0.5]"
                                            style={{
                                                background:
                                                    'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.2) 50%, transparent 100%)',
                                                backgroundSize: '170% 100%',
                                            }}
                                            animate={{ backgroundPosition: ['0% 0%', '100% 0%'] }}
                                            transition={{ duration: 4.5, repeat: Infinity, ease: 'linear' }}
                                        />
                                    </>
                                ) : null}
                                {/* Metallic Liquid Sweep */}
                                <motion.div
                                    className="absolute inset-0 w-full"
                                    style={{ 
                                        background: eventType === 'beneficencia'
                                            ? 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0) 25%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 75%, transparent 100%)'
                                            : 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0) 20%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0) 80%, transparent 100%)',
                                        backgroundSize: '200% 100%'
                                    }}
                                    animate={{ backgroundPosition: ['200% 0%', '-200% 0%'] }}
                                    transition={{ duration: 4.5, repeat: Infinity, ease: 'linear' }}
                                />
                                
                                {/* Sparkle effect on progress head */}
                                <motion.div 
                                    className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-full bg-white/28 blur-md rounded-full"
                                    animate={{ opacity: [0.12, 0.38, 0.12], scaleY: [0.88, 1, 0.88] }}
                                    transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                                />
                            </motion.div>
                        </div>

                        <div className="flex justify-between items-center mt-1.5 relative z-10">
                            <span className={`text-[9px] font-medium uppercase tracking-tighter ${eventType === 'beneficencia' ? 'text-white/45' : 'text-gray-500'}`}>Progreso actual</span>
                            <p className="text-[11px] text-white font-black tabular-nums tracking-tight">
                                {eventType === 'beneficencia' ? (
                                    <>
                                        <span className="text-red-200">${displayMissionProgress.toLocaleString('es-MX')}</span>
                                        <span className="text-white/35 mx-1">/</span>
                                        <span className="text-white/75">${resolvedMissionGoal.toLocaleString('es-MX')}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="text-cyan-300">{displayMissionProgress.toLocaleString('es-MX')} GC</span>
                                        <span className="text-gray-600 mx-1">/</span>
                                        <span className="text-gray-400">{resolvedMissionGoal.toLocaleString('es-MX')} GC</span>
                                    </>
                                )}
                            </p>
                        </div>
                        </div>

                        {/* Invitation Glow Button-like area */}
                        {eventType === 'beneficencia' && (
                            <motion.div 
                                className="absolute inset-0 z-[2] bg-white/[0.03] opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity"
                                animate={{ opacity: [0, 0.04, 0] }}
                                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                            />
                        )}
                    </motion.div>
                    ) : (
                    <div className="bg-gradient-to-r from-pink-600/20 to-rose-600/10 border border-pink-500/30 rounded-xl p-3">
                        <p className="text-pink-200 text-[11px] font-bold flex items-center gap-2">
                            <Heart className="w-3.5 h-3.5 text-pink-400" />
                            {eventType === 'beneficencia'
                                ? '¡Apoya la causa! Tu donación con GoCoins marca la diferencia 💝'
                                : '¡Apoya al creador! Envía un regalo con GoCoins 💝'}
                        </p>
                        <p className="text-gray-400 text-[9px] mt-0.5">
                            {eventType === 'beneficencia'
                                ? 'Tu donación puede mostrarse en pantalla en vivo'
                                : 'Tu apoyo aparecerá en pantalla en vivo'}
                        </p>
                    </div>
                    )
                ) : (
                    <div className="bg-gradient-to-r from-pink-600/20 to-rose-600/10 border border-pink-500/30 rounded-xl p-3">
                        <p className="text-pink-200 text-[11px] font-bold flex items-center gap-2">
                            <Heart className="w-3.5 h-3.5 text-pink-400" />
                            {eventType === 'beneficencia'
                                ? '¡Apoya la causa! Tu donación con GoCoins marca la diferencia 💝'
                                : '¡Apoya al creador! Envía un regalo con GoCoins 💝'}
                        </p>
                        <p className="text-gray-400 text-[9px] mt-0.5">
                            {eventType === 'beneficencia'
                                ? 'Tu donación puede mostrarse en pantalla en vivo'
                                : 'Tu apoyo aparecerá en pantalla en vivo'}
                        </p>
                    </div>
                )
            )}
            {/* TikTok Style Gifts Panel - Disponible para todos */}
            <div className="bg-gray-900/40 rounded-2xl border border-white/5 overflow-hidden">
                <div className="p-3 border-b border-white/5 flex items-center justify-between bg-white/5">
                    <h4 className="text-white text-xs font-bold flex items-center gap-2"><Gift className="w-3.5 h-3.5 text-pink-500" /> {eventType === 'beneficencia' ? 'Donaciones GoCoins' : 'Tienda de Regalos'}</h4>
                    {walletGuest ? (
                        <Link href="/login" className="text-[10px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2">
                            Inicia sesión para ver saldo
                        </Link>
                    ) : userBalance !== null ? (
                        <div className="flex flex-col items-end gap-0.5 text-right">
                            <span className="text-[10px] text-gray-400">Saldo GoCoins</span>
                            <span className="text-emerald-400 text-[11px] font-black tabular-nums">
                                {userBalance.toLocaleString('es-MX')} <span className="text-emerald-500/80 font-semibold">GC</span>
                            </span>
                        </div>
                    ) : null}
                </div>
                
                <div className="p-3">
                    {giftCatalogLoading && (
                        <p className="text-[10px] text-gray-500 text-center py-2 mb-2">Cargando catálogo de regalos…</p>
                    )}
                    {!giftCatalogLoading && giftCatalog.length === 0 && (
                        <p className="text-[10px] text-amber-200/90 text-center py-2 mb-2 rounded-lg bg-amber-950/40 border border-amber-500/20">
                            No hay regalos en el catálogo. En el proyecto Supabase Live, la tabla <span className="font-mono">gift_catalog</span> debe tener filas activas (o ejecutar el seed del esquema).
                        </p>
                    )}
                    <div className="grid grid-cols-4 gap-2 mb-3">
                        {giftCatalog.map(g => (
                            <button key={g.id}
                                onClick={() => {
                                    setSelectedGift({ giftId: g.id, emoji: g.emoji, name: g.name, price: g.price_coins });
                                    setGiftSendQty(1);
                                }}
                                className={`flex flex-col items-center gap-1 rounded-xl p-2 transition-all active:scale-95 border ${
                                    selectedGift?.giftId === g.id 
                                        ? 'bg-pink-500/20 border-pink-500 shadow-[0_0_15px_rgba(233,30,99,0.3)] scale-105' 
                                        : 'bg-white/5 border-transparent hover:bg-white/10'
                                }`}>
                                <span className="text-2xl drop-shadow-md">{g.emoji}</span>
                                <span className="text-white text-[9px] font-medium truncate w-full text-center">{g.name}</span>
                                <div className="flex items-center gap-0.5 mt-0.5">
                                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                                    <span className="text-emerald-400 text-[9px] font-black">{g.price_coins} GC</span>
                                </div>
                            </button>
                        ))}
                    </div>

                    {selectedGift && (
                        <div className="mb-3 rounded-xl border border-pink-500/25 bg-black/35 px-3 py-2.5 space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-pink-300/90">Cantidad</p>
                            <div className="flex items-center justify-center gap-3">
                                <button
                                    type="button"
                                    disabled={giftSendQty <= 1}
                                    onClick={() => setGiftSendQty((q) => Math.max(1, q - 1))}
                                    className="h-9 w-9 rounded-lg border border-white/15 bg-white/10 text-lg font-bold text-white hover:bg-white/15 disabled:opacity-40"
                                    aria-label="Menos una unidad"
                                >
                                    −
                                </button>
                                <div className="text-center min-w-[3rem]">
                                    <p className="text-xl font-black tabular-nums text-white">{giftSendQty}</p>
                                    <p className="text-[9px] text-gray-500 font-bold uppercase">uds.</p>
                                </div>
                                <button
                                    type="button"
                                    disabled={!selGiftCanSend || giftSendQty >= selGiftMaxQ}
                                    onClick={() => setGiftSendQty((q) => Math.min(selGiftMaxQ, q + 1))}
                                    className="h-9 w-9 rounded-lg border border-white/15 bg-white/10 text-lg font-bold text-white hover:bg-white/15 disabled:opacity-40"
                                    aria-label="Más una unidad"
                                >
                                    +
                                </button>
                            </div>
                            <p className="text-center text-[11px] text-emerald-400 font-black">
                                Total {(selGiftUnit * giftSendQty).toLocaleString('es-MX')} GC
                            </p>
                            {selGiftMaxQ >= 1 && (
                                <p className="text-center text-[9px] text-gray-500">Máx. {selGiftMaxQ.toLocaleString('es-MX')} con tu saldo</p>
                            )}
                            {selGiftMaxQ < 1 && (
                                <p className="text-center text-[10px] text-amber-300/90">Saldo insuficiente para este regalo.</p>
                            )}
                        </div>
                    )}

                    {/* 💬 Mensaje en pantalla (Super Chat) */}
                    <div className="mb-3">
                        <label className="text-[10px] text-gray-400 font-bold mb-1 block">💬 Envía un mensaje {(eventType === 'podcast' || eventType === 'beneficencia') ? 'al locutor' : (eventType === 'rifa' ? 'al anfitrión' : 'al streamer')}</label>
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
                            <Wallet className="w-3.5 h-3.5 text-emerald-500" /> GoCoins
                        </Link>
                        <button 
                            disabled={!selGiftCanSend}
                            onClick={() => {
                                if (selectedGift && selGiftCanSend) {
                                    const unit = Math.max(1, Math.floor(Number(selectedGift.price)));
                                    const q = Math.min(selGiftMaxQ, Math.max(1, giftSendQty));
                                    onCheckout({
                                        ...selectedGift,
                                        price: unit * q,
                                        giftQuantity: q,
                                        giftUnitPrice: unit,
                                        isGift: true,
                                        message: giftMessage.trim() || undefined,
                                    });
                                    setGiftMessage('');
                                }
                            }}
                            className="flex-1 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:opacity-50 disabled:grayscale text-white font-black text-xs py-2.5 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-pink-600/20 uppercase tracking-widest flex items-center justify-center gap-2">
                            {selectedGift
                                ? `Enviar ${selectedGift.name}${giftSendQty > 1 ? ` ×${giftSendQty}` : ''}`
                                : 'Elegir Regalo'}
                            {selectedGift && <Zap className="w-3.5 h-3.5 fill-current" />}
                        </button>
                    </div>
                </div>
            </div>
            {/* FOMO Products */}
            {products.length > 0 && (
                <div className="space-y-2">
                    {products.slice(0, 4).map((p, i) => (
                        <div key={p.id} className="flex gap-3 bg-white/5 rounded-xl p-2 border border-white/5 relative group">
                            {/* FOMO Badge */}
                            {i < 2 && <div className="absolute -top-1 -right-1 z-10 bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse">
                                {i === 0 ? '🔥 Solo quedan 2' : '⚡ 4 personas viendo'}
                            </div>}
                            <div className="w-14 h-14 rounded-lg overflow-hidden flex-shrink-0">
                                {p.images?.[0] ? <img src={p.images[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-gray-800" />}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-white text-xs font-semibold truncate">{p.title}</p>
                                <p className="text-red-400 text-sm font-black">${p.price.toLocaleString('es-MX')}</p>
                            </div>
                            <button onClick={() => { setCartCount(prev => prev + 1); }}
                                className="self-center bg-red-600 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg hover:bg-red-500 active:scale-95">
                                <ShoppingCart className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
            {/* Floating Cart Badge */}
            {cartCount > 0 && (
                <div className="sticky bottom-0 flex items-center justify-between bg-red-600 rounded-xl px-4 py-3 shadow-lg shadow-red-600/30">
                    <div className="flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4 text-white" />
                        <span className="text-white text-sm font-bold">{cartCount} artículos</span>
                    </div>
                    <button className="bg-white text-red-600 text-xs font-black px-4 py-1.5 rounded-lg">Pagar →</button>
                </div>
            )}
        </div>
    );
}

// ── Viewer: Servicio Tools ───────────────────────────────────────────────────
function ViewerServicioTools({ onCheckout }: { onCheckout: (item: { name: string; price: number; description?: string; link?: string }) => void }) {
    const [timeLeft] = useState(1800);
    const formatT = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return (
        <div className="space-y-3">
            <div className="bg-gradient-to-r from-blue-600/20 to-blue-500/10 border border-blue-500/30 rounded-xl p-3 text-center">
                <p className="text-blue-300 text-[10px] font-bold uppercase tracking-wider mb-1">Tu consulta</p>
                <p className="text-white text-2xl font-black font-mono">{formatT(timeLeft)}</p>
            </div>
            <button onClick={() => onCheckout({ name: 'Reagendar sesión', price: 0, description: 'Reservar próxima consulta' })}
                className="w-full flex items-center justify-center gap-2 bg-blue-600/20 border border-blue-500/30 text-blue-400 text-xs font-bold py-2.5 rounded-xl hover:bg-blue-600/30 transition-all">
                <CalendarPlus className="w-3.5 h-3.5" /> Agendar siguiente sesión
            </button>
            <button onClick={() => onCheckout({ name: 'Extender consulta +30min', price: 500, description: '30 min adicionales' })}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-xs font-bold py-2.5 rounded-xl hover:bg-blue-500 transition-all">
                <Plus className="w-3.5 h-3.5" /> Extender +30min · $500
            </button>
        </div>
    );
}

// ── Viewer: Beneficencia Tools ───────────────────────────────────────────────
function ViewerBeneficenciaTools({ onCheckout }: { onCheckout: (item: { name: string; price: number; description?: string; link?: string }) => void }) {
    const [goalCurrent] = useState(35000);
    const goalTarget = 100000;
    const quickAmounts = [50, 100, 200, 500, 1000];
    return (
        <div className="space-y-3">
            {/* Goal Thermometer */}
            <div className="bg-gradient-to-r from-rose-600/20 to-pink-600/10 border border-rose-500/30 rounded-xl p-3">
                <h4 className="text-rose-300 text-xs font-bold flex items-center gap-2 mb-2"><Heart className="w-3.5 h-3.5" /> Causa: Reforestación MX</h4>
                <div className="relative w-full h-4 bg-gray-800 rounded-full overflow-hidden mb-1">
                    <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500 to-pink-500 rounded-full transition-all" style={{ width: `${(goalCurrent / goalTarget) * 100}%` }} />
                </div>
                <div className="flex justify-between text-[10px]">
                    <span className="text-rose-400 font-bold">${goalCurrent.toLocaleString()}</span>
                    <span className="text-gray-500">Meta: ${goalTarget.toLocaleString()}</span>
                </div>
            </div>
            {/* Quick Donate */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                <h4 className="text-white text-xs font-bold mb-2">Dona ahora</h4>
                <div className="grid grid-cols-3 gap-1.5">
                    {quickAmounts.map(a => (
                        <button key={a} onClick={() => onCheckout({ name: 'Donación', price: a, description: `Donación de $${a} MXN` })}
                            className={`py-2 rounded-xl text-sm font-bold transition-all active:scale-95 ${a >= 500 ? 'bg-gradient-to-r from-amber-600 to-yellow-500 text-white' : 'bg-white/10 text-white hover:bg-rose-500/20'}`}>
                            ${a}
                        </button>
                    ))}
                    <button onClick={() => onCheckout({ name: 'Donación personalizada', price: 0, description: 'Monto personalizado' })}
                        className="py-2 rounded-xl text-sm font-bold bg-white/5 text-gray-400 hover:bg-white/10">
                        Otro
                    </button>
                </div>
                <p className="text-[10px] text-amber-400 mt-2 flex items-center gap-1"><Crown className="w-3 h-3" /> Donaciones de $500+ desbloquean beneficios VIP</p>
            </div>
        </div>
    );
}

// ── Conversion Widget Floating Banner ─────────────────────────────────────────
function ConversionBannerOverlay({ data, onClose, onPurchase }: {
    data: { name: string; price: number; description: string; link?: string };
    onClose: () => void;
    onPurchase: () => void;
}) {
    return (
        <div className="bg-gradient-to-br from-gray-900/95 to-black/95 backdrop-blur-xl border border-yellow-500/30 rounded-2xl p-4 shadow-2xl relative group overflow-hidden">
            {/* Ambient glow - added pointer-events-none to prevent blocking the close button */}
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-yellow-500/10 rounded-full blur-3xl group-hover:bg-yellow-500/20 transition-all duration-700 pointer-events-none" />

            <button onClick={onClose} className="absolute top-2 right-2 p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-gray-500 hover:text-white transition-all z-[20]">
                <X className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-yellow-500/20 rounded-xl flex items-center justify-center shrink-0 border border-yellow-500/20 shadow-lg shadow-yellow-500/10">
                    <Award className="w-6 h-6 text-yellow-500" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] font-black text-yellow-500 uppercase tracking-widest px-1.5 py-0.5 bg-yellow-500/10 rounded">Oferta Especial</span>
                    </div>
                    <h4 className="text-white font-black text-sm truncate leading-tight">{data.name || 'Producto Exclusivo'}</h4>
                    <p className="text-gray-400 text-[10px] line-clamp-2 mt-1 leading-relaxed">{data.description || '¡Aprovecha esta oportunidad única durante el live!'}</p>

                    <div className="flex items-center justify-between mt-3 gap-3">
                        <div className="flex flex-col">
                            <span className="text-[9px] text-gray-500 uppercase font-black tracking-tighter">Precio de Hoy</span>
                            <span className="text-xl font-black text-white">${data.price?.toLocaleString()} <span className="text-[10px] font-medium text-gray-500">MXN</span></span>
                        </div>
                        <button
                            onClick={onPurchase}
                            className="bg-yellow-500 hover:bg-yellow-400 text-black px-4 py-2 rounded-xl font-black text-xs transition-all active:scale-95 shadow-lg shadow-yellow-500/20 uppercase"
                        >
                            Comprar →
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Espectadores (sidebar): causa y meta — GET vía API (admin Live) + realtime en cliente Live del navegador. */
function ViewerBeneficenciaCausaCard({ sessionId }: { sessionId: string }) {
    const [causeText, setCauseText] = useState<string | null>(null);
    const [goalMxn, setGoalMxn] = useState<number | null>(null);
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const r = await fetch(
                    `/api/live/beneficencia-session?session_id=${encodeURIComponent(sessionId)}`
                );
                if (!r.ok || cancelled) return;
                const data = (await r.json()) as {
                    beneficencia_cause_text?: string | null;
                    beneficencia_goal_mxn?: unknown;
                };
                if (cancelled) return;
                setCauseText(data.beneficencia_cause_text ?? null);
                const g = data.beneficencia_goal_mxn;
                setGoalMxn(g != null && g !== '' ? Number(g) : null);
            } catch {
                /* noop */
            }
        };
        void load();
        const poll = window.setInterval(() => {
            void load();
        }, 6000);
        const ch = supabaseLiveBrowser
            .channel(`benef_cause:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (payload: { new: Record<string, unknown> }) => {
                    const n = payload.new;
                    if ('beneficencia_cause_text' in n) setCauseText((n.beneficencia_cause_text as string) ?? null);
                    if ('beneficencia_goal_mxn' in n) {
                        const g = n.beneficencia_goal_mxn;
                        setGoalMxn(g != null && g !== '' ? Number(g) : null);
                    }
                }
            )
            .subscribe();
        return () => {
            cancelled = true;
            window.clearInterval(poll);
            supabaseLiveBrowser.removeChannel(ch);
        };
    }, [sessionId]);
    return (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 space-y-2 mb-3">
            <h4 className="text-[10px] font-black text-rose-300 uppercase tracking-widest flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" /> CAUSA
            </h4>
            {causeText?.trim() ? (
                <p className="text-xs text-white/90 leading-relaxed whitespace-pre-wrap">{causeText}</p>
            ) : (
                <p className="text-[11px] text-gray-500 italic">El anfitrión aún no ha publicado la descripción de la causa.</p>
            )}
            <div className="pt-2 border-t border-white/10">
                <p className="text-[9px] font-bold text-gray-500 uppercase">Meta (MXN)</p>
                {goalMxn != null && Number.isFinite(goalMxn) && goalMxn > 0 ? (
                    <p className="text-lg font-black text-rose-200 tabular-nums">
                        ${goalMxn.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </p>
                ) : (
                    <p className="text-[11px] text-gray-500">Sin meta publicada.</p>
                )}
            </div>
        </div>
    );
}

// ── Event-Specific Viewer Sidebar ────────────────────────────────────────────
function ViewerEventSidebar({ eventType, sessionId, products, cwData, onCheckout, omitBeneficenciaCausaCard, rifaLiveSession, loteria, bingo, currentUserId, currentUserName, surfaceTone = 'dark', viewerGlobalMission }: {
    eventType: string; sessionId: string;
    products: { id: string; title: string; price: number; images: string[] }[];
    cwData: { visible: boolean; name: string; price: number; description: string; link: string };
    onCheckout: (item: { id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean }) => void;
    /** En móvil beneficencia: pestaña CAUSA aparte; en Donaciones no repetir la tarjeta de causa */
    omitBeneficenciaCausaCard?: boolean;
    /** Rifa en barra lateral clara (escritorio tema claro). */
    surfaceTone?: 'dark' | 'light';
    /** Rifa: precio y event_config desde la sesión cargada por API (espectadores suelen no poder leer live_sessions por RLS). */
    rifaLiveSession?: { price?: number | null; event_config?: Record<string, unknown> | null } | null;
    /** Lotería: misma carta que el host en barra derecha */
    loteria?: { showBoard: boolean; currentCard: string | null; history?: number[]; maxPlayers?: number; players?: { id: string; name: string; status: 'pending'|'approved'}[]; hostIdentity?: string; registrationOpen?: boolean; cartonSeeds?: Record<string, number>; playerMarks?: Record<string, number[]>; gameMode?: 'full' | 'lines' | 'single'; winOrder?: string[]; prizes?: GamePrize[] } | null;
    /** Bingo: similar a Lotería; layoutMode = vista pública elegida por el host (sidebar vs pantalla completa, etc.) */
    bingo?: { showBoard: boolean; currentBall: number | null; history?: number[]; maxPlayers?: number; players?: { id: string; name: string; status: 'pending'|'approved'}[]; hostIdentity?: string; registrationOpen?: boolean; cartonSeeds?: Record<string, number>; playerMarks?: Record<string, number[]>; gameMode?: 'full' | 'lines' | 'single'; layoutMode?: HostUIState['bingoLayoutMode']; winOrder?: string[]; prizes?: GamePrize[] } | null;
    currentUserId?: string;
    currentUserName?: string;
    /** Misión global sincronizada (solo aplica en UI para streamer/podcast espectador). */
    viewerGlobalMission?: ViewerGlobalMissionState | null;
}) {
    const [rifaViewerTab, setRifaViewerTab] = useState<'boletera' | 'regalos'>('boletera');
    const et = normalizeLiveEventType(eventType) || eventType;
    const eventLabels: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
        masterclass: { label: 'Herramientas de Clase', icon: <BookOpen className="w-4 h-4" />, color: 'text-purple-400' },
        curso: { label: 'Herramientas de Subastas Live', icon: <BookOpen className="w-4 h-4" />, color: 'text-emerald-400' },
        concierto: { label: 'Merch & Hype', icon: <Music className="w-4 h-4" />, color: 'text-pink-400' },
        despacho: { label: 'Consulta Segura', icon: <Shield className="w-4 h-4" />, color: 'text-indigo-400' },
        rifa: { label: 'Boletera', icon: <Ticket className="w-4 h-4" />, color: 'text-sky-400' },
        podcast: { label: 'Radio Interactiva', icon: <Headphones className="w-4 h-4" />, color: 'text-orange-400' },
        'venta_live': { label: 'Tienda Live', icon: <ShoppingCart className="w-4 h-4" />, color: 'text-red-400' },
        streamer: { label: 'Stream Tools', icon: <Zap className="w-4 h-4" />, color: 'text-purple-400' },
        servicio: { label: 'Mi Consulta', icon: <Clock className="w-4 h-4" />, color: 'text-blue-400' },
        beneficencia: { label: 'Causa Benéfica', icon: <Heart className="w-4 h-4" />, color: 'text-rose-400' },
    };
    const info = eventLabels[et];
    if (!info) return null;
    /** Incluye jugadores en lista / aprobados aunque el host cierre inscripciones o aún no haya carta. */
    const showLoteriaSpectatorPanel =
        !!loteria &&
        (loteria.registrationOpen ||
            (loteria.showBoard && !!loteria.currentCard) ||
            (!!currentUserId && (loteria.players ?? []).some((p) => p.id === currentUserId)));
    /** Bingo: mostrar panel en barra aunque el host use vista gigante; si no, solo queda el stage y antes no se podía solicitar lugar con el juego ya iniciado. */
    const showBingoSpectatorPanel =
        !!bingo &&
        (bingo.registrationOpen ||
            (bingo.showBoard && !!bingo.currentBall) ||
            (!!currentUserId && (bingo.players ?? []).some((p) => p.id === currentUserId)));
    const showRifaBoletera = et !== 'rifa' || rifaViewerTab === 'boletera';
    const showRifaRegalosTab = et === 'rifa' && rifaViewerTab === 'regalos';
    const rifaBarLight = surfaceTone === 'light';
    return (
        <div className="p-3 space-y-1">
            {et === 'rifa' ? (
                <div
                    className={
                        rifaBarLight
                            ? 'mb-3 flex gap-2 rounded-xl border border-gray-200 bg-white p-1.5'
                            : 'mb-3 flex gap-1.5 rounded-xl border border-white/10 bg-gray-900 p-1 shadow-inner'
                    }
                >
                    <button
                        type="button"
                        onClick={() => setRifaViewerTab('boletera')}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-[10px] font-black uppercase tracking-wide transition-all sm:text-[11px] ${
                            rifaViewerTab === 'boletera'
                                ? rifaBarLight
                                    ? 'border border-cyan-700 bg-cyan-600 text-white'
                                    : 'bg-cyan-600 text-white shadow-lg shadow-cyan-900/50'
                                : rifaBarLight
                                  ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
                        }`}
                    >
                        <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        Boletera
                    </button>
                    <button
                        type="button"
                        onClick={() => setRifaViewerTab('regalos')}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-[10px] font-black uppercase tracking-wide transition-all sm:text-[11px] ${
                            rifaViewerTab === 'regalos'
                                ? rifaBarLight
                                    ? 'border border-fuchsia-800 bg-fuchsia-600 text-white'
                                    : 'bg-fuchsia-700 text-white shadow-lg shadow-fuchsia-950/50'
                                : rifaBarLight
                                  ? 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
                        }`}
                    >
                        <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        Menú regalos
                    </button>
                </div>
            ) : (
                <h3 className={`text-xs font-bold flex items-center gap-2 mb-3 ${info.color}`}>
                    {info.icon} {info.label}
                </h3>
            )}
            {showRifaRegalosTab && (
                <p className={`mb-2 -mt-1 px-0.5 text-[10px] ${rifaBarLight ? 'text-gray-600' : 'text-gray-500'}`}>
                    Regalos, donaciones y meta comunitaria — separado de la boletera y el juego.
                </p>
            )}
            {showRifaBoletera && (
            <>
            {(et === 'masterclass' || et === 'curso') && <ViewerMasterclassTools sessionId={sessionId} cwData={cwData} onCheckout={onCheckout} />}
            {et === 'concierto' && <ViewerConciertoTools products={products} onCheckout={onCheckout} />}
            {et === 'despacho' && <ViewerDespachoTools sessionId={sessionId} onCheckout={onCheckout} />}
            {showLoteriaSpectatorPanel && (
                <LoteriaSpectatorPanel 
                   currentCard={loteria.currentCard} 
                   history={loteria.history ?? []} 
                   maxPlayers={loteria.maxPlayers ?? 10}
                   players={loteria.players ?? []}
                   currentUserId={currentUserId ?? undefined}
                   currentUserName={currentUserName ?? undefined}
                   hostLivekitIdentity={loteria.hostIdentity}
                   registrationOpen={!!loteria.registrationOpen}
                   cartonSeeds={loteria.cartonSeeds}
                   playerMarks={loteria.playerMarks}
                   gameMode={loteria.gameMode ?? 'full'}
                   winOrder={loteria.winOrder ?? []}
                   prizes={loteria.prizes ?? []}
                />
            )}
            {showBingoSpectatorPanel && (
                <BingoSpectatorPanel 
                   currentBall={bingo.currentBall} 
                   history={bingo.history ?? []} 
                   maxPlayers={bingo.maxPlayers ?? 10}
                   players={bingo.players ?? []}
                   currentUserId={currentUserId ?? undefined}
                   currentUserName={currentUserName ?? undefined}
                   hostLivekitIdentity={bingo.hostIdentity}
                   registrationOpen={!!bingo.registrationOpen}
                   cartonSeeds={bingo.cartonSeeds}
                   playerMarks={bingo.playerMarks}
                   gameMode={bingo.gameMode ?? 'full'}
                   winOrder={bingo.winOrder ?? []}
                   prizes={bingo.prizes ?? []}
                />
            )}
            {et === 'rifa' && !showLoteriaSpectatorPanel && !showBingoSpectatorPanel && (
                <ViewerRifaTools
                    sessionId={sessionId}
                    onCheckout={onCheckout}
                    liveSessionSnapshot={rifaLiveSession}
                    currentUserId={currentUserId ?? undefined}
                    isRifaLive={et === 'rifa'}
                />
            )}
            {(et === 'podcast' || et === 'beneficencia') && <ViewerPodcastTools onCheckout={onCheckout} />}
            {et === 'servicio' && <ViewerServicioTools onCheckout={onCheckout} />}
            {et === 'beneficencia' && !omitBeneficenciaCausaCard && <ViewerBeneficenciaCausaCard sessionId={sessionId} />}
            </>
            )}
            {/* Donaciones / tienda regalos. En rifa: montar siempre (oculto en boletera) para que /api/live/gift-catalog cargue antes de abrir la pestaña. */}
            {(et === 'podcast' || et === 'beneficencia' || et === 'streamer' || et === 'rifa') && (
                <div className={et === 'rifa' && rifaViewerTab !== 'regalos' ? 'hidden' : undefined}>
                    <ViewerVentaStreamerTools products={products} sessionId={sessionId} eventType={et} onCheckout={onCheckout} globalMission={viewerGlobalMission ?? null} />
                </div>
            )}
        </div>
    );
}

/** Solo dentro de `<LiveKitRoom>`: escucha solicitudes de mesa (lotería y bingo) por `publishData`. */
function LoteriaJoinRequestListener({
    onRequest,
    onRerollCarton,
    onMarkCard,
    onBingoRequest,
    onBingoRerollCarton,
    onBingoMarkCard,
}: {
    onRequest: (userId: string, name: string) => void;
    onRerollCarton?: (userId: string) => void;
    onMarkCard?: (userId: string, marks: number[]) => void;
    onBingoRequest?: (userId: string, name: string) => void;
    onBingoRerollCarton?: (userId: string) => void;
    onBingoMarkCard?: (userId: string, marks: number[]) => void;
}) {
    const room = useMaybeRoomContext();
    useEffect(() => {
        if (!room) return;
        const handleData = (payload: Uint8Array) => {
            try {
                const decoder = new TextDecoder();
                const data = JSON.parse(decoder.decode(payload));
                if (data.type === 'LOTERIA_JOIN_REQUEST' && data.userId) {
                    onRequest(String(data.userId), String(data.user ?? 'Espectador'));
                }
                if (data.type === 'LOTERIA_REROLL_CARTON' && data.userId) {
                    onRerollCarton?.(String(data.userId));
                }
                if (data.type === 'LOTERIA_MARK_CARD' && data.userId && Array.isArray(data.marks)) {
                    onMarkCard?.(String(data.userId), data.marks.map(Number).filter(n => Number.isFinite(n) && n > 0));
                }
                if (data.type === 'BINGO_JOIN_REQUEST' && data.userId) {
                    onBingoRequest?.(String(data.userId), String(data.user ?? 'Espectador'));
                }
                if (data.type === 'BINGO_REROLL_CARTON' && data.userId) {
                    onBingoRerollCarton?.(String(data.userId));
                }
                if (data.type === 'BINGO_MARK_CARD' && data.userId && Array.isArray(data.marks)) {
                    onBingoMarkCard?.(String(data.userId), data.marks.map(Number).filter(n => Number.isFinite(n) && n > 0));
                }
            } catch {
                /* no JSON u otro mensaje */
            }
        };
        room.on(RoomEvent.DataReceived, handleData);
        return () => { room.off(RoomEvent.DataReceived, handleData); };
    }, [room, onRequest, onRerollCarton, onMarkCard, onBingoRequest, onBingoRerollCarton, onBingoMarkCard]);
    return null;
}

// ─── Utilidades de Sesión ───────────────────────────────────────────────────
const getAuthToken = async () => (await supabase.auth.getSession()).data.session?.access_token;

const formatElapsed = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

const activateLiveSession = async (sessionId: string, setSession: (s: any) => void) => {
    try {
        const token = await getAuthToken();
        const res = await fetch('/api/live', {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { authorization: `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ session_id: sessionId, action: 'start' }),
        });
        const data = await res.json();
        console.log('[Live] Activation response:', data);
        if (data.ok) {
            setSession((prev: any) => prev ? { ...prev, status: 'live', started_at: new Date().toISOString() } : prev);
        } else if (data.error) {
            alert(`Error al iniciar: ${data.error}`);
        }
    } catch (err) {
        console.error('[Live] Error activating session:', err);
    }
};

const endLiveSession = async (
    session: any,
    endingLive: boolean,
    setEndingLive: (v: boolean) => void,
    skipConfirm = false,
    broadcastSecs?: number,
    onSuccess?: () => void
) => {
    if (!session || endingLive) return;
    if (!skipConfirm && !confirm('¿Seguro que quieres terminar el live?')) return;
    setEndingLive(true);
    try {
        const token = await getAuthToken();
        await fetch('/api/live', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ session_id: session.id, action: 'end', broadcast_secs: broadcastSecs ?? 0 }),
        });
        // Clear whiteboard state on live end
        try { localStorage.removeItem(`whiteboard_state_${session.id}`); } catch { }
        if (onSuccess) {
            onSuccess();
        } else {
            redirectToLivePreviewAfterEnd(session);
        }
    } catch { setEndingLive(false); }
};

const handleSetlistVoteAPI = async (itemId: string, setlist: any[], currentUserId: string | null) => {
    if (!currentUserId) return;
    const item = setlist.find(s => s.id === itemId);
    if (!item) return;
    await supabaseLive.from('live_setlist_voting').update({ votes: (item.votes || 0) + 1 }).eq('id', itemId);
};

const handleAskQuestionAPI = async (sessionId: string, currentUserId: string | null, text: string) => {
    if (!currentUserId || !text.trim()) return;
    const token = await getAuthToken();
    if (!token) return;
    try {
        const res = await fetch('/api/live/qa', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ session_id: sessionId, question: text.trim(), user_name: 'Participante' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && (data as { error?: string }).error) {
            alert((data as { error: string }).error);
        }
    } catch {
        alert('No se pudo enviar la pregunta');
    }
};

const handleUpvoteQuestionAPI = async (id: string, qaItems: any[]) => {
    const q = qaItems.find(x => x.id === id);
    if (!q) return;
    await supabaseLive.from('live_qa_items').update({ upvotes: (q.upvotes || 0) + 1 }).eq('id', id);
};

const handleCreatePollAPI = async (sessionId: string, question: string, options: string[]) => {
    if (!question.trim()) return;
    const token = await getAuthToken();
    if (!token) return;
    const opts = options.map(o => o.trim()).filter(Boolean);
    if (opts.length < 2) return;
    try {
        const res = await fetch('/api/live/polls', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ session_id: sessionId, question: question.trim(), options: opts }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && (data as { error?: string }).error) {
            alert((data as { error: string }).error);
        }
    } catch {
        alert('No se pudo crear la encuesta');
    }
};

const handleVotePollAPI = async (
    sessionId: string,
    pollId: string,
    optionIndex: number,
    currentUserId: string | null
) => {
    if (!currentUserId) return;
    const token = await getAuthToken();
    if (!token) return;
    try {
        const res = await fetch('/api/live/polls', {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                session_id: sessionId,
                poll_id: pollId,
                action: 'vote',
                option_index: optionIndex,
            }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && (data as { error?: string }).error) {
            alert((data as { error: string }).error);
        }
    } catch {
        alert('No se pudo registrar el voto');
    }
};

const moderateUserAPI = async (sessionId: string, userId: string, action: 'mute' | 'ban' | 'kick') => {
    try {
        const token = await getAuthToken();
        if (!token) return;
        const res = await fetch('/api/live/chat/moderate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ session_id: sessionId, target_user_id: userId, action }),
        });
        const data = await res.json();
        alert(data.message || data.error || 'Hecho');
    } catch { }
};

const toggleFollowAPI = async (hostId: string, currentUserId: string | null, isFollowing: boolean, setIsFollowing: (v: boolean) => void, setFollowLoading: (v: boolean) => void) => {
    if (!hostId || currentUserId === hostId) return;
    setFollowLoading(true);
    try {
        const token = await getAuthToken();
        if (!token) { alert('Inicia sesión para seguir'); setFollowLoading(false); return; }
        const res = await fetch('/api/follows/toggle', {
            method: 'POST', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ seller_id: hostId }),
        });
        const data = await res.json();
        if (data.ok) setIsFollowing(data.following ?? !isFollowing);
    } catch { }
    setFollowLoading(false);
};

const sendMessageAPI = async (
    sessionId: string,
    newMessage: string,
    setNewMessage: (v: string) => void,
    sending: boolean,
    setSending: (v: boolean) => void,
    setMessages: (v: any) => void,
    setShowEmojiPicker: (v: boolean) => void,
    activeBusinessProfile?: any
) => {
    const text = newMessage.trim();
    if (!text || sending) return;
    setSending(true); setNewMessage(''); setShowEmojiPicker(false);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
        alert('Inicia sesión para chatear');
        setSending(false);
        return;
    }

    const tempId = `temp-${Date.now()}`;
    
    // Optimistic UI update with current identity
    const optimisticProfile = activeBusinessProfile ? {
        id: activeBusinessProfile.id,
        full_name: activeBusinessProfile.name,
        nickname: activeBusinessProfile.handle,
        avatar_url: activeBusinessProfile.avatar_url,
        is_business: true
    } : {
        id: user.id,
        full_name: user.user_metadata?.full_name ?? null,
        nickname: user.user_metadata?.username ?? null,
        avatar_url: user.user_metadata?.avatar_url ?? null
    };

    setMessages((prev: any[]) => [...prev, {
        id: tempId, message: text, created_at: new Date().toISOString(), 
        user_id: user.id,
        business_profile_id: activeBusinessProfile?.id || null,
        profiles: optimisticProfile,
    }]);

    try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) { alert('Tu sesión expiró, recarga la página'); setMessages((prev: any[]) => prev.filter(m => m.id !== tempId)); setSending(false); return; }
        const res = await fetch('/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ 
                session_id: sessionId, 
                message: text,
                business_profile_id: activeBusinessProfile?.id || null
            }),
        });
        const data = await res.json();
        if (data.ok && data.message) setMessages((prev: any[]) => prev.map(m => m.id === tempId ? data.message : m));
        else { setMessages((prev: any[]) => prev.filter(m => m.id !== tempId)); if (data.error) { console.error('[Chat] Error:', data.error); alert(data.error); } }
    } catch (err) {
        console.error('[Chat] Send failed:', err);
        setMessages((prev: any[]) => prev.filter(m => m.id !== tempId));
    }
    setSending(false);
};

const handleReactionAPI = (
    emoji: string,
    lastTapRef: React.MutableRefObject<number>,
    floatId: React.MutableRefObject<number>,
    setFloatEmojis: React.Dispatch<React.SetStateAction<FloatEmoji[]>>,
    reactionBatch: React.MutableRefObject<number>,
    reactionTimer: React.MutableRefObject<ReturnType<typeof setTimeout> | null>,
    flushReactions: () => void
) => {
    const now = Date.now();
    if (now - lastTapRef.current < 160) return;
    lastTapRef.current = now;

    const id = floatId.current++;
    const x = 10 + Math.random() * 75;
    setFloatEmojis(prev => [...prev, { id, emoji, x }]);
    setTimeout(() => setFloatEmojis(prev => prev.filter(r => r.id !== id)), 2500);

    reactionBatch.current += 1;
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(flushReactions, 3000);
};

function LiveViewerPage() {
    const params = useParams();
    const sessionId = params.id as string;
    const searchParams = useSearchParams();
    const isEmbedded = searchParams?.get('embedded') === 'true';
    /** Desde preview al iniciar con pestaña OBS: evita carrera donde el primer GET aún no trae `broadcast_mode: obs`. */
    const obsLaunchHint = searchParams?.get('obs') === '1';

    const [session, setSession] = useState<LiveSession | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [newMessage, setNewMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingStatus, setLoadingStatus] = useState('Buscando sesión...');
    const [loadError, setLoadError] = useState(false);
    const [floatEmojis, setFloatEmojis] = useState<FloatEmoji[]>([]);
    const [subastasAutoScroll, setSubastasAutoScroll] = useState(true);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [isFollowing, setIsFollowing] = useState(false);
    const [followLoading, setFollowLoading] = useState(false);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const { activeBusinessProfile } = useActiveProfile();
    const [currentUserName, setCurrentUserName] = useState<string | null>(null);
    /** Foto personal para UI (chat, ProfileSwitcher); prioriza `profiles.avatar_url` al cargar. */
    const [currentUserAvatarUrl, setCurrentUserAvatarUrl] = useState<string | null>(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [livekitToken, setLivekitToken] = useState<string | null>(null);
    const [lastHandRaiseIdentity, setLastHandRaiseIdentity] = useState<string | null>(null);
    const [showHandRaiseToast, setShowHandRaiseToast] = useState(false);
    /** Ref para el listener de voice_requests (evita cierre obsoleto y permite llamar desde efectos declarados antes). */
    const handRaiseToastRef = useRef<(userId: string) => void>(() => {});
    const [loteriaJoinToastName, setLoteriaJoinToastName] = useState<string | null>(null);
    const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const loteriaJoinToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [livekitUrl, setLivekitUrl] = useState('');
    // HLS URL para streams OBS
    const [hlsUrl, setHlsUrl] = useState<string | null>(null);
    // HLS URL from egress (auto-activated at 30+ viewers)
    const [egressHlsUrl, setEgressHlsUrl] = useState<string | null>(session?.egress_hls_url || null);
    // JS-based screen detection — evita dos LiveKitRoom en el DOM
    const [isMobile, setIsMobile] = useState<boolean | null>(null);
    const [elapsedSecs, setElapsedSecs] = useState(0);
    const elapsedSecsRef = useRef(0);
    const cinemaEgressStartedRef = useRef(false);

    const shouldUseObsHls = useMemo(() => {
        if (session?.broadcast_mode === 'obs') return true;
        if (session?.broadcast_mode === 'browser' || session?.broadcast_mode === 'browser-hls') return false;
        return obsLaunchHint;
    }, [session?.broadcast_mode, obsLaunchHint]);
    const [endingLive, setEndingLive] = useState(false);
    const [pendingEndConfirm, setPendingEndConfirm] = useState(false);
    const pendingEndTimerRef = useRef<NodeJS.Timeout | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [tokenRetry, setTokenRetry] = useState(0);

    // Speak Mode / Voice Participant State
    const [isSpeaker, setIsSpeaker] = useState(false);
    const [speakerStatus, setSpeakerStatus] = useState<'none' | 'requested' | 'approved' | 'revoked'>('none');
    const [requestingVoice, setRequestingVoice] = useState(false);
    const [voiceRequests, setVoiceRequests] = useState<any[]>([]);
    /** Evita sonido/toast en la primera carga de la cola (solo avisar solicitudes nuevas). */
    const voicePollPrimedRef = useRef(false);

    // ── Viewer Premium Tools State ────────────────────────────────────────────
    const [checkoutItem, setCheckoutItem] = useState<{
        id?: string; giftId?: string; planId?: string;
        kind?: 'purchase' | 'gift' | 'subscription' | 'rifa';
        name: string; price: number; description?: string; emoji?: string; isGift?: boolean; message?: string;
        totalTickets?: number; prefillTicketNumber?: number;
        giftQuantity?: number;
        giftUnitPrice?: number;
    } | null>(null);
    const [showCheckout, setShowCheckout] = useState(false);
    const [showViewerTools, setShowViewerTools] = useState(false);
    const [mobilePodcastTab, setMobilePodcastTab] = useState<'chat' | 'calls' | 'gifts' | 'causa' | 'historial'>('chat');
    const handleViewerCheckout = (item: {
        id?: string; giftId?: string; name: string; price: number; description?: string; link?: string; emoji?: string; isGift?: boolean; message?: string;
        kind?: 'purchase' | 'gift' | 'subscription' | 'rifa'; totalTickets?: number; prefillTicketNumber?: number;
        giftQuantity?: number;
        giftUnitPrice?: number;
    }) => {
        console.log('[Checkout] Opening checkout for item:', item);
        if (item.link) {
            window.open(item.link, '_blank');
            return;
        }
        setCheckoutItem(item);
        setShowCheckout(true);
    };

    // Listener: overlay de donación abre panel de herramientas
    useEffect(() => {
        const handler = () => setShowViewerTools(true);
        window.addEventListener('open-viewer-tools', handler);
        return () => window.removeEventListener('open-viewer-tools', handler);
    }, []);

    const chatEndRef = useRef<HTMLDivElement>(null);
    const subastasChatScrollRef = useRef<HTMLDivElement>(null);
    const floatId = useRef(0);
    const viewerIdRef = useRef('');
    const tokenFetchedRef = useRef(false);
    const lastTapRef = useRef(0); // control de velocidad de reacciones TikTok
    const videoPanelRef = useRef<HTMLDivElement>(null);

    // DIAGNOSTIC LOGS — Move to top to fix React Error #310
    const hlsStatusLogged = useRef(false);
    useEffect(() => {
        const hasValid = !!egressHlsUrl && egressHlsUrl.startsWith('http');
        if (hasValid && !hlsStatusLogged.current) {
            console.log('[PlaybackMode] Selection: CDN/HLS Active', { egressHlsUrl });
            hlsStatusLogged.current = true;
        }
    }, [egressHlsUrl]);

    // ── Meeting States ────────────────────────────────────────────────────────
    const [isMicOn, setIsMicOn] = useState(false);
    const [isCamOn, setIsCamOn] = useState(false);
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [isHandRaised, setIsHandRaised] = useState(false);
    const [showMeetingTools, setShowMeetingTools] = useState(false);
    /** Host rifa escritorio: lista desplegable en la barra lateral cuando el panel de herramientas está cerrado. */
    const [rifaHostToolMenuOpen, setRifaHostToolMenuOpen] = useState(false);
    /** Host móvil (no rifa o rifa con controles extra): menú tipo barra web, desplegable con texto. */
    const [hostMobileLiveControlsMenuOpen, setHostMobileLiveControlsMenuOpen] = useState(false);
    const [activeToolTab, setActiveToolTab] = useState<'chat' | 'estudio' | 'llamadas' | 'saludos' | 'causa' | 'podio' | 'donores' | 'participants' | 'qa' | 'polls' | 'setlist' | 'cameras' | 'acceso' | 'mision' | 'gifts' | 'stats' | 'rifa' | 'loteria' | 'bingo' | 'sorteo' | 'tienda' | 'marketing' | 'masterclass_tools' | 'concert_tools' | 'streamer_tools' | null>(null);
    /** Host rifa: menú superior para elegir Rifa / Acceso / Lotería / Bingo / Estudio (sustituye barra inferior). */
    const [showWhiteboard, setShowWhiteboard] = useState(false);
    const [showPDFReader, setShowPDFReader] = useState(false);
    const [subtitlesActive, setSubtitlesActive] = useState(false);
    const [slideModeOn, setSlideModeOn] = useState(false);
    /** Pantallas menores a lg: panel derecho (Chat / Masterclass…) plegable para no tapar el vídeo en horizontal. */
    const [meetingNarrowSidebarOpen, setMeetingNarrowSidebarOpen] = useState(false);
    const [isMeetingNarrowViewport, setIsMeetingNarrowViewport] = useState(false);
    const [annotationsActive, setAnnotationsActive] = useState(false);
    const [currentSlideImageUrl, setCurrentSlideImageUrl] = useState<string | null>(null);
    const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
    const [cameraDisplayModeOverride, setCameraDisplayModeOverride] = useState<CameraDisplayMode | null>(null);
    const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
    const [studioYoutubeInput, setStudioYoutubeInput] = useState('');
    const [isYouTubeOnlyAudio, setIsYouTubeOnlyAudio] = useState(false);
    const [videoFilter, setVideoFilter] = useState(() => {
        if (typeof window !== 'undefined') {
            return sessionStorage.getItem('gopocket_studio_videoFilter') || 'none';
        }
        return 'none';
    });
    const [showLoginPrompt, setShowLoginPrompt] = useState(false);
    const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);
    /** Fondo al apagar cámara: si false, no se muestra la imagen aunque haya URL (panel Estudio / streamer). */
    const [cameraWallpaperEnabled, setCameraWallpaperEnabled] = useState(true);
    /** Podcast/beneficencia: PNG encima del video (sincronizado vía HostState) */
    const [podcastVideoOverlays, setPodcastVideoOverlays] = useState<VideoOverlayItem[]>([]);
    const [localAudioStream, setLocalAudioStream] = useState<MediaStream | null>(null);
    const [processedAudioStream, setProcessedAudioStream] = useState<MediaStream | null>(null);
    /** Refleja siempre la mezcla que va al público (para LocalRecorder; evita cierres obsoletos al cambiar de pestaña). */
    const localRecordingProgramAudioRef = useRef<MediaStream | null>(null);
    /** Host oculto para mantener un único AudioEqualizer montado fuera del panel Estudio. */
    const [rifaEqHiddenHostEl, setRifaEqHiddenHostEl] = useState<HTMLDivElement | null>(null);
    /** Ancla en la pestaña Estudio: el EQ se renderiza aquí vía portal cuando el panel está visible. */
    const [rifaEstudioEqSlotEl, setRifaEstudioEqSlotEl] = useState<HTMLDivElement | null>(null);
    const [isMonitoring, setIsMonitoring] = useState(false);
    const [hlsReady, setHlsReady] = useState(false);
    const [hlsPlaybackReady, setHlsPlaybackReady] = useState(false);
    const ytConfigSyncTimerRef = useRef<NodeJS.Timeout | null>(null);
    const radioStudioSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

    // PDF State for sync
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [pdfName, setPdfName] = useState<string | null>(null);
    const [pdfPage, setPdfPage] = useState(1);

    // Estudio de radio
    const [studioLogoUrl, setStudioLogoUrl] = useState<string | null>(null);
    const [soundboardAudios, setSoundboardAudios] = useState<SoundboardAudio[]>([]);
    const [ytFloatSize, setYtFloatSize] = useState<{ width: number; height: number } | undefined>();
    const [ytFloatPosition, setYtFloatPosition] = useState<{ x: number; y: number } | undefined>();

    /** Mezcladora: voz (LiveKit) y YouTube por separado — sincronizado a espectadores vía HostState */
    const [mixerVoiceVolume, setMixerVoiceVolume] = useState(100);
    const [mixerVoiceMuted, setMixerVoiceMuted] = useState(false);
    const [mixerYoutubeVolume, setMixerYoutubeVolume] = useState(100);
    const [mixerYoutubeMuted, setMixerYoutubeMuted] = useState(false);
    /** Podcast: slot HUD reservado (0); cambio de cámara desde panel Estudio / DeviceSelector, no overlay. */
    const podcastStudioCamSlot = 0;

    // ── Host state received from broadcaster (for viewers) ──
    const [remoteHostState, setRemoteHostState] = useState<HostUIState>({ 
        isWhiteboardOn: false, 
        isSlideModeOn: false, 
        isPDFReaderOn: false,
        isScreenSharing: false, 
        isYouTubeOn: false, 
        youtubeVideoId: null, 
        activeCameraIdentity: null,
        cameraDisplayMode: null,
        videoFilter: 'none',
        pdfUrl: null,
        pdfName: null,
        pdfPage: 1,
        studioLogoUrl: null,
        soundboardAudios: [],
        mixerVoiceVolume: 100,
        mixerVoiceMuted: false,
        mixerYoutubeVolume: 100,
        mixerYoutubeMuted: false,
        podcastStudioCamSlot: 0,
        beneficenciaGoalBarVisible: true,
        loteriaShowBoard: false,
        loteriaCurrentCard: null,
        loteriaHistory: [],
        loteriaMaxPlayers: 10,
        loteriaPlayers: [],
        loteriaRegistrationOpen: false,
        loteriaCartonSeeds: {},
        loteriaPlayerMarks: {},
        loteriaGameMode: 'full',
        loteriaWinOrder: [],
        loteriaPrizes: [],
        bingoShowBoard: false,
        bingoCurrentBall: null,
        bingoHistory: [],
        bingoMaxPlayers: 10,
        bingoPlayers: [],
        bingoRegistrationOpen: false,
        bingoCartonSeeds: {},
        bingoPlayerMarks: {},
        bingoGameMode: 'full',
        bingoLayoutMode: 'sidebar',
        bingoWinOrder: [],
        bingoPrizes: [],
        rifaSorteoWinRule: 'last',
        rifaSorteoHistory: [],
        rifaSorteoCurrentBall: null,
        rifaSorteoLayoutMode: 'sidebar',
        rifaSorteoOverlays: [],
        podcastVideoOverlays: [],
        hostCameraOn: true,
        cameraWallpaperEnabled: true,
    });

    // ── Lotería / Gamificación Variables ──
    const [loteriaCurrentCard, setLoteriaCurrentCard] = useState<string | null>(null);
    const [loteriaShowBoard, setLoteriaShowBoard] = useState(false);
    const [loteriaRegistrationOpen, setLoteriaRegistrationOpen] = useState(false);
    const [loteriaHistory, setLoteriaHistory] = useState<number[]>([]);
    const [loteriaMaxPlayers, setLoteriaMaxPlayers] = useState<number>(10);
    const [loteriaPlayers, setLoteriaPlayers] = useState<{ id: string; name: string; status: 'pending' | 'approved' }[]>([]);
    const [loteriaCartonSeeds, setLoteriaCartonSeeds] = useState<Record<string, number>>({});
    const [loteriaPlayerMarks, setLoteriaPlayerMarks] = useState<Record<string, number[]>>({});
    const [loteriaGameMode, setLoteriaGameMode] = useState<'full' | 'lines' | 'single'>('full');
    const [loteriaLayoutMode, setLoteriaLayoutMode] = useState<'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only'>('sidebar');
    const [loteriaWinOrder, setLoteriaWinOrder] = useState<string[]>([]);
    const [loteriaPrizes, setLoteriaPrizes] = useState<GamePrize[]>([]);
    const isLoteriaTabActive = activeToolTab === 'loteria';

    // ── Bingo / Gamificación Variables ──
    const [bingoCurrentBall, setBingoCurrentBall] = useState<number | null>(null);
    const [bingoShowBoard, setBingoShowBoard] = useState(false);
    const [bingoRegistrationOpen, setBingoRegistrationOpen] = useState(false);
    const [bingoHistory, setBingoHistory] = useState<number[]>([]);
    const [bingoMaxPlayers, setBingoMaxPlayers] = useState<number>(10);
    const [bingoPlayers, setBingoPlayers] = useState<{ id: string; name: string; status: 'pending' | 'approved' }[]>([]);
    const [bingoCartonSeeds, setBingoCartonSeeds] = useState<Record<string, number>>({});
    const [bingoPlayerMarks, setBingoPlayerMarks] = useState<Record<string, number[]>>({});
    const [bingoGameMode, setBingoGameMode] = useState<'full' | 'lines' | 'single'>('full');
    const [bingoLayoutMode, setBingoLayoutMode] = useState<'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only'>('sidebar');
    /** Orden de llegada al bingo (full/líneas): el host lo calcula y se sincroniza vía HostStateBroadcaster */
    const [bingoWinOrder, setBingoWinOrder] = useState<string[]>([]);
    const [bingoPrizes, setBingoPrizes] = useState<GamePrize[]>([]);
    const isBingoTabActive = activeToolTab === 'bingo';

    /** Rifa: sorteo con boletos vendidos (panel blanco tipo bingo) */
    const [rifaSorteoWinRule, setRifaSorteoWinRule] = useState<RifaSorteoWinRule>('last');
    const [rifaSorteoHistory, setRifaSorteoHistory] = useState<number[]>([]);
    const [rifaSorteoLayoutMode, setRifaSorteoLayoutMode] = useState<
        'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only'
    >('sidebar');
    const [rifaSorteoOverlays, setRifaSorteoOverlays] = useState<RifaSorteoOverlay[]>([]);
    const [rifaSorteoTickets, setRifaSorteoTickets] = useState<RifaSorteoTicket[]>([]);
    const rifaSorteoCurrentBall =
        rifaSorteoHistory.length > 0 ? rifaSorteoHistory[rifaSorteoHistory.length - 1]! : null;

    /** Espectador pide otro cartón: solo si está aprobado y la partida aún no ha empezado (sin carta ni historial). */
    const handleLoteriaRerollCarton = useCallback((userId: string) => {
        const gameStarted =
            (!!loteriaCurrentCard && String(loteriaCurrentCard).trim() !== '') ||
            (loteriaHistory?.length ?? 0) > 0;
        if (gameStarted) return;
        setLoteriaPlayers((players) => {
            const ok = players.some((p) => p.id === userId && p.status === 'approved');
            if (ok) {
                queueMicrotask(() => {
                    setLoteriaCartonSeeds((prev) => {
                        const used = new Set<string>();
                        for (const [uid, s] of Object.entries(prev)) {
                            if (uid === userId) continue;
                            if (typeof s === 'number') used.add(cartonBoardKeyFromSeed(s));
                        }
                        const seed = pickUniqueCartonSeed(used, (simpleHash(userId) ^ Date.now()) >>> 0);
                        return { ...prev, [userId]: seed };
                    });
                });
            }
            return players;
        });
    }, [loteriaCurrentCard, loteriaHistory]);

    const handleLoteriaMarkCard = useCallback((userId: string, marks: number[]) => {
        setLoteriaPlayerMarks((prev) => {
            const nextMarks =
                loteriaGameMode === 'single' ? marks.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0).slice(0, 1) : marks;
            return { ...prev, [userId]: nextMarks };
        });
    }, [loteriaGameMode]);

    /** Cambiar modo baraja marcas al cruzar con/sin supervivencia para no mezclar ids de cartón lleno con 1 carta. */
    const handleLoteriaGameModeChange = useCallback(
        (mode: 'full' | 'lines' | 'single') => {
            const gameStarted =
                (!!loteriaCurrentCard && String(loteriaCurrentCard).trim() !== '') ||
                (loteriaHistory?.length ?? 0) > 0;
            if (!gameStarted && (mode === 'single' || loteriaGameMode === 'single')) {
                setLoteriaPlayerMarks({});
            }
            if (mode === 'single') {
                setLoteriaMaxPlayers((prev) => Math.max(2, prev));
            }
            setLoteriaGameMode(mode);
        },
        [loteriaCurrentCard, loteriaHistory, loteriaGameMode]
    );

    /** Cupos aprobados: semillas de cartón únicas (host) */
    useEffect(() => {
        if (currentUserId !== session?.host_id) return;
        setLoteriaCartonSeeds((prev) => {
            const ids = new Set(loteriaPlayers.map((p) => p.id));
            let next: Record<string, number> = {};
            for (const [k, v] of Object.entries(prev)) {
                if (ids.has(k) && typeof v === 'number') next[k] = v;
            }
            const used = new Set<string>();
            for (const [, s] of Object.entries(next)) {
                used.add(cartonBoardKeyFromSeed(s));
            }
            let changed = Object.keys(next).length !== Object.keys(prev).length;
            for (const p of loteriaPlayers) {
                if (p.status !== 'approved') continue;
                if (next[p.id] != null) continue;
                const seed = pickUniqueCartonSeed(used, (simpleHash(p.id) ^ Date.now()) >>> 0);
                next[p.id] = seed;
                used.add(cartonBoardKeyFromSeed(seed));
                changed = true;
            }
            return changed ? next : prev;
        });
    }, [loteriaPlayers, currentUserId, session?.host_id]);

    const handleLoteriaJoinRequest = useCallback((userId: string, name: string) => {
        setLoteriaPlayers((prev) => {
            if (prev.find((p) => p.id === userId)) return prev;
            return [...prev, { id: userId, name, status: 'pending' as const }];
        });
        setLoteriaJoinToastName(name);
        if (loteriaJoinToastTimeoutRef.current) clearTimeout(loteriaJoinToastTimeoutRef.current);
        loteriaJoinToastTimeoutRef.current = setTimeout(() => {
            setLoteriaJoinToastName(null);
            loteriaJoinToastTimeoutRef.current = null;
        }, 6500);
    }, []);

    const [bingoJoinToastName, setBingoJoinToastName] = useState<string | null>(null);
    const bingoJoinToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleBingoRerollCarton = useCallback((userId: string) => {
        const gameStarted =
            bingoCurrentBall != null ||
            (bingoHistory?.length ?? 0) > 0;
        if (gameStarted) return;
        setBingoPlayers((players) => {
            const ok = players.some((p) => p.id === userId && p.status === 'approved');
            if (ok) {
                queueMicrotask(() => {
                    setBingoCartonSeeds((prev) => {
                        const used = new Set<string>();
                        for (const [uid, s] of Object.entries(prev)) {
                            if (uid === userId) continue;
                            if (typeof s === 'number') used.add(bingoBoardKeyFromSeed(s));
                        }
                        const seed = pickUniqueBingoSeed(used, (simpleHash(userId) ^ Date.now()) >>> 0);
                        return { ...prev, [userId]: seed };
                    });
                });
            }
            return players;
        });
    }, [bingoCurrentBall, bingoHistory]);

    const handleBingoMarkCard = useCallback((userId: string, marks: number[]) => {
        setBingoPlayerMarks((prev) => {
            const nextMarks =
                bingoGameMode === 'single' ? marks.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0).slice(0, 1) : marks;
            return { ...prev, [userId]: nextMarks };
        });
    }, [bingoGameMode]);

    const handleBingoGameModeChange = useCallback(
        (mode: 'full' | 'lines' | 'single') => {
            const gameStarted = bingoCurrentBall != null || (bingoHistory?.length ?? 0) > 0;
            if (!gameStarted && (mode === 'single' || bingoGameMode === 'single')) {
                setBingoPlayerMarks({});
            }
            if (mode === 'single') {
                setBingoMaxPlayers((prev) => Math.max(2, prev));
            }
            setBingoGameMode(mode);
        },
        [bingoCurrentBall, bingoHistory, bingoGameMode]
    );

    useEffect(() => {
        if (currentUserId !== session?.host_id) return;
        setBingoCartonSeeds((prev) => {
            const ids = new Set(bingoPlayers.map((p) => p.id));
            let next: Record<string, number> = {};
            for (const [k, v] of Object.entries(prev)) {
                if (ids.has(k) && typeof v === 'number') next[k] = v;
            }
            const used = new Set<string>();
            for (const [, s] of Object.entries(next)) {
                used.add(bingoBoardKeyFromSeed(s));
            }
            let changed = Object.keys(next).length !== Object.keys(prev).length;
            for (const p of bingoPlayers) {
                if (p.status !== 'approved') continue;
                if (next[p.id] != null) continue;
                const seed = pickUniqueBingoSeed(used, (simpleHash(p.id) ^ Date.now()) >>> 0);
                next[p.id] = seed;
                used.add(bingoBoardKeyFromSeed(seed));
                changed = true;
            }
            return changed ? next : prev;
        });
    }, [bingoPlayers, currentUserId, session?.host_id]);

    const handleBingoJoinRequest = useCallback((userId: string, name: string) => {
        setBingoPlayers((prev) => {
            if (prev.find((p) => p.id === userId)) return prev;
            return [...prev, { id: userId, name, status: 'pending' as const }];
        });
        setBingoJoinToastName(name);
        if (bingoJoinToastTimeoutRef.current) clearTimeout(bingoJoinToastTimeoutRef.current);
        bingoJoinToastTimeoutRef.current = setTimeout(() => {
            setBingoJoinToastName(null);
            bingoJoinToastTimeoutRef.current = null;
        }, 6500);
    }, []);

    const handleRifaSorteoDrawBall = useCallback(() => {
        setRifaSorteoHistory((hist) => {
            const drawn = new Set(hist);
            const pool = rifaSorteoTickets.filter((t) => t.ticket_number > 0 && !drawn.has(t.ticket_number));
            if (pool.length === 0) return hist;
            const pick = pool[Math.floor(Math.random() * pool.length)]!.ticket_number;
            return [...hist, pick];
        });
    }, [rifaSorteoTickets]);

    const handleRifaSorteoReset = useCallback(() => {
        setRifaSorteoHistory([]);
    }, []);

    const handleRifaSorteoAddOverlayFromFile = useCallback(
        async (file: File) => {
            const { data: authData } = await supabase.auth.getSession();
            const token = authData?.session?.access_token;
            if (!token) {
                alert('Inicia sesión para subir imágenes.');
                return;
            }
            const formData = new FormData();
            formData.append('file', file);
            formData.append('sessionId', sessionId);
            const res = await fetch('/api/live/upload-resource', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(typeof data?.error === 'string' ? data.error : 'No se pudo subir la imagen');
                return;
            }
            const u = String(data.url || '').trim();
            if (!u) {
                alert('La subida no devolvió URL.');
                return;
            }
            setRifaSorteoOverlays((prev) =>
                [...prev, { id: `rifa-overlay-${Date.now()}`, url: u, xPct: 4, yPct: 6, wPct: 20 }].slice(-8),
            );
        },
        [sessionId],
    );

    // Mostrar cartas / inscripciones solo cuando el host está en la pestaña Lotería.
    useEffect(() => {
        const hostOwnsStream = currentUserId === session?.host_id;
        if (!hostOwnsStream) return;
        if (activeToolTab !== 'loteria') {
            if (loteriaShowBoard) setLoteriaShowBoard(false);
            if (loteriaRegistrationOpen) setLoteriaRegistrationOpen(false);
        }
        if (activeToolTab !== 'bingo') {
            if (bingoShowBoard) setBingoShowBoard(false);
            if (bingoRegistrationOpen) setBingoRegistrationOpen(false);
        }
        if (activeToolTab !== 'sorteo') {
            if (rifaSorteoLayoutMode !== 'sidebar') setRifaSorteoLayoutMode('sidebar');
        }
    }, [
        currentUserId,
        session?.host_id,
        activeToolTab,
        loteriaShowBoard,
        loteriaRegistrationOpen,
        bingoShowBoard,
        bingoRegistrationOpen,
        rifaSorteoLayoutMode,
    ]);

    // Helper: if not logged in, show login modal instead of proceeding
    const requireAuthAction = (action: () => void) => {
        if (!currentUserId) {
            setShowLoginPrompt(true);
        } else {
            action();
        }
    };

    // ── Audio Monitoring: MonitoringOutput (dentro de LiveKitRoom) reproduce processedAudioStream.
    // Antes monitorAudioRef reproducía localAudioStream (raw) en paralelo → el host oía el mic sin EQ.
    // Eliminado: ahora solo MonitoringOutput reproduce el stream procesado (con EQ).

    const handlePlaySound = (fx: string) => {
        // 1. Sonidos personalizados: coloca MP3 en /public/sounds/sfx/{fx}.mp3 (ver SOUNDS_GUIA.md)
        const localUrl = `/sounds/sfx/${fx}.mp3`;
        // 2. Fallback CDN (Mixkit) si no hay archivo local
        const cdnUrls: Record<string, string> = {
            aplausos: 'https://assets.mixkit.co/active_storage/sfx/2833/2833-preview.mp3',
            risa: 'https://assets.mixkit.co/active_storage/sfx/42/42-preview.mp3',
            redoble: 'https://assets.mixkit.co/active_storage/sfx/2832/2832-preview.mp3',
            campana: 'https://assets.mixkit.co/active_storage/sfx/2658/2658-preview.mp3',
            bocina: 'https://assets.mixkit.co/active_storage/sfx/2834/2834-preview.mp3',
            wow: 'https://assets.mixkit.co/active_storage/sfx/598/598-preview.mp3',
            intro: 'https://assets.mixkit.co/active_storage/sfx/2696/2696-preview.mp3',
            outro: 'https://assets.mixkit.co/active_storage/sfx/2561/2561-preview.mp3',
            ding: 'https://assets.mixkit.co/active_storage/sfx/2660/2660-preview.mp3',
        };
        const fallbackUrl = cdnUrls[fx];
        const audio = new Audio(localUrl);
        audio.play().catch(() => {
            if (fallbackUrl) {
                audio.src = fallbackUrl;
                audio.play().catch(() => {});
            }
        });
    };


    // Screen share controls (populated by ScreenShareBridge inside LiveKitRoom)
    const [screenShareMode, setScreenShareMode] = useState<ShareMode>(null);
    const screenShareFns = useRef<{
        shareWindow: () => Promise<void>;
        shareBrowserTab: () => Promise<void>;
        shareBrowserTabAudioOnly: () => Promise<void>;
        shareDesktop: () => Promise<void>;
        stopSharing: () => Promise<void>;
    } | null>(null);

    // Meeting Data States
    const [qaItems, setQaItems] = useState<any[]>([]);
    const [polls, setPolls] = useState<any[]>([]);
    const slideImgChannelRef = useRef<any>(null);
    // Ref to avoid stale closures in broadcast handlers
    // Ref to avoid stale closures in broadcast handlers
    const hostStateRef = useRef({ 
        showWhiteboard: false, 
        slideModeOn: false, 
        currentSlideImageUrl: null as string | null, 
        activeCameraId: null as string | null, 
        screenShareMode: null as ShareMode, 
        youtubeVideoId: null as string | null,
        cameraDisplayMode: null as CameraDisplayMode | null,
        videoFilter: 'none',
        showPDFReader: false,
        pdfUrl: null as string | null,
        pdfName: null as string | null,
        pdfPage: 1
    });

    const normalizedEventType = normalizeLiveEventType(session?.event_type);
    const isBeneficenciaSession = normalizedEventType === 'beneficencia';
    const isMeetingType = ['masterclass', 'curso', 'servicio', 'despacho'].includes(normalizedEventType);
    const isMasterclass = ['masterclass', 'curso'].includes(normalizedEventType);
    const isConcert = normalizedEventType === 'concierto';
    const isGaming = normalizedEventType === 'gaming';
    const isStreamer = normalizedEventType === 'streamer';
    const isPodcastType = normalizedEventType === 'podcast';
    /** Podcast y beneficencia comparten estudio radio (overlay, PodcastToolbar, regalos, QR, token LiveKit) */
    const isRadioStudioType = isPodcastType || isBeneficenciaSession;
    /** Masterclass o curso sin estudio podcast: en móvil web se evita el menú “Controles en vivo” con compartir escritorio duplicado. */
    const isPureMasterclass = isMasterclass && !isRadioStudioType;
    /** Misma lógica que `normalizeLiveEventType` (evita fallar si el API devuelve mayúsculas o guiones). */
    const isRifaSession = normalizedEventType === 'rifa';
    /** Misma lista que la barra lateral derecha en escritorio (MasterclassToolbar, Podcast, rifa…). */
    const hasSpecializedRightToolbar = ['masterclass', 'curso', 'concierto', 'podcast', 'streamer', 'beneficencia', 'rifa'].includes(
        normalizedEventType || '',
    );
    const radioToolbarVariant: PodcastToolbarVariant =
        isBeneficenciaSession ? 'beneficencia' : 'podcast';
    /** Podcast/streamer voz: menos procesamiento del navegador (evita audio “ahogado” / como silenciado en iOS) */
    const isVoiceBroadcastOptimized = isRadioStudioType || isStreamer;
    const isOwnStream =
        !!currentUserId &&
        !!session?.host_id &&
        String(currentUserId).toLowerCase() === String(session.host_id).toLowerCase();

    const viewerGlobalMissionEnabled =
        !isOwnStream &&
        !isMeetingType &&
        (normalizedEventType === 'streamer' || normalizedEventType === 'podcast');
    const viewerGlobalMission = useViewerGlobalMission(sessionId, viewerGlobalMissionEnabled);

    /** "A 1 carta" exige cupo mínimo 2 jugadores (sin contar al host). Debe ir después de `isOwnStream`. */
    useEffect(() => {
        if (!isOwnStream || loteriaGameMode !== 'single') return;
        if (loteriaMaxPlayers < 2) setLoteriaMaxPlayers(2);
    }, [isOwnStream, loteriaGameMode, loteriaMaxPlayers]);

    /** Bingo "1 bola / supervivencia": mismo cupo mínimo 2 (sin contar al host). */
    useEffect(() => {
        if (!isOwnStream || bingoGameMode !== 'single') return;
        if (bingoMaxPlayers < 2) setBingoMaxPlayers(2);
    }, [isOwnStream, bingoGameMode, bingoMaxPlayers]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(max-width: 1023px)');
        const apply = () => setIsMeetingNarrowViewport(mq.matches);
        apply();
        mq.addEventListener('change', apply);
        return () => mq.removeEventListener('change', apply);
    }, []);

    useEffect(() => {
        if (!isMeetingNarrowViewport) return;
        if (isOwnStream) setMeetingNarrowSidebarOpen(true);
    }, [isMeetingNarrowViewport, isOwnStream]);

    useEffect(() => {
        if (!isMeetingNarrowViewport || !meetingNarrowSidebarOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMeetingNarrowSidebarOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isMeetingNarrowViewport, meetingNarrowSidebarOpen]);

    useEffect(() => {
        if (!isRifaSession || !isOwnStream || !sessionId) return;
        let cancelled = false;
        const load = async () => {
            try {
                const tRes = await fetch(`/api/live/rifa-tickets?session_id=${encodeURIComponent(sessionId)}`);
                const tPayload = await tRes.json().catch(() => ({}));
                if (cancelled || !tRes.ok || !Array.isArray(tPayload?.tickets)) return;
                setRifaSorteoTickets(
                    tPayload.tickets.map((t: { ticket_number?: unknown; buyer_name?: unknown }) => ({
                        ticket_number: Number(t.ticket_number || 0),
                        buyer_name: String(t.buyer_name || 'Sin nombre'),
                    })),
                );
            } catch {
                /* noop */
            }
        };
        void load();
        const id = window.setInterval(load, 4000);
        return () => {
            cancelled = true;
            window.clearInterval(id);
        };
    }, [isRifaSession, isOwnStream, sessionId]);

    // Bingo: orden de llegada (full/líneas) o ganador único en supervivencia → podio, `BingoFullStage` y broadcast
    useEffect(() => {
        if (!isOwnStream) return;

        if (bingoGameMode === 'single') {
            const gameStarted = bingoCurrentBall != null || (bingoHistory?.length ?? 0) > 0;
            if (!gameStarted) {
                setBingoWinOrder([]);
                return;
            }
            const approved = bingoPlayers
                .filter((p) => p.status === 'approved')
                .map((p) => ({ id: p.id, name: p.name }));
            const drawn = [...(bingoCurrentBall != null ? [bingoCurrentBall] : []), ...(bingoHistory ?? [])];
            const rows = buildBingoRankedRows(
                approved,
                bingoCartonSeeds,
                bingoPlayerMarks,
                'single',
                drawn,
                [],
            );
            const survivors = rows.filter((r) => !r.eliminated);
            if (survivors.length !== 1) {
                setBingoWinOrder((prev) => (prev.length === 0 ? prev : []));
                return;
            }
            const winnerId = survivors[0].playerId;
            setBingoWinOrder((prev) => (prev.length === 1 && prev[0] === winnerId ? prev : [winnerId]));
            return;
        }

        setBingoWinOrder((prev) => {
            const seen = new Set(prev);
            const toAdd: string[] = [];
            for (const p of bingoPlayers) {
                if (p.status !== 'approved') continue;
                if (seen.has(p.id)) continue;
                if (isBingoPlayerFinished(p.id, bingoCartonSeeds, bingoPlayerMarks, bingoGameMode)) {
                    toAdd.push(p.id);
                    seen.add(p.id);
                }
            }
            if (toAdd.length === 0) return prev;
            return [...prev, ...toAdd];
        });
    }, [
        isOwnStream,
        bingoGameMode,
        bingoPlayers,
        bingoCartonSeeds,
        bingoPlayerMarks,
        bingoCurrentBall,
        bingoHistory,
    ]);

    // Lotería (full / líneas): registrar orden de llegada al objetivo para podio único
    useEffect(() => {
        if (!isOwnStream) return;
        if (loteriaGameMode === 'single') return;
        setLoteriaWinOrder((prev) => {
            const seen = new Set(prev);
            const toAdd: string[] = [];
            for (const p of loteriaPlayers) {
                if (p.status !== 'approved') continue;
                if (seen.has(p.id)) continue;
                if (isLoteriaPlayerFinished(p.id, loteriaCartonSeeds, loteriaPlayerMarks, loteriaGameMode)) {
                    toAdd.push(p.id);
                    seen.add(p.id);
                }
            }
            if (toAdd.length === 0) return prev;
            return [...prev, ...toAdd];
        });
    }, [isOwnStream, loteriaGameMode, loteriaPlayers, loteriaCartonSeeds, loteriaPlayerMarks]);

    const beneficenciaGoalMxnNum = useMemo(() => {
        const g = session?.beneficencia_goal_mxn;
        if (g == null || g === '') return null;
        const n = typeof g === 'number' ? g : Number(g);
        return Number.isFinite(n) && n >= 0 ? n : null;
    }, [session?.beneficencia_goal_mxn]);
    /** Drawer móvil host (radio): mantener PodcastToolbar al cambiar pestañas internas (llamadas, causa, etc.) */
    const radioHostShowPodcastToolbarInMobileDrawer =
        isRadioStudioType &&
        isOwnStream &&
        !['chat', 'gifts', 'qa', 'polls', 'cameras', 'setlist', 'stats', 'participants'].includes(
            String(activeToolTab ?? '')
        );
    const isLive = session?.status === 'live';

    /** Cabecera: control de mic para espectador (podcast/beneficencia/streamer). El host no enciende el mic del visitante. */
    const showViewerMicInTopBar =
        !isOwnStream && isLive && !!livekitToken && (isRadioStudioType || isStreamer);

    /** Dónde pintar el único AudioEqualizer rifa: panel Estudio visible u host oculto (siempre montado en live). */
    const rifaEqPortalTarget = useMemo(() => {
        if (showMeetingTools && activeToolTab === 'estudio' && rifaEstudioEqSlotEl) {
            return rifaEstudioEqSlotEl;
        }
        return rifaEqHiddenHostEl;
    }, [showMeetingTools, activeToolTab, rifaEstudioEqSlotEl, rifaEqHiddenHostEl]);

    useEffect(() => {
        localRecordingProgramAudioRef.current = processedAudioStream ?? localAudioStream;
    }, [processedAudioStream, localAudioStream]);

    // HLS Readiness Check: polling to ensure manifest actually has segments before switching
    useEffect(() => {
        let cancelled = false;
        const url = egressHlsUrl || hlsUrl;
        if (!url || !isLive) {
            setHlsReady(false);
            return;
        }
        const check = async () => {
            try {
                // Misma URL que HLSPlayer: fetch directo al CDN/MediaMTX falla CORS en móvil → hlsReady nunca true.
                const fetchUrl = typeof window !== 'undefined' ? resolveHlsPlaybackUrl(url) : url;
                const res = await fetch(fetchUrl, { method: 'GET', cache: 'no-store', credentials: 'same-origin' });
                if (!res.ok) throw new Error('Not ready');
                const text = await res.text();
                const hasSegments = text.includes('.ts') || text.includes('.m4s') || text.includes('index.m3u8') || text.includes('chunk');
                if (!cancelled && hasSegments) {
                    if (!hlsReady) console.log('[Stability] HLS Manifest is VALID. Unlocking HLS playback.');
                    setHlsReady(true);
                } else if (!cancelled) {
                    setHlsReady(false);
                }
            } catch (e) {
                if (!cancelled) setHlsReady(false);
            }
        };
        check();
        const t = setInterval(check, 5000);
        return () => { cancelled = true; clearInterval(t); };
    }, [egressHlsUrl, hlsUrl, isLive]);

    // Cuando el host entra al live, activar micrófono y cámara por defecto para que transmita sonido e imagen
    const hostDefaultsAppliedRef = useRef(false);
    useEffect(() => {
        if (!isOwnStream || !session?.id || hostDefaultsAppliedRef.current) return;
        hostDefaultsAppliedRef.current = true;
        setIsMicOn(true);
        setIsCamOn(true);
    }, [isOwnStream, session?.id]);

    // ── LiveKit Quality Profiles (prioriza estabilidad para reducir cuadriculado/cortes) ──
    const isPremiumQuality = isConcert || isGaming || isStreamer;
    // Detect mobile to apply lighter capture profile (720p vs 1080p)
    const isMobileDevice = typeof navigator !== 'undefined' &&
        /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);

    const roomOptions = {
        adaptiveStream: true,
        dynacast: true,
        stopLocalTrackOnUnpublish: true,
        publishDefaults: {
            simulcast: true,
            videoEncoding: isPremiumQuality
                ? { maxBitrate: isMobileDevice ? 1_800_000 : 3_500_000, maxFramerate: 30 }
                : { maxBitrate: isMobileDevice ? 1_200_000 : 2_200_000, maxFramerate: 30 },
            screenShareEncoding: { maxBitrate: 2_500_000, maxFramerate: 30 },
        },
        videoCaptureDefaults: {
            resolution: isMobileDevice
                ? { width: 1280, height: 720, frameRate: 30 }                             // Mobile: 720p30 estable
                : isPremiumQuality
                    ? { width: 1920, height: 1080, frameRate: 30 }                       // Desktop premium: 1080p30 estable
                    : { width: 1280, height: 720, frameRate: 30 },                       // Desktop normal: 720p30 estable
            facingMode: 'user' as const
        },
        audioCaptureDefaults: isVoiceBroadcastOptimized
            ? {
                echoCancellation: true,
                noiseSuppression: false, 
                autoGainControl: false,
            }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
            },
        disconnectOnPageLeave: false,
    };


    // ── Course Widget Sync ──
    const [syncedCourseWidget, setSyncedCourseWidget] = useState({ visible: false, name: '', price: 0, description: '', link: '' });
    const [isBannerDismissed, setIsBannerDismissed] = useState(false);


    // Keep ref in sync with state (avoids stale closures in broadcast handlers)
    useEffect(() => {
        hostStateRef.current = { 
            showWhiteboard, 
            slideModeOn, 
            currentSlideImageUrl, 
            activeCameraId, 
            screenShareMode, 
            youtubeVideoId,
            cameraDisplayMode: cameraDisplayModeOverride,
            videoFilter,
            showPDFReader,
            pdfUrl,
            pdfName,
            pdfPage
        };
    }, [showWhiteboard, slideModeOn, currentSlideImageUrl, activeCameraId, screenShareMode, youtubeVideoId, cameraDisplayModeOverride, videoFilter, showPDFReader, pdfUrl, pdfName, pdfPage]);

    useEffect(() => {
        setStudioYoutubeInput(youtubeVideoId || '');
    }, [youtubeVideoId]);

    // Persistencia del YouTube en Sorteos (host) para que espectadores por HLS/móvil se sincronicen.
    useEffect(() => {
        if (!isOwnStream || session?.event_type !== 'rifa' || !session?.id) return;
        if (ytConfigSyncTimerRef.current) {
            clearTimeout(ytConfigSyncTimerRef.current);
            ytConfigSyncTimerRef.current = null;
        }
        ytConfigSyncTimerRef.current = setTimeout(async () => {
            const prevConfig =
                session?.event_config && typeof session.event_config === 'object'
                    ? (session.event_config as Record<string, unknown>)
                    : {};
            const nextConfig: Record<string, unknown> = {
                ...prevConfig,
                studio_youtube_video_id: youtubeVideoId || null,
            };
            try {
                await supabase
                    .from('live_sessions')
                    .update({ event_config: nextConfig })
                    .eq('id', session.id);
                setSession((prev) => (prev ? { ...prev, event_config: nextConfig } : prev));
            } catch (e) {
                console.warn('[Studio][YouTube] No se pudo guardar fallback en event_config:', e);
            }
        }, 350);

        return () => {
            if (ytConfigSyncTimerRef.current) {
                clearTimeout(ytConfigSyncTimerRef.current);
                ytConfigSyncTimerRef.current = null;
            }
        };
    }, [isOwnStream, session?.id, session?.event_type, session?.event_config, youtubeVideoId]);

    // Host: recuperar logo/PNG guardados en sesión (evita estado vacío antes del primer guardado y al recargar).
    useEffect(() => {
        if (!isOwnStream || !isRadioStudioType || !session?.id) return;
        setStudioLogoUrl((prev) => {
            if (prev) return prev;
            const sl = session.studio_logo_url;
            return typeof sl === 'string' && sl.trim() ? sl.trim() : prev;
        });
        setPodcastVideoOverlays((prev) => {
            if (prev.length) return prev;
            const raw =
                session.event_config && typeof session.event_config === 'object' && !Array.isArray(session.event_config)
                    ? (session.event_config as Record<string, unknown>).podcast_video_overlays
                    : undefined;
            const ovp = parsePodcastVideoOverlays(raw);
            return ovp.length ? ovp : prev;
        });
    }, [isOwnStream, isRadioStudioType, session?.id, session?.studio_logo_url, session?.event_config]);

    // Podcast/beneficencia: persistir logo + PNG en live_sessions → realtime para espectadores (p. ej. HLS).
    useEffect(() => {
        if (!isOwnStream || !isRadioStudioType || !session?.id) return;
        if (radioStudioSyncTimerRef.current) clearTimeout(radioStudioSyncTimerRef.current);
        radioStudioSyncTimerRef.current = setTimeout(async () => {
            const prevEc =
                session?.event_config && typeof session.event_config === 'object' && !Array.isArray(session.event_config)
                    ? { ...(session.event_config as Record<string, unknown>) }
                    : {};
            prevEc.podcast_video_overlays = podcastVideoOverlays;
            try {
                await supabase
                    .from('live_sessions')
                    .update({
                        studio_logo_url: studioLogoUrl || null,
                        event_config: prevEc,
                    })
                    .eq('id', session.id);
                setSession((prev) =>
                    prev
                        ? {
                              ...prev,
                              studio_logo_url: studioLogoUrl || null,
                              event_config: prevEc,
                          }
                        : prev,
                );
            } catch (e) {
                console.warn('[Studio][Radio] No se pudo guardar logo/PNG en sesión:', e);
            }
        }, 450);
        return () => {
            if (radioStudioSyncTimerRef.current) {
                clearTimeout(radioStudioSyncTimerRef.current);
                radioStudioSyncTimerRef.current = null;
            }
        };
    }, [isOwnStream, isRadioStudioType, session?.id, session?.event_config, studioLogoUrl, podcastVideoOverlays]);

    // ── Mobile viewport height fix (--app-height) ──
    // Prevents iOS 100vh clipping when URL bar appears/disappears or keyboard opens
    useEffect(() => {
        const setAppHeight = () => {
            const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
            document.documentElement.style.setProperty('--app-height', `${h}px`);
        };
        setAppHeight();
        window.visualViewport?.addEventListener('resize', setAppHeight);
        window.addEventListener('orientationchange', setAppHeight);
        window.addEventListener('resize', setAppHeight);
        return () => {
            window.visualViewport?.removeEventListener('resize', setAppHeight);
            window.removeEventListener('orientationchange', setAppHeight);
            window.removeEventListener('resize', setAppHeight);
        };
    }, []);

    // ── Flip Camera (mobile) ──
    const facingModeRef = useRef<'user' | 'environment'>('user');
    const handleFlipCamera = useCallback(async () => {
        const room = (window as any).__lkRoom;
        if (!room) return;
        facingModeRef.current = facingModeRef.current === 'user' ? 'environment' : 'user';
        try {
            const track = await (room as any).localParticipant.createVideoTrack({
                facingMode: facingModeRef.current,
            });
            await (room as any).localParticipant.publishTrack(track);
        } catch (e) {
            console.warn('[FlipCamera] failed:', e);
        }
    }, []);

    // ── Tool Exclusivity Helper ──
    const handleTogglePDFReader = useCallback(() => {
        const next = !showPDFReader;
        setShowPDFReader(next);
        if (next) {
            setSlideModeOn(false);
            setShowWhiteboard(false);
            setYoutubeVideoId(null);
        }
    }, [showPDFReader]);



    // Effective state: host uses local state, viewer uses remote state
    const effectiveWhiteboard  = isOwnStream ? showWhiteboard  : remoteHostState.isWhiteboardOn;
    const effectiveSlideMode   = isOwnStream ? slideModeOn     : remoteHostState.isSlideModeOn;
    const effectivePDFReader   = isOwnStream ? showPDFReader   : (remoteHostState as any).isPDFReaderOn ?? false;

    // ── Slide Image + Host Global State Sync via Unified Supabase Sync Channel ──
    useEffect(() => {
        if (!sessionId) return;
        const channel = supabaseLive.channel(`live_sync:${sessionId}`);
        slideImgChannelRef.current = channel;

        if (!isOwnStream) {
            // Viewer: receive slide images + host global state from host
            channel
                .on('broadcast', { event: 'sl:image' }, (payload) => {
                    if (payload.payload?.imageUrl) {
                        setCurrentSlideImageUrl(payload.payload.imageUrl);
                    }
                })
                .on('broadcast', { event: 'cw:sync' }, (msg) => {
                    if (msg.payload) {
                        setSyncedCourseWidget(prev => {
                            // Only reset dismissal if visibility is being toggled to true from false
                            if (msg.payload.visible && !prev.visible) {
                                setIsBannerDismissed(false);
                            }
                            return msg.payload;
                        });
                    }
                })
                .on('broadcast', { event: 'hg:state' }, (payload) => {
                    // Host Global State — fusionar con prev (LiveKit ya envió logo/soundboard/etc.); antes next era parcial y BORRABA esos campos y la mezcladora YouTube no actualizaba si solo cambiaba el fader.
                    const p = payload.payload;
                    if (!p) return;
                    setRemoteHostState((prev: any) => {
                        const next = {
                            ...prev,
                            isWhiteboardOn: !!p.isWhiteboardOn,
                            isSlideModeOn: !!p.isSlideModeOn,
                            isPDFReaderOn: !!p.isPDFReaderOn,
                            isScreenSharing: !!p.isScreenSharing,
                            isYouTubeOn: !!p.isYouTubeOn,
                            youtubeVideoId: p.youtubeVideoId ?? null,
                            activeCameraIdentity: p.activeCameraIdentity ?? prev.activeCameraIdentity ?? null,
                            cameraDisplayMode:
                                p && 'cameraDisplayMode' in p
                                    ? p.cameraDisplayMode === 'phone' || p.cameraDisplayMode === 'screen'
                                        ? p.cameraDisplayMode
                                        : null
                                    : prev.cameraDisplayMode ?? null,
                            pdfUrl: p.pdfUrl !== undefined ? (p.pdfUrl || null) : prev.pdfUrl,
                            pdfName: p.pdfName !== undefined ? (p.pdfName || null) : prev.pdfName,
                            pdfPage: typeof p.pdfPage === 'number' ? p.pdfPage : prev.pdfPage ?? 1,
                            isYouTubeOnlyAudio: p.isYouTubeOnlyAudio !== undefined ? !!p.isYouTubeOnlyAudio : prev.isYouTubeOnlyAudio,
                            mixerVoiceVolume: typeof p.mixerVoiceVolume === 'number' ? p.mixerVoiceVolume : prev.mixerVoiceVolume ?? 100,
                            mixerVoiceMuted: p.mixerVoiceMuted !== undefined ? !!p.mixerVoiceMuted : prev.mixerVoiceMuted,
                            mixerYoutubeVolume: typeof p.mixerYoutubeVolume === 'number' ? p.mixerYoutubeVolume : prev.mixerYoutubeVolume ?? 100,
                            mixerYoutubeMuted: p.mixerYoutubeMuted !== undefined ? !!p.mixerYoutubeMuted : prev.mixerYoutubeMuted,
                        };
                        const changed =
                            !prev ||
                            prev.isPDFReaderOn !== next.isPDFReaderOn ||
                            prev.pdfUrl !== next.pdfUrl ||
                            prev.pdfPage !== next.pdfPage ||
                            prev.isWhiteboardOn !== next.isWhiteboardOn ||
                            prev.isSlideModeOn !== next.isSlideModeOn ||
                            prev.isScreenSharing !== next.isScreenSharing ||
                            prev.isYouTubeOn !== next.isYouTubeOn ||
                            prev.youtubeVideoId !== next.youtubeVideoId ||
                            prev.activeCameraIdentity !== next.activeCameraIdentity ||
                            prev.cameraDisplayMode !== next.cameraDisplayMode ||
                            prev.isYouTubeOnlyAudio !== next.isYouTubeOnlyAudio ||
                            prev.mixerVoiceVolume !== next.mixerVoiceVolume ||
                            prev.mixerVoiceMuted !== next.mixerVoiceMuted ||
                            prev.mixerYoutubeVolume !== next.mixerYoutubeVolume ||
                            prev.mixerYoutubeMuted !== next.mixerYoutubeMuted;
                        if (!changed) return prev;
                        return next;
                    });
                    if (p.currentSlideImageUrl) {
                        setCurrentSlideImageUrl((prev) => prev === p.currentSlideImageUrl ? prev : p.currentSlideImageUrl);
                    }
                    if (p.youtubeVideoId) {
                        setYoutubeVideoId(p.youtubeVideoId);
                        setIsYouTubeOnlyAudio(!!p.isYouTubeOnlyAudio);
                    } else {
                        setYoutubeVideoId(null);
                    }
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        // Late joiner: request current host state (with retries for timing)
                        channel.send({ type: 'broadcast', event: 'hg:request_state', payload: {} });
                        channel.send({ type: 'broadcast', event: 'cw:request', payload: {} });
                        // Retry after 1s and 3s in case the first request was lost
                        const retry1 = setTimeout(() => {
                            channel.send({ type: 'broadcast', event: 'hg:request_state', payload: {} });
                        }, 1000);
                        const retry2 = setTimeout(() => {
                            channel.send({ type: 'broadcast', event: 'hg:request_state', payload: {} });
                        }, 3000);
                        const retry3 = setTimeout(() => {
                            channel.send({ type: 'broadcast', event: 'hg:request_state', payload: {} });
                        }, 8000);
                        // Clean up retries when channel is removed
                        (channel as any)._retryTimers = [retry1, retry2, retry3];
                    }
                });
        } else {
            // Host: listen for state requests from late joiners
            channel
                .on('broadcast', { event: 'hg:request_state' }, () => {
                    // Read from ref to avoid stale closure values
                    const s = hostStateRef.current;
                    channel.send({
                        type: 'broadcast',
                        event: 'hg:state',
                        payload: {
                            isWhiteboardOn: s.showWhiteboard,
                            isSlideModeOn: s.slideModeOn,
                            isPDFReaderOn: !!(s as any).showPDFReader,
                            currentSlideImageUrl: s.currentSlideImageUrl,
                            isScreenSharing: !!s.screenShareMode,
                            isYouTubeOn: !!s.youtubeVideoId,
                            youtubeVideoId: s.youtubeVideoId,
                            activeCameraIdentity: s.activeCameraId,
                            cameraDisplayMode: s.cameraDisplayMode ?? null,
                            videoFilter: s.videoFilter,
                            pdfUrl: s.pdfUrl,
                            pdfName: s.pdfName,
                            pdfPage: s.pdfPage,
                            isYouTubeOnlyAudio: isYouTubeOnlyAudio,
                            mixerVoiceVolume: mixerVoiceVolume,
                            mixerVoiceMuted: mixerVoiceMuted,
                            mixerYoutubeVolume: mixerYoutubeVolume,
                            mixerYoutubeMuted: mixerYoutubeMuted
                        }
                    });
                })
                .subscribe();

            // Heartbeat: broadcast state every 15s (evita recargas/ saltos cada pocos segundos en espectadores)
            const heartbeat = setInterval(() => {
                const s = hostStateRef.current;
                channel.send({
                    type: 'broadcast',
                    event: 'hg:state',
                    payload: {
                        isWhiteboardOn: s.showWhiteboard,
                        isSlideModeOn: s.slideModeOn,
                        isPDFReaderOn: !!(s as any).showPDFReader,
                        currentSlideImageUrl: s.currentSlideImageUrl,
                        isScreenSharing: !!s.screenShareMode,
                        isYouTubeOn: !!s.youtubeVideoId,
                        youtubeVideoId: s.youtubeVideoId,
                        activeCameraIdentity: s.activeCameraId,
                        cameraDisplayMode: s.cameraDisplayMode ?? null,
                        videoFilter: s.videoFilter,
                        pdfUrl: s.pdfUrl,
                        pdfName: s.pdfName,
                        pdfPage: s.pdfPage,
                        isYouTubeOnlyAudio: isYouTubeOnlyAudio,
                        mixerVoiceVolume: mixerVoiceVolume,
                        mixerVoiceMuted: mixerVoiceMuted,
                        mixerYoutubeVolume: mixerYoutubeVolume,
                        mixerYoutubeMuted: mixerYoutubeMuted
                    }
                });
            }, 15000);
            (channel as any)._heartbeat = heartbeat;
        }

        return () => {
            // Clear retry timers if any
            if ((channel as any)._retryTimers) {
                (channel as any)._retryTimers.forEach((t: any) => clearTimeout(t));
            }
            if ((channel as any)._heartbeat) {
                clearInterval((channel as any)._heartbeat);
            }
            supabaseLive.removeChannel(channel);
            slideImgChannelRef.current = null;
        };
    }, [sessionId, isOwnStream]);

    // Host: broadcast global state when it changes
    useEffect(() => {
        if (!isOwnStream || !slideImgChannelRef.current) return;
        console.log('[Broadcaster-Supabase] Sending state:', { showWhiteboard, slideModeOn, showPDFReader, pdfUrl });
        slideImgChannelRef.current.send({
            type: 'broadcast',
            event: 'hg:state',
            payload: {
                isWhiteboardOn: showWhiteboard,
                isSlideModeOn: slideModeOn,
                isPDFReaderOn: showPDFReader,
                currentSlideImageUrl: currentSlideImageUrl,
                isScreenSharing: !!screenShareMode,
                isYouTubeOn: !!youtubeVideoId,
                youtubeVideoId: youtubeVideoId,
                activeCameraIdentity: activeCameraId,
                cameraDisplayMode: cameraDisplayModeOverride ?? null,
                pdfUrl: pdfUrl,
                pdfName: pdfName,
                pdfPage: pdfPage,
                isYouTubeOnlyAudio: isYouTubeOnlyAudio,
                mixerVoiceVolume: mixerVoiceVolume,
                mixerVoiceMuted: mixerVoiceMuted,
                mixerYoutubeVolume: mixerYoutubeVolume,
                mixerYoutubeMuted: mixerYoutubeMuted
            }
        });
    }, [isOwnStream, showWhiteboard, slideModeOn, showPDFReader, screenShareMode, youtubeVideoId, activeCameraId, cameraDisplayModeOverride, pdfUrl, pdfName, pdfPage, currentSlideImageUrl, isYouTubeOnlyAudio, mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted]);


    // Host: broadcast image when it changes
    useEffect(() => {
        if (isOwnStream && currentSlideImageUrl && slideImgChannelRef.current) {
            slideImgChannelRef.current.send({
                type: 'broadcast',
                event: 'sl:image',
                payload: { imageUrl: currentSlideImageUrl }
            });
        }
    }, [isOwnStream, currentSlideImageUrl]);

    // Concert & PPV States
    const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
    const [ticketError, setTicketError] = useState<{ required: boolean; price: number } | null>(null);
    const [setlist, setSetlist] = useState<any[]>([]);

    // Access Control State
    const [accessDenied, setAccessDenied] = useState<{
        accessType: 'code' | 'approval' | 'invitation';
        accessStatus: 'none' | 'pending' | 'rejected' | 'unauthenticated';
    } | null>(null);

    // Detectar tamaño de pantalla antes del pintado (evita bloqueo en “Cargando…” esperando isMobile === null en iOS/Android)
    useLayoutEffect(() => {
        const check = () => {
            const mobile = typeof window !== 'undefined' && window.innerWidth < 1024;
            setIsMobile(mobile);
        };
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);

    // ── Auto-activar cámara y micrófono cuando el host va en vivo (audio del live) ──
    useEffect(() => {
        if (!isOwnStream || !isLive) return;
        setIsMicOn(true); // Siempre micrófono on para que el live tenga audio
        if (session?.broadcast_mode === 'browser' || session?.broadcast_mode === 'browser-hls') {
            setIsCamOn(true);
        }
    }, [isOwnStream, isLive, session?.broadcast_mode]);

    // ── Espectador aprobado como speaker: bajar mano; el mic queda como lo eligió el usuario (no forzar encendido). ──
    useEffect(() => {
        if (!isOwnStream && isSpeaker) {
            setIsHandRaised(false);
        }
    }, [isOwnStream, isSpeaker]);

    // ── Si ya no es speaker, cortar mic en estado y en LiveKit (audio={isMicOn} para no espectadores al aire) ──
    useEffect(() => {
        if (!isOwnStream && !isSpeaker) setIsMicOn(false);
    }, [isOwnStream, isSpeaker]);

    const endLive = useCallback(() => {
        if (pendingEndConfirm) {
            if (pendingEndTimerRef.current) clearTimeout(pendingEndTimerRef.current);
            setPendingEndConfirm(false);
            endLiveSession(session, endingLive, setEndingLive, true, elapsedSecs, () => {
                redirectToLivePreviewAfterEnd(session);
            });
        } else {
            setPendingEndConfirm(true);
            pendingEndTimerRef.current = setTimeout(() => {
                setPendingEndConfirm(false);
                pendingEndTimerRef.current = null;
            }, 6000);
        }
    }, [session, endingLive, pendingEndConfirm, elapsedSecs]);

    useEffect(() => () => {
        if (pendingEndTimerRef.current) clearTimeout(pendingEndTimerRef.current);
    }, []);

    useEffect(() => { viewerIdRef.current = getViewerId(sessionId); }, [sessionId]);


    // ── Cargar sesión ──────────────────────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;
        let hasLoadedOnce = false; // ¿Ya tenemos datos de sesión en caché?
        const load = async () => {
            try {
                const ctrl = new AbortController();
                // 15s timeout: más tolerante en móvil 4G/5G vs los 8s previos
                const tid = setTimeout(() => ctrl.abort(), 15000);
                const res = await fetch(`/api/live?id=${sessionId}`, { signal: ctrl.signal });
                clearTimeout(tid);
                const data = await res.json();
                if (!cancelled) {
                    const found = data.sessions?.find((s: any) => s.id === sessionId);
                    if (found) {
                        hasLoadedOnce = true;
                        setSession(prev => {
                            if (!prev) return found;
                            return {
                                ...prev,
                                ...found,
                                // No fijar el máximo: debe poder subir y bajar en tiempo real.
                                viewer_count:
                                    typeof found.viewer_count === 'number'
                                        ? found.viewer_count
                                        : (prev.viewer_count ?? 0),
                            };
                        });
                        
                        // FIX: Forzar egressHlsUrl si detectamos que hay un egress_id activo
                        if (found.egress_id && !found.egress_hls_url) {
                            const r2PublicUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL || 'https://pub-8419614766be4e379468903333333333.r2.dev';
                            const forcedUrl = `${r2PublicUrl}/live_hls/${sessionId}/live.m3u8`;
                            console.log('[Diagnostic] Forcing HLS URL from session ID:', forcedUrl);
                            setEgressHlsUrl(forcedUrl);
                        } else if (found.egress_hls_url) {
                            setEgressHlsUrl(found.egress_hls_url);
                        }

                        // Si terminó la sesión, el cleanup del efecto se encarga de limpiar el intervalo.
                    }
                }
            } catch (err) {
                // ⚠️ FIX: Solo mostrar pantalla de error en el PRIMER fetch.
                // Los refetches periódicos que fallan (red móvil inestable) se ignoran
                // silenciosamente para no interrumpir el live ya cargado.
                if (!cancelled && !hasLoadedOnce) {
                    console.warn('[Live] Error en primer carga — mostrando error:', err);
                    setLoadError(true);
                } else {
                    console.warn('[Live] Refetch periódico falló (ignorado, sesión intacta):', err);
                }
            }
            if (!cancelled) {
                console.log('[Live] Session load finished, loading=false');
                setLoading(false);
            }
        };
        // 30s: realtime de Supabase ya cubre los cambios en vivo; polling es fallback.
        const interval = setInterval(load, 30_000);
        load();

        // Listener en tiempo real para cambios en la sesión (egress_hls_url, status, etc)
        const channel = supabaseLive.channel(`session_updates:${sessionId}`)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` }, (payload) => {
                console.log('[Live] Realtime session update:', payload.new);
                const updated = payload.new as Partial<LiveSession>;
                setSession((prev) =>
                    prev ? ({ ...prev, ...updated } as LiveSession) : ({ ...updated } as LiveSession)
                );
                if (updated.egress_hls_url) {
                    setEgressHlsUrl(updated.egress_hls_url);
                }
            })
            .subscribe();

        return () => { 
            cancelled = true; 
            clearInterval(interval); 
            supabaseLive.removeChannel(channel);
        };
    }, [sessionId]);

    // ── Modo Cine: si el host entra y aún no hay egress, iniciarlo (respaldo si preview abortó el request)
    useEffect(() => {
        if (!isOwnStream || !session || session.status !== 'live' || session.broadcast_mode !== 'browser-hls') return;
        if (session.egress_id || cinemaEgressStartedRef.current) return;
        cinemaEgressStartedRef.current = true;
        (async () => {
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                const token = authSession?.access_token;
                const res = await fetch('/api/egress/start', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                    body: JSON.stringify({ session_id: sessionId }),
                });
                const data = await res.json();
                if (data.ok && data.hls_url) {
                    setEgressHlsUrl(data.hls_url);
                    setSession(prev => prev ? { ...prev, egress_id: data.egress_id, egress_hls_url: data.hls_url } : prev);
                }
            } catch (e) {
                console.warn('[CinemaMode] Fallback egress start failed:', e);
                cinemaEgressStartedRef.current = false;
            }
        })();
    }, [isOwnStream, session?.id, session?.status, session?.broadcast_mode, session?.egress_id, sessionId]);

    // ── Verificar seguimiento (Central Project) ──────────────────────────────────
    useEffect(() => {
        if (!session?.host_id || !currentUserId) return;
        (async () => {
            try {
                // Tracking follows stays in the central project (marketplace core)
                const { data } = await supabase.from('follows')
                    .select('follower_id').eq('follower_id', currentUserId).eq('seller_id', session.host_id).maybeSingle();
                setIsFollowing(!!data);
            } catch { }
        })();
    }, [session?.host_id, currentUserId]);

    // ── Activar sesión automáticamente si soy el host/admin y está en 'scheduled' ─
    useEffect(() => {
        if (!session || (!isOwnStream && !isAdmin) || (session.status !== 'scheduled' && session.status !== 'draft')) return;

        console.log('[Live] Attempting auto-activation for session:', sessionId, 'isOwnStream:', isOwnStream, 'isAdmin:', isAdmin);
        activateLiveSession(sessionId, setSession);
    }, [session?.status, isOwnStream, isAdmin, sessionId]);

    useEffect(() => {
        let cancelled = false;

        async function loadProfileAndAccess(userId: string) {
            try {
                const { data: p } = await supabaseLive
                    .from('profiles')
                    .select('is_admin, full_name, nickname, avatar_url')
                    .eq('id', userId)
                    .maybeSingle();
                if (cancelled) return;
                setIsAdmin(!!p?.is_admin);
                if (p?.nickname || p?.full_name) setCurrentUserName(p.nickname || p.full_name);
                const rowAv = typeof p?.avatar_url === 'string' ? p.avatar_url.trim() : '';
                if (rowAv) setCurrentUserAvatarUrl(rowAv);
                const res = await fetch(`/api/live/access?session_id=${sessionId}`);
                const accessData = await res.json();
                if (cancelled) return;
                if (accessData.status) setSpeakerStatus(accessData.status);
                // speaker = host aprobó mic (approve_voice); compat: approved en salas públicas (datos viejos)
                const speakerEnabled =
                    accessData.role === 'speaker' ||
                    accessData.status === 'speaker' ||
                    (session?.access_type === 'public' && accessData.status === 'approved');
                setIsSpeaker(!!speakerEnabled);
            } catch (err) {
                console.warn('[Live] Perfil/acceso (no bloquea sesión):', err);
            }
        }

        (async () => {
            setAuthLoading(true);
            let hadLocalUser = false;
            try {
                // 1) Sesión local (rápido): evita pantalla "Acceso restringido" si el JWT está en storage
                const { data: { session: localSession } } = await supabase.auth.getSession();
                if (cancelled) return;
                if (localSession?.user) {
                    hadLocalUser = true;
                    const u = localSession.user;
                    setCurrentUserId(u.id);
                    const meta = u.user_metadata;
                    setCurrentUserName(meta?.full_name || meta?.username || u.email?.split('@')[0] || null);
                    const metaPic = typeof meta?.avatar_url === 'string' ? meta.avatar_url.trim()
                        : typeof (meta as { picture?: string })?.picture === 'string' ? String((meta as { picture?: string }).picture).trim() : '';
                    setCurrentUserAvatarUrl(metaPic || null);
                } else {
                    setCurrentUserId(null);
                    setCurrentUserName(null);
                    setCurrentUserAvatarUrl(null);
                }
            } finally {
                if (!cancelled) setAuthLoading(false);
            }

            // 2) Validación servidor + perfiles Live — NO borrar sesión si getUser falla pero había JWT local
            // (red, timeout, reloj; antes se mostraba "Acceso restringido" tras login correcto)
            const { data: { user }, error: userErr } = await supabase.auth.getUser();
            if (cancelled) return;
            if (user) {
                setCurrentUserId(user.id);
                const meta = user.user_metadata;
                setCurrentUserName(meta?.full_name || meta?.username || user.email?.split('@')[0] || null);
                const metaPic = typeof meta?.avatar_url === 'string' ? meta.avatar_url.trim()
                    : typeof (meta as { picture?: string })?.picture === 'string' ? String((meta as { picture?: string }).picture).trim() : '';
                setCurrentUserAvatarUrl(metaPic || null);
                void loadProfileAndAccess(user.id);
            } else if (!hadLocalUser) {
                setCurrentUserId(null);
                setCurrentUserName(null);
                setCurrentUserAvatarUrl(null);
                setIsAdmin(false);
                if (userErr) console.warn('[Live] Sin sesión:', userErr.message);
            } else {
                if (userErr) {
                    console.warn('[Live] getUser no confirmó; se mantiene sesión local:', userErr.message);
                }
                const { data: { session: s2 } } = await supabase.auth.getSession();
                if (s2?.user) void loadProfileAndAccess(s2.user.id);
            }
        })();

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, authSession) => {
            // Nunca hacer setCurrentUserId(null) por un callback con session null salvo cierre real de sesión.
            // Durante TOKEN_REFRESHED / carreras, Supabase puede emitir null y volvía a mostrar "Acceso restringido".
            if (event === 'SIGNED_OUT') {
                setCurrentUserId(null);
                setCurrentUserName(null);
                setCurrentUserAvatarUrl(null);
                setIsAdmin(false);
                return;
            }
            if (authSession?.user) {
                setCurrentUserId(authSession.user.id);
                const u = authSession.user;
                const meta = u.user_metadata;
                setCurrentUserName(meta?.full_name || meta?.username || u.email?.split('@')[0] || null);
                const metaPic = typeof meta?.avatar_url === 'string' ? meta.avatar_url.trim()
                    : typeof (meta as { picture?: string })?.picture === 'string' ? String((meta as { picture?: string }).picture).trim() : '';
                setCurrentUserAvatarUrl(metaPic || null);
                void loadProfileAndAccess(u.id);
                return;
            }
            if (event === 'INITIAL_SESSION') {
                setCurrentUserId(null);
                setCurrentUserName(null);
                setCurrentUserAvatarUrl(null);
                setIsAdmin(false);
                return;
            }
            void supabase.auth.getSession().then(({ data: { session: s } }) => {
                if (cancelled) return;
                if (s?.user) {
                    setCurrentUserId(s.user.id);
                    const u = s.user;
                    const meta = u.user_metadata;
                    setCurrentUserName(meta?.full_name || meta?.username || u.email?.split('@')[0] || null);
                    const metaPic = typeof meta?.avatar_url === 'string' ? meta.avatar_url.trim()
                        : typeof (meta as { picture?: string })?.picture === 'string' ? String((meta as { picture?: string }).picture).trim() : '';
                    setCurrentUserAvatarUrl(metaPic || null);
                    void loadProfileAndAccess(u.id);
                }
            });
        });
        return () => {
            cancelled = true;
            subscription.unsubscribe();
        };
    }, [sessionId]);

    // ── Realtime Voice Status Listener (for Spectators) ─────────────────────
    useEffect(() => {
        if (isOwnStream || !sessionId || !currentUserId) return;

        const channel = supabaseLive.channel(`voice_status:${currentUserId}`)
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'live_access',
                filter: `user_id=eq.${currentUserId}`
            }, (payload) => {
                const updated = payload.new as any;
                if (updated.session_id !== sessionId) return;

                console.log('[SpeakerStatus] Realtime update:', updated.status, updated.role);
                if (updated.status) setSpeakerStatus(updated.status);
                const speakerEnabled =
                    updated.status === 'speaker' ||
                    (session?.access_type === 'public' && updated.status === 'approved');
                setIsSpeaker(!!speakerEnabled);

                if (speakerEnabled) {
                    console.log('[SpeakerStatus] Micrófono autorizado por el anfitrión');
                }
            })
            .subscribe();

        return () => { supabaseLive.removeChannel(channel); };
    }, [isOwnStream, sessionId, currentUserId, session?.access_type]);

    // ── Contador de tiempo del live ───────────────────────────────────────────
    useEffect(() => {
        if (!session?.started_at || session.status !== 'live') return;
        const base = new Date(session.started_at).getTime();
        const tick = () => {
            const secs = Math.floor((Date.now() - base) / 1000);
            setElapsedSecs(secs);
            elapsedSecsRef.current = secs;
        };
        tick();
        const t = setInterval(tick, 1000);
        return () => clearInterval(t);
    }, [session?.started_at, session?.status]);

    // Cola de llamadas al aire (host): API con service role — el cliente `supabaseLive` en el navegador
    // a veces no tiene JWT (proyecto Live aparte), RLS devolvía vacío y Realtime no notificaba.
    useEffect(() => {
        if (!isOwnStream || !sessionId) return;

        voicePollPrimedRef.current = false;
        let cancelled = false;

        const loadRequests = async () => {
            try {
                const token = await getAuthToken();
                if (!token) return;
                const res = await fetch(
                    `/api/live/voice-requests?session_id=${encodeURIComponent(sessionId)}`,
                    {
                        headers: { authorization: `Bearer ${token}` },
                        cache: 'no-store',
                    },
                );
                if (!res.ok || cancelled) {
                    if (!cancelled && res.status !== 401) {
                        try {
                            const errBody = await res.json().catch(() => ({}));
                            console.warn('[voice-requests]', res.status, errBody?.error || res.statusText);
                        } catch {
                            console.warn('[voice-requests]', res.status);
                        }
                    }
                    return;
                }
                const json = await res.json();
                const next = (json.requests || []) as Array<{ user_id: string; profiles?: unknown }>;
                setVoiceRequests((prev) => {
                    if (voicePollPrimedRef.current) {
                        const prevIds = new Set(prev.map((r) => r.user_id));
                        for (const row of next) {
                            if (row.user_id && !prevIds.has(row.user_id)) {
                                handRaiseToastRef.current(row.user_id);
                            }
                        }
                    } else {
                        voicePollPrimedRef.current = true;
                    }
                    return next;
                });
            } catch {
                /* silencioso */
            }
        };

        void loadRequests();
        const poll = setInterval(() => {
            void loadRequests();
        }, 2000);

        return () => {
            cancelled = true;
            clearInterval(poll);
        };
    }, [isOwnStream, sessionId]);

    const handleVoiceRequest = async () => {
        if (!currentUserId) {
            setShowLoginPrompt(true);
            return;
        }
        setRequestingVoice(true);
        try {
            const { data: auth } = await supabase.auth.getSession();
            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${auth.session?.access_token}` },
                body: JSON.stringify({ session_id: sessionId, action: 'request_voice' })
            });
            const data = await res.json();
            if (data.ok) {
                setSpeakerStatus('requested');
            } else {
                alert(data.error || 'Error al solicitar hablar');
            }
        } catch (err) {
            console.error('[VoiceRequest] Error:', err);
        } finally {
            setRequestingVoice(false);
        }
    };

    // ── Resetear token cuando sesión pasa a 'live' para permitir reintento ──
    useEffect(() => {
        if (session?.status === 'live' && !livekitToken) {
            // En modo meeting SIEMPRE necesitamos token, incluso si hay hlsUrl (OBS)
            if (isMeetingType || !hlsUrl) {
                tokenFetchedRef.current = false;
            }
        }
    }, [session?.status, livekitToken, hlsUrl, isMeetingType]);

    // ── Watchdog para asegurar que el token se obtenga en Meetings ──
    useEffect(() => {
        if (isMeetingType && isLive && !livekitToken && tokenFetchedRef.current) {
            const t = setTimeout(() => {
                console.log('[WATCHDOG] Token missing in Meeting, retrying...');
                tokenFetchedRef.current = false;
                setTokenRetry(prev => prev + 1);
            }, 5000); // Reintento cada 5 segundos si estamos atascados
            return () => clearTimeout(t);
        }
    }, [isMeetingType, isLive, livekitToken, tokenRetry]);

    // ── Watchdog Android/Podcast/Host: evita quedarse en "Conectando al stream..." si el primer fetch de token falla ──
    useEffect(() => {
        if (!isLive || livekitToken || !tokenFetchedRef.current) return;
        // Casos donde sin token no podemos arrancar el live/video en tiempo real
        const mustHaveToken = isOwnStream || isRadioStudioType || isMeetingType || !hlsUrl;
        if (!mustHaveToken) return;
        const t = setTimeout(() => {
            console.log('[WATCHDOG] Token missing (podcast/android fallback), retrying...');
            tokenFetchedRef.current = false;
            setTokenRetry(prev => prev + 1);
        }, 6000);
        return () => clearTimeout(t);
    }, [isLive, livekitToken, isOwnStream, isRadioStudioType, isMeetingType, hlsUrl, tokenRetry]);

    // ── Re-fetch token when isOwnStream changes (host auth restored after refresh) ──
    useEffect(() => {
        if (isOwnStream && livekitToken) {
            // Host got a viewer token initially, need to re-fetch with host=true
            setLivekitToken(null);
            tokenFetchedRef.current = false;
        }
    }, [isOwnStream]);

    /**
     * URL HLS del propio MediaMTX para modo OBS. Desacoplado del efecto del token LiveKit.
     * `shouldUseObsHls` incluye `?obs=1` desde preview para el primer paint si el GET aún no trae `broadcast_mode`.
     */
    useEffect(() => {
        if (!sessionId) return;
        if (shouldUseObsHls) {
            setHlsUrl(`https://livekit.gopocket.com.mx/hls/${sessionId}.m3u8`);
        } else {
            setHlsUrl(null);
        }
    }, [sessionId, shouldUseObsHls]);

    // ── Conexión al stream — detecta modo (HLS para OBS, WebRTC para browser) ──
    useEffect(() => {
        if (!session) return;
        if (tokenFetchedRef.current) return;
        tokenFetchedRef.current = true;

        // Browser mode o Meeting mode → LiveKit WebRTC (OBS usa HLS arriba + mismo token para sala/chat)
        (async () => {
                try {
                    const authToken = await getAuthToken();
                    const headers: Record<string, string> = {};
                    if (authToken) headers['authorization'] = `Bearer ${authToken}`;
                    const room = (isConcert && selectedParticipantId) ? selectedParticipantId : sessionId;
                    // El host necesita host=true para poder publicar video/audio
                    const hostParam = isOwnStream ? 'true' : 'false';
                    const res = await fetch(`/api/live/token?room=${room}&host=${hostParam}`, {
                        headers,
                        credentials: 'same-origin',
                        cache: 'no-store',
                    });
                    let data: Record<string, unknown> = {};
                    try {
                        const text = await res.text();
                        if (text) data = JSON.parse(text) as Record<string, unknown>;
                    } catch {
                        tokenFetchedRef.current = false;
                        setTimeout(() => setTokenRetry((prev) => prev + 1), 1200);
                        return;
                    }

                    // Host: JWT a veces llega caducado en Safari móvil tras volver de segundo plano — un refresh suele bastar
                    if (res.status === 401 && isOwnStream) {
                        try {
                            await supabase.auth.refreshSession();
                        } catch {
                            /* ignore */
                        }
                        tokenFetchedRef.current = false;
                        setTimeout(() => setTokenRetry((prev) => prev + 1), 400);
                        return;
                    }

                    if (res.status === 403 && data.ticketRequired) {
                        setTicketError({ required: true, price: data.price });
                        setLoading(false);
                        return;
                    }

                    // Access control gating
                    if (res.status === 403 && data.accessRequired) {
                        setAccessDenied({
                            accessType: data.accessType,
                            accessStatus: data.accessStatus || 'none'
                        });
                        setLoading(false);
                        return;
                    }

                    if (data.token) {
                        setLivekitToken(data.token);
                        setLivekitUrl(data.url);
                    } else {
                        // Token no recibido, permitir reintento
                        tokenFetchedRef.current = false;
                        setTimeout(() => setTokenRetry(prev => prev + 1), 1200);
                    }
                } catch {
                    tokenFetchedRef.current = false;
                    setTimeout(() => setTokenRetry(prev => prev + 1), 1500);
                }
            })();
    }, [session?.status, sessionId, isConcert, selectedParticipantId, isOwnStream, tokenRetry]);

    // ── Vistas en tiempo real con Supabase Realtime Presence ──────────────────
    // No necesita tabla extra — usa WebSockets que Supabase ya tiene habilitados
    useEffect(() => {
        if (!session || session.status !== 'live') return;
        const vid = viewerIdRef.current;

        const channel = supabaseLive.channel(`live_presence:${sessionId}`, {
            config: { presence: { key: vid } },
        });

        channel
            .on('presence', { event: 'sync' }, () => {
                // Contar todos los espectadores activos
                const state = channel.presenceState();
                const count = Object.keys(state).length;
                setSession(prev => prev ? { ...prev, viewer_count: count } : prev);
                // Guardar en DB en segundo plano (no bloqueante)
                // Also check for egress HLS URL in response
                fetch('/api/live/viewers', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ session_id: sessionId, action: 'sync', viewer_count: count }),
                }).then(r => r.json()).then(data => {
                    // Activate Egress immediately for prime quality if not already active
                    if (data.egress_hls_url && egressHlsUrl !== data.egress_hls_url) {
                        console.log('[Egress] HLS synced from backend:', data.egress_hls_url);
                        setEgressHlsUrl(data.egress_hls_url);
                    }
                }).catch(() => { });
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    // Registrar presencia de este espectador
                    await channel.track({ viewer_id: vid, ts: Date.now() });
                }
            });

        return () => {
            channel.untrack();
            supabaseLive.removeChannel(channel);
        };
    }, [session?.status, sessionId]);

    // ── Fallback robusto de vistas (host + espectador) ────────────────────────
    // Si Presence/Realtime se degrada en móvil o redes inestables, este polling
    // mantiene el contador actualizado sin depender del canal websocket.
    useEffect(() => {
        if (!sessionId) return;
        let cancelled = false;

        const syncViewerCount = async () => {
            try {
                const res = await fetch(`/api/viewers?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
                const data = await res.json().catch(() => ({} as { viewer_count?: number; egress_hls_url?: string | null }));
                if (cancelled) return;
                if (typeof data.viewer_count === 'number') {
                    setSession((prev) => (prev ? { ...prev, viewer_count: data.viewer_count } : prev));
                }
                if (typeof data.egress_hls_url === 'string' && data.egress_hls_url.trim()) {
                    setEgressHlsUrl(data.egress_hls_url);
                }
            } catch {
                // silencioso: es fallback, no debe interrumpir la UI
            }
        };

        void syncViewerCount();
        const id = setInterval(syncViewerCount, 5000);
        const onVisible = () => {
            if (document.visibilityState === 'visible') void syncViewerCount();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            cancelled = true;
            clearInterval(id);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [sessionId]);

    // ── Setlist Voting Realtime ───────────────────────────────────────────────
    useEffect(() => {
        if (!isConcert || !sessionId) return;

        const loadSetlist = async () => {
            const { data } = await supabaseLive.from('live_setlist_voting').select('*').eq('session_id', sessionId).order('votes', { ascending: false });
            if (data) setSetlist(data);
        };

        loadSetlist();

        // ── Setlist Realtime (Data Project) ──────────────────────────────
        const sub = supabaseLive.channel(`setlist:${sessionId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_setlist_voting', filter: `session_id=eq.${sessionId}` }, () => loadSetlist())
            .subscribe();

        return () => { supabaseLive.removeChannel(sub); };
    }, [isConcert, sessionId]);

    const handleSetlistVote = (itemId: string) => handleSetlistVoteAPI(itemId, setlist, currentUserId);

    // ── Q&A & Polls Realtime ──────────────────────────────────────────────────
    useEffect(() => {
        if (!isMeetingType || !sessionId) return;

        const loadQAPolls = async () => {
            try {
                // Misma fuente que MasterclassToolbar: API con service role incluye `answer` para todos los roles.
                const qaRes = await fetch(`/api/live/qa?session_id=${encodeURIComponent(sessionId)}`);
                const qaJson = await qaRes.json().catch(() => ({}));
                if (qaRes.ok) {
                    const qData = Array.isArray((qaJson as { items?: unknown }).items)
                        ? (qaJson as { items: any[] }).items
                        : [];
                    const ordered = [...qData].sort(
                        (a, b) =>
                            new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime(),
                    );
                    const enriched = await Promise.all(
                        ordered.map(async (q: any) => {
                            const { data: p } = await supabaseLive
                                .from('profiles')
                                .select('nickname, avatar_url')
                                .eq('id', q.user_id)
                                .maybeSingle();
                            const answer =
                                typeof q.answer === 'string' && q.answer.trim() ? q.answer.trim() : null;
                            return {
                                id: q.id,
                                userName: p?.nickname || q.user_name || 'Usuario',
                                avatar: p?.avatar_url,
                                text: q.question,
                                upvotes: q.upvotes || 0,
                                isAnswered: !!q.is_answered,
                                isPinned: !!q.is_pinned,
                                answer,
                            };
                        }),
                    );
                    setQaItems(enriched);
                } else {
                    console.error('[QA/Polls] QA API error', (qaJson as { error?: string }).error);
                }

                const { data: pData } = await supabaseLive.from('live_polls').select('*').eq('session_id', sessionId).order('created_at', { ascending: true });
                if (pData) {
                    // Check if current user voted in each poll
                    const pollsWithVotes = await Promise.all(pData.map(async (p: any) => {
                        let userVotedIndex = undefined;
                        if (currentUserId) {
                            const { data: v } = await supabaseLive.from('live_poll_votes').select('option_index').eq('poll_id', p.id).eq('user_id', currentUserId).maybeSingle();
                            if (v) userVotedIndex = v.option_index;
                        }
                        return {
                            id: p.id,
                            question: p.question,
                            options: p.options,
                            isActive: p.is_active,
                            userVotedIndex
                        };
                    }));
                    setPolls(pollsWithVotes);
                }
            } catch (err) { console.error('[QA/Polls] Load failed:', err); }
        };

        loadQAPolls();

        const qaSub = supabaseLive.channel(`qa:${sessionId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_qa_items', filter: `session_id=eq.${sessionId}` }, () => loadQAPolls())
            .subscribe();

        const pollSub = supabaseLive.channel(`polls:${sessionId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_polls', filter: `session_id=eq.${sessionId}` }, () => loadQAPolls())
            .subscribe();

        return () => { supabaseLive.removeChannel(qaSub); supabaseLive.removeChannel(pollSub); };
    }, [isMeetingType, sessionId, currentUserId]);

    const handleAskQuestion = (text: string) => handleAskQuestionAPI(sessionId, currentUserId, text);
    const handleUpvoteQuestion = (id: string) => handleUpvoteQuestionAPI(id, qaItems);
    const handleCreatePoll = (question: string, options: string[]) => handleCreatePollAPI(sessionId, question, options);
    const handleVotePoll = (pollId: string, optionIndex: number) =>
        handleVotePollAPI(sessionId, pollId, optionIndex, currentUserId);
    const isPodcastShoutoutMarker = (text?: string) => typeof text === 'string' && text.startsWith('__POCKET_SHOUTOUT__|');

    // ── Chat — Supabase Realtime + initial fetch ──────────────────────────────
    const loadMessages = useCallback(async () => {
        try {
            const token = await getAuthToken();
            const headers: Record<string, string> = {};
            if (token) headers.Authorization = `Bearer ${token}`;
            const res = await fetch(`/api/live/chat?session_id=${encodeURIComponent(sessionId)}&_ts=${Date.now()}`, {
                headers,
                cache: 'no-store',
            });
            const data = await res.json();
            if (data.messages) setMessages((data.messages as ChatMessage[]).filter((m) => !isPodcastShoutoutMarker(m.message)));
        } catch { }
    }, [sessionId]);

    useEffect(() => {
        loadMessages();
        // Realtime subscription for instant chat updates
        const channel = supabaseLive
            .channel(`live_chat:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `session_id=eq.${sessionId}` },
                async (payload) => {
                    const msg = payload.new as any;
                    const body = String(msg?.message ?? msg?.content ?? '').trim();
                    if (isPodcastShoutoutMarker(body)) return;
                    
                    let profile = null;
                    if (msg.business_profile_id) {
                        const { data } = await supabaseLive
                            .from('business_profiles')
                            .select('id, name, avatar_url, handle')
                            .eq('id', msg.business_profile_id)
                            .maybeSingle();
                        if (data) {
                            profile = {
                                id: data.id,
                                full_name: data.name,
                                avatar_url: data.avatar_url,
                                nickname: data.handle,
                                is_business: true
                            };
                        }
                    } else {
                        const { data } = await supabaseLive
                            .from('profiles')
                            .select('id, full_name, nickname, avatar_url')
                            .eq('id', msg.user_id)
                            .maybeSingle();
                        profile = data;
                    }

                    const newMsg: ChatMessage = {
                        id: msg.id,
                        message: body,
                        created_at: msg.created_at,
                        user_id: msg.user_id,
                        business_profile_id: msg.business_profile_id,
                        is_hidden: !!msg.is_hidden,
                        deleted_at: msg.deleted_at ?? null,
                        profiles: profile || null,
                    };
                    setMessages(prev => {
                        // Don't duplicate if already exists (optimistic)
                        if (prev.some(m => m.id === msg.id)) return prev;
                        // Replace temp message from same user with same text
                        const filtered = prev.filter(m => !(m.id.startsWith('temp-') && m.message === body && m.user_id === msg.user_id));
                        return [...filtered, newMsg];
                    });
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_chat_messages', filter: `session_id=eq.${sessionId}` },
                () => { void loadMessages(); },
            )
            .subscribe();
        return () => { supabaseLive.removeChannel(channel); };
    }, [loadMessages, sessionId]);

    // ── Chat polling en móvil (Android/iOS): Realtime a veces no actualiza; polling asegura mensajes sincronizados
    useEffect(() => {
        if (isMobile !== true) return;
        const intervalMs = 5000;
        const id = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') loadMessages();
        }, intervalMs);
        return () => clearInterval(id);
    }, [isMobile, loadMessages]);

    // ── Chat fallback polling: cada 3s para garantizar chat sincronizado si Realtime falla
    useEffect(() => {
        const intervalMs = 3000;
        const id = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') loadMessages();
        }, intervalMs);
        return () => clearInterval(id);
    }, [loadMessages]);

    // ── Productos ──────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!session?.product_ids?.length) return;
        // Fetch via API to bypass RLS — ensures all products added by host are visible
        fetch(`/api/live/products?ids=${session.product_ids.join(',')}`)
            .then(r => r.json())
            .then(data => { if (data.products) setProducts(data.products); })
            .catch(() => {
                // Fallback to client query (central project for listings catalog)
                supabase.from('listings').select('id, title, price, images').in('id', session.product_ids)
                    .then(({ data }) => { if (data) setProducts(data); });
            });
    }, [session?.product_ids]);

    useEffect(() => {
        // Subastas Live: no forzar autoscroll si el usuario esta leyendo mensajes anteriores.
        if (session?.event_type === 'curso') {
            if (subastasAutoScroll) chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            return;
        }
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, session?.event_type, subastasAutoScroll]);

    const handleSubastasChatScroll = useCallback(() => {
        const el = subastasChatScrollRef.current;
        if (!el) return;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        setSubastasAutoScroll(distanceFromBottom < 56);
    }, []);

    // ── Enviar mensaje ─────────────────────────────────────────────────────────
    const sendMessage = () => sendMessageAPI(sessionId, newMessage, setNewMessage, sending, setSending, setMessages, setShowEmojiPicker, activeBusinessProfile);

    // ── Moderar usuario ─────────────────────────────────────────────────────
    const moderateUser = (userId: string, action: 'mute' | 'ban' | 'kick') => moderateUserAPI(sessionId, userId, action);

    const moderateChatMessage = useCallback(
        async (messageId: string, action: 'hide' | 'show' | 'delete') => {
            if (action === 'delete' && !confirm('¿Eliminar este mensaje para todos?')) return;
            const token = await getAuthToken();
            if (!token) {
                alert('Inicia sesión para moderar');
                return;
            }
            const r = await moderateLiveChatMessage(sessionId, messageId, action, token);
            if (!r.ok) alert(r.error || 'No se pudo completar');
            void loadMessages();
        },
        [sessionId, loadMessages],
    );
 
    // Mano alzada unificada: siempre envía señal al host vía API (live_access) para que el administrador vea y pueda ceder la palabra. Si el espectador está en LiveKit, también actualiza metadata.
    const handleHandRaiseToggle = useCallback(async (localParticipant?: any) => {
        if (!currentUserId) {
            setShowLoginPrompt(true);
            return;
        }
        const newState = !isHandRaised;
        try {
            const { data: auth } = await supabase.auth.getSession();
            const token = auth.session?.access_token;
            if (!token) {
                setShowLoginPrompt(true);
                return;
            }
            const action = newState ? 'request_voice' : 'cancel_voice';
            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ session_id: sessionId, action }),
            });
            const data = await res.json();
            if (!data.ok) {
                if (newState) alert(data.error || 'No se pudo enviar la solicitud');
                return;
            }
            setIsHandRaised(newState);
            setSpeakerStatus(newState ? 'requested' : 'none');
            if (localParticipant) {
                try {
                    let metadata = { handRaised: newState };
                    if (localParticipant.metadata) {
                        try { metadata = { ...JSON.parse(localParticipant.metadata), handRaised: newState }; } catch { }
                    }
                    await localParticipant.setMetadata(JSON.stringify(metadata));
                } catch (e) { console.error('[Hand] Metadata update failed:', e); }
            }
        } catch (e) {
            console.error('[HandRaise] Error:', e);
            if (newState) alert('Error al enviar la solicitud. Reintenta.');
        }
    }, [sessionId, currentUserId, isHandRaised]);

    const handleToggleHand = (localParticipant: any) => handleHandRaiseToggle(localParticipant);
 
    const handlePromoteParticipant = async (identity: string, canPublish: boolean) => {
        if (!isOwnStream) return;
        const rawId =
            extractProfileUserIdFromLiveKitIdentity(identity) ||
            (identity.startsWith('viewer-') ? identity.slice(7) : identity);
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
        if (isUuid) {
            try {
                const token = await getAuthToken();
                const action = canPublish ? 'approve_voice' : 'revoke_voice';
                const res = await fetch('/api/live/access', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                    body: JSON.stringify({ session_id: sessionId, user_id: rawId, action }),
                });
                const data = await res.json();
                if (!data.ok) alert(data.error || 'Error al actualizar micrófono');
            } catch (e) {
                console.error('[Promote/Voice] failed:', e);
            }
            return;
        }
        try {
            const token = await getAuthToken();
            const res = await fetch('/api/live/participants/permissions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ room: sessionId, identity, canPublish }),
            });
            const data = await res.json();
            if (!data.ok) alert(data.error || 'Error al actualizar permisos');
        } catch (e) { console.error('[Promote] failed:', e); }
    };

    const handleHandRaiseToast = useCallback((identity: string) => {
        if (!isOwnStream) return;
        setLastHandRaiseIdentity(identity);
        setShowHandRaiseToast(true);
        
        // Add notification sound
        try {
            const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
            audio.volume = 0.5;
            audio.play();
        } catch (e) {
            console.warn('[Notification] Audio play failed:', e);
        }

        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => {
            setShowHandRaiseToast(false);
        }, 5000);
        
        // Auto-open participants panel to show who it is
        setShowMeetingTools(true);
        setActiveToolTab('participants');
    }, [isOwnStream]);

    handRaiseToastRef.current = handleHandRaiseToast;

    const handleApproveVoice = async (userId: string) => {
        if (!isOwnStream) return;
        try {
            const authToken = await getAuthToken();
            const res = await fetch('/api/live/access', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ session_id: sessionId, user_id: userId, action: 'approve_voice' })
            });
            const data = await res.json();
            if (data.ok) {
                console.log('[Speaker] Approved:', userId);
            } else {
                alert(data.error || 'Error al aprobar orador');
            }
        } catch (err) {
            console.error('[ApproveVoice] Error:', err);
        }
    };

    const handleRevokeVoice = async (userId: string) => {
        if (!isOwnStream) return;
        try {
            const authToken = await getAuthToken();
            const res = await fetch('/api/live/access', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ session_id: sessionId, user_id: userId, action: 'revoke_voice' })
            });
            const data = await res.json();
            if (!data.ok) {
                alert(data.error || 'Error al cortar micrófono');
            }
        } catch (err) {
            console.error('[RevokeVoice] Error:', err);
        }
    };

    const handleCancelVoice = async () => {
        if (!currentUserId) {
            setShowLoginPrompt(true);
            return;
        }
        setRequestingVoice(true);
        try {
            const { data: auth } = await supabase.auth.getSession();
            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${auth.session?.access_token}` },
                body: JSON.stringify({ session_id: sessionId, action: 'cancel_voice' })
            });
            const data = await res.json();
            if (data.ok) {
                setSpeakerStatus('none');
                setIsHandRaised(false);
            } else {
                alert(data.error || 'Error al cancelar solicitud');
            }
        } catch (err) {
            console.error('[CancelVoice] Error:', err);
        } finally {
            setRequestingVoice(false);
        }
    };

    // ── Reacción estilo TikTok — seleccionable + envía a API de ranking ──────
    const [showReactionPicker, setShowReactionPicker] = useState(false);
    const [liveReactionScore, setLiveReactionScore] = useState(0);
    const reactionBatch = useRef(0);
    const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Real-time reaction score for viewer
    useEffect(() => {
        if (!sessionId) return;
        let active = true;
        // Initial fetch
        supabaseLive.from('live_sessions').select('reaction_score').eq('id', sessionId).single()
            .then(({ data }) => { if (data && active) setLiveReactionScore(data.reaction_score || 0); });
        // Subscribe to changes
        // ── Reacciones Realtime (Data Project) ────────────────────────────
        const ch = supabaseLive.channel(`viewer-stats-${sessionId}`)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (payload) => { if (active) setLiveReactionScore((payload.new as any).reaction_score || 0); }
            ).subscribe();
        return () => { active = false; supabaseLive.removeChannel(ch); };
    }, [sessionId]);

    const flushReactions = useCallback(() => {
        const count = reactionBatch.current;
        if (count <= 0) return;
        reactionBatch.current = 0;
        fetch('/api/live/reactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: sessionId, count }),
        }).catch(() => { });
    }, [sessionId]);

    const handleReaction = (emoji: string) => handleReactionAPI(emoji, lastTapRef, floatId, setFloatEmojis, reactionBatch, reactionTimer, flushReactions);

    // ── Seguir ─────────────────────────────────────────────────────────────────
    const toggleFollow = () => toggleFollowAPI(session?.host_id ?? '', currentUserId, isFollowing, setIsFollowing, setFollowLoading);

    // ── Pre-render status checks (NO EARLY RETURNS HERE) ──
    // No enlazar la pantalla de carga a isMobile: en WebKit móvil el layout podía demorar y dejaba isMobile === null → spinner infinito.
    const showLoadingState = loading;
    const showAuthRequired = !loading && !authLoading && !currentUserId;
    const showSessionError = !loading && !authLoading && currentUserId && (loadError || !session);

    const host = session?.profiles;
    const hostName = host?.nickname || host?.full_name || 'Vendedor';

    // ── Pre-render JSX Fragments (NO EARLY RETURNS) ──
    const loadingJsx = showLoadingState ? (
        <div className="fixed inset-0 z-[9998] flex min-h-[100dvh] flex-col items-center justify-center bg-black gap-4">
            <div className="flex items-center gap-2">
                <GoPocketLiveBrand variant="splash" />
            </div>
            <div className="flex items-center gap-2 text-white/75">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <p className="text-sm font-bold">Cargando...</p>
            </div>
        </div>
    ) : null;

    const postLoginPath = `/live/${sessionId}`;
    const loginHref = `/login?redirectTo=${encodeURIComponent(postLoginPath)}`;
    const registerHref = `/register?redirectTo=${encodeURIComponent(postLoginPath)}`;

    const authRequiredJsx = showAuthRequired ? (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-gray-900 text-white gap-6 p-6 backdrop-blur-xl">
            <div className="w-24 h-24 bg-red-500/10 rounded-[32px] flex items-center justify-center border border-red-500/20 shadow-[0_0_50px_rgba(239,68,68,0.1)]">
                <User className="w-12 h-12 text-red-500" />
            </div>
            <div className="text-center max-w-sm">
                <h2 className="text-2xl font-black mb-2 uppercase tracking-tight">Acceso Restringido</h2>
                <p className="text-gray-400 text-sm">Para ver esta transmisión y participar en el chat, debes iniciar sesión o crear una cuenta en este mismo sitio (live.gopocket.com.mx).</p>
            </div>
            <div className="flex flex-col w-full max-w-[280px] gap-3">
                <Link href={loginHref} className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold text-center transition-all active:scale-95 shadow-lg shadow-red-600/20">
                    Iniciar Sesión
                </Link>
                <Link href={registerHref} className="w-full py-3.5 bg-gray-800 hover:bg-gray-700 text-white rounded-2xl font-bold text-center transition-all active:scale-95 border border-white/5">
                    Crear Cuenta
                </Link>
                <Link href="/live" className="w-full py-2 text-gray-500 hover:text-white text-xs font-medium text-center transition-colors">
                    ← Ver otros lives
                </Link>
            </div>
        </div>
    ) : null;

    const sessionErrorJsx = showSessionError ? (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-gray-900 text-white gap-4 p-4">
            {loadError ? <WifiOff className="w-14 h-14 text-gray-600" /> : <Radio className="w-14 h-14 text-gray-600" />}
            <h2 className="text-xl font-bold">{loadError ? 'Sin conexión' : 'Transmisión no encontrada'}</h2>
            <p className="text-gray-400 text-sm text-center">{loadError ? 'Revisa tu conexión.' : 'Esta transmisión ya finalizó.'}</p>
            <div className="flex gap-3">
                {loadError && <button onClick={() => { setLoadError(false); setLoading(true); }} className="bg-red-500 text-white px-4 py-2 rounded-xl font-semibold text-sm">Reintentar</button>}
                <Link href="/live" className="bg-gray-700 text-white px-4 py-2 rounded-xl font-semibold text-sm">← Volver</Link>
            </div>
        </div>
    ) : null;

    // ── Sub-componentes ────────────────────────────────────────────────────────
    const followBtn = !isOwnStream && (
        <button onClick={toggleFollow} disabled={followLoading}
            className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg transition-all active:scale-95 disabled:opacity-60 ${isFollowing ? 'bg-gray-700 text-gray-300 hover:bg-gray-600' : 'bg-red-500 text-white hover:bg-red-600'}`}>
            {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            {followLoading ? '...' : isFollowing ? 'Siguiendo' : 'Seguir'}
        </button>
    );

    /** Rifa host escritorio: herramientas incrustadas en la columna (mejor uso del espacio). */
    const rifaEmbeddedChrome = isRifaSession && isOwnStream && isMobile === false;

    const isBusinessSession = !!session?.business_profile_id;
    const rifaHostModeTabIds = [
        'rifa', 'acceso', 'loteria', 'bingo', 'sorteo', 'estudio',
        ...(isBusinessSession ? ['tienda' as const, 'marketing' as const] : [])
    ];
    type RifaHostModeTabId = typeof rifaHostModeTabIds[number];
    const rifaHostModeLabel: Record<string, string> = {
        rifa: 'Rifa',
        acceso: 'Acceso',
        loteria: 'Lotería',
        bingo: 'Bingo',
        sorteo: 'Sorteo',
        estudio: 'Estudio',
        tienda: 'Mi Tienda',
        marketing: 'Marketing'
    };
    const activeRifaHostToolTab: RifaHostModeTabId | null =
        activeToolTab && rifaHostModeTabIds.includes(activeToolTab as RifaHostModeTabId)
            ? (activeToolTab as RifaHostModeTabId)
            : null;
    const rifaHostMenuButtonLabel = activeRifaHostToolTab ? rifaHostModeLabel[activeRifaHostToolTab] : 'Elegir herramienta';

    const chatInput = isLive ? (
        <div className="flex-shrink-0 border-t border-gray-700 bg-gray-800">
            {/* Reaction picker — emojis seleccionables */}
            {showReactionPicker && (
                <div className="flex items-center gap-1 border-b border-gray-700 bg-gray-900 px-2 py-1.5 overflow-x-auto scrollbar-none">
                    {TIKTOK_EMOJIS.map(e => (
                        <button key={e} onClick={() => handleReaction(e)}
                            className="text-2xl p-1 rounded-lg hover:bg-gray-700 active:scale-125 transition-transform flex-shrink-0 touch-manipulation">{e}</button>
                    ))}
                </div>
            )}
            <div className="flex items-center gap-2 p-2">
                {/* Botón de reacciones — abre picker */}
                <button
                    onClick={() => setShowReactionPicker(v => !v)}
                    className={`flex-shrink-0 flex items-center gap-1 text-2xl select-none active:scale-110 transition-transform touch-manipulation px-1.5 py-0.5 rounded-lg ${
                        showReactionPicker ? 'bg-gray-700' : ''
                    }`}
                    title="Reaccionar">❤️
                    {liveReactionScore > 0 && (
                        <span className="text-[10px] font-black text-rose-400 tabular-nums">
                            {liveReactionScore >= 1000 ? `${(liveReactionScore / 1000).toFixed(1)}K` : liveReactionScore}
                        </span>
                    )}
                </button>

                {/* Micrófono solo si ya fue aprobado como speaker (oculta mano / pedir voz en chat — no funcional para la mayoría de espectadores) */}
                {!isOwnStream && isSpeaker && (
                    <button 
                        type="button"
                        onClick={() => {
                            setIsMicOn((m) => !m);
                        }}
                        disabled={false}
                        className={`flex-shrink-0 p-2.5 rounded-xl transition-all active:scale-95 touch-manipulation relative
                            ${isMicOn
                                ? 'bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.4)]'
                                : 'bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.35)]'}`}
                        title={
                            isMicOn
                                ? 'Silenciar tu micrófono (el live deja de escucharte)'
                                : 'Activar tu micrófono'
                        }
                    >
                        {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                    </button>
                )}

                <div className="relative flex-1 flex items-center gap-2">
                    <ProfileSwitcher
                        compact
                        userId={currentUserId ?? undefined}
                        userName={currentUserName ?? undefined}
                        userAvatar={currentUserAvatarUrl}
                    />
                    <div className="relative flex-1 flex items-center">
                        {showEmojiPicker && <EmojiPicker onPick={e => setNewMessage(prev => prev + e)} onClose={() => setShowEmojiPicker(false)} />}
                        <button
                            onClick={() => setShowEmojiPicker(v => !v)}
                            className="absolute left-3 z-10 touch-manipulation text-yellow-400 hover:text-yellow-300"
                            title="Emojis"
                        >
                            <Smile className="w-5 h-5" />
                        </button>
                        <input type="text" value={newMessage} onChange={e => setNewMessage(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); sendMessage(); } }}
                            placeholder="Escribe un mensaje..." maxLength={500}
                            className="w-full bg-gray-700 text-white text-sm rounded-xl pl-10 pr-3 py-2.5 outline-none focus:ring-2 focus:ring-red-500 placeholder-gray-500"
                        />
                    </div>
                </div>
                <button type="button" onClick={sendMessage} disabled={!newMessage.trim() || sending}
                    className="flex-shrink-0 rounded-xl p-2.5 text-white transition-all active:scale-95 touch-manipulation bg-red-500 hover:bg-red-600 disabled:opacity-40">
                    <Send className="w-4 h-4" />
                </button>
            </div>
        </div>
    ) : (
        <div className="flex-shrink-0 border-t border-gray-700 bg-gray-800 p-3 text-center text-sm text-gray-500">
            Esta transmisión ha finalizado
        </div>
    );

    const canModerate = isOwnStream || isAdmin;

    const renderMessages = () => messages.map(msg => {
        const sender = msg.profiles;
        const senderName = liveChatDisplayName(sender);
        const avatarUrl = liveChatAvatarSrc(sender);
        const isHostMsg = sender?.id === session?.host_id || msg.user_id === session?.host_id;
        const showModTools =
            canModerate &&
            msg.user_id &&
            msg.user_id !== currentUserId &&
            (!session?.host_id || msg.user_id !== session.host_id);
        const showMsgMod = canModerate && !msg.id.startsWith('temp-');
        return (
            <div
                key={msg.id}
                className={`group flex items-start gap-2 ${msg.id.startsWith('temp-') ? 'opacity-60' : ''} ${msg.is_hidden ? 'rounded-lg border border-amber-500/30 bg-amber-500/5 pl-1.5 pr-1 py-0.5' : ''}`}
            >
                {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full object-cover ring-1 ring-white/10" />
                ) : (
                    <div
                        className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                            isHostMsg ? 'bg-red-500 text-white' : 'bg-gray-700 text-gray-300'
                        }`}
                    >
                        {senderName.charAt(0).toUpperCase()}
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <span className={`text-[10px] font-semibold ${isHostMsg ? 'text-red-400' : sender?.is_business ? 'text-blue-400' : 'text-gray-400'}`}>
                        {senderName}
                        {sender?.is_business && (
                            <span className="ml-1 rounded bg-blue-500/20 px-1 text-[8px] text-blue-300 border border-blue-500/20">
                                Negocio
                            </span>
                        )}
                        {isHostMsg && (
                            <span className="ml-1 rounded bg-red-500/20 px-1 text-[8px] text-red-300">
                                Vendedor
                            </span>
                        )}
                        {msg.is_hidden && (
                            <span className="ml-1 rounded bg-amber-500/20 px-1 text-[8px] text-amber-200 border border-amber-500/25">
                                Oculto para espectadores
                            </span>
                        )}
                    </span>
                    <p className="text-sm break-words text-white">
                        {msg.message || (msg as { content?: string }).content || ''}
                    </p>
                </div>
                {(showMsgMod || showModTools) && (
                    <div className="flex shrink-0 flex-col items-end gap-1 sm:opacity-90">
                        {showMsgMod && (
                            <div className="flex items-center gap-0.5">
                                {!msg.is_hidden ? (
                                    <button
                                        type="button"
                                        onClick={() => void moderateChatMessage(msg.id, 'hide')}
                                        title="Ocultar a espectadores"
                                        className="p-1 rounded text-gray-500 transition-colors hover:bg-amber-400/10 hover:text-amber-300"
                                    >
                                        <EyeOff className="w-3.5 h-3.5" />
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void moderateChatMessage(msg.id, 'show')}
                                        title="Volver a mostrar a espectadores"
                                        className="p-1 rounded text-gray-500 transition-colors hover:bg-emerald-400/10 hover:text-emerald-300"
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => void moderateChatMessage(msg.id, 'delete')}
                                    title="Eliminar mensaje"
                                    className="p-1 rounded text-gray-500 transition-colors hover:bg-red-400/10 hover:text-red-400"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                        {showModTools && (
                            <div className="flex items-center gap-0.5">
                                <button onClick={() => moderateUser(msg.user_id!, 'mute')} title="Silenciar"
                                    className="p-1 rounded text-gray-500 transition-colors hover:bg-yellow-400/10 hover:text-yellow-400">
                                    <VolumeX className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => moderateUser(msg.user_id!, 'kick')} title="Expulsar"
                                    className="p-1 rounded text-gray-500 transition-colors hover:bg-orange-400/10 hover:text-orange-400">
                                    <UserX className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => moderateUser(msg.user_id!, 'ban')} title="Bloquear"
                                    className="p-1 rounded text-gray-500 transition-colors hover:bg-red-400/10 hover:text-red-400">
                                    <Ban className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    });

    const isSubastasLive = session?.event_type === 'curso';
    const resolvedEventType = normalizedEventType || (session?.event_type || '');
    const floatEmojisEl = floatEmojis.map(r => (
        <div
            key={r.id}
            className={`absolute pointer-events-none select-none z-30 ${
                isSubastasLive ? 'text-5xl drop-shadow-[0_0_14px_rgba(255,255,255,0.45)]' : 'text-3xl'
            }`}
            style={{
                left: `${r.x}%`,
                bottom: isSubastasLive ? '120px' : '80px',
                animation: isSubastasLive ? 'float-up-emoji-subastas 3.2s ease-out forwards' : 'float-up-emoji 2.5s ease-out forwards',
            }}
        >
            {r.emoji}
        </div>
    ));

    // ── VIDEO — HLS para OBS streams, WebRTC para browser streams ──────────────
    // Prioridad: 
    // 1. WebRTC (LiveKit) — Para el host (latencia 0) y para pocos espectadores
    // 2. HLS (Directo) — Si hay un hlsUrl (OBS)
    // 3. HLS (CDN) — Si hay muchos espectadores (>=30) y egressHlsUrl disponible

    // El host SIEMPRE usa WebRTC. Meeting-type viewers SIEMPRE usan WebRTC (necesitan LiveKit).
    // Non-meeting: antes solo móvil prefería WebRTC si no era Modo Cine → en PC, con egress activo, el espectador
    // caía en HLS (CDN) y se veía peor / más retraso. Misma regla en escritorio y móvil cuando el live es desde navegador.
    // FIX: Si estamos en modo browser-hls pero egressHlsUrl AÚN NO ESTÁ LISTO, mantenemos WebRTC para no quedar en "conectando...".
    const hasValidHlsUrl = !!egressHlsUrl && egressHlsUrl.startsWith('http');
    const isOBSMode = shouldUseObsHls;

    // WebRTC usage: Host, approved meeting participants, OR approved voice speakers
    // Exception: In OBS mode, viewers MUST use HLS (OBS publishes via MediaMTX → HLS, not WebRTC)
    // Modo Cine (browser-hls): priorizar HLS/egress cuando exista; resto de lives desde navegador: WebRTC (mejor calidad y latencia que CDN).
    const canSpeak = isOwnStream || isSpeaker;
    /** Host o invitado con mic: LiveKit debe pedir cámara+mic al conectar (true,true). Si pasamos false,false al inicio, SignalConnected ya disparó y setMicrophoneEnabled(true) por props NUNCA se ejecuta → sin audio para espectadores. El estado real lo ajusta LiveVideo con setCameraEnabled/setMicrophoneEnabled. */
    const shouldAcquireCapture = isOwnStream || isSpeaker;
    const preferWebRTCUnlessCinemaMode = session?.broadcast_mode !== 'browser-hls';
    const useWebRTC =
        (canSpeak || !hasValidHlsUrl || preferWebRTCUnlessCinemaMode) && !!livekitToken && (!isOBSMode || isOwnStream);

    const isPPV = ['concierto', 'masterclass', 'curso'].includes(session?.event_type ?? '') && ((session as any)?.price ?? 0) > 0;

    const useCDN = !isOwnStream && !useWebRTC && isLive && hasValidHlsUrl && hlsReady;
    // OBS viewer: directly use hlsUrl (MediaMTX HLS), skip CDN/WebRTC
    const useDirectHLS = !isOwnStream && !useWebRTC && !useCDN && isLive && !!hlsUrl && hlsReady;

    // Mantener pantalla de marca hasta que exista reproducción real del video HLS.
    useEffect(() => {
        setHlsPlaybackReady(false);
    }, [useCDN, useDirectHLS, hlsUrl, egressHlsUrl, isLive]);

    // Fallback para viewers móviles/HLS: sincronizar YouTube desde event_config
    // cuando no hay canal de estado LiveKit activo.
    useEffect(() => {
        if (isOwnStream || session?.event_type !== 'rifa') return;
        const ec = session?.event_config && typeof session.event_config === 'object'
            ? (session.event_config as Record<string, unknown>)
            : null;
        const raw = ec?.studio_youtube_video_id ?? ec?.youtube_video_id;
        const fallbackVideoId = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        const viewerNeedsFallbackSync = useCDN || useDirectHLS || !livekitToken;
        if (!viewerNeedsFallbackSync) return;
        if (fallbackVideoId !== youtubeVideoId) {
            setYoutubeVideoId(fallbackVideoId);
        }
    }, [isOwnStream, session?.event_type, session?.event_config, useCDN, useDirectHLS, livekitToken, youtubeVideoId]);

    // HLS: empezar muted para que autoplay funcione en todos los navegadores
    // Podcast/beneficencia: `PodcastVideoOverlay` ya pone “Activar audio” a pantalla completa — no duplicar botón rojo en HLS.
    const hlsMutedForAutoplay = true;
    const hlsHideUnmuteForRadioViewer = isRadioStudioType && !isOwnStream;
    const effectiveCameraDisplayMode = isOwnStream
        ? cameraDisplayModeOverride
        : (remoteHostState.cameraDisplayMode ?? null);
    const mainVideoObjectFit = liveMainVideoObjectFit(effectiveCameraDisplayMode, isMobile);
    /** WebRTC: capa PNG en LiveVideo. HLS: `podcastPngLayerOnHls`. Si publishData falla, usar `event_config` en sesión (realtime). */
    const overlaysPersistedInSession = parsePodcastVideoOverlays(
        session?.event_config && typeof session.event_config === 'object' && !Array.isArray(session.event_config)
            ? (session.event_config as Record<string, unknown>).podcast_video_overlays
            : undefined,
    );
    const remoteOv = remoteHostState.podcastVideoOverlays ?? [];
    const podcastOverlaysSynced = isOwnStream
        ? podcastVideoOverlays
        : remoteOv.length > 0
          ? remoteOv
          : overlaysPersistedInSession;
    const podcastPngLayerOnHls =
        isRadioStudioType && podcastOverlaysSynced.length > 0 ? (
            <VideoOverlayLayer overlays={podcastOverlaysSynced} editable={false} />
        ) : null;
    const effectiveViewerStudioLogo =
        remoteHostState.studioLogoUrl ??
        (typeof session?.studio_logo_url === 'string' && session.studio_logo_url.trim()
            ? session.studio_logo_url.trim()
            : null);
    const liveVideo = useDirectHLS ? (
        // HLS Player — estilo YouTube, con buffer y sin freezes
        <div className="absolute inset-0 min-h-0 min-w-0 relative">
            <HLSPlayer
                src={hlsUrl!}
                className="w-full h-full"
                videoObjectFit={mainVideoObjectFit}
                autoPlay={true}
                muted={hlsMutedForAutoplay}
                hideUnmuteButton={hlsHideUnmuteForRadioViewer}
                onPlaying={() => setHlsPlaybackReady(true)}
            />
            {podcastPngLayerOnHls}
            {!hlsPlaybackReady && (
                <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black gap-4 pointer-events-none">
                    <div className="flex items-center gap-2">
                        <GoPocketLiveBrand variant="splash" />
                    </div>
                    <div className="flex items-center gap-2 text-white/75">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        <p className="text-sm font-bold">Cargando...</p>
                    </div>
                </div>
            )}
        </div>
    ) : useCDN ? (
        // Egress HLS — auto-activated at 30+ viewers, served via Cloudflare CDN
        <div className="absolute inset-0 min-h-0 min-w-0 relative">
            <HLSPlayer
                src={egressHlsUrl!}
                className="w-full h-full"
                videoObjectFit={mainVideoObjectFit}
                autoPlay={true}
                muted={hlsMutedForAutoplay}
                hideUnmuteButton={hlsHideUnmuteForRadioViewer}
                onPlaying={() => setHlsPlaybackReady(true)}
            />
            {podcastPngLayerOnHls}
            {!hlsPlaybackReady && (
                <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black gap-4 pointer-events-none">
                    <div className="flex items-center gap-2">
                        <GoPocketLiveBrand variant="splash" />
                    </div>
                    <div className="flex items-center gap-2 text-white/75">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        <p className="text-sm font-bold">Cargando...</p>
                    </div>
                </div>
            )}
            <div className="absolute top-2 right-2 z-[35] bg-black/60 backdrop-blur-sm text-green-400 text-[10px] font-mono px-2 py-0.5 rounded-full">
                CDN
            </div>
        </div>
    ) : (!livekitToken && !isOwnStream) ? (
        // Sin token y sin HLS listo: no montar LiveVideo (usa hooks LiveKit) fuera de LiveKitRoom.
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black gap-4">
            <div className="flex items-center gap-2">
                <GoPocketLiveBrand variant="splash" />
            </div>
            <div className="flex items-center gap-2 text-white/75">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <p className="text-sm font-bold">Cargando...</p>
            </div>
        </div>
    ) : (
        <LiveVideo
            hostAvatar={session?.profiles?.avatar_url}
            hostName={hostName}
            sessionTitle={session?.title || ''}
            isLive={isLive}
            sessionId={sessionId}
            isConcert={isConcert}
            isOwnStream={isOwnStream}
            isCamOn={isCamOn}
            isMicOn={isMicOn}
            broadcastMode={shouldUseObsHls ? 'obs' : session?.broadcast_mode}
            hlsUrl={hlsUrl}
            videoFilter={videoFilter}
            wallpaperUrl={isRadioStudioType ? null : wallpaperUrl}
            cameraWallpaperEnabled={
                isOwnStream ? cameraWallpaperEnabled : (remoteHostState.cameraWallpaperEnabled !== false)
            }
            hostCameraOn={isOwnStream ? !!isCamOn : (remoteHostState.hostCameraOn ?? true)}
            cameraDisplayMode={effectiveCameraDisplayMode}
            isMobile={isMobile ?? undefined}
            activeCameraIdentity={isOwnStream ? activeCameraId : (remoteHostState.activeCameraIdentity ?? null)}
            hostProfileUserId={session?.host_id ?? null}
            podcastVideoOverlays={podcastOverlaysSynced}
            onPodcastVideoOverlaysChange={isOwnStream ? setPodcastVideoOverlays : undefined}
        />
    );

    // Wrap liveVideo con estudio radio (podcast / beneficencia)
    const radioLiveVideo = isRadioStudioType ? (
        <PodcastVideoOverlay
            isLive={isLive}
            isOwnStream={isOwnStream}
            viewerCount={session?.viewer_count || 0}
            audioStream={localAudioStream}
            studioLogoUrl={isOwnStream ? studioLogoUrl : effectiveViewerStudioLogo}
            studioVariant={isBeneficenciaSession ? 'beneficencia' : 'podcast'}
            sessionId={isBeneficenciaSession ? sessionId : undefined}
            showBeneficenciaGoalBar={
              !isBeneficenciaSession ||
              (session?.beneficencia_show_goal_bar !== false &&
                (isOwnStream || remoteHostState.beneficenciaGoalBarVisible !== false))
            }
        >
            {liveVideo}
        </PodcastVideoOverlay>
    ) : liveVideo;

    // Componente Loteria Full Stage si requiere
    const loteriaEffectiveLayoutMode = isOwnStream ? loteriaLayoutMode : (remoteHostState.loteriaLayoutMode || 'sidebar');
    const loteriaStageContent = (loteriaEffectiveLayoutMode !== 'sidebar' && loteriaEffectiveLayoutMode !== 'video-only') ? (
        <LoteriaFullStage
            currentCard={isOwnStream ? loteriaCurrentCard : (remoteHostState.loteriaCurrentCard ?? null)}
            historyProp={isOwnStream ? loteriaHistory : (remoteHostState.loteriaHistory ?? [])}
            maxPlayers={isOwnStream ? loteriaMaxPlayers : (remoteHostState.loteriaMaxPlayers ?? 10)}
            approvedPlayers={isOwnStream ? loteriaPlayers : (remoteHostState.loteriaPlayers ?? [])}
            registrationOpen={isOwnStream ? loteriaRegistrationOpen : !!remoteHostState.loteriaRegistrationOpen}
            gameStarted={isOwnStream ? (loteriaCurrentCard != null || loteriaHistory.length > 0) : ((remoteHostState.loteriaCurrentCard != null) || (remoteHostState.loteriaHistory ?? []).length > 0)}
            currentUserId={currentUserId!}
            currentUserName={currentUserName!}
            onRequestJoin={() => requireAuthAction(() => handleLoteriaJoinRequest(currentUserId!, currentUserName!))}
            onRerollCarton={() => handleLoteriaRerollCarton(currentUserId!)}
            onMarkCard={(cardId) => handleLoteriaMarkCard(currentUserId!, (() => {
                const hm = isOwnStream ? loteriaPlayerMarks : (remoteHostState.loteriaPlayerMarks || {});
                const prevMarks = hm[currentUserId!] || [];
                return prevMarks.includes(cardId) ? prevMarks.filter((i) => i !== cardId) : [...prevMarks, cardId];
            })())}
            allCartonSeeds={isOwnStream ? loteriaCartonSeeds : (remoteHostState.loteriaCartonSeeds || {})}
            allPlayerMarks={isOwnStream ? loteriaPlayerMarks : (remoteHostState.loteriaPlayerMarks || {})}
            winOrder={isOwnStream ? loteriaWinOrder : (remoteHostState.loteriaWinOrder ?? [])}
            prizes={isOwnStream ? loteriaPrizes : (remoteHostState.loteriaPrizes ?? [])}
            hostName={hostName}
            gameMode={isOwnStream ? loteriaGameMode : (remoteHostState.loteriaGameMode ?? 'full')}
        />
    ) : null;

    const isLoteriaStageActive = isOwnStream 
        ? (activeToolTab === 'loteria' && loteriaEffectiveLayoutMode !== 'sidebar') 
        : (loteriaEffectiveLayoutMode !== 'sidebar');

    // Componente Bingo Full Stage si requiere
    const bingoEffectiveLayoutMode = isOwnStream ? bingoLayoutMode : (remoteHostState.bingoLayoutMode || 'sidebar');
    const bingoStageContent = (bingoEffectiveLayoutMode !== 'sidebar' && bingoEffectiveLayoutMode !== 'video-only') ? (
        <BingoFullStage
           currentCard={isOwnStream ? bingoCurrentBall : (remoteHostState.bingoCurrentBall ?? null)}
           historyProp={isOwnStream ? bingoHistory : (remoteHostState.bingoHistory ?? [])}
           maxPlayers={isOwnStream ? bingoMaxPlayers : (remoteHostState.bingoMaxPlayers ?? 10)}
           approvedPlayers={isOwnStream ? bingoPlayers : (remoteHostState.bingoPlayers ?? [])}
           registrationOpen={isOwnStream ? bingoRegistrationOpen : !!remoteHostState.bingoRegistrationOpen}
           gameStarted={isOwnStream ? (bingoCurrentBall != null || bingoHistory.length > 0) : ((remoteHostState.bingoCurrentBall != null) || (remoteHostState.bingoHistory ?? []).length > 0)}
           currentUserId={currentUserId!}
           currentUserName={currentUserName!}
           onRequestJoin={() => requireAuthAction(() => handleBingoJoinRequest(currentUserId!, currentUserName!))}
           onRerollCarton={() => handleBingoRerollCarton(currentUserId!)}
           onMarkCard={(ballId) => handleBingoMarkCard(currentUserId!, (() => {
               const hm = isOwnStream ? bingoPlayerMarks : (remoteHostState.bingoPlayerMarks || {});
               const prevMarks = hm[currentUserId!] || [];
               return prevMarks.includes(ballId) ? prevMarks.filter((i) => i !== ballId) : [...prevMarks, ballId];
           })())}
           allCartonSeeds={isOwnStream ? bingoCartonSeeds : (remoteHostState.bingoCartonSeeds || {})}
           allPlayerMarks={isOwnStream ? bingoPlayerMarks : (remoteHostState.bingoPlayerMarks || {})}
           hostName={hostName}
           gameMode={isOwnStream ? bingoGameMode : (remoteHostState.bingoGameMode ?? 'full')}
           winOrder={isOwnStream ? bingoWinOrder : (remoteHostState.bingoWinOrder ?? [])}
           prizes={isOwnStream ? bingoPrizes : (remoteHostState.bingoPrizes ?? [])}
        />
    ) : null;

    const isBingoStageActive = isOwnStream 
        ? (activeToolTab === 'bingo' && bingoEffectiveLayoutMode !== 'sidebar') 
        : (bingoEffectiveLayoutMode !== 'sidebar');

    const rifaSorteoEffectiveLayoutMode = isOwnStream
        ? rifaSorteoLayoutMode
        : (remoteHostState.rifaSorteoLayoutMode || 'sidebar');
    const rifaSorteoEffectiveHistory = isOwnStream
        ? rifaSorteoHistory
        : (remoteHostState.rifaSorteoHistory ?? []);
    const rifaSorteoEffectiveWinRule: RifaSorteoWinRule =
        isOwnStream
            ? rifaSorteoWinRule
            : remoteHostState.rifaSorteoWinRule === 'first' ||
                remoteHostState.rifaSorteoWinRule === 'third' ||
                remoteHostState.rifaSorteoWinRule === 'last'
              ? remoteHostState.rifaSorteoWinRule
              : 'last';
    const rifaSorteoEffectiveOverlays = isOwnStream ? rifaSorteoOverlays : (remoteHostState.rifaSorteoOverlays ?? []);
    const rifaSorteoEffectiveCurrentBall =
        rifaSorteoEffectiveHistory.length > 0
            ? rifaSorteoEffectiveHistory[rifaSorteoEffectiveHistory.length - 1]!
            : null;

    const rifaSorteoStageContent =
        rifaSorteoEffectiveLayoutMode !== 'sidebar' && rifaSorteoEffectiveLayoutMode !== 'video-only' ? (
            <RifaSorteoFullStage
                sessionId={sessionId}
                isHost={isOwnStream}
                ticketsProp={isOwnStream ? rifaSorteoTickets : undefined}
                winRule={rifaSorteoEffectiveWinRule}
                onWinRuleChange={isOwnStream ? setRifaSorteoWinRule : undefined}
                history={rifaSorteoEffectiveHistory}
                currentBall={rifaSorteoEffectiveCurrentBall}
                onDrawBall={isOwnStream ? handleRifaSorteoDrawBall : undefined}
                onResetSorteo={isOwnStream ? handleRifaSorteoReset : undefined}
                overlays={rifaSorteoEffectiveOverlays}
                onOverlaysChange={isOwnStream ? setRifaSorteoOverlays : undefined}
                onAddOverlayFromFile={isOwnStream ? handleRifaSorteoAddOverlayFromFile : undefined}
            />
        ) : null;

    const isSorteoStageActive = isOwnStream
        ? activeToolTab === 'sorteo' && rifaSorteoEffectiveLayoutMode !== 'sidebar'
        : rifaSorteoEffectiveLayoutMode !== 'sidebar';

    const finalLiveVideo =
        session?.event_type === 'rifa' && isSorteoStageActive ? (
            <BoardVideoLayout
                cameraContent={radioLiveVideo}
                boardContent={rifaSorteoStageContent}
                layoutMode={rifaSorteoEffectiveLayoutMode}
                videoFilter={videoFilter}
            />
        ) : session?.event_type === 'rifa' && isBingoStageActive ? (
        <BoardVideoLayout
            cameraContent={radioLiveVideo}
            boardContent={bingoStageContent}
            layoutMode={bingoEffectiveLayoutMode}
            videoFilter={videoFilter}
        />
    ) : (session?.event_type === 'rifa' && isLoteriaStageActive) ? (
        <BoardVideoLayout
            cameraContent={radioLiveVideo}
            boardContent={loteriaStageContent}
            layoutMode={loteriaEffectiveLayoutMode}
            videoFilter={videoFilter}
        />
    ) : radioLiveVideo;

    /** Masterclass / Meet: YouTube en el layout principal + sync `yt_sync` (probado estable). Podcast / TV: solo PiP `FloatingYouTubePlayer` + `yt_floating_sync`. */
    const meetingSyncedYoutube =
        isMeetingType && youtubeVideoId ? (
            <SyncedYouTubePlayer
                sessionId={sessionId}
                isHost={isOwnStream}
                videoId={youtubeVideoId}
                onClose={() => setYoutubeVideoId(null)}
            />
        ) : undefined;

    const pageContent = (
        <>
            <ConnectionGuardOverlay
                sessionId={sessionId}
                sessionStatus={session?.status}
                isPPV={isPPV}
                ticketPrice={(session as any)?.price ?? 0}
                hostName={hostName}
            />
            {isOwnStream && session?.access_type && session.access_type !== 'public' && (
                <HostAccessControlBar
                    sessionId={sessionId}
                    accessType={session.access_type}
                    accessCode={session.access_code}
                />
            )}
            <style>{`
            @keyframes float-up-emoji {
                0%   { opacity:1; transform:translateY(0) scale(1); }
                70%  { opacity:1; }
                100% { opacity:0; transform:translateY(-220px) scale(1.8); }
            }
            @keyframes float-up-emoji-subastas {
                0%   { opacity:1; transform:translateY(0) scale(0.95) rotate(0deg); }
                35%  { opacity:1; transform:translateY(-90px) scale(1.2) rotate(-6deg); }
                70%  { opacity:0.95; transform:translateY(-200px) scale(1.45) rotate(6deg); }
                100% { opacity:0; transform:translateY(-320px) scale(1.65) rotate(-2deg); }
            }
            .live-scroll { scrollbar-width: thin; scrollbar-color: rgba(15,23,42,0.22) transparent; }
            .live-scroll::-webkit-scrollbar { width: 3px; }
            .live-scroll::-webkit-scrollbar-track { background: transparent; }
            .live-scroll::-webkit-scrollbar-thumb { background: rgba(15,23,42,0.22); border-radius: 99px; }
            .live-scroll::-webkit-scrollbar-thumb:hover { background: rgba(15,23,42,0.38); }
            .meeting-shadow { box-shadow: 0 8px 32px rgba(0,0,0,0.4); }
        `}</style>

            {/* Espectador en iframe: sin cabecera desktop; botón flotante para salir y desconectar */}
            {isEmbedded && !isOwnStream && (
                <div className="pointer-events-auto fixed right-3 top-3 z-[10002]">
                    <ViewerLeaveLiveButton tone="dark" compact profileUserId={currentUserId} />
                </div>
            )}

            {/* ══ Layout: escritorio en todos los anchos (iOS/Android = mismas barras/herramientas que PC). La rama “MÓVIL” legacy queda desactivada. `isMobile` por viewport sigue usándose para vídeo, chat y rifa. ══ */}
            {false ? (
                <div className="fixed inset-0 z-[9999] bg-[#f0f2f5] flex flex-col" style={{ height: '100dvh', minHeight: '-webkit-fill-available' }}>
                    {/* Header (+ menú deslizable host rifa en móvil) */}
                    <div className="z-30 flex-shrink-0 border-b border-gray-200 bg-white shadow-sm">
                        <div className="flex items-center justify-between px-3 py-2">
                            <div className="flex items-center gap-1.5">
                                <Radio className="w-5 h-5 text-red-500 animate-pulse" />
                                <GoPocketLiveBrand tone="onLight" />
                            </div>
                            {isOwnStream ? (
                                <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 pl-2">
                                    <button onClick={() => setIsMicOn(!isMicOn)} className={`shrink-0 rounded-xl border p-2 ${isMicOn ? 'border-gray-200 bg-gray-100 text-gray-800' : 'animate-pulse border-transparent bg-red-600 text-white'}`}>
                                        {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                    </button>
                                    <button onClick={() => setIsCamOn(!isCamOn)} className={`shrink-0 rounded-xl border p-2 ${isCamOn ? 'border-gray-200 bg-gray-100 text-gray-800' : 'animate-pulse border-transparent bg-red-600 text-white'}`}>
                                        {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                                    </button>
                                    <button onClick={() => { setShowMeetingTools(true); setActiveToolTab('participants'); }} className={`shrink-0 rounded-xl border border-gray-200 bg-gray-100 p-2 text-gray-800 ${activeToolTab === 'participants' && showMeetingTools ? 'bg-red-50 ring-2 ring-red-500' : ''}`}>
                                        <Users className="w-4 h-4" />
                                    </button>
                                    <div className="mx-0.5 h-6 w-px shrink-0 bg-gray-200" />
                                    <div className="flex min-w-0 max-w-[4.5rem] items-center gap-1 rounded-xl border border-gray-200 bg-gray-100 px-2 py-1.5 font-mono text-[10px] font-bold text-gray-900 sm:max-w-none sm:gap-2 sm:px-3 sm:text-xs">
                                        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)] sm:h-2.5 sm:w-2.5" />
                                        <span className="tabular-nums">{formatElapsed(elapsedSecs)}</span>
                                    </div>
                                    <button onClick={endLive} className={`flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-white shadow-lg transition-all active:scale-95 ${pendingEndConfirm ? 'animate-pulse bg-amber-600 hover:bg-amber-500' : 'bg-red-600 hover:bg-red-700'}`} title={pendingEndConfirm ? 'Toca de nuevo para terminar' : 'Terminar transmisión'}>
                                        {pendingEndConfirm ? <><PhoneOff className="w-4 h-4" /> OK</> : <PhoneOff className="w-4 h-4" />}
                                    </button>
                                </div>
                            ) : (
                                <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                                    {showViewerMicInTopBar && (
                                        <button
                                            type="button"
                                            onClick={() => setIsMicOn((m) => !m)}
                                            className={`shrink-0 rounded-xl border p-2 transition-all ${isMicOn ? 'border-gray-200 bg-gray-100 text-gray-800' : 'border-transparent bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.35)]'}`}
                                            title={
                                                isMicOn
                                                    ? 'Silenciar tu micrófono (solo tú lo activas)'
                                                    : 'Activar tu micrófono cuando quieras hablar al aire'
                                            }
                                        >
                                            {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                        </button>
                                    )}
                                    {!isEmbedded && <ViewerLeaveLiveButton tone="light" profileUserId={currentUserId} />}
                                    <div className="text-sm font-medium text-gray-500">{isLive && 'En vivo'}</div>
                                </div>
                            )}
                        </div>
                    </div>

                    {pendingEndConfirm && isOwnStream && (
                        <div className="flex-shrink-0 px-3 py-2 bg-amber-600/20 border-b border-amber-500/30 text-amber-300 text-xs font-bold text-center">
                            Toca el botón rojo de nuevo para terminar (6 s)
                        </div>
                    )}
                    {/* Rifa host móvil: mismo panel de herramientas que escritorio (Rifa, Acceso, Lotería, Bingo, Sorteo, Estudio, tienda…) */}
                    {isRifaSession && isOwnStream && (
                        <div className="z-20 flex min-h-0 w-full flex-shrink-0 flex-col border-b border-gray-200 bg-[#141516] px-2 py-2">
                            <button
                                type="button"
                                onClick={() => setRifaHostToolMenuOpen((o) => !o)}
                                className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                            >
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Panel de rifa</p>
                                    <p className="truncate text-sm font-bold text-white">
                                        {activeRifaHostToolTab
                                            ? rifaHostModeLabel[activeRifaHostToolTab]
                                            : 'Elegir herramienta'}
                                    </p>
                                </div>
                                <ChevronDown
                                    className={`h-5 w-5 shrink-0 text-white/60 transition-transform ${rifaHostToolMenuOpen ? 'rotate-180' : ''}`}
                                    aria-hidden
                                />
                            </button>
                            {rifaHostToolMenuOpen && (
                                <ul
                                    className="mt-2 max-h-[min(52vh,380px)] space-y-0.5 overflow-y-auto live-scroll rounded-xl border border-white/10 bg-black/50 p-1 shadow-lg"
                                    role="listbox"
                                    aria-label="Herramientas de rifa"
                                >
                                    {rifaHostModeTabIds.map((tabId) => {
                                        const active = activeToolTab === tabId;
                                        const rowIcon =
                                            tabId === 'rifa' ? (
                                                <Ticket className="h-4 w-4 shrink-0 text-indigo-300" />
                                            ) : tabId === 'acceso' ? (
                                                <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                                            ) : tabId === 'loteria' ? (
                                                <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
                                            ) : tabId === 'bingo' ? (
                                                <Sparkles className="h-4 w-4 shrink-0 text-sky-300" />
                                            ) : tabId === 'sorteo' ? (
                                                <CircleDot className="h-4 w-4 shrink-0 text-cyan-300" />
                                            ) : tabId === 'estudio' ? (
                                                <AppWindow className="h-4 w-4 shrink-0 text-fuchsia-300" />
                                            ) : tabId === 'tienda' ? (
                                                <Briefcase className="h-4 w-4 shrink-0 text-red-300" />
                                            ) : (
                                                <Megaphone className="h-4 w-4 shrink-0 text-orange-300" />
                                            );
                                        return (
                                            <li key={tabId}>
                                                <button
                                                    type="button"
                                                    role="option"
                                                    aria-selected={active}
                                                    onClick={() => {
                                                        setActiveToolTab(tabId as any);
                                                        setShowMeetingTools(true);
                                                        setRifaHostToolMenuOpen(false);
                                                    }}
                                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                        active
                                                            ? 'bg-white/15 text-white ring-1 ring-white/20'
                                                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    {rowIcon}
                                                    <span className="min-w-0 flex-1 truncate">{rifaHostModeLabel[tabId]}</span>
                                                    {active ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" /> : null}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            {!rifaHostToolMenuOpen && (
                                <p className="mt-2 px-1 text-[10px] leading-relaxed text-white/35">
                                    Toca el menú para abrir Rifa, Acceso, Lotería, Bingo, Sorteo y Estudio (igual que en computadora).
                                </p>
                            )}
                        </div>
                    )}
                    {/* Video Area — min-h-0 para que flex asigne altura correcta en iOS/Android y el video se redimensione igual que en desktop */}
                    <div className={`flex-1 min-h-0 min-w-0 relative overflow-hidden flex flex-col ${isMeetingType ? (isRadioStudioType ? 'mx-4 mt-4 mb-4 rounded-3xl shadow-xl bg-white border border-gray-200' : 'mx-4 mb-14 mt-4 rounded-3xl shadow-xl bg-white border border-gray-200') : 'bg-neutral-200'}`}>
                        <div className="flex-1 min-h-0 min-w-0 relative w-full">
                        {/* Mismo criterio que desktop: con CDN/HLS el espectador sigue en LiveKit y necesita MeetingVideoLayout (YouTube + anotaciones sincronizadas). */}
                        {isMeetingType && livekitToken ? (
                            <MeetingVideoLayout
                                isHLSActive={useCDN || useDirectHLS}
                                isScreenSharing={!!screenShareMode}
                                isWhiteboardOn={effectiveWhiteboard}
                                isSlideModeOn={effectiveSlideMode}
                                isPDFReaderOn={effectivePDFReader}
                                isYouTubeOn={!!youtubeVideoId}
                                slideImageUrl={currentSlideImageUrl || undefined}
                                cameraContent={finalLiveVideo}
                                whiteboardContent={<div className="flex h-full min-h-0 w-full min-w-0 flex-col"><WhiteboardPanel sessionId={sessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} /></div>}
                                youtubeContent={meetingSyncedYoutube}
                                pdfReaderContent={
                                    <PDFReaderPanel 
                                        sessionId={sessionId} 
                                        isHost={isOwnStream} 
                                        onClose={() => setShowPDFReader(false)} 
                                        externalPdfUrl={isOwnStream ? pdfUrl : remoteHostState.pdfUrl}
                                        externalPdfName={isOwnStream ? pdfName : remoteHostState.pdfName}
                                        externalPdfPage={isOwnStream ? pdfPage : (remoteHostState.pdfPage || 1)}
                                        onPdfLoad={(url, name) => {
                                            setPdfUrl(url);
                                            setPdfName(name);
                                            setPdfPage(1);
                                        }}
                                        onPageChange={(page) => setPdfPage(page)}
                                    />
                                }
                                isOwnStream={isOwnStream}
                                videoFilter={videoFilter}
                                isAnnotationsActive={annotationsActive}
                                onToggleAnnotations={(v) => setAnnotationsActive(v)}
                            >
                                <LiveSubtitles sessionId={sessionId} isHost={isOwnStream} isActive={subtitlesActive} />
                                <LiveAdManager sessionId={sessionId} />
                                {floatEmojisEl}
                            </MeetingVideoLayout>
                        ) : (
                            <>
                                {finalLiveVideo}
                                {isMeetingType && (
                                    <>
                                        <LiveSubtitles sessionId={sessionId} isHost={isOwnStream} isActive={subtitlesActive} />
                                        {showWhiteboard && <div className="absolute inset-x-0 bottom-14 top-4 z-[200] flex flex-col min-h-[400px]"><WhiteboardPanel sessionId={sessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} /></div>}
                                    </>
                                )}
                                <LiveAdManager sessionId={sessionId} />
                                {floatEmojisEl}
                                {isMeetingType && effectivePDFReader && (
                                    <PDFReaderPanel 
                                        sessionId={sessionId} 
                                        isHost={false} 
                                        onClose={() => {}} 
                                        externalPdfUrl={remoteHostState.pdfUrl}
                                        externalPdfName={remoteHostState.pdfName}
                                        externalPdfPage={remoteHostState.pdfPage || 1}
                                        onPdfLoad={() => {}}
                                        onPageChange={() => {}}
                                    />
                                )}
                            </>
                        )}
                        </div>
                        {/* Floating Conversion Widget (Mobile) */}
                        {syncedCourseWidget.visible && !isBannerDismissed && (
                            <div className={`absolute top-4 left-4 right-4 z-[100] animate-in slide-in-from-top-4 duration-500 ${isOwnStream ? 'opacity-40 pointer-events-none' : ''}`}>
                                {isOwnStream && <div className="absolute -top-6 left-0 text-[8px] font-black text-yellow-500 uppercase tracking-widest bg-black/80 px-2 py-0.5 rounded-full border border-yellow-500/20 shadow-lg">Vista Host - Activo</div>}
                                <ConversionBannerOverlay
                                    data={syncedCourseWidget}
                                    onClose={() => setIsBannerDismissed(true)}
                                    onPurchase={() => handleViewerCheckout({
                                        name: syncedCourseWidget.name,
                                        price: syncedCourseWidget.price,
                                        description: syncedCourseWidget.description,
                                        link: syncedCourseWidget.link
                                    })}
                                />
                            </div>
                        )}
                    </div>

                    {/* 💬 Subastas Live Chat (Mobile) */}
                    {session?.event_type === 'curso' && (
                        <div className="flex-shrink-0 bg-white border-t border-gray-200 h-[34vh] min-h-[220px] max-h-[360px]">
                            <div className="flex flex-col h-full">
                                <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 border-b border-gray-100">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-black text-gray-700 uppercase tracking-widest">Subastas Live Chat</span>
                                        <span className="text-[9px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">{messages.length}</span>
                                    </div>
                                </div>
                                <div
                                    ref={session?.event_type === 'curso' ? subastasChatScrollRef : undefined}
                                    onScroll={session?.event_type === 'curso' ? handleSubastasChatScroll : undefined}
                                    className="flex-1 overflow-y-auto px-3 py-2 space-y-1 scrollbar-subtle"
                                >
                                    {messages.length === 0 ? (
                                        <div className="flex items-center justify-center h-full">
                                            <p className="text-gray-600 text-xs">Inicia la conversacion con emojis y reacciones</p>
                                        </div>
                                    ) : (
                                        renderMessages()
                                    )}
                                    <div ref={chatEndRef} />
                                </div>
                                {session?.event_type === 'curso' && !subastasAutoScroll && (
                                    <div className="px-3 pb-1">
                                        <button
                                            onClick={() => {
                                                setSubastasAutoScroll(true);
                                                chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                                            }}
                                            className="w-full rounded-lg border border-orange-400/30 bg-orange-500/10 py-1.5 text-[10px] font-bold text-orange-200"
                                        >
                                            Ver mensajes nuevos
                                        </button>
                                    </div>
                                )}
                                <div className="flex-shrink-0 border-t border-gray-100">
                                    {chatInput}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Overlay Buttons for Non-Meeting Mobile */}
                    {!isMeetingType && (
                        <>
                            <Link href="/live" className="absolute top-16 left-3 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-sm text-gray-800 border border-gray-200 shadow-sm text-xs px-2.5 py-1.5 rounded-lg"><ArrowLeft className="w-3.5 h-3.5" /> Lives</Link>
                            <div className="absolute top-16 right-3 z-20 flex items-center gap-2">
                                <ShareLiveButton sessionId={sessionId} title={session?.title || ''} hostName={hostName} size="sm" />
                                {followBtn}
                                <PocketCashBadge />
                                {isLive ? <div className="bg-red-600 text-white text-xs font-black px-2.5 py-1.5 rounded-lg animate-pulse">EN VIVO</div> : <div className="bg-gray-700 text-gray-300 text-xs font-bold px-2.5 py-1.5 rounded-lg">FINALIZADA</div>}
                            </div>
                        </>
                    )}

                    {/* Host móvil: misma línea visual que la barra web (#202124); acciones con nombre en menú desplegable (mic/cámara/fin siguen en el header). */}
                    {isOwnStream && (
                        <div className="z-[100] flex-shrink-0 border-t border-white/10 bg-[#202124] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_32px_rgba(0,0,0,0.35)]">
                            <button
                                type="button"
                                onClick={() => setHostMobileLiveControlsMenuOpen((o) => !o)}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/5 active:bg-white/10"
                            >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/90">
                                        <SlidersHorizontal className="h-4 w-4" aria-hidden />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Controles en vivo</p>
                                        <p className="truncate text-sm font-bold text-white">
                                            {hostMobileLiveControlsMenuOpen
                                                ? 'Elige una acción'
                                                : isPureMasterclass
                                                  ? 'Panel de clase (mismas pestañas que en computadora)'
                                                  : 'Pantalla, paneles y herramientas'}
                                        </p>
                                    </div>
                                </div>
                                <ChevronDown
                                    className={`h-5 w-5 shrink-0 text-white/60 transition-transform ${hostMobileLiveControlsMenuOpen ? 'rotate-180' : ''}`}
                                    aria-hidden
                                />
                            </button>
                            {hostMobileLiveControlsMenuOpen && (
                                <ul
                                    className="max-h-[min(56vh,440px)] space-y-0.5 overflow-y-auto live-scroll border-t border-white/10 px-2 py-2"
                                    role="listbox"
                                    aria-label="Controles del host"
                                >
                                    {isMeetingType && isCamOn && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                onClick={() => {
                                                    void handleFlipCamera();
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                                            >
                                                <RefreshCw className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                                                <span className="min-w-0 flex-1">Cambiar cámara (frontal / trasera)</span>
                                            </button>
                                        </li>
                                    )}
                                    {isPureMasterclass && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                onClick={() => {
                                                    setShowMeetingTools(true);
                                                    setActiveToolTab('masterclass_tools');
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-white/80 transition-colors hover:bg-purple-500/15 hover:text-white"
                                            >
                                                <BookOpen className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
                                                <span className="min-w-0 flex-1">
                                                    {session?.event_type === 'curso' ? 'Subastas / panel de clase' : 'Clase (PDF, YouTube…)'}
                                                </span>
                                            </button>
                                        </li>
                                    )}
                                    {/* En masterclass/curso “puro”, compartir pantalla/ventana/escritorio y diapositivas duplican el panel de pestañas y en iOS/Android suelen no aplicar. */}
                                    {!isMasterclass && (
                                    <li>
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={isScreenSharing}
                                            onClick={() => {
                                                setIsScreenSharing(!isScreenSharing);
                                                setHostMobileLiveControlsMenuOpen(false);
                                            }}
                                            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                isScreenSharing
                                                    ? 'bg-emerald-500/20 text-white ring-1 ring-emerald-400/40'
                                                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                                            }`}
                                        >
                                            <ScreenShare className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
                                            <span className="min-w-0 flex-1">Compartir pantalla</span>
                                            {isScreenSharing ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                        </button>
                                    </li>
                                    )}
                                    {isMasterclass && isRadioStudioType && (
                                        <>
                                            <li>
                                                <button
                                                    type="button"
                                                    role="option"
                                                    aria-selected={screenShareMode === 'window'}
                                                    onClick={() => {
                                                        if (screenShareMode === 'window') {
                                                            screenShareFns.current?.stopSharing();
                                                        } else {
                                                            screenShareFns.current?.shareWindow();
                                                        }
                                                        setHostMobileLiveControlsMenuOpen(false);
                                                    }}
                                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                        screenShareMode === 'window'
                                                            ? 'bg-green-500/20 text-white ring-1 ring-green-400/40'
                                                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    <AppWindow className="h-4 w-4 shrink-0 text-green-300" aria-hidden />
                                                    <span className="min-w-0 flex-1">Compartir ventana o pestaña</span>
                                                    {screenShareMode === 'window' ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                                </button>
                                            </li>
                                            <li>
                                                <button
                                                    type="button"
                                                    role="option"
                                                    aria-selected={screenShareMode === 'desktop'}
                                                    onClick={() => {
                                                        if (screenShareMode === 'desktop') {
                                                            screenShareFns.current?.stopSharing();
                                                        } else {
                                                            screenShareFns.current?.shareDesktop();
                                                        }
                                                        setHostMobileLiveControlsMenuOpen(false);
                                                    }}
                                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                        screenShareMode === 'desktop'
                                                            ? 'bg-blue-500/20 text-white ring-1 ring-blue-400/40'
                                                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    <Monitor className="h-4 w-4 shrink-0 text-blue-300" aria-hidden />
                                                    <span className="min-w-0 flex-1">Compartir escritorio completo</span>
                                                    {screenShareMode === 'desktop' ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                                </button>
                                            </li>
                                            <li>
                                                <button
                                                    type="button"
                                                    role="option"
                                                    aria-selected={slideModeOn}
                                                    onClick={() => {
                                                        setSlideModeOn(!slideModeOn);
                                                        setHostMobileLiveControlsMenuOpen(false);
                                                    }}
                                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                        slideModeOn
                                                            ? 'bg-purple-500/20 text-white ring-1 ring-purple-400/40'
                                                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    <Presentation className="h-4 w-4 shrink-0 text-purple-300" aria-hidden />
                                                    <span className="min-w-0 flex-1">Diapositivas</span>
                                                    {slideModeOn ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                                </button>
                                            </li>
                                            <li>
                                                <button
                                                    type="button"
                                                    role="option"
                                                    aria-selected={showWhiteboard}
                                                    onClick={() => {
                                                        setShowWhiteboard(!showWhiteboard);
                                                        setHostMobileLiveControlsMenuOpen(false);
                                                    }}
                                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                        showWhiteboard
                                                            ? 'bg-amber-500/20 text-white ring-1 ring-amber-400/40'
                                                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    <Pencil className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
                                                    <span className="min-w-0 flex-1">Pizarra</span>
                                                    {showWhiteboard ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                                </button>
                                            </li>
                                        </>
                                    )}
                                    {isMeetingType && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={subtitlesActive}
                                                onClick={() => {
                                                    setSubtitlesActive(!subtitlesActive);
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                    subtitlesActive
                                                        ? 'bg-blue-500/20 text-white ring-1 ring-blue-400/40'
                                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                }`}
                                            >
                                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-white/40 text-[8px] font-black text-white">CC</span>
                                                <span className="min-w-0 flex-1">Subtítulos en vivo</span>
                                                {subtitlesActive ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                            </button>
                                        </li>
                                    )}
                                    {isStreamer && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={activeToolTab === 'stats' && showMeetingTools}
                                                onClick={() => {
                                                    setActiveToolTab('stats');
                                                    setShowMeetingTools(true);
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                    activeToolTab === 'stats' && showMeetingTools
                                                        ? 'bg-violet-500/20 text-white ring-1 ring-violet-400/40'
                                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                }`}
                                            >
                                                <TrendingUp className="h-4 w-4 shrink-0 text-violet-300" aria-hidden />
                                                <span className="min-w-0 flex-1">Estadísticas de stream</span>
                                                {activeToolTab === 'stats' && showMeetingTools ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                            </button>
                                        </li>
                                    )}
                                    {isRadioStudioType && isBeneficenciaSession && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={activeToolTab === 'causa' && showMeetingTools}
                                                onClick={() => {
                                                    setActiveToolTab('causa');
                                                    setShowMeetingTools(true);
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                    activeToolTab === 'causa' && showMeetingTools
                                                        ? 'bg-rose-500/20 text-white ring-1 ring-rose-400/40'
                                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                }`}
                                            >
                                                <Heart className="h-4 w-4 shrink-0 text-rose-300" aria-hidden />
                                                <span className="min-w-0 flex-1">Causa y meta (beneficencia)</span>
                                                {activeToolTab === 'causa' && showMeetingTools ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                            </button>
                                        </li>
                                    )}
                                    {!isPureMasterclass && (
                                    <li>
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={activeToolTab === 'donores' && showMeetingTools}
                                            onClick={() => {
                                                setActiveToolTab('donores');
                                                setShowMeetingTools(true);
                                                setHostMobileLiveControlsMenuOpen(false);
                                            }}
                                            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                activeToolTab === 'donores' && showMeetingTools
                                                    ? 'bg-amber-500/20 text-white ring-1 ring-amber-400/40'
                                                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                                            }`}
                                        >
                                            <Trophy className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
                                            <span className="min-w-0 flex-1">{isBeneficenciaSession ? 'Historial de donadores' : 'Historial de donadores / top'}</span>
                                            {activeToolTab === 'donores' && showMeetingTools ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                        </button>
                                    </li>
                                    )}
                                    {!isPureMasterclass && (
                                    <li>
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={activeToolTab === 'gifts' && showMeetingTools}
                                            onClick={() => {
                                                setActiveToolTab('gifts');
                                                setShowMeetingTools(true);
                                                setHostMobileLiveControlsMenuOpen(false);
                                            }}
                                            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                activeToolTab === 'gifts' && showMeetingTools
                                                    ? 'bg-pink-500/20 text-white ring-1 ring-pink-400/40'
                                                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                                            }`}
                                        >
                                            <Gift className="h-4 w-4 shrink-0 text-pink-300" aria-hidden />
                                            <span className="min-w-0 flex-1">{isBeneficenciaSession ? 'Donaciones' : 'Regalos GoCoins'}</span>
                                            {activeToolTab === 'gifts' && showMeetingTools ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                        </button>
                                    </li>
                                    )}
                                    {isRadioStudioType && (
                                        <li>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={activeToolTab === 'estudio' && showMeetingTools}
                                                onClick={() => {
                                                    setActiveToolTab('estudio');
                                                    setShowMeetingTools(true);
                                                    setHostMobileLiveControlsMenuOpen(false);
                                                }}
                                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                    activeToolTab === 'estudio' && showMeetingTools
                                                        ? 'bg-orange-500/20 text-white ring-1 ring-orange-400/40'
                                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                }`}
                                            >
                                                <Headphones className="h-4 w-4 shrink-0 text-orange-300" aria-hidden />
                                                <span className="min-w-0 flex-1">{isBeneficenciaSession ? 'Estudio beneficencia' : 'Estudio podcast'}</span>
                                                {activeToolTab === 'estudio' && showMeetingTools ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden /> : null}
                                            </button>
                                        </li>
                                    )}
                                    <li>
                                        <button
                                            type="button"
                                            role="option"
                                            onClick={() => {
                                                setActiveToolTab(null);
                                                setShowMeetingTools(true);
                                                setHostMobileLiveControlsMenuOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                                        >
                                            <MoreVertical className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
                                            <span className="min-w-0 flex-1">Más herramientas (chat, Q&A, cámaras…)</span>
                                        </button>
                                    </li>
                                </ul>
                            )}
                            {!hostMobileLiveControlsMenuOpen && (
                                <p className="border-t border-white/5 px-3 pb-2 pt-0 text-[10px] leading-relaxed text-white/35">
                                    {isPureMasterclass
                                        ? 'Micrófono, cámara y terminar están arriba. Abre el menú para la clase (mismas pestañas que en computadora) o subtítulos.'
                                        : 'Micrófono, cámara y terminar transmisión están arriba. Abre el menú para pantalla, pizarra y paneles.'}
                                </p>
                            )}
                        </div>
                    )}
                    {/* Meeting Mobile Viewer Toolbar */}
                    {isMeetingType && !isOwnStream && (
                        <div className="h-16 bg-[#202124] border-t border-white/10 flex items-center justify-center gap-4 px-3 z-[100]">
                            <button onClick={() => setIsMicOn(!isMicOn)} className={`p-2.5 rounded-full ${isMicOn ? 'bg-[#3c4043]' : 'bg-red-500'} text-white`}>
                                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                            </button>
                            <button onClick={() => setIsCamOn(!isCamOn)} className={`p-2.5 rounded-full ${isCamOn ? 'bg-[#3c4043]' : 'bg-red-500'} text-white`}>
                                {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                            </button>
                            <div className="w-px h-6 bg-white/10 mx-0.5" />
                            <ViewerHandRaiseMobileButton isHandRaised={isHandRaised} onToggle={handleHandRaiseToggle} />
                            <button onClick={() => requireAuthAction(() => { setShowMeetingTools(true); setActiveToolTab('chat'); })} className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white transition-colors">
                                <MessageSquare className="w-5 h-5" />
                                <span className="text-[9px] font-bold">Chat</span>
                            </button>
                            <button onClick={() => requireAuthAction(() => { setShowMeetingTools(true); setActiveToolTab('qa'); })} className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white transition-colors">
                                <HelpCircle className="w-5 h-5" />
                                <span className="text-[9px] font-bold">Q&A</span>
                            </button>
                            <button onClick={() => requireAuthAction(() => { setShowMeetingTools(true); setActiveToolTab('participants'); })} className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white transition-colors">
                                <Users className="w-5 h-5" />
                                <span className="text-[9px] font-bold">Personas</span>
                            </button>
                            {isRadioStudioType && isBeneficenciaSession && (
                                <button
                                    onClick={() => requireAuthAction(() => { setShowMeetingTools(true); setActiveToolTab('causa'); })}
                                    className={`flex flex-col items-center gap-0.5 transition-colors ${activeToolTab === 'causa' && showMeetingTools ? 'text-rose-400' : 'text-white/70 hover:text-white'}`}
                                >
                                    <Heart className="w-5 h-5" />
                                    <span className="text-[9px] font-bold">CAUSA</span>
                                </button>
                            )}
                            {isRadioStudioType && (
                                <button onClick={() => requireAuthAction(() => { setShowMeetingTools(true); setActiveToolTab('gifts'); })} className={`flex flex-col items-center gap-0.5 transition-colors ${activeToolTab === 'gifts' && showMeetingTools ? 'text-pink-400' : 'text-white/70 hover:text-white'}`}>
                                    <Gift className="w-5 h-5" />
                                    <span className="text-[9px] font-bold">{isBeneficenciaSession ? 'Donaciones' : 'Regalos'}</span>
                                </button>
                            )}
                            <ShareLiveButton sessionId={sessionId} title={session.title} hostName={hostName} size="xs" />
                        </div>
                    )}

                    {/* Mobile Tool Drawer / Panel Rendering */}
                    {showMeetingTools && (
                        <div className="fixed inset-0 z-[1000] bg-black/80 animate-in fade-in duration-200 safe-area-inset" onClick={() => { setShowMeetingTools(false); setActiveToolTab(null); }}>
                            <div className="absolute bottom-0 left-0 right-0 bg-[#202124] rounded-t-3xl p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[90dvh] max-h-[90vh]" onClick={e => e.stopPropagation()}>
                                <div className="flex justify-between items-center mb-4 sm:mb-6 flex-shrink-0">
                                    <h2 className="text-base sm:text-lg font-bold text-white">
                                        {isRadioStudioType && isOwnStream
                                            ? (activeToolTab === 'chat' ? 'Chat'
                                                : activeToolTab === 'causa' ? 'CAUSA'
                                                : activeToolTab === 'podio' ? 'Top 3 donadores'
                                                : activeToolTab === 'donores' ? 'Historial de donadores'
                                                : activeToolTab === 'gifts'
                                                    ? (isBeneficenciaSession ? 'Donaciones' : 'Regalos')
                                                    : activeToolTab === 'participants' ? 'Personas'
                                                        : activeToolTab === 'qa' ? 'Preguntas'
                                                            : activeToolTab === 'polls' ? 'Encuestas'
                                                                : activeToolTab === 'cameras' ? 'Cámaras Adicionales'
                                                                    : activeToolTab === 'acceso' ? 'Acceso a la sala'
                                                                    : (activeToolTab === 'estudio' || !activeToolTab || radioHostShowPodcastToolbarInMobileDrawer) ? (isBeneficenciaSession ? 'Estudio Beneficencia' : 'Estudio Podcast')
                                                                        : 'Herramientas')
                                            : activeToolTab === 'chat' ? 'Chat' :
                                                activeToolTab === 'participants' ? 'Personas' :
                                                    activeToolTab === 'qa' ? 'Preguntas' :
                                                        activeToolTab === 'polls' ? 'Encuestas' :
                                                            activeToolTab === 'setlist' ? 'Setlist' :
                                                                activeToolTab === 'cameras' ? 'Cámaras Adicionales' :
                                                                    activeToolTab === 'acceso' ? 'Acceso a la sala' :
                                                                    activeToolTab === 'podio' && isBeneficenciaSession ? 'Top 3 donadores' :
                                                                        activeToolTab === 'donores' && isBeneficenciaSession ? 'Historial de donadores' :
                                                                        (activeToolTab === 'gifts' && isRadioStudioType)
                                                                            ? (isBeneficenciaSession ? 'Donaciones' : 'Regalos')
                                                                            : activeToolTab === 'rifa' ? 'Gestión de Rifa'
                                                                            : activeToolTab === 'loteria' ? 'Panel de Lotería'
                                                                            : activeToolTab === 'bingo' ? 'Panel de Bingo'
                                                                            : activeToolTab === 'sorteo' ? 'Panel de Sorteo'
                                                                            : activeToolTab === 'tienda' ? 'Mi Tienda'
                                                                            : activeToolTab === 'marketing' ? 'Marketing Pro'
                                                                            : activeToolTab === 'masterclass_tools' ? (session?.event_type === 'curso' ? 'Subastas / clase' : 'Panel de clase')
                                                                            : activeToolTab === 'concert_tools' ? 'Panel de concierto'
                                                                            : activeToolTab === 'streamer_tools' ? 'Panel streamer'
                                                                            : activeToolTab === 'estudio' && session?.event_type === 'rifa' ? 'Estudio / Mezcla'
                                                                            : activeToolTab === 'stats' && isStreamer ? 'Herramientas Stream'
                                                                            : !activeToolTab && isMasterclass && isOwnStream && !isRadioStudioType
                                                                                ? (session?.event_type === 'curso' ? 'Subastas / clase' : 'Panel de clase')
                                                                            : !activeToolTab && isConcert && isOwnStream
                                                                                ? 'Panel de concierto'
                                                                            : !activeToolTab && isStreamer && isOwnStream
                                                                                ? 'Panel streamer'
                                                                            : !activeToolTab && isRifaSession && isOwnStream
                                                                                ? 'Panel de rifa'
                                                                            : 'Actividades'}
                                    </h2>
                                    <div className="flex items-center gap-2">
                                        {isRadioStudioType && isOwnStream && radioHostShowPodcastToolbarInMobileDrawer && (
                                            <button onClick={() => setActiveToolTab('chat')} className="text-orange-400 text-xs font-bold px-3 py-1.5 hover:bg-white/5 rounded-lg min-h-[44px] flex items-center">Chat</button>
                                        )}
                                        {isRadioStudioType && isOwnStream && activeToolTab === 'chat' && (
                                            <button onClick={() => setActiveToolTab('estudio')} className="text-orange-400 text-xs font-bold px-3 py-1.5 hover:bg-white/5 rounded-lg min-h-[44px] flex items-center">Estudio</button>
                                        )}
                                        {activeToolTab && !(isRadioStudioType && isOwnStream && (radioHostShowPodcastToolbarInMobileDrawer || activeToolTab === 'chat')) && (
                                            <button onClick={() => setActiveToolTab(null)} className="text-blue-400 text-xs font-bold px-3 py-1 hover:bg-white/5 rounded-lg">Atrás</button>
                                        )}
                                        <button onClick={() => { setShowMeetingTools(false); setActiveToolTab(null); }} className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white/5 rounded-full touch-manipulation"><X className="w-6 h-6 text-white" /></button>
                                    </div>
                                </div>

                                {/* Podcast host: Estudio (PodcastToolbar) o Chat */}
                                {isRadioStudioType && isOwnStream && radioHostShowPodcastToolbarInMobileDrawer ? (
                                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col -mx-2 sm:mx-0">
                                        <PodcastToolbar
                                            sessionId={sessionId}
                                            isHost={true}
                                            voiceRequests={voiceRequests}
                                            onApproveVoice={handleApproveVoice}
                                            onPromote={handlePromoteParticipant}
                                            activeTab={activeToolTab ?? undefined}
                                            onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                            hostUserId={session?.host_id ?? null}
                                            activeCameraId={activeCameraId}
                                            onActiveCameraChange={setActiveCameraId}
                                            onProcessedAudioStream={setProcessedAudioStream}
                                            localAudioStream={localAudioStream}
                                            onVideoFilterChange={setVideoFilter}
                                            videoOverlays={podcastOverlaysSynced}
                                            onVideoOverlaysChange={isOwnStream ? setPodcastVideoOverlays : undefined}
                                            studioLogoUrl={studioLogoUrl}
                                            onStudioLogoChange={setStudioLogoUrl}
                                            soundboardAudios={soundboardAudios}
                                            onSoundboardAudiosChange={setSoundboardAudios}
                                            youtubeVideoId={youtubeVideoId}
                                            onYouTubeVideoIdChange={setYoutubeVideoId}
                                            isYouTubeOnlyAudio={isYouTubeOnlyAudio}
                                            onToggleYouTubeOnlyAudio={() => setIsYouTubeOnlyAudio(!isYouTubeOnlyAudio)}
                                            isMonitoring={isMonitoring}
                                            onToggleMonitoring={() => setIsMonitoring(!isMonitoring)}
                                            onPlaySound={handlePlaySound}
                                            onBroadcastAV={({ mic, cam }) => { setIsMicOn(mic); setIsCamOn(cam); }}
                                            mixerVoiceVolume={mixerVoiceVolume}
                                            mixerVoiceMuted={mixerVoiceMuted}
                                            onMixerVoiceVolume={setMixerVoiceVolume}
                                            onMixerVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                            mixerYoutubeVolume={mixerYoutubeVolume}
                                            mixerYoutubeMuted={mixerYoutubeMuted}
                                            onMixerYoutubeVolume={setMixerYoutubeVolume}
                                            onMixerYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                            compact
                                            screenShareMode={screenShareMode}
                                            onShareBrowserTab={
                                                !isBeneficenciaSession
                                                    ? () => { void screenShareFns.current?.shareBrowserTab?.(); }
                                                    : undefined
                                            }
                                            onShareBrowserTabAudioOnly={
                                                isRadioStudioType
                                                    ? () => { void screenShareFns.current?.shareBrowserTabAudioOnly?.(); }
                                                    : undefined
                                            }
                                            onShareDesktop={
                                                !isBeneficenciaSession
                                                    ? () => { void screenShareFns.current?.shareDesktop?.(); }
                                                    : undefined
                                            }
                                            onStopScreenShare={() => { void screenShareFns.current?.stopSharing?.(); }}
                                            isSpeaker={isSpeaker}
                                            speakerStatus={speakerStatus}
                                            requestingVoice={requestingVoice}
                                            onRequestVoice={handleVoiceRequest}
                                            onCancelVoice={handleCancelVoice}
                                            onRevokeVoice={handleRevokeVoice}
                                            toolbarVariant={radioToolbarVariant}
                                            beneficenciaCauseText={session?.beneficencia_cause_text ?? null}
                                            beneficenciaGoalMxn={beneficenciaGoalMxnNum}
                                            beneficenciaShowGoalBar={session?.beneficencia_show_goal_bar !== false}
                                            onBeneficenciaShowGoalBarChange={(visible) =>
                                              setSession((prev) => (prev ? { ...prev, beneficencia_show_goal_bar: visible } : prev))
                                            }
                                            onBeneficenciaCausaMetaSaved={(payload) =>
                                              setSession((prev) => (prev ? { ...prev, ...payload } : prev))
                                            }
                                        />
                                    </div>
                                ) : isRadioStudioType && isOwnStream && activeToolTab === 'chat' ? (
                                    <div className="flex-1 flex flex-col min-h-0">
                                        <div className="flex-1 overflow-y-auto px-2 sm:px-4 py-3 space-y-4 live-scroll bg-[#1a1b1e] rounded-2xl">
                                            {renderMessages()}
                                            <div ref={chatEndRef} />
                                        </div>
                                        <div className="flex-shrink-0 pt-2">{chatInput}</div>
                                    </div>
                                ) : (
                                <div className="flex-1 overflow-y-auto min-h-0">
                                    {!activeToolTab ? (
                                        isMasterclass && isOwnStream && !isRadioStudioType ? (
                                            <div className="flex flex-col gap-3 px-1 py-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveToolTab('masterclass_tools')}
                                                    className="w-full min-h-[52px] rounded-2xl border border-purple-500/45 bg-purple-950/50 px-4 py-3.5 text-left font-bold text-white shadow-inner shadow-black/20 transition active:scale-[0.99]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <BookOpen className="h-6 w-6 shrink-0 text-amber-400" aria-hidden />
                                                        {session?.event_type === 'curso' ? 'Panel Subastas / clase' : 'Clase (PDF, YouTube…)'}
                                                    </span>
                                                </button>
                                                <p className="text-center text-[11px] leading-relaxed text-white/45">
                                                    Chat, diapositivas, lector PDF, personas, Q&amp;A, encuestas, material, YouTube, cámaras, filtros, acceso y simulcast están en las pestañas de este panel.
                                                </p>
                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
                                                    {isOwnStream && (
                                                        <ToolGridItem icon={<Pencil className="w-6 h-6" />} label="Pizarra" onClick={() => { setShowWhiteboard(true); setShowMeetingTools(false); }} />
                                                    )}
                                                    {isOwnStream && (
                                                        <ToolGridItem icon={<div className="font-bold text-xs border border-white/50 rounded p-0.5">CC</div>} label="Subtítulos" onClick={() => { setSubtitlesActive(!subtitlesActive); setShowMeetingTools(false); }} />
                                                    )}
                                                </div>
                                            </div>
                                        ) : isConcert && isOwnStream ? (
                                            <div className="flex flex-col gap-3 px-1 py-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveToolTab('concert_tools')}
                                                    className="w-full min-h-[52px] rounded-2xl border border-pink-500/45 bg-pink-950/50 px-4 py-3.5 text-left font-bold text-white shadow-inner shadow-black/20 transition active:scale-[0.99]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Music className="h-6 w-6 shrink-0 text-pink-300" aria-hidden />
                                                        Panel de concierto (igual que escritorio)
                                                    </span>
                                                </button>
                                                <p className="text-center text-[11px] leading-relaxed text-white/45">
                                                    Setlist, merch, propinas, personas y estudio están dentro de este panel.
                                                </p>
                                            </div>
                                        ) : isStreamer && isOwnStream ? (
                                            <div className="flex flex-col gap-3 px-1 py-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveToolTab('streamer_tools')}
                                                    className="w-full min-h-[52px] rounded-2xl border border-cyan-500/45 bg-cyan-950/45 px-4 py-3.5 text-left font-bold text-white shadow-inner shadow-black/20 transition active:scale-[0.99]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <TrendingUp className="h-6 w-6 shrink-0 text-cyan-300" aria-hidden />
                                                        Panel streamer (igual que escritorio)
                                                    </span>
                                                </button>
                                                <p className="text-center text-[11px] leading-relaxed text-white/45">
                                                    Misión, regalos, estadísticas, personas, skins, acceso y estudio están en este panel.
                                                </p>
                                            </div>
                                        ) : isRifaSession && isOwnStream ? (
                                            <div className="flex flex-col gap-3 px-1 py-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveToolTab('rifa')}
                                                    className="w-full min-h-[52px] rounded-2xl border border-indigo-500/45 bg-indigo-950/45 px-4 py-3.5 text-left font-bold text-white shadow-inner shadow-black/20 transition active:scale-[0.99]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Ticket className="h-6 w-6 shrink-0 text-indigo-300" aria-hidden />
                                                        Panel de rifa (igual que escritorio)
                                                    </span>
                                                </button>
                                                <p className="text-center text-[11px] leading-relaxed text-white/45">
                                                    Rifa, acceso, loteria, bingo, estudio y herramientas del host estan en este panel.
                                                </p>
                                            </div>
                                        ) : (
                                        <div className="grid grid-cols-1 gap-2 sm:gap-3 md:grid-cols-2 md:gap-4">
                                            <ToolGridItem icon={<MessageSquare className="w-6 h-6" />} label="Chat" onClick={() => { setActiveToolTab('chat'); }} />
                                            <ToolGridItem icon={<Users className="w-6 h-6" />} label="Personas" onClick={() => { setActiveToolTab('participants'); }} />
                                            {isRadioStudioType && isBeneficenciaSession && (
                                                <ToolGridItem icon={<Star className="w-6 h-6 text-amber-400 fill-amber-500/15" />} label="Top 3" onClick={() => { setActiveToolTab('podio'); }} />
                                            )}
                                            {isRadioStudioType && isBeneficenciaSession && isOwnStream && (
                                                <ToolGridItem icon={<Heart className="w-6 h-6 text-rose-400" />} label="CAUSA" onClick={() => { setActiveToolTab('causa'); }} />
                                            )}
                                            {isRadioStudioType && isBeneficenciaSession && (
                                                <ToolGridItem icon={<Trophy className="w-6 h-6 text-amber-400" />} label="Donadores" onClick={() => { setActiveToolTab('donores'); }} />
                                            )}
                                            {isRadioStudioType && (
                                                <ToolGridItem icon={<Gift className="w-6 h-6" />} label={isBeneficenciaSession ? 'Donaciones' : 'Regalos'} onClick={() => { setActiveToolTab('gifts'); }} />
                                            )}
                                            <ToolGridItem icon={<HelpCircle className="w-6 h-6" />} label="Q&A" onClick={() => { setActiveToolTab('qa'); }} />
                                            <ToolGridItem icon={<BarChart2 className="w-6 h-6" />} label="Encuestas" onClick={() => { setActiveToolTab('polls'); }} />
                                            {isConcert && <ToolGridItem icon={<Music className="w-6 h-6" />} label="Setlist" onClick={() => { setActiveToolTab('setlist'); }} />}
                                            {isMasterclass && isOwnStream && isRadioStudioType && (
                                                <ToolGridItem
                                                    icon={<BookOpen className="w-6 h-6 text-amber-400" />}
                                                    label={session?.event_type === 'curso' ? 'Subastas / PDF' : 'Clase (PDF, YouTube…)'}
                                                    onClick={() => { setActiveToolTab('masterclass_tools'); }}
                                                />
                                            )}
                                            {isOwnStream && <ToolGridItem icon={<Pencil className="w-6 h-6" />} label="Pizarra" onClick={() => { setShowWhiteboard(true); setShowMeetingTools(false); }} />}
                                            {isOwnStream && <ToolGridItem icon={<div className="font-bold text-xs border border-white/50 rounded p-0.5">CC</div>} label="Subtítulos" onClick={() => { setSubtitlesActive(!subtitlesActive); setShowMeetingTools(false); }} />}
                                            {isOwnStream && <ToolGridItem icon={<Smartphone className="w-6 h-6" />} label="Cámaras" onClick={() => { setActiveToolTab('cameras'); }} />}
                                            {isOwnStream && <ToolGridItem icon={<Lock className="w-6 h-6" />} label="Acceso" onClick={() => { setActiveToolTab('acceso'); }} />}
                                            {isRifaSession && isOwnStream && session?.event_type === 'rifa' && (
                                                <>
                                                    <ToolGridItem icon={<Ticket className="w-6 h-6 text-indigo-400" />} label="Rifa" onClick={() => { setActiveToolTab('rifa'); }} />
                                                    <ToolGridItem icon={<Sparkles className="w-6 h-6 text-emerald-400" />} label="Lotería" onClick={() => { setActiveToolTab('loteria'); }} />
                                                    <ToolGridItem icon={<Sparkles className="w-6 h-6 text-sky-400" />} label="Bingo" onClick={() => { setActiveToolTab('bingo'); }} />
                                                    <ToolGridItem icon={<CircleDot className="w-6 h-6 text-cyan-400" />} label="Sorteo" onClick={() => { setActiveToolTab('sorteo'); }} />
                                                    <ToolGridItem icon={<AppWindow className="w-6 h-6 text-fuchsia-400" />} label="Estudio" onClick={() => { setActiveToolTab('estudio'); }} />
                                                    {isBusinessSession && (
                                                        <>
                                                            <ToolGridItem icon={<Briefcase className="w-6 h-6 text-red-400" />} label="Mi tienda" onClick={() => { setActiveToolTab('tienda'); }} />
                                                            <ToolGridItem icon={<Megaphone className="w-6 h-6 text-orange-400" />} label="Marketing" onClick={() => { setActiveToolTab('marketing'); }} />
                                                        </>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        )
                                    ) : (
                                        <div className="h-full flex flex-col">
                                            {activeToolTab === 'chat' && (
                                                <div className="flex flex-col h-[60vh] bg-[#1a1b1e] rounded-2xl">
                                                    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 live-scroll">
                                                        {renderMessages()}
                                                        <div ref={chatEndRef} />
                                                    </div>
                                                    {chatInput}
                                                </div>
                                            )}
                                            {activeToolTab === 'participants' && (
                                                <div className="h-[60vh]">
                                                    {livekitToken ? (
                                                        <ParticipantsPanelWithData 
                                                            isHost={isOwnStream} 
                                                            sessionId={sessionId} 
                                                            onClose={() => { setShowMeetingTools(false); setActiveToolTab(null); }} 
                                                            onPromote={handlePromoteParticipant}
                                                            voiceRequests={voiceRequests}
                                                            onApproveVoice={handleApproveVoice}
                                                        />
                                                    ) : (
                                                        <div className="h-full flex items-center justify-center text-white/40 text-sm">Cargando lista...</div>
                                                    )}
                                                </div>
                                            )}
                                            {activeToolTab === 'cameras' && (
                                                <div className="pb-10 space-y-4">
                                                    <div className="flex flex-col gap-2">
                                                        <span className="text-white/70 text-sm font-medium">Ver cámara en vivo:</span>
                                                        <div className="flex gap-2">
                                                            <button
                                                                onClick={() => setCameraDisplayModeOverride('phone')}
                                                                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all active:scale-95 ${cameraDisplayModeOverride === 'phone' ? 'bg-pink-500/20 border-pink-500/50 text-white' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}
                                                            >
                                                                <Smartphone className="w-4 h-4" /> Celular
                                                            </button>
                                                            <button
                                                                onClick={() => setCameraDisplayModeOverride('screen')}
                                                                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all active:scale-95 ${cameraDisplayModeOverride === 'screen' ? 'bg-pink-500/20 border-pink-500/50 text-white' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}
                                                            >
                                                                <Monitor className="w-4 h-4" /> Pantalla
                                                            </button>
                                                            <button
                                                                onClick={() => setCameraDisplayModeOverride(null)}
                                                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 text-white/70 text-sm font-bold hover:bg-white/10 active:scale-95"
                                                            >
                                                                Automático
                                                            </button>
                                                        </div>
                                                        <p className="text-white/40 text-xs">Celular: frame completo. Pantalla: llenar. Automático: usa el modo del celular.</p>
                                                    </div>
                                                    <QRCameraManager sessionId={sessionId} compact />
                                                    {/* PNG sobre el video: solo estudio podcast/radio (no masterclass pura). */}
                                                    {isOwnStream && isRadioStudioType && (
                                                        <div className="space-y-2">
                                                            <div className="h-px bg-white/5" />
                                                            <h4 className="text-[10px] font-black text-purple-400 uppercase tracking-widest flex items-center gap-2">
                                                                🖼️ PNG sobre el video
                                                            </h4>
                                                            <PodcastOverlayUploader
                                                                sessionId={sessionId}
                                                                overlays={podcastVideoOverlays}
                                                                onOverlaysChange={setPodcastVideoOverlays}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                            {activeToolTab === 'acceso' && isOwnStream && (
                                                <div className="pb-6 px-1">
                                                    <HostAccessPanel sessionId={sessionId} isHost />
                                                </div>
                                            )}
                                            {(activeToolTab === 'qa' || activeToolTab === 'polls') && (
                                                <div className="h-[60vh]">
                                                    <QAPollPanel questions={qaItems} polls={polls} isHost={isOwnStream} onClose={() => { setShowMeetingTools(false); setActiveToolTab(null); }} onAskQuestion={handleAskQuestion} onUpvoteQuestion={handleUpvoteQuestion} onCreatePoll={handleCreatePoll} onVotePoll={handleVotePoll} />
                                                </div>
                                            )}
                                            {activeToolTab === 'setlist' && (
                                                <div className="space-y-2.5 pb-10">
                                                    {setlist.map(s => (
                                                        <button key={s.id} onClick={() => handleSetlistVote(s.id)} className="w-full flex items-center justify-between p-4 bg-white/5 hover:bg-white/10 rounded-2xl border border-white/5 transition-all active:scale-95 group">
                                                            <div className="text-left">
                                                                <div className="text-white font-bold text-sm tracking-tight">{s.song_title}</div>
                                                            </div>
                                                            <div className="w-8 h-8 rounded-full bg-pink-500/10 flex items-center justify-center text-pink-500">
                                                                <Star className="w-4 h-4 fill-current" />
                                                            </div>
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            {activeToolTab === 'gifts' && isRadioStudioType && (
                                                <div className="space-y-3 pb-10">
                                                    {!isOwnStream && (
                                                        <ViewerVentaStreamerTools products={products} sessionId={sessionId} eventType={session?.event_type ?? 'podcast'} onCheckout={handleViewerCheckout} globalMission={viewerGlobalMission} />
                                                    )}
                                                    <GiftHistoryPanel sessionId={sessionId} hideAmounts={!isOwnStream} />
                                                </div>
                                            )}
                                            {activeToolTab === 'podio' && isBeneficenciaSession && (
                                                <div className="h-[60vh] overflow-y-auto px-1 pb-6 live-scroll">
                                                    <BeneficenciaTopDonorsStrip
                                                        sessionId={sessionId}
                                                        variant="sidebar"
                                                        hideAmounts={!isOwnStream}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'donores' && isBeneficenciaSession && (
                                                <div className="h-[60vh] overflow-y-auto px-1 pb-6 live-scroll">
                                                    <BeneficenciaDonorsLeaderboard
                                                        sessionId={sessionId}
                                                        layout="mobile"
                                                        hideAmounts={!isOwnStream}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'rifa' && isOwnStream && session?.event_type === 'rifa' && (
                                                <div className="h-[60vh] overflow-y-auto pb-6 live-scroll">
                                                    <StreamerRifaTools
                                                        sessionId={sessionId}
                                                        onOpenSorteoTab={() => {
                                                            setActiveToolTab('sorteo');
                                                            setShowMeetingTools(true);
                                                            setRifaHostToolMenuOpen(false);
                                                        }}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'loteria' && isOwnStream && (
                                                <div className="max-h-[75vh] min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll px-0.5">
                                                    <LoteriaHostPanel
                                                        sessionId={sessionId}
                                                        currentCard={loteriaCurrentCard}
                                                        showBoard={loteriaShowBoard}
                                                        history={loteriaHistory}
                                                        maxPlayers={loteriaMaxPlayers}
                                                        players={loteriaPlayers}
                                                        registrationOpen={loteriaRegistrationOpen}
                                                        gameMode={loteriaGameMode}
                                                        onGameModeChange={handleLoteriaGameModeChange}
                                                        onRegistrationOpenChange={setLoteriaRegistrationOpen}
                                                        onUpdateMaxPlayers={setLoteriaMaxPlayers}
                                                        onUpdatePlayers={setLoteriaPlayers}
                                                        layoutMode={loteriaLayoutMode}
                                                        onLayoutModeChange={setLoteriaLayoutMode}
                                                        loteriaWinOrder={loteriaWinOrder}
                                                        loteriaPrizes={loteriaPrizes}
                                                        onLoteriaPrizesChange={setLoteriaPrizes}
                                                        onUpdateState={(card, show, history) => {
                                                            setLoteriaCurrentCard(card);
                                                            setLoteriaShowBoard(show);
                                                            if (Array.isArray(history)) setLoteriaHistory(history);
                                                            if (card === null && !show && Array.isArray(history) && history.length === 0) {
                                                                setLoteriaCartonSeeds({});
                                                                setLoteriaPlayerMarks({});
                                                                setLoteriaWinOrder([]);
                                                                setLoteriaPlayers([]);
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'bingo' && isOwnStream && (
                                                <div className="max-h-[75vh] min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll px-0.5">
                                                    <BingoHostPanel
                                                        sessionId={sessionId}
                                                        currentBall={bingoCurrentBall}
                                                        showBoard={bingoShowBoard}
                                                        history={bingoHistory}
                                                        maxPlayers={bingoMaxPlayers}
                                                        players={bingoPlayers}
                                                        registrationOpen={bingoRegistrationOpen}
                                                        gameMode={bingoGameMode}
                                                        onGameModeChange={handleBingoGameModeChange}
                                                        onRegistrationOpenChange={setBingoRegistrationOpen}
                                                        onUpdateMaxPlayers={setBingoMaxPlayers}
                                                        onUpdatePlayers={setBingoPlayers}
                                                        layoutMode={bingoLayoutMode}
                                                        onLayoutModeChange={setBingoLayoutMode}
                                                        bingoCartonSeeds={bingoCartonSeeds}
                                                        bingoPlayerMarks={bingoPlayerMarks}
                                                        bingoPrizes={bingoPrizes}
                                                        onBingoPrizesChange={setBingoPrizes}
                                                        onUpdateState={(ball, show, history) => {
                                                            setBingoCurrentBall(ball);
                                                            setBingoShowBoard(show);
                                                            if (Array.isArray(history)) setBingoHistory(history);
                                                            if (ball === null && !show && Array.isArray(history) && history.length === 0) {
                                                                setBingoCartonSeeds({});
                                                                setBingoPlayerMarks({});
                                                                setBingoPlayers([]);
                                                                setBingoWinOrder([]);
                                                            }
                                                        }}
                                                        bingoWinOrder={bingoWinOrder}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'sorteo' && isOwnStream && session?.event_type === 'rifa' && (
                                                <div className="max-h-[75vh] min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll px-0.5 pb-6">
                                                    <div className="rounded-2xl border border-cyan-500/25 bg-slate-900/90 p-4 space-y-3">
                                                        <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                                                            <Eye className="w-4 h-4 text-cyan-400" /> Vista del público (Sorteo)
                                                        </h3>
                                                        <p className="text-[9px] text-slate-400 leading-relaxed">
                                                            Elige una vista con panel para mostrar boletos, bolas y logos. «Sacar bola», regla de ganador e imágenes se controlan en el panel blanco.
                                                        </p>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => setRifaSorteoLayoutMode('sidebar')}
                                                                className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'sidebar' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                            >
                                                                <span className="text-base mb-0.5">▶️</span>
                                                                Estándar
                                                                <br />
                                                                (solo vídeo)
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRifaSorteoLayoutMode('board-fullscreen-video-pip')}
                                                                className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'board-fullscreen-video-pip' ? 'bg-purple-500/20 border-purple-400 text-purple-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                            >
                                                                <span className="text-base mb-0.5">✨</span>
                                                                Sorteo
                                                                <br />
                                                                gigante
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRifaSorteoLayoutMode('video-fullscreen-board-pip')}
                                                                className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'video-fullscreen-board-pip' ? 'bg-sky-500/20 border-sky-400 text-sky-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                            >
                                                                <span className="text-base mb-0.5">🎥</span>
                                                                Vídeo
                                                                <br />
                                                                grande
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRifaSorteoLayoutMode('board-only')}
                                                                className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'board-only' ? 'bg-amber-500/20 border-amber-400 text-amber-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                            >
                                                                <span className="text-base mb-0.5">📋</span>
                                                                Solo
                                                                <br />
                                                                sorteo
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRifaSorteoLayoutMode('video-only')}
                                                                className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 col-span-2 ${rifaSorteoLayoutMode === 'video-only' ? 'bg-rose-500/20 border-rose-400 text-rose-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                            >
                                                                <span className="text-base mb-0.5">📹</span>
                                                                Solo cámara (sin panel de sorteo)
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                            {activeToolTab === 'estudio' && isOwnStream && session?.event_type === 'rifa' && (
                                                <div className="max-h-[75vh] min-h-0 overflow-y-auto live-scroll px-1 pb-8 space-y-4">
                                                    <div className="rounded-2xl border border-amber-500/25 bg-white/5 p-4 space-y-3">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-amber-200/90">
                                                            Cámara activa al aire
                                                        </p>
                                                        <p className="text-[10px] text-slate-400">
                                                            Elige qué cámara se transmite (host o cámara QR conectada).
                                                        </p>
                                                        <DeviceSelector
                                                            compact
                                                            sessionId={sessionId}
                                                            activeCameraId={activeCameraId}
                                                            onActiveCameraChange={setActiveCameraId}
                                                        />
                                                    </div>
                                                    <div className="rounded-2xl border border-purple-500/30 bg-white/5 p-4 space-y-3">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-purple-200/90">
                                                            Filtros de video (en vivo)
                                                        </p>
                                                        <p className="text-[9px] text-slate-400 leading-relaxed">
                                                            Brillo, contraste y estilos; se aplican a la cámara que ves en el live.
                                                        </p>
                                                        <VideoFilters
                                                            compact
                                                            onFilterChange={(f) => setVideoFilter(f)}
                                                        />
                                                    </div>
                                                    <div className="rounded-2xl border border-pink-500/30 bg-white/5 p-4 space-y-3">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-pink-200/90">
                                                            Filtros de audio (mezcla + EQ)
                                                        </p>
                                                        <p className="text-[9px] text-slate-400 leading-relaxed">
                                                            Ecualización Web Audio y nivel hacia la transmisión.
                                                        </p>
                                                        <VoiceYoutubeMixer
                                                            voiceVolume={mixerVoiceVolume}
                                                            voiceMuted={mixerVoiceMuted}
                                                            onVoiceVolume={setMixerVoiceVolume}
                                                            onVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                                            onVoiceSolo={() => {
                                                                if (mixerVoiceMuted) setMixerVoiceMuted(false);
                                                                if (!mixerYoutubeMuted) setMixerYoutubeMuted(true);
                                                            }}
                                                            youtubeActive={!!youtubeVideoId}
                                                            youtubeVolume={mixerYoutubeVolume}
                                                            youtubeMuted={mixerYoutubeMuted}
                                                            onYoutubeVolume={setMixerYoutubeVolume}
                                                            onYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                                            onYoutubeSolo={() => {
                                                                if (mixerYoutubeMuted) setMixerYoutubeMuted(false);
                                                                if (!mixerVoiceMuted) setMixerVoiceMuted(true);
                                                            }}
                                                            compact
                                                        />
                                                        <div ref={(el) => setRifaEstudioEqSlotEl(el)} className="min-h-0" />
                                                        <button
                                                            type="button"
                                                            onClick={() => setIsMonitoring((m) => !m)}
                                                            className={`w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${isMonitoring ? 'bg-pink-600 text-white animate-pulse' : 'bg-white/10 text-slate-400 hover:bg-white/15'}`}
                                                        >
                                                            <Headphones className="w-4 h-4" />
                                                            {isMonitoring ? 'Desactivar monitoreo' : 'Monitorear mi voz'}
                                                        </button>
                                                    </div>
                                                    <div className="rounded-2xl border border-red-500/25 bg-white/5 p-4 space-y-3">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-red-200/90">
                                                            Video de YouTube al aire
                                                        </p>
                                                        <div className="flex flex-col gap-2">
                                                            <input
                                                                value={studioYoutubeInput}
                                                                onChange={(e) => setStudioYoutubeInput(e.target.value)}
                                                                placeholder="Pega URL o ID de YouTube"
                                                                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500/40"
                                                            />
                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const raw = studioYoutubeInput.trim();
                                                                        if (!raw) return;
                                                                        const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
                                                                        const match = raw.match(regExp);
                                                                        const maybeId = (match && match[2] && match[2].length === 11) ? match[2] : raw;
                                                                        setYoutubeVideoId(maybeId);
                                                                    }}
                                                                    className="px-3 py-2 rounded-xl text-[10px] font-black border border-red-400/40 bg-red-600 text-white hover:bg-red-500"
                                                                >
                                                                    Cargar video
                                                                </button>
                                                                {youtubeVideoId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setYoutubeVideoId(null);
                                                                            setStudioYoutubeInput('');
                                                                        }}
                                                                        className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/20 bg-white/10 text-white hover:bg-white/15"
                                                                    >
                                                                        Quitar video
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {!isRifaSession && (
                                                    <div className="rounded-2xl border border-fuchsia-500/25 bg-white/5 p-4 space-y-3">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-fuchsia-200/90">
                                                            Música / audio al público
                                                        </p>
                                                        <div className="flex flex-wrap gap-2">
                                                            <a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#FF0000] text-white hover:bg-[#e60000]">
                                                                YouTube
                                                            </a>
                                                            <a href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#FF0000] text-white hover:bg-[#e60000]">
                                                                YouTube Music
                                                            </a>
                                                            <a href="https://open.spotify.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#1DB954] text-white hover:bg-[#1ed760]">
                                                                Spotify
                                                            </a>
                                                        </div>
                                                        <p className="text-[9px] text-slate-400 leading-relaxed">
                                                            Abre la música en una pestaña y luego usa <strong className="text-white">Solo audio</strong> y selecciona esa pestaña con “compartir audio”.
                                                        </p>
                                                        <div className="flex flex-wrap gap-2">
                                                            <button type="button" onClick={() => { void screenShareFns.current?.shareBrowserTabAudioOnly?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${screenShareMode === 'browser_audio' ? 'bg-emerald-600 text-white border-emerald-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                                Solo audio
                                                            </button>
                                                            <button type="button" onClick={() => { void screenShareFns.current?.shareBrowserTab?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${(screenShareMode === 'browser' || screenShareMode === 'window') ? 'bg-sky-600 text-white border-sky-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                                Pestaña + imagen
                                                            </button>
                                                            <button type="button" onClick={() => { void screenShareFns.current?.shareDesktop?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${screenShareMode === 'desktop' ? 'bg-blue-600 text-white border-blue-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                                Escritorio
                                                            </button>
                                                            {screenShareMode && (
                                                                <button type="button" onClick={() => { void screenShareFns.current?.stopSharing?.(); }} className="px-3 py-2 rounded-xl text-[10px] font-black border border-red-500/40 bg-red-600/90 text-white hover:bg-red-500">
                                                                    Detener
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                    )}
                                                    <div className="rounded-2xl border border-sky-500/25 bg-white/5 p-4 space-y-2">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-sky-200/90">
                                                            Cámaras QR (flotantes)
                                                        </p>
                                                        <QRCameraManager sessionId={sessionId} compact />
                                                    </div>
                                                </div>
                                            )}
                                            {activeToolTab === 'tienda' && isOwnStream && (
                                                <div className="flex max-h-[75vh] min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white text-gray-900">
                                                    <div className="flex-shrink-0 border-b border-gray-100 p-4">
                                                        <h3 className="text-sm font-black uppercase text-gray-900">Productos GoPocket</h3>
                                                        <p className="text-[10px] text-gray-500">Administra tus artículos desde gopocket.com.mx</p>
                                                    </div>
                                                    <div className="flex-1 overflow-y-auto p-4 live-scroll">
                                                        {products.length === 0 ? (
                                                            <div className="flex flex-col items-center justify-center py-10 text-center">
                                                                <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-gray-300" />
                                                                <p className="text-sm font-bold text-gray-800">No tienes productos activos</p>
                                                                <a href="https://gopocket.com.mx/mi-negocio/vender" target="_blank" className="mt-4 rounded-xl bg-red-500 px-6 py-2 text-xs font-bold text-white shadow-lg">
                                                                    Publicar producto
                                                                </a>
                                                            </div>
                                                        ) : (
                                                            <div className="grid grid-cols-2 gap-3">
                                                                {products.map((p) => (
                                                                    <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                                                                        <div className="relative aspect-square">
                                                                            <img src={p.images?.[0]} alt="" className="h-full w-full object-cover" />
                                                                        </div>
                                                                        <div className="flex flex-1 flex-col p-2">
                                                                            <p className="line-clamp-2 text-[10px] font-bold leading-tight text-gray-800">{p.title}</p>
                                                                            <p className="mt-auto text-xs font-black text-red-500">${p.price}</p>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                            {activeToolTab === 'masterclass_tools' && isOwnStream && isMasterclass && (
                                                <div className="max-h-[min(78dvh,720px)] min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll -mx-1 px-0.5 pb-4">
                                                    <MasterclassToolbar
                                                        sessionId={sessionId}
                                                        isHost={isOwnStream}
                                                        hostUserId={session?.host_id ?? null}
                                                        onSlideChange={(_slideIndex, showSlides) => setSlideModeOn(showSlides)}
                                                        onSlideImageChange={setCurrentSlideImageUrl}
                                                        onYouTubeVideoChange={setYoutubeVideoId}
                                                        onVideoFilterChange={setVideoFilter}
                                                        onProcessedAudioStream={setProcessedAudioStream}
                                                        localAudioStream={localAudioStream}
                                                        activeCameraId={activeCameraId}
                                                        onActiveCameraChange={setActiveCameraId}
                                                        onTogglePDFReader={handleTogglePDFReader}
                                                        isPDFReaderOn={showPDFReader}
                                                        onWidgetSync={(data) => {
                                                            setSyncedCourseWidget(data);
                                                            if (data.visible) setIsBannerDismissed(false);
                                                        }}
                                                        voiceRequests={voiceRequests}
                                                        onApproveVoice={handleApproveVoice}
                                                        onPromote={handlePromoteParticipant}
                                                        onWallpaperChange={setWallpaperUrl}
                                                        youtubeVideoId={youtubeVideoId}
                                                        mixerVoiceVolume={mixerVoiceVolume}
                                                        mixerVoiceMuted={mixerVoiceMuted}
                                                        onMixerVoiceVolume={setMixerVoiceVolume}
                                                        onMixerVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                                        mixerYoutubeVolume={mixerYoutubeVolume}
                                                        mixerYoutubeMuted={mixerYoutubeMuted}
                                                        onMixerYoutubeVolume={setMixerYoutubeVolume}
                                                        onMixerYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                                        mode={session?.event_type === 'curso' ? 'subastas' : 'masterclass'}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'concert_tools' && isOwnStream && isConcert && (
                                                <div className="h-[72vh] overflow-y-auto pb-8 live-scroll -mx-1 px-1">
                                                    <ConcertToolbar
                                                        sessionId={sessionId}
                                                        isHost
                                                        voiceRequests={voiceRequests}
                                                        onApproveVoice={handleApproveVoice}
                                                        onPromote={handlePromoteParticipant}
                                                        activeTab={activeToolTab}
                                                        onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                                        localAudioStream={localAudioStream}
                                                        onProcessedAudioStream={setProcessedAudioStream}
                                                        onVideoFilterChange={setVideoFilter}
                                                    />
                                                </div>
                                            )}
                                            {activeToolTab === 'marketing' && isOwnStream && (
                                                <div className="max-h-[75vh] min-h-0 overflow-y-auto live-scroll space-y-6 rounded-2xl border border-white/10 bg-slate-900 p-5 text-white">
                                                    <div className="space-y-2">
                                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10">
                                                            <Megaphone className="h-6 w-6 text-red-500" />
                                                        </div>
                                                        <h3 className="text-lg font-black uppercase tracking-tight">Marketing Pro</h3>
                                                        <p className="text-xs text-slate-400">Aumenta el alcance de tu marca en GoPocket Live</p>
                                                    </div>
                                                    <div className="space-y-4">
                                                        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10">
                                                                    <TrendingUp className="h-5 w-5 text-indigo-400" />
                                                                </div>
                                                                <div>
                                                                    <p className="text-sm font-bold">Publicitar transmisión</p>
                                                                    <p className="text-[10px] text-slate-500">Aparece en los primeros lugares</p>
                                                                </div>
                                                            </div>
                                                            <a href="https://gopocket.com.mx/mi-negocio/anuncios" target="_blank" className="block w-full rounded-xl bg-indigo-600 py-3 text-center text-xs font-black uppercase tracking-wider hover:bg-indigo-500">
                                                                Contratar publicidad
                                                            </a>
                                                        </div>
                                                        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10">
                                                                    <BarChart3 className="h-5 w-5 text-emerald-400" />
                                                                </div>
                                                                <div>
                                                                    <p className="text-sm font-bold">Analítica de ventas</p>
                                                                    <p className="text-[10px] text-slate-500">Rendimiento de tus productos</p>
                                                                </div>
                                                            </div>
                                                            <a href="https://gopocket.com.mx/mi-negocio/analytics" target="_blank" className="block w-full rounded-xl bg-emerald-600 py-3 text-center text-xs font-black uppercase tracking-wider hover:bg-emerald-500">
                                                                Ver estadísticas
                                                            </a>
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
                                                        <AlertCircle className="h-5 w-5 shrink-0 text-amber-500" />
                                                        <p className="text-[10px] leading-relaxed text-amber-200/70">
                                                            Se utilizará el saldo de <strong>PocketCash</strong> de tu cuenta personal para cualquier contratación.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}
                                            {(activeToolTab === 'stats' || activeToolTab === 'streamer_tools') && isStreamer && isOwnStream && (
                                                <div className="h-[72vh] overflow-y-auto pb-8 live-scroll -mx-1 px-1">
                                                    <StreamerToolbar
                                                        sessionId={sessionId}
                                                        isHost
                                                        isOwnStream
                                                        hostUserId={session?.host_id ?? null}
                                                        voiceRequests={voiceRequests}
                                                        onApproveVoice={handleApproveVoice}
                                                        onPromote={handlePromoteParticipant}
                                                        activeTab={activeToolTab}
                                                        onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                                        onCheckout={handleViewerCheckout}
                                                        onVideoFilterChange={setVideoFilter}
                                                        onProcessedAudioStream={setProcessedAudioStream}
                                                        localAudioStream={localAudioStream}
                                                        onWallpaperChange={setWallpaperUrl}
                                                        cameraWallpaperEnabled={cameraWallpaperEnabled}
                                                        onCameraWallpaperEnabledChange={setCameraWallpaperEnabled}
                                                        videoOverlays={podcastVideoOverlays}
                                                        onVideoOverlaysChange={setPodcastVideoOverlays}
                                                        youtubeVideoId={youtubeVideoId}
                                                        onYouTubeVideoIdChange={setYoutubeVideoId}
                                                        isYouTubeOnlyAudio={isYouTubeOnlyAudio}
                                                        onToggleYouTubeOnlyAudio={() => setIsYouTubeOnlyAudio(!isYouTubeOnlyAudio)}
                                                        isMonitoring={isMonitoring}
                                                        onToggleMonitoring={() => setIsMonitoring(!isMonitoring)}
                                                        mixerVoiceVolume={mixerVoiceVolume}
                                                        mixerVoiceMuted={mixerVoiceMuted}
                                                        onMixerVoiceVolume={setMixerVoiceVolume}
                                                        onMixerVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                                        mixerYoutubeVolume={mixerYoutubeVolume}
                                                        mixerYoutubeMuted={mixerYoutubeMuted}
                                                        onMixerYoutubeVolume={setMixerYoutubeVolume}
                                                        onMixerYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                                        activeCameraId={activeCameraId}
                                                        onActiveCameraChange={setActiveCameraId}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* E-commerce Mobile Bottom (Chat/Products) */}
                    {(!isMeetingType && !isOwnStream) && (
                        <>
                            {products.length > 0 && (
                                <div className="flex-shrink-0 bg-gray-950 border-b border-white/10 px-3 pt-2 pb-3 overflow-x-auto">
                                    <div className="flex gap-2.5">
                                        {products.map(p => (
                                            <Link key={p.id} href={`/listings/${p.id}`} target="_blank" className="flex-shrink-0 w-[88px] rounded-xl overflow-hidden bg-gray-800">
                                                <img src={p.images?.[0]} alt="" className="w-full h-[88px] object-cover" />
                                                <p className="text-white text-[9px] font-medium p-1 truncate">${p.price}</p>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {/* Mobile: Toggle between Chat and Event Tools */}
                            <div className="flex flex-col flex-1 min-h-0 bg-gray-900">
                                {isRadioStudioType ? (
                                    <div className="flex-shrink-0 flex flex-wrap sm:flex-nowrap border-b border-white/10 bg-gray-900">
                                        <button
                                            onClick={() => setMobilePodcastTab('chat')}
                                            className={`flex-1 min-w-[20%] py-2 text-[10px] font-bold ${mobilePodcastTab === 'chat' ? 'text-white border-b-2 border-red-500' : 'text-gray-500'}`}
                                        >
                                            💬 Chat
                                        </button>
                                        <button
                                            onClick={() => setMobilePodcastTab('calls')}
                                            className={`flex-1 min-w-[20%] py-2 text-[10px] font-bold ${mobilePodcastTab === 'calls' ? 'text-white border-b-2 border-cyan-500' : 'text-gray-500'}`}
                                        >
                                            📞 Llamadas
                                        </button>
                                        {isBeneficenciaSession && (
                                            <button
                                                type="button"
                                                onClick={() => setMobilePodcastTab('causa')}
                                                className={`flex-1 min-w-[20%] py-2 text-[10px] font-bold ${mobilePodcastTab === 'causa' ? 'text-rose-300 border-b-2 border-rose-500' : 'text-gray-500'}`}
                                            >
                                                ❤️ CAUSA
                                            </button>
                                        )}
                                        {isBeneficenciaSession && (
                                            <button
                                                type="button"
                                                onClick={() => setMobilePodcastTab('historial')}
                                                className={`flex-1 min-w-[20%] py-2 text-[10px] font-bold ${mobilePodcastTab === 'historial' ? 'text-amber-300 border-b-2 border-amber-500' : 'text-gray-500'}`}
                                            >
                                                🏆 Historial
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setMobilePodcastTab('gifts')}
                                            className={`flex-1 min-w-[20%] py-2 text-[10px] font-bold ${mobilePodcastTab === 'gifts' ? 'text-white border-b-2 border-emerald-500' : 'text-gray-500'}`}
                                        >
                                            {isBeneficenciaSession ? '🎁 Donaciones' : '🎁 Regalos'}
                                        </button>
                                    </div>
                                ) : resolvedEventType && (
                                    <div className="flex-shrink-0 flex border-b border-white/10 bg-gray-900">
                                        <button onClick={() => setShowViewerTools(false)}
                                            className={`flex-1 py-2 text-[10px] font-bold ${!showViewerTools ? 'text-white border-b-2 border-red-500' : 'text-gray-500'}`}>
                                            💬 Chat
                                        </button>
                                        <button onClick={() => setShowViewerTools(true)}
                                            className={`flex-1 py-2 text-[10px] font-bold ${showViewerTools ? 'text-white border-b-2 border-emerald-500' : 'text-gray-500'}`}>
                                            {session?.event_type === 'rifa' ? '🎫 Boletera' : isBeneficenciaSession ? '🎁 Donaciones' : '🎁 Regalos'}
                                        </button>
                                    </div>
                                )}
                                {isRadioStudioType && mobilePodcastTab === 'calls' ? (
                                    <div className="flex-1 overflow-y-auto px-3 py-2 live-scroll">
                                        <div className="bg-gradient-to-r from-blue-600/15 to-cyan-600/10 border border-blue-500/30 rounded-xl p-3 space-y-2.5">
                                            <p className="text-[11px] text-blue-200 font-black uppercase tracking-wider">Llamadas al aire</p>
                                            <p className="text-[10px] text-gray-400">
                                                Solicita hablar para activar tu micrófono en vivo. El host puede conectarte o cortar la llamada.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (isSpeaker) setIsMicOn((m) => !m);
                                                    else if (speakerStatus === 'requested') void handleCancelVoice();
                                                    else void handleVoiceRequest();
                                                }}
                                                disabled={requestingVoice}
                                                className={`w-full py-2.5 rounded-xl text-xs font-black tracking-wider transition-all active:scale-[0.98] ${
                                                    isSpeaker
                                                        ? isMicOn
                                                            ? 'bg-emerald-600/80 text-white hover:bg-emerald-500/90'
                                                            : 'bg-red-600 hover:bg-red-500 text-white'
                                                        : speakerStatus === 'requested'
                                                            ? 'bg-blue-600 hover:bg-blue-500 text-white animate-pulse'
                                                            : 'bg-gray-700 hover:bg-gray-600 text-white'
                                                } disabled:opacity-60`}
                                            >
                                                {isSpeaker
                                                    ? isMicOn
                                                        ? 'Silenciar micrófono'
                                                        : 'Activar micrófono'
                                                    : speakerStatus === 'requested'
                                                      ? 'Cancelar solicitud'
                                                      : 'Pedir entrar al aire'}
                                            </button>
                                        </div>
                                    </div>
                                ) : isRadioStudioType && isBeneficenciaSession && mobilePodcastTab === 'causa' ? (
                                    <div className="flex-1 overflow-y-auto px-3 py-2 live-scroll">
                                        <ViewerBeneficenciaCausaCard sessionId={sessionId} />
                                    </div>
                                ) : isRadioStudioType && isBeneficenciaSession && mobilePodcastTab === 'historial' ? (
                                    <div className="flex-1 overflow-y-auto px-3 py-2 live-scroll">
                                        <BeneficenciaDonorsLeaderboard
                                            sessionId={sessionId}
                                            layout="mobile"
                                            hideAmounts={!isOwnStream}
                                        />
                                    </div>
                                ) : ((isRadioStudioType && mobilePodcastTab === 'gifts') || (showViewerTools && resolvedEventType)) ? (
                                    <div className="flex-1 overflow-y-auto px-3 py-2 live-scroll">
                                        <ViewerEventSidebar
                                            eventType={resolvedEventType}
                                            sessionId={sessionId}
                                            products={products}
                                            cwData={syncedCourseWidget}
                                            onCheckout={handleViewerCheckout}
                                            omitBeneficenciaCausaCard={isBeneficenciaSession && mobilePodcastTab === 'gifts'}
                                            surfaceTone="dark"
                                            rifaLiveSession={isRifaSession ? { price: session.price, event_config: session.event_config } : undefined}
                                            loteria={
                                                !isOwnStream && isRifaSession
                                                    ? {
                                                          showBoard: remoteHostState.loteriaShowBoard ?? false,
                                                          currentCard: remoteHostState.loteriaCurrentCard ?? null,
                                                          history: remoteHostState.loteriaHistory ?? [],
                                                          maxPlayers: remoteHostState.loteriaMaxPlayers ?? 10,
                                                          players: remoteHostState.loteriaPlayers ?? [],
                                                          hostIdentity: session.host_id
                                                              ? liveKitHostIdentityForRoom(session.host_id, sessionId)
                                                              : undefined,
                                                          registrationOpen: remoteHostState.loteriaRegistrationOpen ?? false,
                                                          cartonSeeds: remoteHostState.loteriaCartonSeeds ?? {},
                                                          playerMarks: remoteHostState.loteriaPlayerMarks ?? {},
                                                          gameMode: remoteHostState.loteriaGameMode ?? 'full',
                                                          winOrder: remoteHostState.loteriaWinOrder ?? [],
                                                          prizes: remoteHostState.loteriaPrizes ?? [],
                                                      }
                                                    : undefined
                                            }
                                            bingo={
                                                !isOwnStream && isRifaSession
                                                    ? {
                                                          showBoard: remoteHostState.bingoShowBoard ?? false,
                                                          currentBall: remoteHostState.bingoCurrentBall ?? null,
                                                          history: remoteHostState.bingoHistory ?? [],
                                                          maxPlayers: remoteHostState.bingoMaxPlayers ?? 10,
                                                          players: remoteHostState.bingoPlayers ?? [],
                                                          hostIdentity: session.host_id
                                                              ? liveKitHostIdentityForRoom(session.host_id, sessionId)
                                                              : undefined,
                                                          registrationOpen: remoteHostState.bingoRegistrationOpen ?? false,
                                                          cartonSeeds: remoteHostState.bingoCartonSeeds ?? {},
                                                          playerMarks: remoteHostState.bingoPlayerMarks ?? {},
                                                          gameMode: remoteHostState.bingoGameMode ?? 'full',
                                                          layoutMode: remoteHostState.bingoLayoutMode,
                                                          winOrder: remoteHostState.bingoWinOrder ?? [],
                                                          prizes: remoteHostState.bingoPrizes ?? [],
                                                      }
                                                    : undefined
                                            }
                                            currentUserId={currentUserId}
                                            currentUserName={currentUserName || session?.user_name || 'Espectador'}
                                            viewerGlobalMission={viewerGlobalMission}
                                        />
                                    </div>
                                ) : (
                                    <>
                                        <div className="live-scroll flex-1 overflow-y-auto px-3 py-2 space-y-2">
                                            {renderMessages()}
                                            <div ref={chatEndRef} />
                                        </div>
                                        {/* CTA flotante: alentar a donar (oculto en rifa: la boletera ya está en Herramientas) */}
                                        {!isRifaSession && (
                                            <button onClick={() => isRadioStudioType ? setMobilePodcastTab('gifts') : setShowViewerTools(true)}
                                                className="flex-shrink-0 mx-3 mb-2 flex items-center justify-center gap-2 bg-gradient-to-r from-pink-600/90 to-rose-600/90 hover:from-pink-500 hover:to-rose-500 border border-pink-500/40 text-white text-xs font-black py-2.5 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-pink-600/20">
                                                <Gift className="w-4 h-4" />
                                                {isBeneficenciaSession ? '¡Apoya la causa con una donación! 💝' : '¡Envía un regalo al creador! 💝'}
                                            </button>
                                        )}
                                        {chatInput}
                                    </>
                                )}
                            </div>
                        </>
                    )}
                </div>
            ) : (
                /* ══ DESKTOP ══ */
                <div className="fixed inset-0 z-[9999] flex min-h-0 overflow-hidden bg-black">
                    {/* Toolbar lateral (Meeting only) */}
                    {(isMeetingType || isOwnStream) && livekitToken && (isOwnStream || isLive) && session?.event_type !== 'streamer' && !(isOwnStream && isRifaSession) && (
                        <MeetingRoomWrapper>
                            {({ localParticipant, p }: { localParticipant: any, p: any }) => (
                                <MeetingToolbar
                                    visible={!isRadioStudioType}
                                    isMicOn={isMicOn} isCamOn={isCamOn} isScreenSharing={isScreenSharing}
                                    showChat={showMeetingTools && activeToolTab === 'chat'}
                                    showParticipants={showMeetingTools && activeToolTab === 'participants'}
                                    showTools={showMeetingTools && (activeToolTab === 'qa' || activeToolTab === 'polls' || activeToolTab === 'setlist' || (isOwnStream && activeToolTab === 'participants'))}
                                    onToggleMic={() => setIsMicOn(!isMicOn)}
                                    onToggleCam={() => setIsCamOn(!isCamOn)}
                                    onToggleScreenShare={() => setIsScreenSharing(!isScreenSharing)}
                                    onShareWindow={() => screenShareFns.current?.shareWindow()}
                                    onShareDesktop={() => screenShareFns.current?.shareDesktop()}
                                    onStopSharing={() => screenShareFns.current?.stopSharing()}
                                    shareMode={screenShareMode}
                                    onToggleChat={() => { setActiveToolTab('chat'); setShowMeetingTools(!(showMeetingTools && activeToolTab === 'chat')); }}
                                    onToggleParticipants={() => { setActiveToolTab('participants'); setShowMeetingTools(!(showMeetingTools && activeToolTab === 'participants')); }}
                                    onToggleTools={() => { setActiveToolTab(isConcert ? 'setlist' : 'qa'); setShowMeetingTools(!(showMeetingTools && (activeToolTab === 'qa' || activeToolTab === 'polls' || activeToolTab === 'setlist'))); }}
                                    onHangUp={() => {
                                        if (isOwnStream) redirectToLivePreviewAfterEnd(session);
                                        else if (currentUserId)
                                            window.location.href = `/perfil/${encodeURIComponent(currentUserId)}`;
                                        else window.location.href = '/live';
                                    }}
                                    isHost={isOwnStream}
                                    isConcert={isConcert}
                                    isMasterclass={isMasterclass}
                                    isWhiteboardOn={showWhiteboard}
                                    isSlideModeOn={slideModeOn}
                                    isAnnotationsOn={annotationsActive}
                                    onToggleWhiteboard={() => setShowWhiteboard(!showWhiteboard)}
                                    onToggleSlideMode={() => setSlideModeOn(!slideModeOn)}
                                    onToggleAnnotations={() => setAnnotationsActive(!annotationsActive)}
                                    onToggleSubtitles={() => setSubtitlesActive(!subtitlesActive)}
                                    isSubtitlesOn={subtitlesActive}
                                    onToggleHand={() => handleToggleHand(localParticipant)}
                                    isHandRaised={isHandRaised}
                                    canPublish={p?.permissions?.canPublish}
                                />
                            )}
                        </MeetingRoomWrapper>
                    )}

                    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
                        {/* Desktop Header (+ menú deslizable host rifa: Rifa / Acceso / Lotería / Bingo / Estudio) */}
                        {!isEmbedded && (
                            <div className="flex-shrink-0 border-b border-white/10 bg-black">
                            <div className="flex items-center justify-between px-4 py-2.5">
                                <div className="flex items-center gap-3">
                                    <Link href="/live" className="text-white/70 transition-colors hover:text-white"><ArrowLeft className="w-4 h-4" /></Link>
                                    <div className="flex items-center gap-2">
                                        <Radio className="w-5 h-5 text-red-500 animate-pulse" />
                                        <GoPocketLiveBrand />
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
                                    <PocketCashBadge />
                                    {session?.status === 'live' ? (
                                        <div className="bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-lg animate-pulse">EN VIVO</div>
                                    ) : session?.status === 'ended' ? (
                                        <div className="bg-gray-700 text-gray-300 text-xs font-bold px-3 py-1.5 rounded-lg">FINALIZADA</div>
                                    ) : (
                                        <div className="bg-blue-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg animate-pulse">PROGRAMADA</div>
                                    )}
                                    <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white"><Users className="w-3.5 h-3.5" /> {session?.viewer_count || 0}</div>
                                    <ShareLiveButton sessionId={sessionId} title={session?.title || ''} hostName={hostName} />
                                    {!isOwnStream && !isEmbedded && <ViewerLeaveLiveButton tone="dark" profileUserId={currentUserId} />}
                                    {/* Logged-in user indicator */}
                                    {currentUserName && (
                                        <div className="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/10 px-2.5 py-1.5 text-xs text-white">
                                            <span className="w-2 h-2 bg-green-500 rounded-full" />
                                            <span className="font-medium truncate max-w-[120px]">{currentUserName}</span>
                                        </div>
                                    )}
                                    {isLive && (
                                        <span className="font-mono text-xs font-bold tabular-nums text-white/90">{formatElapsed(elapsedSecs)}</span>
                                    )}
                                    {isOwnStream && (
                                        <div className="flex items-center gap-2">
                                            <button onClick={() => setIsMicOn(!isMicOn)} className={`p-2.5 rounded-xl border transition-all ${isMicOn ? 'border-white/10 bg-white/10 text-white hover:bg-white/20' : 'animate-pulse border-transparent bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)]'}`} title={isMicOn ? "Silenciar Mic" : "Activar Mic"}>
                                                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                            </button>
                                            <button onClick={() => setIsCamOn(!isCamOn)} className={`p-2.5 rounded-xl border transition-all ${isCamOn ? 'border-white/10 bg-white/10 text-white hover:bg-white/20' : 'animate-pulse border-transparent bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)]'}`} title={isCamOn ? "Apagar Cámara" : "Encender Cámara"}>
                                                {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                                            </button>
                                            <div className="mx-2 h-6 w-px bg-white/10" />
                                            <button onClick={endLive} className={`text-xs font-bold px-4 py-2 rounded-xl transition-all active:scale-95 shadow-lg flex items-center gap-2 ${pendingEndConfirm ? 'bg-amber-600 shadow-amber-600/20 animate-pulse text-white' : 'bg-red-600 hover:bg-red-700 shadow-red-600/20 text-white'}`} title={pendingEndConfirm ? 'Toca de nuevo para terminar' : 'Terminar transmisión'}>
                                                {pendingEndConfirm ? <><PhoneOff className="w-3.5 h-3.5" /> ¿Confirmar?</> : <><PhoneOff className="w-3.5 h-3.5" /> Terminar Live</>}
                                            </button>
                                            <div className="mx-1 h-6 w-px bg-white/10" />
                                            <LocalRecorder
                                                sessionTitle={session?.title || 'Live'}
                                                hostName={hostName}
                                                panelRef={videoPanelRef}
                                                headerTone="dark"
                                                localRecordingAudioStream={processedAudioStream ?? localAudioStream}
                                                localRecordingAudioStreamRef={localRecordingProgramAudioRef}
                                            />
                                        </div>
                                    )}
                                    {showViewerMicInTopBar && (
                                        <button
                                            type="button"
                                            onClick={() => setIsMicOn((m) => !m)}
                                            className={`p-2.5 rounded-xl border transition-all ${isMicOn ? 'border-white/10 bg-white/10 text-white hover:bg-white/20' : 'border-transparent bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)]'}`}
                                            title={
                                                isMicOn
                                                    ? 'Silenciar tu micrófono (solo tú decides)'
                                                    : 'Activar tu micrófono al aire'
                                            }
                                        >
                                            {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                        )}

                        {/* Video Content — min-h-0 para redimensionado correcto en todos los dispositivos */}
                        <div
                            ref={videoPanelRef}
                            className={`live-video-panel relative min-h-0 min-w-0 flex-1 overflow-hidden ${isMeetingType ? (isRadioStudioType ? (isEmbedded ? 'bg-[#1a1b1e]' : 'm-4 rounded-3xl bg-[#1a1b1e] shadow-2xl transition-all') : (isEmbedded ? 'bg-[#1a1b1e]' : 'mx-4 mb-2 mt-4 rounded-3xl bg-[#1a1b1e] shadow-2xl transition-all pb-[calc(env(safe-area-inset-bottom,0px)+3.5rem)]')) : 'bg-black'}`}
                        >
                            <ViewerMissionVideoOverlay enabled={viewerGlobalMissionEnabled} mission={viewerGlobalMission} />
                            {isMeetingType && livekitToken ? (
                                <MeetingVideoLayout
                                    isHLSActive={useCDN || useDirectHLS}
                                    isScreenSharing={!!screenShareMode}
                                    isWhiteboardOn={effectiveWhiteboard}
                                    isSlideModeOn={effectiveSlideMode}
                                    isYouTubeOn={!!youtubeVideoId}
                                    isPDFReaderOn={effectivePDFReader}
                                    slideImageUrl={currentSlideImageUrl || undefined}
                                    cameraContent={finalLiveVideo}
                                    whiteboardContent={<div className="flex h-full min-h-0 w-full min-w-0 flex-col"><WhiteboardPanel sessionId={sessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} /></div>}
                                    youtubeContent={meetingSyncedYoutube}
                                    pdfReaderContent={
                                        <PDFReaderPanel 
                                            sessionId={sessionId} 
                                            isHost={isOwnStream} 
                                            onClose={() => setShowPDFReader(false)} 
                                            externalPdfUrl={isOwnStream ? pdfUrl : remoteHostState.pdfUrl}
                                            externalPdfName={isOwnStream ? pdfName : remoteHostState.pdfName}
                                            externalPdfPage={isOwnStream ? pdfPage : (remoteHostState.pdfPage || 1)}
                                            onPdfLoad={(url, name) => {
                                                setPdfUrl(url);
                                                setPdfName(name);
                                                setPdfPage(1);
                                            }}
                                            onPageChange={(page) => setPdfPage(page)}
                                        />
                                    }
                                    isOwnStream={isOwnStream}
                                    videoFilter={videoFilter}
                                    isAnnotationsActive={annotationsActive}
                                    onToggleAnnotations={(v) => setAnnotationsActive(v)}
                                >
                                    <LiveSubtitles sessionId={sessionId} isHost={isOwnStream} isActive={subtitlesActive} />
                                    <LiveAdManager sessionId={sessionId} />
                                    {floatEmojisEl}
                                    {/* Voice Participants Grid Over Top Video or Below */}
                                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-full">
                                        <VoiceParticipantsGrid hostId={session?.host_id} sessionId={sessionId} />
                                    </div>
                                </MeetingVideoLayout>
                            ) : (
                                <>
                                    {finalLiveVideo}
                                    {isMeetingType && (
                                        <>
                                            <LiveSubtitles sessionId={sessionId} isHost={isOwnStream} isActive={subtitlesActive} />
                                            {showWhiteboard && (
                                                <div className="absolute inset-x-0 bottom-14 top-4 z-[200] flex flex-col min-h-[500px]">
                                                    <WhiteboardPanel sessionId={sessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} />
                                                </div>
                                            )}
                                            {effectivePDFReader && (
                                                <PDFReaderPanel 
                                                    sessionId={sessionId} 
                                                    isHost={false} 
                                                    onClose={() => {}} 
                                                    externalPdfUrl={remoteHostState.pdfUrl}
                                                    externalPdfName={remoteHostState.pdfName}
                                                    externalPdfPage={remoteHostState.pdfPage || 1}
                                                    onPdfLoad={() => {}}
                                                    onPageChange={() => {}}
                                                />
                                            )}
                                        </>
                                    )}
                                    <LiveAdManager sessionId={sessionId} />
                                    {floatEmojisEl}
                                </>
                            )}

                            {/* Floating Conversion Widget (Desktop) */}
                            {syncedCourseWidget.visible && !isBannerDismissed && (
                                <div className={`absolute top-4 right-4 z-[100] w-80 animate-in slide-in-from-top-4 duration-500 ${isOwnStream ? 'opacity-40 pointer-events-none' : ''}`}>
                                    {isOwnStream && <div className="absolute -top-6 right-0 text-[8px] font-black text-yellow-500 uppercase tracking-widest bg-black/80 px-2 py-0.5 rounded-full border border-yellow-500/20 shadow-lg">Vista Host - Activo</div>}
                                    <ConversionBannerOverlay
                                        data={syncedCourseWidget}
                                        onClose={() => setIsBannerDismissed(true)}
                                        onPurchase={() => handleViewerCheckout({
                                            name: syncedCourseWidget.name,
                                            price: syncedCourseWidget.price,
                                            description: syncedCourseWidget.description,
                                            link: syncedCourseWidget.link
                                        })}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Store (TV only) */}
                        {!isMeetingType && products.length > 0 && (
                            <div className="flex-shrink-0 bg-gray-950 border-t border-white/10 px-4 py-3 overflow-x-auto flex gap-3">
                                {products.map(p => (
                                    <Link key={p.id} href={`/listings/${p.id}`} target="_blank" className="flex-shrink-0 w-[100px] rounded-xl overflow-hidden bg-gray-800 hover:ring-2 hover:ring-red-500">
                                        <img src={p.images?.[0]} alt="" className="w-full h-[100px] object-cover" />
                                        <div className="p-2"><p className="text-red-400 text-xs font-bold">${p.price}</p><p className="text-white text-[10px] truncate">{p.title}</p></div>
                                    </Link>
                                ))}
                            </div>
                        )}

                        {/* 💬 Desktop Chat — Visible debajo del video para espectadores y Subastas Live */}
                        {(!isMeetingType || session?.event_type === 'curso') && (
                            <div className="flex-shrink-0 border-t border-white/10 bg-[#0d0e11]" style={{ height: '220px' }}>
                                <div className="flex flex-col h-full">
                                    {/* Chat Header */}
                                    <div className="flex-shrink-0 flex items-center justify-between border-b border-white/5 px-4 py-2.5">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-white/80">{session?.event_type === 'curso' ? 'Subastas Live Chat' : '💬 Chat en Vivo'}</span>
                                            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] text-white/50">{messages.length}</span>
                                        </div>
                                    </div>

                                    {/* Chat Messages */}
                                    <div
                                        ref={session?.event_type === 'curso' ? subastasChatScrollRef : undefined}
                                        onScroll={session?.event_type === 'curso' ? handleSubastasChatScroll : undefined}
                                        className="scrollbar-subtle flex-1 space-y-1 overflow-y-auto px-3 py-2"
                                    >
                                        {messages.length === 0 && (
                                            <div className="flex items-center justify-center h-full">
                                                <p className="text-xs text-white/45">💬 Sé el primero en enviar un mensaje</p>
                                            </div>
                                        )}
                                        {renderMessages()}
                                        <div ref={chatEndRef} />
                                    </div>
                                    {session?.event_type === 'curso' && !subastasAutoScroll && (
                                        <div className="px-3 pb-1">
                                            <button
                                                onClick={() => {
                                                    setSubastasAutoScroll(true);
                                                    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                                                }}
                                                className="w-full rounded-lg border border-orange-400/30 bg-orange-500/10 py-1.5 text-[10px] font-bold text-orange-200"
                                            >
                                                Ver mensajes nuevos
                                            </button>
                                        </div>
                                    )}
                                    
                                    {/* Chat Input */}
                                    <div className="flex-shrink-0 border-t border-white/5 px-3 py-2">
                                        {chatInput}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {isMeetingNarrowViewport && hasSpecializedRightToolbar && meetingNarrowSidebarOpen && (
                        <button
                            type="button"
                            className="fixed inset-0 z-[10000] bg-black/45"
                            aria-label="Cerrar panel lateral"
                            onClick={() => setMeetingNarrowSidebarOpen(false)}
                        />
                    )}
                    {isMeetingNarrowViewport && hasSpecializedRightToolbar && !meetingNarrowSidebarOpen && (
                        <button
                            type="button"
                            id="meeting-right-rail-open"
                            className="fixed right-0 top-[max(6rem,26svh)] z-[10001] flex max-w-[3.35rem] flex-col items-center gap-1 rounded-l-xl border border-white/20 border-r-0 bg-[#25262b] py-2.5 pl-2.5 pr-1.5 text-white shadow-[0_4px_24px_rgba(0,0,0,0.45)] touch-manipulation active:scale-[0.98]"
                            onClick={() => setMeetingNarrowSidebarOpen(true)}
                            aria-expanded={false}
                            aria-controls="meeting-right-toolbar"
                        >
                            <PanelRightOpen className="h-4 w-4 shrink-0 text-violet-300" aria-hidden />
                            <span className="max-w-[2.4rem] text-center text-[8px] font-bold leading-tight text-white/90">
                                Chat y paneles
                            </span>
                            <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden />
                        </button>
                    )}

                    {/* Desktop Sidebar — en pantallas estrechas el panel especializado es plegable (vídeo a ancho completo). */}
                    <div
                        id="meeting-right-toolbar"
                        className={
                            isMeetingNarrowViewport && hasSpecializedRightToolbar
                                ? meetingNarrowSidebarOpen
                                    ? 'fixed right-0 top-0 z-[10001] flex h-[100dvh] max-h-[100dvh] w-[min(320px,88vw)] max-w-[320px] flex-col border-l border-white/5 bg-[#1a1b1e] shadow-2xl transition-all duration-300'
                                    : 'hidden'
                                : `relative z-[90] flex h-full min-h-0 flex-col border-l border-white/5 bg-[#1a1b1e] transition-all duration-300 ${
                                      hasSpecializedRightToolbar
                                          ? 'w-[320px]'
                                          : isMeetingType
                                              ? showMeetingTools
                                                  ? 'w-[320px]'
                                                  : 'w-0 min-w-0 overflow-hidden'
                                              : 'w-[400px]'
                                  }`
                        }
                    >
                        {isMeetingNarrowViewport && hasSpecializedRightToolbar && meetingNarrowSidebarOpen && (
                            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#25262b] px-2 py-2">
                                <span className="truncate pl-1 text-xs font-bold text-white">Chat, slides y herramientas</span>
                                <button
                                    type="button"
                                    onClick={() => setMeetingNarrowSidebarOpen(false)}
                                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white/85 hover:bg-white/10"
                                    aria-label="Ocultar panel lateral"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                        )}
                        {/* ── Sidebar especializada por tipo de evento ─── */}
                        {session?.event_type === 'masterclass' ? (
                            <div className="flex flex-col h-full min-h-0">
                                <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                            <MasterclassToolbar
                                sessionId={sessionId}
                                isHost={isOwnStream}
                                hostUserId={session?.host_id ?? null}
                                onSlideChange={(_slideIndex, showSlides) => setSlideModeOn(showSlides)}
                                onSlideImageChange={setCurrentSlideImageUrl}
                                onYouTubeVideoChange={setYoutubeVideoId}
                                onVideoFilterChange={setVideoFilter}
                                onProcessedAudioStream={setProcessedAudioStream}
                                localAudioStream={localAudioStream}
                                activeCameraId={activeCameraId}
                                onActiveCameraChange={setActiveCameraId}
                                onTogglePDFReader={handleTogglePDFReader}
                                isPDFReaderOn={showPDFReader}
                                onWidgetSync={(data) => {
                                    setSyncedCourseWidget(data);
                                    if (data.visible) setIsBannerDismissed(false);
                                }}
                                voiceRequests={voiceRequests}
                                onApproveVoice={handleApproveVoice}
                                onPromote={handlePromoteParticipant}
                                activeTab={activeToolTab}
                                onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                onWallpaperChange={setWallpaperUrl}
                                youtubeVideoId={youtubeVideoId}
                                mixerVoiceVolume={isOwnStream ? mixerVoiceVolume : undefined}
                                mixerVoiceMuted={isOwnStream ? mixerVoiceMuted : undefined}
                                onMixerVoiceVolume={isOwnStream ? setMixerVoiceVolume : undefined}
                                onMixerVoiceMuteToggle={isOwnStream ? () => setMixerVoiceMuted((m) => !m) : undefined}
                                mixerYoutubeVolume={isOwnStream ? mixerYoutubeVolume : undefined}
                                mixerYoutubeMuted={isOwnStream ? mixerYoutubeMuted : undefined}
                                onMixerYoutubeVolume={isOwnStream ? setMixerYoutubeVolume : undefined}
                                onMixerYoutubeMuteToggle={isOwnStream ? () => setMixerYoutubeMuted((m) => !m) : undefined}
                            />
                                </div>
                            </div>
                        ) : session?.event_type === 'concierto' ? (
                            <div className="flex flex-col h-full min-h-0">
                                <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                            <ConcertToolbar 
                                sessionId={sessionId} 
                                isHost={isOwnStream} 
                                voiceRequests={voiceRequests}
                                onApproveVoice={handleApproveVoice}
                                onPromote={handlePromoteParticipant}
                                activeTab={activeToolTab}
                                onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                localAudioStream={localAudioStream}
                                onProcessedAudioStream={setProcessedAudioStream}
                                onVideoFilterChange={setVideoFilter}
                            />
                                </div>
                            </div>
                        ) : isRadioStudioType ? (
                            <div className="flex flex-col h-full min-h-0">
                                <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                            <PodcastToolbar 
                                sessionId={sessionId} 
                                isHost={isOwnStream} 
                                voiceRequests={voiceRequests}
                                onApproveVoice={handleApproveVoice}
                                onPromote={handlePromoteParticipant}
                                activeTab={activeToolTab}
                                onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                hostUserId={session?.host_id ?? null}
                                activeCameraId={activeCameraId}
                                onActiveCameraChange={setActiveCameraId}
                                onProcessedAudioStream={setProcessedAudioStream}
                                localAudioStream={localAudioStream}
                                onVideoFilterChange={setVideoFilter}
                                videoOverlays={podcastOverlaysSynced}
                                onVideoOverlaysChange={isOwnStream ? setPodcastVideoOverlays : undefined}
                                studioLogoUrl={isOwnStream ? studioLogoUrl : effectiveViewerStudioLogo}
                                onStudioLogoChange={setStudioLogoUrl}
                                soundboardAudios={isOwnStream ? soundboardAudios : (remoteHostState.soundboardAudios ?? [])}
                                onSoundboardAudiosChange={setSoundboardAudios}
                                youtubeVideoId={youtubeVideoId}
                                onYouTubeVideoIdChange={setYoutubeVideoId}
                                isYouTubeOnlyAudio={isYouTubeOnlyAudio}
                                onToggleYouTubeOnlyAudio={() => setIsYouTubeOnlyAudio(!isYouTubeOnlyAudio)}
                                isMonitoring={isMonitoring}
                                onToggleMonitoring={() => setIsMonitoring(!isMonitoring)}
                                onPlaySound={handlePlaySound}
                                onBroadcastAV={({ mic, cam }) => {
                                    setIsMicOn(mic);
                                    setIsCamOn(cam);
                                }}
                                mixerVoiceVolume={isOwnStream ? mixerVoiceVolume : undefined}
                                mixerVoiceMuted={isOwnStream ? mixerVoiceMuted : undefined}
                                onMixerVoiceVolume={isOwnStream ? setMixerVoiceVolume : undefined}
                                onMixerVoiceMuteToggle={isOwnStream ? () => setMixerVoiceMuted((m) => !m) : undefined}
                                mixerYoutubeVolume={isOwnStream ? mixerYoutubeVolume : undefined}
                                mixerYoutubeMuted={isOwnStream ? mixerYoutubeMuted : undefined}
                                onMixerYoutubeVolume={isOwnStream ? setMixerYoutubeVolume : undefined}
                                onMixerYoutubeMuteToggle={isOwnStream ? () => setMixerYoutubeMuted((m) => !m) : undefined}
                                viewerGiftsSlot={
                                    !isOwnStream ? (
                                        <div className="space-y-3">
                                            <ViewerVentaStreamerTools products={products} sessionId={sessionId} eventType={session?.event_type ?? 'podcast'} onCheckout={handleViewerCheckout} globalMission={viewerGlobalMission} />
                                            <GiftHistoryPanel sessionId={sessionId} hideAmounts={!isOwnStream} />
                                        </div>
                                    ) : undefined
                                }
                                screenShareMode={isOwnStream ? screenShareMode : null}
                                onShareBrowserTab={
                                    isOwnStream && !isBeneficenciaSession
                                        ? () => { void screenShareFns.current?.shareBrowserTab?.(); }
                                        : undefined
                                }
                                onShareBrowserTabAudioOnly={
                                    isOwnStream && isRadioStudioType
                                        ? () => { void screenShareFns.current?.shareBrowserTabAudioOnly?.(); }
                                        : undefined
                                }
                                onShareDesktop={
                                    isOwnStream && !isBeneficenciaSession
                                        ? () => { void screenShareFns.current?.shareDesktop?.(); }
                                        : undefined
                                }
                                onStopScreenShare={isOwnStream ? () => { void screenShareFns.current?.stopSharing?.(); } : undefined}
                                onCheckout={!isOwnStream ? handleViewerCheckout : undefined}
                                isSpeaker={isSpeaker}
                                speakerStatus={speakerStatus}
                                requestingVoice={requestingVoice}
                                onRequestVoice={handleVoiceRequest}
                                onCancelVoice={handleCancelVoice}
                                onRevokeVoice={handleRevokeVoice}
                                viewerMicLiveOn={isMicOn}
                                onToggleViewerMicLive={() => setIsMicOn((m) => !m)}
                                toolbarVariant={radioToolbarVariant}
                                beneficenciaCauseText={session?.beneficencia_cause_text ?? null}
                                beneficenciaGoalMxn={beneficenciaGoalMxnNum}
                                beneficenciaShowGoalBar={session?.beneficencia_show_goal_bar !== false}
                                onBeneficenciaShowGoalBarChange={(visible) =>
                                  setSession((prev) => (prev ? { ...prev, beneficencia_show_goal_bar: visible } : prev))
                                }
                                onBeneficenciaCausaMetaSaved={(payload) =>
                                  setSession((prev) => (prev ? { ...prev, ...payload } : prev))
                                }
                            />
                                </div>
                            </div>
                        ) : session?.event_type === 'streamer' ? (
                            <div className="flex h-full min-h-0 flex-col bg-[#0f1012]">
                                {isOwnStream ? (
                                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                                        <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-4 live-scroll">
                                            <StreamerToolbar
                                                sessionId={sessionId}
                                                isHost
                                                voiceRequests={voiceRequests}
                                                onApproveVoice={handleApproveVoice}
                                                onPromote={handlePromoteParticipant}
                                                activeTab={activeToolTab}
                                                onTabChange={(t) => setActiveToolTab((t === 'camaras' ? 'cameras' : t) as any)}
                                                onCheckout={handleViewerCheckout}
                                                onVideoFilterChange={setVideoFilter}
                                                onProcessedAudioStream={setProcessedAudioStream}
                                                localAudioStream={localAudioStream}
                                                onWallpaperChange={setWallpaperUrl}
                                                youtubeVideoId={youtubeVideoId}
                                                onYouTubeVideoIdChange={setYoutubeVideoId}
                                                isYouTubeOnlyAudio={isYouTubeOnlyAudio}
                                                onToggleYouTubeOnlyAudio={() => setIsYouTubeOnlyAudio(!isYouTubeOnlyAudio)}
                                                isMonitoring={isMonitoring}
                                                onToggleMonitoring={() => setIsMonitoring(!isMonitoring)}
                                                onPlaySound={handlePlaySound}
                                                mixerVoiceVolume={mixerVoiceVolume}
                                                mixerVoiceMuted={mixerVoiceMuted}
                                                onMixerVoiceVolume={setMixerVoiceVolume}
                                                onMixerVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                                mixerYoutubeVolume={mixerYoutubeVolume}
                                                mixerYoutubeMuted={mixerYoutubeMuted}
                                                onMixerYoutubeVolume={setMixerYoutubeVolume}
                                                onMixerYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                                activeCameraId={activeCameraId}
                                                onActiveCameraChange={setActiveCameraId}
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        {/* Espectador streamer: solo regalos en lateral; el chat vive debajo del vídeo */}
                                        <div className="flex-shrink-0 border-b border-white/10 px-3 py-2.5">
                                            <p className="text-[11px] font-black uppercase tracking-wider text-white/90">🎁 Regalos</p>
                                        </div>
                                        <div className="min-h-0 flex-1 overflow-y-auto p-3 live-scroll">
                                            <div className="space-y-3">
                                                <ViewerVentaStreamerTools
                                                    products={products}
                                                    sessionId={sessionId}
                                                    eventType={session?.event_type ?? 'streamer'}
                                                    onCheckout={handleViewerCheckout}
                                                    globalMission={viewerGlobalMission}
                                                />
                                                <GiftHistoryPanel sessionId={sessionId} hideAmounts={!isOwnStream} />
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                         ) : (isMeetingType || isOwnStream) ? (
                            <div className={rifaEmbeddedChrome ? 'flex min-h-0 flex-1 flex-col' : 'contents'}>
                                {rifaEmbeddedChrome && !showMeetingTools && (
                                    <div className="flex min-h-0 flex-shrink-0 flex-col border-b border-white/10 bg-[#141516] px-2 py-2">
                                        <button
                                            type="button"
                                            onClick={() => setRifaHostToolMenuOpen((o) => !o)}
                                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                                        >
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Panel de rifa</p>
                                                <p className="truncate text-sm font-bold text-white">
                                                    {activeRifaHostToolTab
                                                        ? rifaHostModeLabel[activeRifaHostToolTab]
                                                        : 'Elegir herramienta'}
                                                </p>
                                            </div>
                                            <ChevronDown
                                                className={`h-5 w-5 shrink-0 text-white/60 transition-transform ${rifaHostToolMenuOpen ? 'rotate-180' : ''}`}
                                                aria-hidden
                                            />
                                        </button>
                                        {rifaHostToolMenuOpen && (
                                            <ul
                                                className="mt-2 max-h-[min(52vh,380px)] space-y-0.5 overflow-y-auto live-scroll rounded-xl border border-white/10 bg-black/50 p-1 shadow-lg"
                                                role="listbox"
                                                aria-label="Herramientas de rifa"
                                            >
                                                {rifaHostModeTabIds.map((tabId) => {
                                                    const active = activeToolTab === tabId;
                                                    const rowIcon =
                                                        tabId === 'rifa' ? (
                                                            <Ticket className="h-4 w-4 shrink-0 text-indigo-300" />
                                                        ) : tabId === 'acceso' ? (
                                                            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                                                        ) : tabId === 'loteria' ? (
                                                            <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
                                                        ) : tabId === 'bingo' ? (
                                                            <Sparkles className="h-4 w-4 shrink-0 text-sky-300" />
                                                        ) : tabId === 'sorteo' ? (
                                                            <CircleDot className="h-4 w-4 shrink-0 text-cyan-300" />
                                                        ) : tabId === 'estudio' ? (
                                                            <AppWindow className="h-4 w-4 shrink-0 text-fuchsia-300" />
                                                        ) : tabId === 'tienda' ? (
                                                            <Briefcase className="h-4 w-4 shrink-0 text-red-300" />
                                                        ) : (
                                                            <Megaphone className="h-4 w-4 shrink-0 text-orange-300" />
                                                        );
                                                    return (
                                                        <li key={tabId}>
                                                            <button
                                                                type="button"
                                                                role="option"
                                                                aria-selected={active}
                                                                onClick={() => {
                                                                    setActiveToolTab(tabId as any);
                                                                    setShowMeetingTools(true);
                                                                    setRifaHostToolMenuOpen(false);
                                                                }}
                                                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                                                    active
                                                                        ? 'bg-white/15 text-white ring-1 ring-white/20'
                                                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                                                }`}
                                                            >
                                                                {rowIcon}
                                                                <span className="min-w-0 flex-1 truncate">{rifaHostModeLabel[tabId]}</span>
                                                                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" /> : null}
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )}
                                        {!rifaHostToolMenuOpen && (
                                            <p className="mt-2 px-1 text-[10px] leading-relaxed text-white/35">
                                                Toca el menú para ver Rifa, Acceso, Lotería, Bingo, Sorteo y Estudio en lista.
                                            </p>
                                        )}
                                    </div>
                                )}
                                <MeetingToolsPanel
                                    isOpen={showMeetingTools}
                                    onClose={() => setShowMeetingTools(false)}
                                    title={rifaHostMenuButtonLabel}
                                    tone={rifaEmbeddedChrome ? 'dark' : 'light'}
                                    layout="embedded"
                                >
                                    <div
                                        className={`flex h-full min-h-0 flex-1 flex-col overflow-hidden ${
                                            rifaEmbeddedChrome ? '' : 'lg:flex-row'
                                        }`}
                                    >
                                        {!rifaEmbeddedChrome && (
                                            <>
                                                <div className="hidden lg:flex w-16 flex-shrink-0 flex-col border-r border-gray-200 bg-gray-50/50 py-4 gap-4 items-center">
                                                    <button
                                                        onClick={() => setActiveToolTab('rifa')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'rifa' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Rifa"
                                                    >
                                                        <Ticket className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('acceso')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'acceso' ? 'bg-amber-600 text-white shadow-lg shadow-amber-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Acceso"
                                                    >
                                                        <Lock className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('loteria')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'loteria' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Lotería"
                                                    >
                                                        <Sparkles className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('bingo')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'bingo' ? 'bg-sky-600 text-white shadow-lg shadow-sky-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Bingo"
                                                    >
                                                        <Sparkles className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('sorteo')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'sorteo' ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Sorteo"
                                                    >
                                                        <CircleDot className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('estudio')}
                                                        className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'estudio' ? 'bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                        title="Estudio"
                                                    >
                                                        <AppWindow className="w-5 h-5" />
                                                    </button>
                                                    {isBusinessSession && (
                                                        <>
                                                            <div className="w-8 h-px bg-gray-200 my-1" />
                                                            <button
                                                                onClick={() => setActiveToolTab('tienda')}
                                                                className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'tienda' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                                title="Tienda"
                                                            >
                                                                <Briefcase className="w-5 h-5" />
                                                            </button>
                                                            <button
                                                                onClick={() => setActiveToolTab('marketing')}
                                                                className={`p-2.5 rounded-xl transition-all ${activeToolTab === 'marketing' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                                                                title="Mkt"
                                                            >
                                                                <Megaphone className="w-5 h-5" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                                <div className="flex lg:hidden flex-shrink-0 flex-row overflow-x-auto scrollbar-none border-b border-gray-100 bg-white px-2 py-2.5 gap-2 items-center">
                                                    <button
                                                        onClick={() => setActiveToolTab('rifa')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'rifa' ? 'bg-indigo-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <Ticket className="w-3.5 h-3.5" /> Rifa
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('acceso')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'acceso' ? 'bg-amber-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <Lock className="w-3.5 h-3.5" /> Acceso
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('loteria')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'loteria' ? 'bg-emerald-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <Sparkles className="w-3.5 h-3.5" /> Lotería
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('bingo')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'bingo' ? 'bg-sky-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <Sparkles className="w-3.5 h-3.5" /> Bingo
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('sorteo')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'sorteo' ? 'bg-cyan-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <CircleDot className="w-3.5 h-3.5" /> Sorteo
                                                    </button>
                                                    <button
                                                        onClick={() => setActiveToolTab('estudio')}
                                                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'estudio' ? 'bg-fuchsia-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                    >
                                                        <AppWindow className="w-3.5 h-3.5" /> Estudio
                                                    </button>
                                                    {isBusinessSession && (
                                                        <>
                                                            <button
                                                                onClick={() => setActiveToolTab('tienda')}
                                                                className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'tienda' ? 'bg-red-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                            >
                                                                <Briefcase className="w-3.5 h-3.5" /> Tienda
                                                            </button>
                                                            <button
                                                                onClick={() => setActiveToolTab('marketing')}
                                                                className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${activeToolTab === 'marketing' ? 'bg-orange-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}`}
                                                            >
                                                                <Megaphone className="w-3.5 h-3.5" /> Mkt
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </>
                                        )}
                                        {rifaEmbeddedChrome && (
                                            <div className="flex-shrink-0 border-b border-white/10 bg-black px-2 py-2">
                                                <label htmlFor="rifa-host-tool-select" className="sr-only">
                                                    Herramienta
                                                </label>
                                                <select
                                                    id="rifa-host-tool-select"
                                                    value={
                                                        activeToolTab &&
                                                        rifaHostModeTabIds.includes(activeToolTab as RifaHostModeTabId)
                                                            ? activeToolTab
                                                            : 'rifa'
                                                    }
                                                    onChange={(e) => setActiveToolTab(e.target.value as any)}
                                                    className="w-full rounded-lg border border-white/15 bg-[#1a1b1e] px-3 py-2.5 text-sm font-bold text-white focus:border-white/30 focus:outline-none focus:ring-1 focus:ring-white/20"
                                                >
                                                    {rifaHostModeTabIds.map((tabId) => (
                                                        <option key={tabId} value={tabId}>
                                                            {rifaHostModeLabel[tabId]}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}

                                        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto live-scroll">
                                {activeToolTab === 'chat' && (
                                    <div className="flex h-full flex-col bg-[#1a1b1e]">
                                        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 live-scroll">
                                            {renderMessages()}
                                            <div ref={chatEndRef} />
                                        </div>
                                        <div className="flex gap-2 border-t border-white/5 p-4">
                                            <input value={newMessage} onChange={e => setNewMessage(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder="Enviar mensaje..." className="flex-1 rounded-full bg-[#3c4043] px-4 py-2 text-sm text-white" />
                                            <button type="button" onClick={sendMessage} className="rounded-full p-2 text-blue-400 hover:bg-white/5"><Send className="w-5 h-5" /></button>
                                        </div>
                                    </div>
                                )}
                                {activeToolTab === 'participants' && (
                                    <div className="h-full">
                                        {livekitToken ? (
                                            <ParticipantsPanelWithData 
                                                isHost={isOwnStream} 
                                                sessionId={sessionId} 
                                                onClose={() => setShowMeetingTools(false)} 
                                                onPromote={handlePromoteParticipant}
                                                voiceRequests={voiceRequests}
                                                onApproveVoice={handleApproveVoice}
                                            />
                                        ) : (
                                            <div className="h-full flex items-center justify-center text-white/40 text-sm">Conectando con LiveKit...</div>
                                        )}
                                    </div>
                                )}
                                {(activeToolTab === 'qa' || activeToolTab === 'polls') && livekitToken && <QAPollPanel questions={qaItems} polls={polls} isHost={isOwnStream} onClose={() => setShowMeetingTools(false)} onAskQuestion={handleAskQuestion} onUpvoteQuestion={handleUpvoteQuestion} onCreatePoll={handleCreatePoll} onVotePoll={handleVotePoll} />}
                                {activeToolTab === 'cameras' && (
                                    <div className="p-4 space-y-4 overflow-y-auto">
                                        <div className="flex flex-col gap-2">
                                            <span className="text-white/70 text-sm font-medium">Ver cámara en vivo:</span>
                                            <div className="flex flex-wrap gap-2">
                                                <button onClick={() => setCameraDisplayModeOverride('phone')} className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold transition-all ${cameraDisplayModeOverride === 'phone' ? 'bg-pink-500/20 border-pink-500/50 text-white' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}><Smartphone className="w-4 h-4" /> Celular</button>
                                                <button onClick={() => setCameraDisplayModeOverride('screen')} className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold transition-all ${cameraDisplayModeOverride === 'screen' ? 'bg-pink-500/20 border-pink-500/50 text-white' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}><Monitor className="w-4 h-4" /> Pantalla</button>
                                                <button onClick={() => setCameraDisplayModeOverride(null)} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 bg-white/5 text-white/70 text-sm font-bold hover:bg-white/10">Automático</button>
                                            </div>
                                            <p className="text-white/40 text-xs">Celular: frame completo. Pantalla: llenar. Automático: usa el modo del celular.</p>
                                        </div>
                                        <QRCameraManager sessionId={sessionId} compact />
                                    </div>
                                )}
                                {activeToolTab === 'acceso' && isOwnStream && (
                                    <div className="p-4 overflow-y-auto max-h-[72vh] live-scroll">
                                        <HostAccessPanel sessionId={sessionId} isHost />
                                    </div>
                                )}
                                {activeToolTab === 'estudio' && isOwnStream && session?.event_type === 'rifa' && (
                                    <div className="h-full min-h-0 overflow-y-auto live-scroll p-4 pb-24 space-y-4">
                                        <div className="rounded-2xl border border-amber-500/25 bg-white/5 p-4 space-y-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-amber-200/90">
                                                Cámara activa al aire
                                            </p>
                                            <p className="text-[10px] text-slate-400">
                                                Elige qué cámara se transmite (host o cámara QR conectada).
                                            </p>
                                            <DeviceSelector
                                                compact
                                                sessionId={sessionId}
                                                activeCameraId={activeCameraId}
                                                onActiveCameraChange={setActiveCameraId}
                                            />
                                        </div>

                                        {/* Filtros de estudio: solo rifa — este panel ya va con event_type === 'rifa' */}
                                        <div className="rounded-2xl border border-purple-500/30 bg-white/5 p-4 space-y-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-purple-200/90">
                                                Filtros de video (en vivo)
                                            </p>
                                            <p className="text-[9px] text-slate-400 leading-relaxed">
                                                Brillo, contraste y estilos; se aplican a la cámara que ves en el live.
                                            </p>
                                            <VideoFilters
                                                compact
                                                onFilterChange={(f) => setVideoFilter(f)}
                                            />
                                        </div>

                                        <div className="rounded-2xl border border-pink-500/30 bg-white/5 p-4 space-y-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-pink-200/90">
                                                Filtros de audio (mezcla + EQ)
                                            </p>
                                            <p className="text-[9px] text-slate-400 leading-relaxed">
                                                Ecualización Web Audio y nivel hacia la transmisión.
                                            </p>
                                            <VoiceYoutubeMixer
                                                voiceVolume={mixerVoiceVolume}
                                                voiceMuted={mixerVoiceMuted}
                                                onVoiceVolume={setMixerVoiceVolume}
                                                onVoiceMuteToggle={() => setMixerVoiceMuted((m) => !m)}
                                                onVoiceSolo={() => {
                                                    if (mixerVoiceMuted) setMixerVoiceMuted(false);
                                                    if (!mixerYoutubeMuted) setMixerYoutubeMuted(true);
                                                }}
                                                youtubeActive={!!youtubeVideoId}
                                                youtubeVolume={mixerYoutubeVolume}
                                                youtubeMuted={mixerYoutubeMuted}
                                                onYoutubeVolume={setMixerYoutubeVolume}
                                                onYoutubeMuteToggle={() => setMixerYoutubeMuted((m) => !m)}
                                                onYoutubeSolo={() => {
                                                    if (mixerYoutubeMuted) setMixerYoutubeMuted(false);
                                                    if (!mixerVoiceMuted) setMixerVoiceMuted(true);
                                                }}
                                                compact
                                            />
                                            {/* AudioEqualizer: instancia única vía createPortal junto a LiveKit (no se desmonta al cambiar de pestaña). */}
                                            <div ref={(el) => setRifaEstudioEqSlotEl(el)} className="min-h-0" />
                                            <button
                                                type="button"
                                                onClick={() => setIsMonitoring((m) => !m)}
                                                className={`w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${isMonitoring ? 'bg-pink-600 text-white animate-pulse' : 'bg-white/10 text-slate-400 hover:bg-white/15'}`}
                                            >
                                                <Headphones className="w-4 h-4" />
                                                {isMonitoring ? 'Desactivar monitoreo' : 'Monitorear mi voz'}
                                            </button>
                                        </div>

                                        <div className="rounded-2xl border border-red-500/25 bg-white/5 p-4 space-y-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-red-200/90">
                                                Video de YouTube al aire
                                            </p>
                                            <div className="flex flex-col gap-2">
                                                <input
                                                    value={studioYoutubeInput}
                                                    onChange={(e) => setStudioYoutubeInput(e.target.value)}
                                                    placeholder="Pega URL o ID de YouTube"
                                                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500/40"
                                                />
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const raw = studioYoutubeInput.trim();
                                                            if (!raw) return;
                                                            const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
                                                            const match = raw.match(regExp);
                                                            const maybeId = (match && match[2] && match[2].length === 11) ? match[2] : raw;
                                                            setYoutubeVideoId(maybeId);
                                                        }}
                                                        className="px-3 py-2 rounded-xl text-[10px] font-black border border-red-400/40 bg-red-600 text-white hover:bg-red-500"
                                                    >
                                                        Cargar video
                                                    </button>
                                                    {youtubeVideoId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setYoutubeVideoId(null);
                                                                setStudioYoutubeInput('');
                                                            }}
                                                            className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/20 bg-white/10 text-white hover:bg-white/15"
                                                        >
                                                            Quitar video
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {!isRifaSession && (
                                        <div className="rounded-2xl border border-fuchsia-500/25 bg-white/5 p-4 space-y-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-fuchsia-200/90">
                                                Música / audio al público
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                <a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#FF0000] text-white hover:bg-[#e60000]">
                                                    YouTube
                                                </a>
                                                <a href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#FF0000] text-white hover:bg-[#e60000]">
                                                    YouTube Music
                                                </a>
                                                <a href="https://open.spotify.com/" target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl text-[10px] font-black border border-white/10 bg-[#1DB954] text-white hover:bg-[#1ed760]">
                                                    Spotify
                                                </a>
                                            </div>
                                            <p className="text-[9px] text-slate-400 leading-relaxed">
                                                Abre la música en una pestaña y luego usa <strong className="text-white">Solo audio</strong> y selecciona esa pestaña con “compartir audio”.
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                <button type="button" onClick={() => { void screenShareFns.current?.shareBrowserTabAudioOnly?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${screenShareMode === 'browser_audio' ? 'bg-emerald-600 text-white border-emerald-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                    Solo audio
                                                </button>
                                                <button type="button" onClick={() => { void screenShareFns.current?.shareBrowserTab?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${(screenShareMode === 'browser' || screenShareMode === 'window') ? 'bg-sky-600 text-white border-sky-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                    Pestaña + imagen
                                                </button>
                                                <button type="button" onClick={() => { void screenShareFns.current?.shareDesktop?.(); }} className={`px-3 py-2 rounded-xl text-[10px] font-black border transition-all ${screenShareMode === 'desktop' ? 'bg-blue-600 text-white border-blue-300/30' : 'bg-white/10 text-white border-white/10 hover:bg-white/15'}`}>
                                                    Escritorio
                                                </button>
                                                {screenShareMode && (
                                                    <button type="button" onClick={() => { void screenShareFns.current?.stopSharing?.(); }} className="px-3 py-2 rounded-xl text-[10px] font-black border border-red-500/40 bg-red-600/90 text-white hover:bg-red-500">
                                                        Detener
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        )}

                                        <div className="rounded-2xl border border-sky-500/25 bg-white/5 p-4 space-y-2">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-sky-200/90">
                                                Cámaras QR (flotantes)
                                            </p>
                                            <QRCameraManager sessionId={sessionId} compact />
                                        </div>
                                    </div>
                                )}
                                 {activeToolTab === 'mision' && (
                                     <div className="p-4 space-y-4 overflow-y-auto">
                                         <div className="bg-gradient-to-br from-purple-600/20 to-cyan-600/10 border border-purple-500/30 rounded-2xl p-4">
                                             <h4 className="text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 mb-3"><Trophy className="w-4 h-4 text-yellow-500" /> Misión</h4>
                                             <div className="w-full h-3 bg-black/40 rounded-full overflow-hidden border border-white/5 p-0.5">
                                                 <div className="h-full bg-gradient-to-r from-purple-500 via-cyan-500 to-emerald-500 rounded-full" style={{ width: '65%' }} />
                                             </div>
                                             <p className="text-center text-[10px] text-gray-400 mt-2 font-bold">65% completado</p>
                                         </div>
                                     </div>
                                 )}
                                 {activeToolTab === 'gifts' && (
                                     <div className="p-4 space-y-3 overflow-y-auto">
                                         {isRadioStudioType && !isOwnStream && (
                                             <ViewerVentaStreamerTools products={products} sessionId={sessionId} eventType={session?.event_type ?? 'podcast'} onCheckout={handleViewerCheckout} globalMission={viewerGlobalMission} />
                                         )}
                                         <GiftHistoryPanel sessionId={sessionId} hideAmounts={!isOwnStream} />
                                     </div>
                                 )}
                                 {activeToolTab === 'podio' && isBeneficenciaSession && (
                                     <div className="p-4 overflow-y-auto live-scroll flex-1 min-h-0">
                                         <BeneficenciaTopDonorsStrip
                                             sessionId={sessionId}
                                             variant="sidebar"
                                             hideAmounts={!isOwnStream}
                                         />
                                     </div>
                                 )}
                                 {activeToolTab === 'donores' && isOwnStream && (
                                     <div className="p-4 overflow-y-auto live-scroll flex-1 min-h-0">
                                         <BeneficenciaDonorsLeaderboard
                                             sessionId={sessionId}
                                             layout="full"
                                             hideAmounts={!isOwnStream}
                                         />
                                     </div>
                                 )}
                                 {activeToolTab === 'stats' && (
                                     <div className="p-4 space-y-3 overflow-y-auto">
                                         <div className="grid grid-cols-2 gap-2">
                                             <div className="bg-white/5 rounded-xl p-3 border border-white/5"><p className="text-gray-500 text-[9px] uppercase font-black mb-1">Views</p><p className="text-white text-lg font-black">1.2K</p></div>
                                             <div className="bg-white/5 rounded-xl p-3 border border-white/5"><p className="text-gray-500 text-[9px] uppercase font-black mb-1">Likes</p><p className="text-white text-lg font-black">8.5K</p></div>
                                         </div>
                                     </div>
                                 )}
                                {activeToolTab === 'rifa' && isOwnStream && session?.event_type === 'rifa' && (
                                    <div className="h-full min-h-0 p-4 overflow-y-auto live-scroll">
                                        <StreamerRifaTools
                                            sessionId={sessionId}
                                            onOpenSorteoTab={() => {
                                                setActiveToolTab('sorteo');
                                                setShowMeetingTools(true);
                                                setRifaHostToolMenuOpen(false);
                                            }}
                                        />
                                    </div>
                                )}
                                {activeToolTab === 'loteria' && isOwnStream && (
                                    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll">
                                        <LoteriaHostPanel 
                                            sessionId={sessionId}
                                            currentCard={loteriaCurrentCard}
                                            showBoard={loteriaShowBoard}
                                            history={loteriaHistory}
                                            maxPlayers={loteriaMaxPlayers}
                                            players={loteriaPlayers}
                                            registrationOpen={loteriaRegistrationOpen}
                                            gameMode={loteriaGameMode}
                                            onGameModeChange={handleLoteriaGameModeChange}
                                            onRegistrationOpenChange={setLoteriaRegistrationOpen}
                                            onUpdateMaxPlayers={setLoteriaMaxPlayers}
                                            onUpdatePlayers={setLoteriaPlayers}
                                            layoutMode={loteriaLayoutMode}
                                            onLayoutModeChange={setLoteriaLayoutMode}
                                            loteriaWinOrder={loteriaWinOrder}
                                            loteriaPrizes={loteriaPrizes}
                                            onLoteriaPrizesChange={setLoteriaPrizes}
                                            onUpdateState={(card, show, history) => {
                                                setLoteriaCurrentCard(card);
                                                setLoteriaShowBoard(show);
                                                if (Array.isArray(history)) setLoteriaHistory(history);
                                                if (card === null && !show && Array.isArray(history) && history.length === 0) {
                                                    setLoteriaCartonSeeds({});
                                                    setLoteriaPlayerMarks({});
                                                    setLoteriaWinOrder([]);
                                                    /* Nueva partida: nadie queda en la mesa; deben volver a solicitar entrada */
                                                    setLoteriaPlayers([]);
                                                }
                                            }}
                                        />
                                    </div>
                                )}
                                {activeToolTab === 'bingo' && isOwnStream && (
                                    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll">
                                        <BingoHostPanel 
                                            sessionId={sessionId}
                                            currentBall={bingoCurrentBall}
                                            showBoard={bingoShowBoard}
                                            history={bingoHistory}
                                            maxPlayers={bingoMaxPlayers}
                                            players={bingoPlayers}
                                            registrationOpen={bingoRegistrationOpen}
                                            gameMode={bingoGameMode}
                                            onGameModeChange={handleBingoGameModeChange}
                                            onRegistrationOpenChange={setBingoRegistrationOpen}
                                            onUpdateMaxPlayers={setBingoMaxPlayers}
                                            onUpdatePlayers={setBingoPlayers}
                                            layoutMode={bingoLayoutMode}
                                            onLayoutModeChange={setBingoLayoutMode}
                                            bingoCartonSeeds={bingoCartonSeeds}
                                            bingoPlayerMarks={bingoPlayerMarks}
                                            bingoPrizes={bingoPrizes}
                                            onBingoPrizesChange={setBingoPrizes}
                                            onUpdateState={(ball, show, history) => {
                                                setBingoCurrentBall(ball);
                                                setBingoShowBoard(show);
                                                if (Array.isArray(history)) setBingoHistory(history);
                                                if (ball === null && !show && Array.isArray(history) && history.length === 0) {
                                                    setBingoCartonSeeds({});
                                                    setBingoPlayerMarks({});
                                                    setBingoPlayers([]);
                                                    setBingoWinOrder([]);
                                                }
                                            }}
                                            bingoWinOrder={bingoWinOrder}
                                        />
                                    </div>
                                )}
                                {activeToolTab === 'sorteo' && isOwnStream && session?.event_type === 'rifa' && (
                                    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden live-scroll px-0.5 pb-6">
                                        <div className="rounded-2xl border border-cyan-500/25 bg-slate-900/90 p-4 space-y-3">
                                            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                                                <Eye className="w-4 h-4 text-cyan-400" /> Vista del público (Sorteo)
                                            </h3>
                                            <p className="text-[9px] text-slate-400 leading-relaxed">
                                                Elige una vista con panel para mostrar boletos, bolas y logos. «Sacar bola», regla de ganador e imágenes se controlan en el panel blanco.
                                            </p>
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setRifaSorteoLayoutMode('sidebar')}
                                                    className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'sidebar' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                >
                                                    <span className="text-base mb-0.5">▶️</span>
                                                    Estándar
                                                    <br />
                                                    (solo vídeo)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setRifaSorteoLayoutMode('board-fullscreen-video-pip')}
                                                    className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'board-fullscreen-video-pip' ? 'bg-purple-500/20 border-purple-400 text-purple-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                >
                                                    <span className="text-base mb-0.5">✨</span>
                                                    Sorteo
                                                    <br />
                                                    gigante
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setRifaSorteoLayoutMode('video-fullscreen-board-pip')}
                                                    className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'video-fullscreen-board-pip' ? 'bg-sky-500/20 border-sky-400 text-sky-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                >
                                                    <span className="text-base mb-0.5">🎥</span>
                                                    Vídeo
                                                    <br />
                                                    grande
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setRifaSorteoLayoutMode('board-only')}
                                                    className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 ${rifaSorteoLayoutMode === 'board-only' ? 'bg-amber-500/20 border-amber-400 text-amber-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                >
                                                    <span className="text-base mb-0.5">📋</span>
                                                    Solo
                                                    <br />
                                                    sorteo
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setRifaSorteoLayoutMode('video-only')}
                                                    className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-0.5 border-2 col-span-2 ${rifaSorteoLayoutMode === 'video-only' ? 'bg-rose-500/20 border-rose-400 text-rose-100' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}
                                                >
                                                    <span className="text-base mb-0.5">📹</span>
                                                    Solo cámara (sin panel de sorteo)
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {activeToolTab === 'tienda' && (
                                    <div className="flex h-full flex-col bg-white">
                                        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                                            <div>
                                                <h3 className="text-sm font-black text-gray-900 uppercase">Productos GoPocket</h3>
                                                <p className="text-[10px] text-gray-500">Administra tus artículos desde gopocket.com.mx</p>
                                            </div>
                                            <Briefcase className="w-5 h-5 text-red-500" />
                                        </div>
                                        <div className="flex-1 overflow-y-auto p-4 live-scroll">
                                            {products.length === 0 ? (
                                                <div className="flex flex-col items-center justify-center h-48 text-center space-y-4">
                                                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center">
                                                        <ShoppingBag className="w-8 h-8 text-gray-300" />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <p className="text-sm font-bold text-gray-800">No tienes productos activos</p>
                                                        <p className="text-[11px] text-gray-500 max-w-[200px]">Publica tus artículos en GoPocket para que aparezcan aquí.</p>
                                                    </div>
                                                    <a href="https://gopocket.com.mx/mi-negocio/vender" target="_blank" className="bg-red-500 text-white px-6 py-2 rounded-xl text-xs font-bold shadow-lg shadow-red-500/20 active:scale-95 transition-all">
                                                        Publicar Producto
                                                    </a>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-2 gap-3">
                                                    {products.map(p => (
                                                        <div key={p.id} className="border border-gray-100 rounded-2xl overflow-hidden bg-white shadow-sm flex flex-col">
                                                            <div className="aspect-square relative group">
                                                                <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-2">
                                                                    <a href={`https://gopocket.com.mx/listings/${p.id}`} target="_blank" className="bg-white text-gray-900 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase">Ver en GoPocket</a>
                                                                </div>
                                                            </div>
                                                            <div className="p-2 space-y-1 flex-1 flex flex-col">
                                                                <p className="text-[10px] font-bold text-gray-800 line-clamp-2 leading-tight">{p.name}</p>
                                                                <p className="text-xs font-black text-red-500 mt-auto">${p.price}</p>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="p-4 bg-gray-50 border-t border-gray-100 italic text-[10px] text-gray-400 text-center">
                                            Las ventas se procesan 100% en GoPocket México
                                        </div>
                                    </div>
                                )}
                                {activeToolTab === 'marketing' && (
                                    <div className="flex h-full flex-col bg-slate-900 text-white p-6 space-y-8">
                                        <div className="space-y-2">
                                            <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center border border-red-500/20">
                                                <Megaphone className="w-6 h-6 text-red-500" />
                                            </div>
                                            <h3 className="text-lg font-black uppercase tracking-tight">Marketing Pro</h3>
                                            <p className="text-slate-400 text-xs">Aumenta el alcance de tu marca en GoPocket Live</p>
                                        </div>
                                        
                                        <div className="space-y-4">
                                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-indigo-500/10 rounded-xl flex items-center justify-center">
                                                        <TrendingUp className="w-5 h-5 text-indigo-400" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold">Publicitar Transmisión</p>
                                                        <p className="text-[10px] text-slate-500">Aparece en los primeros lugares</p>
                                                    </div>
                                                </div>
                                                <a href="https://gopocket.com.mx/mi-negocio/anuncios" target="_blank" className="block w-full text-center bg-indigo-600 hover:bg-indigo-500 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95">
                                                    Contratar Publicidad
                                                </a>
                                            </div>

                                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center">
                                                        <BarChart3 className="w-5 h-5 text-emerald-400" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold">Analítica de Ventas</p>
                                                        <p className="text-[10px] text-slate-500">Rendimiento de tus productos</p>
                                                    </div>
                                                </div>
                                                <a href="https://gopocket.com.mx/mi-negocio/analytics" target="_blank" className="block w-full text-center bg-emerald-600 hover:bg-emerald-500 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95">
                                                    Ver Estadísticas
                                                </a>
                                            </div>
                                        </div>
                                        
                                        <div className="mt-auto bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex gap-3">
                                            <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
                                            <p className="text-[10px] text-amber-200/70 leading-relaxed">
                                                Se utilizará el saldo de <strong>PocketCash</strong> de tu cuenta personal para cualquier contratación.
                                            </p>
                                        </div>
                                    </div>
                                )}
                                        </div>
                                    </div>
                                </MeetingToolsPanel>
                            </div>
                        ) : (
                            <>
                                {/* Tab Switcher: Chat vs Event Tools (rifa: solo herramientas en la barra lateral) */}
                                {!isRifaSession && (
                                    <div className="flex-shrink-0 flex border-b border-white/10 bg-gray-900">
                                        <button onClick={() => setShowViewerTools(false)}
                                            className={`flex-1 py-4 text-xs font-bold transition-all ${!showViewerTools ? 'text-white border-b-2 border-red-500 bg-white/5' : 'text-gray-500 hover:text-gray-300'}`}>
                                            💬 Chat
                                        </button>
                                        <button onClick={() => setShowViewerTools(true)}
                                            className={`flex-1 py-4 text-xs font-bold transition-all ${showViewerTools ? 'text-white border-b-2 border-emerald-500 bg-white/5' : 'text-gray-500 hover:text-gray-300'}`}>
                                            🛠️ Herramientas
                                        </button>
                                    </div>
                                )}
                                {(resolvedEventType === 'rifa' || (showViewerTools && resolvedEventType)) ? (
                                    <div className="flex-1 overflow-y-auto live-scroll">
                                        {/* Viewer Event Sidebar */}
                                        <ViewerEventSidebar 
                                            eventType={resolvedEventType} 
                                            sessionId={sessionId} 
                                            products={products} 
                                            cwData={syncedCourseWidget} 
                                            onCheckout={handleViewerCheckout}
                                            surfaceTone="dark"
                                            rifaLiveSession={isRifaSession ? { price: session.price, event_config: session.event_config } : undefined}
                                            loteria={
                                                !isOwnStream && isRifaSession
                                                    ? {
                                                          showBoard: remoteHostState.loteriaShowBoard ?? false,
                                                          currentCard: remoteHostState.loteriaCurrentCard ?? null,
                                                          history: remoteHostState.loteriaHistory ?? [],
                                                          maxPlayers: remoteHostState.loteriaMaxPlayers ?? 10,
                                                          players: remoteHostState.loteriaPlayers ?? [],
                                                          hostIdentity: session.host_id
                                                              ? liveKitHostIdentityForRoom(session.host_id, sessionId)
                                                              : undefined,
                                                          registrationOpen: remoteHostState.loteriaRegistrationOpen ?? false,
                                                          cartonSeeds: remoteHostState.loteriaCartonSeeds ?? {},
                                                          playerMarks: remoteHostState.loteriaPlayerMarks ?? {},
                                                          gameMode: remoteHostState.loteriaGameMode ?? 'full',
                                                          winOrder: remoteHostState.loteriaWinOrder ?? [],
                                                          prizes: remoteHostState.loteriaPrizes ?? [],
                                                      }
                                                    : undefined
                                            }
                                            bingo={
                                                !isOwnStream && isRifaSession
                                                    ? {
                                                          showBoard: remoteHostState.bingoShowBoard ?? false,
                                                          currentBall: remoteHostState.bingoCurrentBall ?? null,
                                                          history: remoteHostState.bingoHistory ?? [],
                                                          maxPlayers: remoteHostState.bingoMaxPlayers ?? 10,
                                                          players: remoteHostState.bingoPlayers ?? [],
                                                          hostIdentity: session.host_id
                                                              ? liveKitHostIdentityForRoom(session.host_id, sessionId)
                                                              : undefined,
                                                          registrationOpen: remoteHostState.bingoRegistrationOpen ?? false,
                                                          cartonSeeds: remoteHostState.bingoCartonSeeds ?? {},
                                                          playerMarks: remoteHostState.bingoPlayerMarks ?? {},
                                                          gameMode: remoteHostState.bingoGameMode ?? 'full',
                                                          layoutMode: remoteHostState.bingoLayoutMode,
                                                          winOrder: remoteHostState.bingoWinOrder ?? [],
                                                          prizes: remoteHostState.bingoPrizes ?? [],
                                                      }
                                                    : undefined
                                            }
                                            currentUserId={currentUserId}
                                            currentUserName={currentUserName || session?.user_name || 'Espectador'}
                                            viewerGlobalMission={viewerGlobalMission}
                                        />
                                        
                                        {/* PDF Reader Overlay for Viewers - REMOVED (now in MeetingVideoLayout) */}
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 live-scroll">
                                            {renderMessages()}
                                            <div ref={chatEndRef} />
                                        </div>
                                        {/* CTA regalos (oculto en rifa) */}
                                        {!isRifaSession && (
                                            <button onClick={() => setShowViewerTools(true)}
                                                className="flex-shrink-0 mx-4 mb-3 flex items-center justify-center gap-2 bg-gradient-to-r from-pink-600/90 to-rose-600/90 hover:from-pink-500 hover:to-rose-500 border border-pink-500/40 text-white text-xs font-black py-3 rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-pink-600/20">
                                                <Gift className="w-4 h-4" />
                                                {isBeneficenciaSession ? '¡Apoya la causa con una donación! 💝' : '¡Envía un regalo al creador! 💝'}
                                            </button>
                                        )}
                                        {chatInput}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
            {ticketError && (
                <PPVTicketOverlay
                    price={ticketError.price}
                    sessionTitle={session?.title || 'Concierto'}
                    onPurchase={() => window.open(`https://www.gopocket.com.mx/checkout/live/${sessionId}`, '_blank')}
                />
            )}
            {showHandRaiseToast && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[5000] bg-yellow-500 text-gray-900 px-4 py-2 rounded-full font-bold shadow-2xl flex items-center gap-2 animate-in slide-in-from-top-4 duration-300">
                    <Hand className="w-4 h-4 animate-bounce" />
                    <span>Pide la palabra — revisa Personas</span>
                </div>
            )}
            {loteriaJoinToastName && isOwnStream && (
                <div className="fixed top-32 left-1/2 -translate-x-1/2 z-[5000] max-w-[min(92vw,420px)] bg-indigo-600 text-white px-4 py-2.5 rounded-xl font-bold shadow-2xl flex items-center gap-2 border border-indigo-400/40 animate-in slide-in-from-top-4 duration-300">
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="text-sm leading-snug">
                        <span className="font-black">{loteriaJoinToastName}</span> solicita entrar a la mesa de lotería — revisa la pestaña Lotería → Jugadores.
                    </span>
                </div>
            )}
            {bingoJoinToastName && isOwnStream && (
                <div className="fixed top-[7.5rem] left-1/2 -translate-x-1/2 z-[5000] max-w-[min(92vw,420px)] bg-emerald-800 text-white px-4 py-2.5 rounded-xl font-bold shadow-2xl flex items-center gap-2 border border-emerald-500/40 animate-in slide-in-from-top-4 duration-300">
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="text-sm leading-snug">
                        <span className="font-black">{bingoJoinToastName}</span> solicita entrar a la mesa de bingo — revisa la pestaña Bingo → Jugadores.
                    </span>
                </div>
            )}
            {showLoginPrompt && (
                <LoginPromptModal
                    sessionId={sessionId}
                    onClose={() => setShowLoginPrompt(false)}
                    onSuccess={() => {
                        setShowLoginPrompt(false);
                        // Reload user state
                        supabase.auth.getUser().then(({ data }) => {
                            setCurrentUserId(data.user?.id ?? null);
                            if (data.user) {
                                supabaseLive.from('profiles').select('is_admin').eq('id', data.user.id).maybeSingle()
                                    .then(({ data: p }) => setIsAdmin(!!p?.is_admin));
                            }
                        });
                        // Re-fetch token
                        tokenFetchedRef.current = false;
                    }}
                />
            )}
            <OneClickCheckoutModal
                isOpen={showCheckout}
                onClose={() => { setShowCheckout(false); setCheckoutItem(null); }}
                item={checkoutItem}
                sessionId={sessionId}
                onConfirm={() => { console.log('[Checkout] Confirmed'); }}
            />
        </>
    );

    if (showLoadingState) return loadingJsx;
    if (showAuthRequired) return authRequiredJsx;
    if (showSessionError) return sessionErrorJsx;

    if (accessDenied) {
        return (
            <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.event_type === 'streamer' ? session?.active_skin_id : null}>
                <TikTokAnimations />
                <FloatingEmojiCanvas sessionId={sessionId} />
                <div className="absolute inset-0 z-[2000]">
                    <AccessGateOverlay
                        sessionId={sessionId}
                        accessType={accessDenied.accessType}
                        accessStatus={accessDenied.accessStatus}
                        sessionTitle={session?.title}
                        onAccessGranted={() => {
                            setAccessDenied(null);
                            setLivekitToken(null);
                            tokenFetchedRef.current = false;
                            setTokenRetry(c => c + 1); // force token useEffect re-trigger
                        }}
                    />
                </div>
            </LiveSkinWrapper>
        );
    }

    // Host + OBS (p. ej. Safari/Android): el token LiveKit puede tardar; el vídeo HLS ya está en el servidor.
    // Evita pantalla infinita "Cargando transmisión" sin imagen.
    if (isOwnStream && shouldUseObsHls && isLive && session && !livekitToken && hlsUrl) {
        return (
            <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.event_type === 'streamer' ? session?.active_skin_id : null}>
                <div className="fixed inset-0 z-[100] flex min-h-[100dvh] flex-col bg-black">
                    <div className="relative min-h-0 min-w-0 flex-1">
                        <HLSPlayer
                            src={hlsUrl}
                            className="h-full w-full min-h-0"
                            autoPlay
                            muted
                            videoObjectFit="contain"
                        />
                    </div>
                    <div className="flex-shrink-0 border-t border-white/10 bg-black/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center">
                        <p className="text-[11px] font-semibold text-white/85">
                            Conectando sala y chat…
                        </p>
                    </div>
                </div>
            </LiveSkinWrapper>
        );
    }

    if (session?.event_type === 'servicio') {
        // Aguardar token real antes de montar LiveKitRoom (evita "No room provided")
        if (!livekitToken) {
            return (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black gap-4">
                    <GoPocketLiveBrand variant="splash" />
                    <div className="flex items-center gap-2 text-white/75">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        <p className="text-sm font-bold">Conectando al servicio...</p>
                    </div>
                </div>
            );
        }
        return (
            <ServicioLiveRoom
                session={session}
                isOwnStream={isOwnStream}
                currentUserId={currentUserId}
                currentUserName={currentUserName}
                livekitToken={livekitToken}
                livekitUrl={livekitUrl}
                elapsedSecs={elapsedSecs}
                endLive={() => {
                    endLiveSession(session, endingLive, setEndingLive, true, elapsedSecs, () => {
                        redirectToLivePreviewAfterEnd(session);
                    });
                }}
                hostName={hostName}
                showWhiteboard={showWhiteboard} setShowWhiteboard={setShowWhiteboard}
                showPDFReader={showPDFReader} setShowPDFReader={setShowPDFReader}
                pdfUrl={pdfUrl} setPdfUrl={setPdfUrl}
                pdfName={pdfName} setPdfName={setPdfName}
                pdfPage={pdfPage} setPdfPage={setPdfPage}
                remoteHostState={remoteHostState}
                sessionId={sessionId}
            />
        );
    }

    if (session?.event_type === 'despacho') {
        // Aguardar token real antes de montar LiveKitRoom (evita "No room provided")
        if (!livekitToken) {
            return (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black gap-4">
                    <GoPocketLiveBrand variant="splash" />
                    <div className="flex items-center gap-2 text-white/75">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        <p className="text-sm font-bold">Conectando al despacho...</p>
                    </div>
                </div>
            );
        }
        return (
            <BlackjackLiveRoom
                session={session}
                isOwnStream={isOwnStream}
                currentUserId={currentUserId}
                currentUserName={currentUserName}
                livekitToken={livekitToken}
                livekitUrl={livekitUrl}
                elapsedSecs={elapsedSecs}
                endLive={() => {
                    endLiveSession(session, endingLive, setEndingLive, true, elapsedSecs, () => {
                        redirectToLivePreviewAfterEnd(session);
                    });
                }}
                hostName={hostName}
                showWhiteboard={showWhiteboard} setShowWhiteboard={setShowWhiteboard}
                showPDFReader={showPDFReader} setShowPDFReader={setShowPDFReader}
                pdfUrl={pdfUrl} setPdfUrl={setPdfUrl}
                pdfName={pdfName} setPdfName={setPdfName}
                pdfPage={pdfPage} setPdfPage={setPdfPage}
                remoteHostState={remoteHostState}
                sessionId={sessionId}
            />
        );
    }

    // Sin token: no montar LiveKitRoom (evita "room context outside of livekit room component")
    // Android fix: en viewers de OBS/HLS no debemos bloquear toda la UI esperando token,
    // porque el stream de video puede reproducirse por HLS aunque LiveKit tarde/falle.
    // Rifa (lotería/bingo): siempre hace falta LiveKit para publishData (solicitud de mesa) aunque el vídeo vaya por HLS.
    // Espectador sin token: vídeo HLS (OBS/egress) puede ir sin LiveKit; rifa sigue excluida (lotería/bingo vía publishData).
    const canRenderWithoutToken =
        !isOwnStream &&
        !!session &&
        session.event_type !== 'rifa' &&
        (
            shouldUseObsHls ||
            !!hlsUrl ||
            !!egressHlsUrl ||
            !isMeetingType
        );

    if (!livekitToken && !canRenderWithoutToken) {
        return (
            <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.event_type === 'streamer' ? session?.active_skin_id : null}>
                <TikTokAnimations />
                <FloatingEmojiCanvas sessionId={sessionId} />
                <LiveGiftOverlay sessionId={sessionId} />
                <DonationEncouragementOverlay visible={!isOwnStream && !!session?.event_type && !['podcast','beneficencia','concierto','masterclass','curso','streamer','rifa'].includes(session?.event_type ?? '')} hostName={hostName} />
                <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden">
                    {/* Fondo con miniatura desenfocada */}
                    {(session?.poster_url || sessionId) && (
                        <div className="absolute inset-0 z-0">
                            <img 
                                src={session?.poster_url || `https://livekit.gopocket.com.mx/thumbs/${sessionId}.jpg`}
                                alt=""
                                className="w-full h-full object-cover scale-110 blur-xl opacity-40"
                            />
                            <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/40 to-black/80" />
                        </div>
                    )}
                    
                    <div className="relative z-10 flex flex-col items-center gap-6 animate-in fade-in zoom-in duration-700">
                        <GoPocketLiveBrand variant="splash" className="scale-125 drop-shadow-2xl" />
                        
                        <div className="flex flex-col items-center gap-3">
                            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                                </span>
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60">
                                    Cargando transmisión
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {ticketError && (
                    <PPVTicketOverlay
                        price={ticketError.price}
                        sessionTitle={session?.title || 'Concierto'}
                        onPurchase={() => window.open(`https://www.gopocket.com.mx/checkout/live/${sessionId}`, '_blank')}
                    />
                )}
                {accessDenied && (
                    <AccessGateOverlay
                        sessionId={sessionId}
                        accessType={accessDenied.accessType}
                        accessStatus={accessDenied.accessStatus}
                        sessionTitle={session?.title}
                        onAccessGranted={() => {
                            setAccessDenied(null);
                            setLivekitToken(null);
                            tokenFetchedRef.current = false;
                            setTokenRetry(c => c + 1);
                        }}
                    />
                )}
                <OneClickCheckoutModal isOpen={showCheckout} onClose={() => { setShowCheckout(false); setCheckoutItem(null); }} item={checkoutItem} sessionId={sessionId} onConfirm={() => {}} />
            </LiveSkinWrapper>
        );
    }

    // Fallback sin token: renderizar el contenido normal (HLS/chat/herramientas) sin montar LiveKitRoom.
    if (!livekitToken && canRenderWithoutToken) {
        return (
            <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.event_type === 'streamer' ? session?.active_skin_id : null}>
                <TikTokAnimations />
                <FloatingEmojiCanvas sessionId={sessionId} />
                <LiveGiftOverlay sessionId={sessionId} />
                <DonationEncouragementOverlay visible={!isOwnStream && !!session?.event_type && !['podcast','beneficencia','concierto','masterclass','curso','streamer','rifa'].includes(session?.event_type ?? '')} hostName={hostName} />
                {pageContent}
                <OneClickCheckoutModal isOpen={showCheckout} onClose={() => { setShowCheckout(false); setCheckoutItem(null); }} item={checkoutItem} sessionId={sessionId} onConfirm={() => {}} />
            </LiveSkinWrapper>
        );
    }

    return (
        <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.event_type === 'streamer' ? session?.active_skin_id : null}>
            <TikTokAnimations />
            <FloatingEmojiCanvas sessionId={sessionId} />
            <LiveGiftOverlay sessionId={sessionId} />
            <DonationEncouragementOverlay visible={!isOwnStream && !!session?.event_type && !['podcast','beneficencia','concierto','masterclass','curso','streamer','rifa'].includes(session?.event_type ?? '')} hostName={hostName} />

            <LiveKitRoom
                video={shouldAcquireCapture ? true : isCamOn}
                // Espectador (incl. podcast al aire): el mic del navegador sigue a isMicOn — no forzar audio=true
                // mientras esté silenciado (privacidad + coherencia con setMicrophoneEnabled).
                audio={isOwnStream ? true : isMicOn}
                token={livekitToken} 
                serverUrl={livekitUrl}
                style={{ position: 'relative', width: '100%', height: '100%' }}
                options={roomOptions}
            >
                {/* Contenido principal envuelto en proveedor de LiveKit */}
                <div className="absolute inset-0">
                    <LiveSkinWrapper sessionId={sessionId} initialSkinId={session?.active_skin_id}>
                        <LiveKitReadyGate>
                            {pageContent}
                        </LiveKitReadyGate>
                    </LiveSkinWrapper>
                </div>

                {/* PiP YouTube: podcast / venta / streamer… En masterclass/meet el reproductor va en MeetingVideoLayout (SyncedYouTubePlayer) para no duplicar iframes ni canales. */}
                {youtubeVideoId && !isMeetingType && (
                    <FloatingYouTubePlayer
                        sessionId={sessionId}
                        videoId={youtubeVideoId}
                        isHost={isOwnStream}
                        onlyAudio={isOwnStream ? isYouTubeOnlyAudio : remoteHostState.isYouTubeOnlyAudio}
                        onToggleAudioOnly={setIsYouTubeOnlyAudio}
                        onClose={() => setYoutubeVideoId(null)}
                        initialSize={isOwnStream ? ytFloatSize : remoteHostState.ytFloatSize}
                        initialPosition={isOwnStream ? ytFloatPosition : remoteHostState.ytFloatPosition}
                        onSizeChange={setYtFloatSize}
                        onPositionChange={setYtFloatPosition}
                        hostMixerVolume={isOwnStream ? mixerYoutubeVolume : undefined}
                        hostMixerMuted={isOwnStream ? mixerYoutubeMuted : undefined}
                        onHostMixerVolumeChange={isOwnStream ? setMixerYoutubeVolume : undefined}
                        onHostMixerMutedChange={isOwnStream ? setMixerYoutubeMuted : undefined}
                        viewerSyncVolume={!isOwnStream ? (remoteHostState.mixerYoutubeVolume ?? 100) : undefined}
                        viewerSyncMuted={!isOwnStream ? (remoteHostState.mixerYoutubeMuted ?? false) : undefined}
                    />
                )}

                {/* Lotería rifa: solo barra lateral (host + espectador). Otros tipos: overlay legacy. */}
                {session?.event_type !== 'rifa' && (
                    <LoteriaViewerOverlay
                        currentCard={isOwnStream ? loteriaCurrentCard : (remoteHostState.loteriaCurrentCard ?? null)}
                        showBoard={isOwnStream ? (isLoteriaTabActive && loteriaShowBoard) : (remoteHostState.loteriaShowBoard ?? false)}
                        className={isOwnStream && isLoteriaTabActive ? "pr-[420px]" : "pr-6 md:pr-16"}
                    />
                )}

                {/* Lógica que REQUIERE conexión activa y room listo */}
                {livekitToken && (
                    <LiveKitReadyGate>
                        {(isOwnStream || isSpeaker) && <HostMediaReconnectSync active={isOwnStream || isSpeaker} isMicOn={isMicOn} isCamOn={isCamOn} />}
                        <ConnectionWatchdog 
                            isLive={isLive}
                            enabled={true}
                            isPublisher={isOwnStream || isSpeaker}
                            onReconnect={() => {
                                if (tokenFetchedRef.current) {
                                    setLivekitToken(null);
                                    setTokenRetry(prev => prev + 1);
                                    tokenFetchedRef.current = false;
                                }
                            }} 
                        />
                        <ScreenShareBridge onControlsReady={(controls) => {
                            screenShareFns.current = controls;
                            setScreenShareMode(controls.activeMode);
                        }} />
                        {isOwnStream && <LocalAudioExtractor onStream={setLocalAudioStream} />}
                        {isOwnStream && session?.event_type === 'rifa' && localAudioStream && (
                            <>
                                <div
                                    ref={(el) => setRifaEqHiddenHostEl(el)}
                                    className="fixed left-0 top-0 h-px w-px overflow-hidden opacity-0 pointer-events-none"
                                    aria-hidden
                                />
                                {rifaEqPortalTarget &&
                                    createPortal(
                                        <AudioEqualizer
                                            stream={localAudioStream}
                                            onProcessedStream={setProcessedAudioStream}
                                            compact
                                            voiceVolume={mixerVoiceVolume}
                                            voiceMuted={mixerVoiceMuted}
                                            onVoiceVolumeChange={setMixerVoiceVolume}
                                            hideVoiceOutputSlider
                                        />,
                                        rifaEqPortalTarget,
                                    )}
                            </>
                        )}
                        {isOwnStream && <AudioTrackReplacer processedStream={processedAudioStream} />}
                        {isOwnStream && <MonitoringOutput stream={processedAudioStream ?? localAudioStream} isMonitoring={isMonitoring} />}
                        {isOwnStream && (
                            <HostStateBroadcaster
                                isWhiteboardOn={showWhiteboard}
                                isSlideModeOn={slideModeOn}
                                isPDFReaderOn={showPDFReader}
                                isScreenSharing={!!screenShareMode}
                                isYouTubeOn={!!youtubeVideoId}
                                isYouTubeOnlyAudio={isOwnStream ? isYouTubeOnlyAudio : remoteHostState.isYouTubeOnlyAudio}
                                youtubeVideoId={youtubeVideoId ?? undefined}
                                activeCameraIdentity={activeCameraId}
                                cameraDisplayMode={cameraDisplayModeOverride ?? null}
                                videoFilter={videoFilter}
                                wallpaperUrl={wallpaperUrl}
                                cameraWallpaperEnabled={cameraWallpaperEnabled}
                                hostCameraOn={isCamOn}
                                currentSlideImageUrl={currentSlideImageUrl}
                                pdfUrl={pdfUrl}
                                pdfName={pdfName}
                                pdfPage={pdfPage}
                                studioLogoUrl={studioLogoUrl}
                                soundboardAudios={soundboardAudios}
                                ytFloatSize={ytFloatSize}
                                ytFloatPosition={ytFloatPosition}
                                mixerVoiceVolume={mixerVoiceVolume}
                                mixerVoiceMuted={mixerVoiceMuted}
                                mixerYoutubeVolume={mixerYoutubeVolume}
                                mixerYoutubeMuted={mixerYoutubeMuted}
                                podcastStudioCamSlot={isRadioStudioType ? podcastStudioCamSlot : undefined}
                                podcastVideoOverlays={podcastVideoOverlays}
                                beneficenciaGoalBarVisible={isBeneficenciaSession ? session?.beneficencia_show_goal_bar !== false : true}
                                loteriaCurrentCard={loteriaCurrentCard}
                                loteriaShowBoard={loteriaShowBoard}
                                loteriaHistory={loteriaHistory}
                                loteriaMaxPlayers={loteriaMaxPlayers}
                                loteriaPlayers={loteriaPlayers}
                                loteriaRegistrationOpen={loteriaRegistrationOpen}
                                loteriaCartonSeeds={loteriaCartonSeeds}
                                loteriaPlayerMarks={loteriaPlayerMarks}
                                loteriaGameMode={loteriaGameMode}
                                loteriaLayoutMode={loteriaLayoutMode}
                                loteriaWinOrder={loteriaWinOrder}
                                loteriaPrizes={loteriaPrizes}
                                bingoCurrentBall={bingoCurrentBall}
                                bingoShowBoard={bingoShowBoard}
                                bingoHistory={bingoHistory}
                                bingoMaxPlayers={bingoMaxPlayers}
                                bingoPlayers={bingoPlayers}
                                bingoRegistrationOpen={bingoRegistrationOpen}
                                bingoCartonSeeds={bingoCartonSeeds}
                                bingoPlayerMarks={bingoPlayerMarks}
                                bingoGameMode={bingoGameMode}
                                bingoLayoutMode={bingoLayoutMode}
                                bingoWinOrder={bingoWinOrder}
                                bingoPrizes={bingoPrizes}
                                rifaSorteoWinRule={rifaSorteoWinRule}
                                rifaSorteoHistory={rifaSorteoHistory}
                                rifaSorteoCurrentBall={rifaSorteoCurrentBall}
                                rifaSorteoLayoutMode={rifaSorteoLayoutMode}
                                rifaSorteoOverlays={rifaSorteoOverlays}
                            />
                        )}
                        {isOwnStream && (
                            <LoteriaJoinRequestListener
                                onRequest={handleLoteriaJoinRequest}
                                onRerollCarton={handleLoteriaRerollCarton}
                                onMarkCard={handleLoteriaMarkCard}
                                onBingoRequest={handleBingoJoinRequest}
                                onBingoRerollCarton={handleBingoRerollCarton}
                                onBingoMarkCard={handleBingoMarkCard}
                            />
                        )}
                        {!isOwnStream && (
                            <HostStateReceiver onStateChange={(state) => {
                                setRemoteHostState(state);
                                setYoutubeVideoId(state.youtubeVideoId ?? null);
                                setVideoFilter(state.videoFilter || 'none');
                                setWallpaperUrl(state.wallpaperUrl ?? null);
                                if (state.currentSlideImageUrl != null) setCurrentSlideImageUrl(state.currentSlideImageUrl);
                                if (state.studioLogoUrl != null) setStudioLogoUrl(state.studioLogoUrl);
                                if (state.soundboardAudios) setSoundboardAudios(state.soundboardAudios);
                                if (state.ytFloatSize) setYtFloatSize(state.ytFloatSize);
                                if (state.ytFloatPosition) setYtFloatPosition(state.ytFloatPosition);
                            }} />
                        )}
                        <AudioUnlockOverlay />
                        {(!useCDN && !useDirectHLS) && <RoomAudioRenderer />}
                        <HandRaiseNotifier 
                            isOwnStream={isOwnStream} 
                            lastHandRaiseIdentity={lastHandRaiseIdentity}
                            onHandRaise={handleHandRaiseToast}
                            onReset={() => setLastHandRaiseIdentity(null)}
                        />
                    </LiveKitReadyGate>
                )}
            </LiveKitRoom>

            <OneClickCheckoutModal
                isOpen={showCheckout}
                onClose={() => { setShowCheckout(false); setCheckoutItem(null); }}
                item={checkoutItem}
                sessionId={sessionId}
                onConfirm={() => { console.log('[Checkout] Confirmed'); }}
            />
        </LiveSkinWrapper>
    );
}

// ─── WebRTC Camera View ────────────────────────────────────────────────────────
function WebRTCCameraView({ hostId, isLive, wallpaperUrl, videoFilter }: { hostId: string; isLive: boolean; wallpaperUrl?: string | null; videoFilter?: string }) {
    const room = useMaybeRoomContext();
    const tracks = useTracks([Track.Source.Camera], { onlySubscribed: true, room }) as any[];
    
    // El host suele ser el participante cuyo identity es el host_id
    const hostVideoTrack = tracks.find(t => t.participant.identity === hostId);

    // Detectar cámaras QR (cam2-*) para tri-split
    const qrCamTracks = tracks.filter(t =>
        t.participant.identity.startsWith('cam2-') &&
        t.source === Track.Source.Camera
    ).sort((a: any, b: any) => a.participant.identity.localeCompare(b.participant.identity)).slice(0, 2);

    if (!hostVideoTrack) {
        return (
            <div className="flex items-center justify-center h-full text-white/10 font-bold uppercase tracking-widest animate-pulse overflow-hidden">
                {isLive ? 'Conectando cámara...' : 'En espera...'}
            </div>
        );
    }

    const totalCams = 1 + qrCamTracks.length;

    // Si no hay QR cameras, render normal
    if (totalCams === 1) {
        return (
            <VideoTrack
                trackRef={hostVideoTrack}
                className="w-full h-full object-contain"
                style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}
            />
        );
    }

    // Layout flotante: Principal full-screen + QR cámaras como overlays flotantes
    const filterStyle = videoFilter && videoFilter !== 'none' ? videoFilter : undefined;
    return (
        <div className="relative h-full w-full overflow-hidden transition-all duration-500" style={wallpaperUrl ? { backgroundImage: `url(${wallpaperUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
            {/* Principal — Full screen */}
            <div className="absolute inset-0 z-0">
                <VideoTrack 
                    trackRef={hostVideoTrack} 
                    className="w-full h-full object-contain" 
                    style={{ filter: filterStyle }}
                />
                <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 bg-black/70 backdrop-blur-sm rounded-full px-2.5 py-1">
                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-white text-[10px] font-bold">🎥 Principal</span>
                </div>
            </div>
            {/* QR cámaras — overlays flotantes esquina superior derecha */}
            <div className="absolute top-4 right-4 bottom-20 flex flex-col gap-4 z-40 pointer-events-none">
                {qrCamTracks.map((qrTrack: any, i: number) => (
                    <div
                        key={qrTrack.participant.identity}
                        className="relative w-[180px] sm:w-[240px] aspect-video rounded-2xl overflow-hidden border border-white/20 shadow-2xl pointer-events-auto bg-black/20 backdrop-blur-sm"
                    >
                        <VideoTrack 
                            trackRef={qrTrack} 
                            className="w-full h-full object-contain" 
                            style={{ filter: filterStyle }}
                        />
                        <div className="absolute bottom-2 left-2 z-50 flex items-center gap-1.5 bg-black/70 backdrop-blur-sm rounded-full px-2.5 py-1">
                            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                            <span className="text-white text-[10px] font-bold">📱 Cámara {i + 2}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── LiveKit Ready Gate ───────────────────────────────────────────────────────
// Envuelve los hijos del <LiveKitRoom> para asegurarse de que el RoomContext
// esté disponible antes de renderizar cualquier hijo que use hooks de LiveKit.
// Esto evita el error "No room provided" que sale cuando React intenta renderizar
// componentes con hooks de LiveKit antes de que el Provider haya terminado de
// montar su contexto (race condition en el primer render / hydration).
/** Host o invitado con permiso de publicar: tras conectar/reconectar aplica mic/cámara (evita quedar sin audio si falló el primer publish). */
/** Solo montar dentro de LiveKitReadyGate. */
function HostMediaReconnectSync({ active, isMicOn, isCamOn }: { active: boolean; isMicOn: boolean; isCamOn: boolean }) {
    const room = useMaybeRoomContext();
    useEffect(() => {
        if (!room || !active || !room.localParticipant) return;
        const lp = room.localParticipant;
        const sync = () => {
            lp.setMicrophoneEnabled(!!isMicOn).catch((e: unknown) => console.warn('[HostMedia] mic:', e));
            lp.setCameraEnabled(!!isCamOn).catch((e: unknown) => console.warn('[HostMedia] cam:', e));
        };
        room.on(RoomEvent.Connected, sync);
        room.on(RoomEvent.Reconnected, sync);
        if (room.state === 'connected') sync();
        return () => {
            room!.off(RoomEvent.Connected, sync);
            room!.off(RoomEvent.Reconnected, sync);
        };
    }, [active, room, isMicOn, isCamOn]);
    return null;
}

function LiveKitReadyGate({ children }: { children: React.ReactNode }) {
    const room = useMaybeRoomContext();
    if (!room) return null;
    return <>{children}</>;
}

// ─── Connection Watchdog ──────────────────────────────────────────────────────
/** Host/speaker: watchdog más agresivo. Viewer: watchdog suave para reconectar solo si se cuelga mucho tiempo. */
function ConnectionWatchdog({ isLive, enabled, isPublisher, onReconnect }: { isLive: boolean; enabled: boolean; isPublisher: boolean; onReconnect: () => void }) {
    const room = useMaybeRoomContext();
    const connectionState = useConnectionState(room);

    const disconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
    const reconnectHangTimerRef = useRef<NodeJS.Timeout | null>(null);
    const reconnectScheduleRef = useRef<NodeJS.Timeout | null>(null);
    const consecutiveFailuresRef = useRef(0);
    const reconnectAttemptsRef = useRef(0);

    const scheduleReconnect = useCallback(() => {
        consecutiveFailuresRef.current += 1;
        // Solo resetear token si hay fallos recurrentes (mínimo 2 ciclos de watchdog)
        if (consecutiveFailuresRef.current < 2) {
            console.log(`[Stability] Consecutive failure ${consecutiveFailuresRef.current}/2. Waiting for next cycle...`);
            return;
        }
        
        const attempt = reconnectAttemptsRef.current;
        // Publisher: más rápido. Viewer: más paciente para evitar reconexiones en bucle.
        const backoffMs = isPublisher
            ? (attempt === 0 ? 10000 : attempt === 1 ? 20000 : 40000)
            : (attempt === 0 ? 15000 : attempt === 1 ? 30000 : 60000);
        reconnectAttemptsRef.current = Math.min(reconnectAttemptsRef.current + 1, 2);
        
        console.log(`[Stability] Watchdog: Scheduling reconnect in ${backoffMs}ms (Attempt ${reconnectAttemptsRef.current})`);
        if (reconnectScheduleRef.current) return;
        reconnectScheduleRef.current = setTimeout(() => {
            console.log('[Stability] Watchdog: Executing onReconnect callback');
            reconnectScheduleRef.current = null;
            onReconnect();
        }, backoffMs);
    }, [onReconnect, isPublisher]);

    useEffect(() => {
        if (!isLive || !enabled) return;

        if (connectionState === ConnectionState.Connected) {
            consecutiveFailuresRef.current = 0;
            reconnectAttemptsRef.current = 0;
            if (reconnectScheduleRef.current) {
                clearTimeout(reconnectScheduleRef.current);
                reconnectScheduleRef.current = null;
            }
        }

        // Disconnected -> esperar (WiFi de escritorio / suspensión / ICE)
        if (connectionState === ConnectionState.Disconnected) {
            if (!disconnectTimerRef.current) {
                const disconnectTimeoutMs = isPublisher ? 35000 : 55000;
                console.log(`[Stability] Connection LOST. Starting ${disconnectTimeoutMs / 1000}s watchdog (${isPublisher ? 'publisher' : 'viewer'})...`);
                disconnectTimerRef.current = setTimeout(() => {
                    console.log(`[Stability] ${disconnectTimeoutMs / 1000}s Watchdog EXPIRED (Disconnected).`);
                    scheduleReconnect();
                    disconnectTimerRef.current = null;
                }, disconnectTimeoutMs);
            }
        } else if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
        }

        // Reconnecting colgado -> tolerancia mayor en redes inestables
        if (connectionState === ConnectionState.Reconnecting) {
            if (!reconnectHangTimerRef.current) {
                const reconnectTimeoutMs = isPublisher ? 60000 : 90000;
                console.log(`[Stability] Reconnecting HANG detected. Starting ${reconnectTimeoutMs / 1000}s watchdog...`);
                reconnectHangTimerRef.current = setTimeout(() => {
                    console.log(`[Stability] ${reconnectTimeoutMs / 1000}s Watchdog EXPIRED (Reconnecting hang).`);
                    scheduleReconnect();
                    reconnectHangTimerRef.current = null;
                }, reconnectTimeoutMs);
            }
        } else if (reconnectHangTimerRef.current) {
            clearTimeout(reconnectHangTimerRef.current);
            reconnectHangTimerRef.current = null;
        }

        return () => {
            if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
            if (reconnectHangTimerRef.current) clearTimeout(reconnectHangTimerRef.current);
            if (reconnectScheduleRef.current) clearTimeout(reconnectScheduleRef.current);
        };
    }, [connectionState, isLive, enabled, isPublisher, scheduleReconnect]);

    return null;
}

function HandRaiseNotifier({ 
    isOwnStream, 
    lastHandRaiseIdentity, 
    onHandRaise, 
    onReset 
}: { 
    isOwnStream: boolean; 
    lastHandRaiseIdentity: string | null;
    onHandRaise: (identity: string) => void;
    onReset: () => void;
}) {
    const room = useMaybeRoomContext();
    const allParticipants = useParticipants({ room });
    useEffect(() => {
        if (!isOwnStream || allParticipants.length === 0) return;
        
        const raising = allParticipants.find(p => {
            if (p.isLocal) return false;
            try {
                const meta = JSON.parse(p.metadata || '{}');
                return meta.handRaised;
            } catch { return false; }
        });

        if (raising && raising.identity !== lastHandRaiseIdentity) {
            onHandRaise(raising.identity);
        } else if (!raising) {
            onReset();
        }
    }, [allParticipants, isOwnStream, lastHandRaiseIdentity, onHandRaise, onReset]);

    return null;
}

function ToolGridItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex min-h-[52px] w-full flex-row items-center justify-start gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left transition-all hover:bg-white/10 active:scale-[0.99] md:min-h-0 md:flex-col md:items-center md:justify-center md:gap-3 md:rounded-2xl md:p-4 md:text-center"
        >
            <div className="shrink-0 text-blue-400">{icon}</div>
            <span className="text-sm font-semibold text-white/90 md:text-xs md:font-medium md:text-white/70">{label}</span>
        </button>
    );
}

/** Barra inferior móvil (meeting): sincroniza metadata LiveKit al levantar la mano (además de live_access). */
function ViewerHandRaiseMobileButton({
    isHandRaised,
    onToggle,
}: {
    isHandRaised: boolean;
    onToggle: (localParticipant: any) => void | Promise<void>;
}) {
    const room = useMaybeRoomContext();
    const { localParticipant } = useLocalParticipant({ room });
    return (
        <button
            type="button"
            onClick={() => void onToggle(localParticipant)}
            className={`flex flex-col items-center gap-0.5 transition-colors ${isHandRaised ? 'text-yellow-400' : 'text-white/70 hover:text-white'}`}
            title={isHandRaised ? 'Bajar la mano' : 'Pedir la palabra'}
        >
            <Hand className={`w-5 h-5 ${isHandRaised ? 'animate-bounce' : ''}`} />
            <span className="text-[9px] font-bold">{isHandRaised ? 'Bajar' : 'Pedir'}</span>
        </button>
    );
}

function MeetingRoomWrapper({
    children,
    onCanPublishChange,
}: {
    children: (props: { localParticipant: any, p: any }) => React.ReactNode;
    onCanPublishChange?: (canPublish: boolean) => void;
}) {
    return (
        <MeetingRoomInner onCanPublishChange={onCanPublishChange}>
            {children}
        </MeetingRoomInner>
    );
}

function MeetingRoomInner({
    children,
    onCanPublishChange,
}: {
    children: (props: { localParticipant: any, p: any }) => React.ReactNode;
    onCanPublishChange?: (canPublish: boolean) => void;
}) {
    const room = useMaybeRoomContext();
    const { localParticipant } = useLocalParticipant({ room });
    const canPublish = !!localParticipant?.permissions?.canPublish;
    const prevCanPublishRef = useRef(canPublish);

    /** Si en el futuro se pasa `onCanPublishChange`, notificar primer canPublish (sin forzar mic: lo decide el espectador). */
    useEffect(() => {
        if (onCanPublishChange && canPublish && !prevCanPublishRef.current) {
            onCanPublishChange(true);
        }
        prevCanPublishRef.current = canPublish;
    }, [canPublish, onCanPublishChange]);

    return <>{children({ localParticipant, p: localParticipant })}</>;
}

// ─── Beauty Filter SVG ────────────────────────────────────────────────────────
function BeautySVG() {
    return (
        <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <filter id="soft-skin">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" result="blur" />
                    <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" result="mask" />
                    <feComposite in="SourceGraphic" in2="mask" operator="atop" />
                </filter>
                {/* BytePlus Professional Sharpening - Softened */}
                <filter id="hd-sharpen">
                    <feConvolveMatrix order="3" kernelMatrix="0 -0.15 0 -0.15 1.6 -0.15 0 -0.15 0" preserveAlpha="true" />
                </filter>
                {/* TikTok Color Pop - Natural saturation */}
                <filter id="tiktok-pop">
                    <feColorMatrix type="saturate" values="1.08" />
                    <feComponentTransfer>
                        <feFuncR type="gamma" exponent="0.98" />
                        <feFuncG type="gamma" exponent="0.98" />
                        <feFuncB type="gamma" exponent="0.98" />
                    </feComponentTransfer>
                </filter>
            </defs>
        </svg>
    );
}


// ── Lazy-load LiveTikTokViewer para no inflar el bundle desktop ───────────────
const LiveTikTokViewer = dynamic(() => import('@/components/live/LiveTikTokViewer'), { ssr: false });

export default function LiveViewerPageWithSVG() {
    const params = useParams();
    const searchParams = useSearchParams();
    const sessionId = typeof params?.id === 'string' ? params.id : '';

    // Detectar navegador móvil en el cliente.
    // Override: ?layout=desktop evita la redirección (útil en tablets modo escritorio).
    const isMobileBrowser =
        typeof navigator !== 'undefined' &&
        searchParams?.get('layout') !== 'desktop' &&
        /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    // [MODIFICACIÓN SOLICITADA POR EL USUARIO]: Se deshabilita el visor TikTok
    // para sincronizar la experiencia al 100% con la versión de PC.
    // if (isMobileBrowser && sessionId) {
    //     return <LiveTikTokViewer sessionId={sessionId} />;
    // }

    return (
        <>
            <LiveViewerPage />
            <BeautySVG />
        </>
    );
}


function PPVTicketOverlay({ price, sessionTitle, onPurchase }: { price: number; sessionTitle: string; onPurchase: () => void }) {
    return (
        <div className="fixed inset-0 z-[2000] bg-black/95 flex items-center justify-center p-6 backdrop-blur-xl">
            <div className="max-w-md w-full bg-gradient-to-br from-gray-900 to-black border border-white/10 rounded-[32px] p-8 text-center shadow-[0_0_100px_rgba(233,30,99,0.2)]">
                <div className="w-20 h-20 bg-pink-500/20 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <Ticket className="w-10 h-10 text-pink-500" />
                </div>
                <h2 className="text-2xl font-black text-white mb-2 uppercase tracking-tight">{sessionTitle}</h2>
                <p className="text-gray-400 mb-8">Este es un evento exclusivo. Adquiere tu boleto para disfrutar de la experiencia completa en alta definición.</p>

                <div className="bg-white/5 rounded-2xl p-6 mb-8 border border-white/5">
                    <span className="block text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Precio del acceso</span>
                    <span className="text-4xl font-black text-white">${price} <span className="text-sm font-medium text-gray-500">MXN</span></span>
                </div>

                <button
                    onClick={onPurchase}
                    className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white rounded-2xl font-bold transition-all active:scale-95 shadow-lg shadow-pink-600/20"
                >
                    Comprar Boleto Ahora
                </button>
                <Link href="/live" className="block mt-6 text-sm text-gray-500 hover:text-white transition-colors">Volver al inicio</Link>
            </div>
        </div>
    );
}

