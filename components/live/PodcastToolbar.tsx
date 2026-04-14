'use client';

import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import {
    Headphones, Phone, PhoneIncoming, Plus,
    Disc3, Gift, Monitor, AppWindow, Square, Heart, PanelBottom,
} from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VoiceYoutubeMixer } from '@/components/live/VoiceYoutubeMixer';
import { VideoFilters } from '@/components/studio/VideoFilters';
import { DeviceSelector } from '@/components/live/DeviceSelector';
import { useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { WallpaperUploader } from '@/components/studio/WallpaperUploader';
import { LogoUploader } from '@/components/studio/LogoUploader';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import type { SoundboardAudio } from '@/components/meeting/HostStateBroadcaster';
import type { ShareMode } from '@/components/meeting/ScreenShareManager';
import { BeneficenciaDonorsLeaderboard, BeneficenciaTopDonorsStrip } from '@/components/live/BeneficenciaDonors';
import { HostAccessPanel } from '@/components/meeting/HostAccessPanel';

interface Caller { id: string; name: string; status: 'waiting' | 'onair' | 'done'; }
interface ShoutoutRequest { id: string; name: string; msg: string; amount: number; status: 'queue' | 'read'; }
const PODCAST_SHOUTOUT_PREFIX = '__POCKET_SHOUTOUT__|';

const benefCausaDraftKey = (sessionId: string) => `gopocket:benef_cause_draft:${sessionId}`;

/** Logos de marca (formas estándar) + enlaces para abrir sesión y luego compartir solo audio de esa pestaña. */
function MusicStreamingShareLinks({ variant }: { variant: 'podcast' | 'beneficencia' }) {
    const ring =
        variant === 'beneficencia'
            ? 'border-rose-500/25 focus-visible:ring-rose-400/50'
            : 'border-cyan-500/25 focus-visible:ring-cyan-400/50';
    const linkBase =
        'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[10px] font-black tracking-tight transition-all border border-white/10 focus:outline-none focus-visible:ring-2';

    return (
        <div className={`mt-2.5 rounded-xl border ${ring} bg-black/30 p-2.5 space-y-1.5`}>
            <p className="text-[8px] text-gray-500 leading-snug">
                Abre <strong className="text-gray-400">YouTube Music</strong>, <strong className="text-gray-400">YouTube</strong> o <strong className="text-gray-400">Spotify</strong> en una pestaña nueva, inicia sesión si te lo pide y después usa{' '}
                <strong className="text-gray-400">«Solo audio»</strong> y elige esa pestaña con <strong className="text-gray-400">compartir audio</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
                <a
                    href="https://music.youtube.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkBase} bg-[#FF0000] text-white hover:bg-[#e60000] shadow-md shadow-red-900/30`}
                    aria-label="Abrir YouTube Music en nueva pestaña"
                >
                    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                            fill="currentColor"
                            d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
                        />
                    </svg>
                    YouTube Music
                </a>
                <a
                    href="https://www.youtube.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkBase} bg-[#FF0000] text-white hover:bg-[#e60000] shadow-md shadow-red-900/30`}
                    aria-label="Abrir YouTube en el navegador (nueva pestaña)"
                >
                    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                            fill="currentColor"
                            d="M10 15l5-3-5-3v6z"
                        />
                        <path
                            fill="currentColor"
                            d="M21.5 7.2c-.3-1.1-1.2-2-2.3-2.3C16.9 4.4 12 4.4 12 4.4s-4.9 0-7.2.5c-1.1.3-2 1.2-2.3 2.3C2 9.5 2 12 2 12s0 2.5.5 4.8c.3 1.1 1.2 2 2.3 2.3 2.3.5 7.2.5 7.2.5s4.9 0 7.2-.5c1.1-.3 2-1.2 2.3-2.3.5-2.3.5-4.8.5-4.8s0-2.5-.5-4.8z"
                            opacity="0.25"
                        />
                    </svg>
                    YouTube
                </a>
                <a
                    href="https://open.spotify.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkBase} bg-[#1DB954] text-white hover:bg-[#1ed760] shadow-md shadow-emerald-950/40`}
                    aria-label="Abrir Spotify en el navegador (nueva pestaña)"
                >
                    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                            fill="currentColor"
                            d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-.54-.24-.959-.12-1.199.36-.239.48-.12.959.36 1.199 4.56 1.02 8.52 1.62 11.641.96.359-.12.54-.54.42-.899zm1.44-3.24c-.18.359-.66.479-1.02.299C14.96 12.66 8.88 12.12 5.16 12.84c-.419.12-.779-.18-.899-.54-.12-.419.18-.779.54-.899 4.2-.84 10.681-.36 14.64 1.56.42.18.54.66.359 1.02zm.12-3.36c-.179.24-.539.359-1.02.239C14.52 10.26 7.68 9.72 4.679 10.38c-.479.12-.899-.18-.96-.659-.06-.479.299-.899.779-.96 3.36-.72 10.801-.179 15.121 1.379.419.179.599.659.419 1.019z"
                        />
                    </svg>
                    Spotify
                </a>
            </div>
        </div>
    );
}

/** Variante de la barra lateral: copy y acentos distintos; usar `beneficencia` solo en lives de causa. */
export type PodcastToolbarVariant = 'podcast' | 'beneficencia';

export function toolbarBrand(variant: PodcastToolbarVariant) {
    if (variant === 'beneficencia') {
        return {
            variant,
            barTitle: 'GOPOCKET BENEFICENCIA',
            barSubtitle: 'En vivo por la causa',
            studioTabLabel: '🎛️ Panel causa',
            subtitleClass: 'text-rose-400',
            pulseDotClass: 'bg-rose-500',
            tabActiveClass: 'text-rose-400 border-b-2 border-rose-400',
            vuBarGradient: 'from-rose-500 via-amber-400 to-red-500',
            spectrumRgb: '244, 63, 94',
        } as const;
    }
    return {
        variant: 'podcast' as const,
        barTitle: 'GOPOCKET STUDIO',
        barSubtitle: 'En el aire',
        studioTabLabel: '🎛️ Estudio',
        subtitleClass: 'text-emerald-400',
        pulseDotClass: 'bg-emerald-500',
        tabActiveClass: 'text-emerald-400 border-b-2 border-emerald-400',
        vuBarGradient: 'from-emerald-500 via-yellow-500 to-red-500',
        spectrumRgb: '16, 185, 129',
    } as const;
}

interface PodcastToolbarProps {
    sessionId: string;
    isHost: boolean;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    activeTab?: string | null;
    onTabChange?: (tab: any) => void;
    onProcessedAudioStream?: (stream: MediaStream | null) => void;
    localAudioStream?: MediaStream | null;
    onVideoFilterChange?: (filter: string) => void;
    onWallpaperChange?: (url: string | null) => void;
    studioLogoUrl?: string | null;
    onStudioLogoChange?: (url: string | null) => void;
    soundboardAudios?: SoundboardAudio[];
    onSoundboardAudiosChange?: (audios: SoundboardAudio[]) => void;
    youtubeVideoId?: string | null;
    onYouTubeVideoIdChange?: (id: string | null) => void;
    isYouTubeOnlyAudio?: boolean;
    onToggleYouTubeOnlyAudio?: () => void;
    isMonitoring?: boolean;
    onToggleMonitoring?: () => void;
    onPlaySound?: (sound: string) => void;
    /** Forzar qué publica el host hacia LiveKit (mic/cámara) */
    onBroadcastAV?: (opts: { mic: boolean; cam: boolean }) => void;
    /** Mezcladora (solo host) */
    mixerVoiceVolume?: number;
    mixerVoiceMuted?: boolean;
    onMixerVoiceVolume?: (v: number) => void;
    onMixerVoiceMuteToggle?: () => void;
    mixerYoutubeVolume?: number;
    mixerYoutubeMuted?: boolean;
    onMixerYoutubeVolume?: (v: number) => void;
    onMixerYoutubeMuteToggle?: () => void;
    /** Identidad LiveKit del host (p. ej. user id) — el VU del espectador usa su micrófono */
    hostUserId?: string | null;
    /** Sincronizado con Supabase / HostState (misma cámara que ve el público) */
    activeCameraId?: string | null;
    onActiveCameraChange?: (id: string | null) => void;
    /** Modo compacto para móvil (drawer): menos padding, botones táctiles grandes */
    compact?: boolean;
    /** Espectadores: panel de regalos PocketCash (misma experiencia que streamer) */
    viewerGiftsSlot?: ReactNode;
    /** Host: compartir pantalla con audio (LiveKit) — pestaña del navegador recomendada para WhatsApp Web */
    screenShareMode?: ShareMode;
    onShareBrowserTab?: () => void;
    /** Beneficencia: solo audio de pestaña (WhatsApp Web), sin video al público */
    onShareBrowserTabAudioOnly?: () => void;
    onShareDesktop?: () => void;
    onStopScreenShare?: () => void;
    onCheckout?: (item: { name: string; price: number; description?: string }) => void;
    isSpeaker?: boolean;
    speakerStatus?: 'none' | 'requested' | 'approved' | 'revoked';
    requestingVoice?: boolean;
    onRequestVoice?: () => void;
    onCancelVoice?: () => void;
    onRevokeVoice?: (userId: string) => void;
    /** Podcast (radio) vs beneficencia: nombres y colores de la barra; condiciona cambios futuros solo en causa. */
    toolbarVariant?: PodcastToolbarVariant;
    /** Beneficencia: texto de la causa y meta (MXN), sincronizado vía live_sessions + realtime */
    beneficenciaCauseText?: string | null;
    beneficenciaGoalMxn?: number | null;
    /** Barra de meta en overlay de video (live_sessions.beneficencia_show_goal_bar) */
    beneficenciaShowGoalBar?: boolean | null;
    onBeneficenciaShowGoalBarChange?: (visible: boolean) => void;
}

export function PodcastToolbar({
    sessionId, isHost, voiceRequests, onApproveVoice, onPromote, activeTab, onTabChange,
    onProcessedAudioStream, localAudioStream, onVideoFilterChange, onWallpaperChange,
    studioLogoUrl, onStudioLogoChange,
    soundboardAudios: _soundboardAudios,
    onSoundboardAudiosChange: _onSoundboardAudiosChange,
    youtubeVideoId, onYouTubeVideoIdChange, isYouTubeOnlyAudio, onToggleYouTubeOnlyAudio,
    isMonitoring, onToggleMonitoring, onPlaySound: _onPlaySound, onBroadcastAV,
    mixerVoiceVolume = 100, mixerVoiceMuted = false, onMixerVoiceVolume, onMixerVoiceMuteToggle,
    mixerYoutubeVolume = 100, mixerYoutubeMuted = false, onMixerYoutubeVolume, onMixerYoutubeMuteToggle,
    hostUserId = null,
    activeCameraId = null,
    onActiveCameraChange,
    compact = false,
    viewerGiftsSlot,
    screenShareMode = null,
    onShareBrowserTab,
    onShareBrowserTabAudioOnly,
    onShareDesktop,
    onStopScreenShare,
    onCheckout,
    isSpeaker = false,
    speakerStatus = 'none',
    requestingVoice = false,
    onRequestVoice,
    onCancelVoice,
    onRevokeVoice,
    toolbarVariant = 'podcast',
    beneficenciaCauseText = null,
    beneficenciaGoalMxn = null,
    beneficenciaShowGoalBar = null,
    onBeneficenciaShowGoalBarChange,
}: PodcastToolbarProps) {
    const brand = toolbarBrand(toolbarVariant);
    type ToolbarTab = 'podio' | 'llamadas' | 'saludos' | 'causa' | 'donores' | 'participants' | 'acceso' | 'estudio' | 'gifts';
    const [localTab, setLocalTab] = useState<ToolbarTab>('llamadas');
    const [causaDraftText, setCausaDraftText] = useState('');
    const [causaDraftGoal, setCausaDraftGoal] = useState('');
    const [causaSaving, setCausaSaving] = useState(false);
    const [causaSaveErr, setCausaSaveErr] = useState<string | null>(null);
    const [goalBarVisible, setGoalBarVisible] = useState(true);
    const [goalBarToggleErr, setGoalBarToggleErr] = useState<string | null>(null);
    const [goalBarToggling, setGoalBarToggling] = useState(false);
    const causaDraftRef = useRef({ text: '', goal: '' });
    const causaPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [realAudioLevel, setRealAudioLevel] = useState(0);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animFrameRef = useRef<number>(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    // For viewers: micrófono del host (identity === hostUserId), no el primer track arbitrario
    let remoteMicTracks: any[] = [];
    try {
        remoteMicTracks = useTracks([Track.Source.Microphone], { onlySubscribed: true });
    } catch {
        // Room context no disponible (evita "No room provided")
    }
    const hostMicPublication = !isHost && hostUserId
        ? remoteMicTracks.find((t) => t.participant.identity === hostUserId)
        : undefined;
    const hostAudioStream =
        isHost
            ? localAudioStream
            : hostMicPublication?.publication?.track?.mediaStream
                ?? remoteMicTracks[0]?.publication?.track?.mediaStream
                ?? null;

    const globalAudioCtxRef = useRef<AudioContext | null>(null);

    // Dynamic VU Meter Logic
    useEffect(() => {
        const streamToAnalyze = isHost ? localAudioStream : hostAudioStream;
        if (!streamToAnalyze) {
            setRealAudioLevel(0);
            return;
        }

        let ctx = globalAudioCtxRef.current;
        if (!ctx || ctx.state === 'closed') {
            ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            globalAudioCtxRef.current = ctx;
        }
        if (ctx.state === 'suspended') ctx.resume();

        const source = ctx.createMediaStreamSource(streamToAnalyze);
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
                        
                        ctx.fillStyle = `rgba(${brand.spectrumRgb}, ${0.3 + (dataArray[i] / 255)})`;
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
            if (source) {
                try { source.disconnect(); } catch (e) {}
            }
            if (analyser) {
                try { analyser.disconnect(); } catch (e) {}
            }
        };
    }, [localAudioStream, hostAudioStream, isHost, brand.spectrumRgb]);

    useEffect(() => {
        causaDraftRef.current = { text: causaDraftText, goal: causaDraftGoal };
    }, [causaDraftText, causaDraftGoal]);

    const schedulePersistHostCausaDraft = useCallback(() => {
        if (toolbarVariant !== 'beneficencia' || !isHost) return;
        if (causaPersistTimerRef.current) clearTimeout(causaPersistTimerRef.current);
        causaPersistTimerRef.current = setTimeout(() => {
            causaPersistTimerRef.current = null;
            const sid = sessionId;
            const { text, goal } = causaDraftRef.current;
            try {
                sessionStorage.setItem(benefCausaDraftKey(sid), JSON.stringify({ t: text, g: goal }));
            } catch {
                /* noop */
            }
        }, 200);
    }, [sessionId, toolbarVariant, isHost]);

    useEffect(() => {
        return () => {
            if (causaPersistTimerRef.current) clearTimeout(causaPersistTimerRef.current);
        };
    }, []);

    /** Espectador: siempre desde props. Host beneficencia: si hay borrador local en sessionStorage, no pisarlo al cambiar de pestaña (el toolbar se desmonta) ni al re-render del padre. */
    useEffect(() => {
        if (toolbarVariant !== 'beneficencia' || !isHost) {
            setCausaDraftText((beneficenciaCauseText ?? '').trim() ? (beneficenciaCauseText as string) : '');
            const g = beneficenciaGoalMxn;
            setCausaDraftGoal(g != null && Number.isFinite(Number(g)) && Number(g) >= 0 ? String(Number(g)) : '');
            return;
        }
        try {
            const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(benefCausaDraftKey(sessionId)) : null;
            if (raw) {
                const j = JSON.parse(raw) as { t?: unknown; g?: unknown };
                if (j && (typeof j.t === 'string' || typeof j.g === 'string')) {
                    setCausaDraftText(typeof j.t === 'string' ? j.t : '');
                    setCausaDraftGoal(typeof j.g === 'string' ? j.g : '');
                    return;
                }
            }
        } catch {
            /* noop */
        }
        setCausaDraftText((beneficenciaCauseText ?? '').trim() ? (beneficenciaCauseText as string) : '');
        const g = beneficenciaGoalMxn;
        setCausaDraftGoal(g != null && Number.isFinite(Number(g)) && Number(g) >= 0 ? String(Number(g)) : '');
    }, [sessionId, beneficenciaCauseText, beneficenciaGoalMxn, toolbarVariant, isHost]);

    useEffect(() => {
        setGoalBarVisible(beneficenciaShowGoalBar !== false);
    }, [beneficenciaShowGoalBar]);

    /** Evita pantalla en blanco si el padre envía una pestaña que este toolbar no conoce (p. ej. chat, gifts sin slot). */
    const resolvedTab: ToolbarTab = (() => {
        const a = activeTab as string | undefined | null;
        if (a === 'gifts' && viewerGiftsSlot) return 'gifts';
        if (a === 'acceso' && isHost) return 'acceso';
        if (a === 'estudio' && isHost) return 'estudio';
        if (a === 'causa' && toolbarVariant === 'beneficencia') return 'causa';
        if (a === 'donores' && toolbarVariant === 'beneficencia') return 'donores';
        if (a === 'podio' && toolbarVariant === 'beneficencia') return 'podio';
        // Personas / lista LiveKit solo para el host
        if (a === 'participants' && !isHost) return 'llamadas';
        if (a === 'llamadas' || a === 'saludos' || a === 'participants') return a;
        if (localTab === 'participants' && !isHost) return 'llamadas';
        if (localTab === 'causa' && toolbarVariant !== 'beneficencia') return 'llamadas';
        if (localTab === 'donores' && toolbarVariant !== 'beneficencia') return 'llamadas';
        if (localTab === 'podio' && toolbarVariant !== 'beneficencia') return 'llamadas';
        return localTab;
    })();

    const tab = resolvedTab;
    const setTab = (t: ToolbarTab) => {
        setLocalTab(t);
        onTabChange?.(t);
    };

    useEffect(() => {
        if (activeTab === 'sonidos') onTabChange?.('llamadas');
    }, [activeTab, onTabChange]);

    // Callers
    const [callers, setCallers] = useState<Caller[]>([]);
    const [callerName, setCallerName] = useState('');
    const [onAirSpeakers, setOnAirSpeakers] = useState<{ userId: string; name: string }[]>([]);

    // Shoutouts
    const [shoutouts, setShoutouts] = useState<ShoutoutRequest[]>([]);
    const [readShoutoutIds, setReadShoutoutIds] = useState<string[]>([]);
    const [viewerShoutoutText, setViewerShoutoutText] = useState('');
    const [viewerShoutoutAmountInput, setViewerShoutoutAmountInput] = useState('50');
    const [isRecording, setIsRecording] = useState(false);
    const [recordTime, setRecordTime] = useState(0);

    useEffect(() => {
        if (!isRecording) {
            setRecordTime(0);
            return;
        }
        const id = window.setInterval(() => setRecordTime((s) => s + 1), 1000);
        return () => clearInterval(id);
    }, [isRecording]);

    const fmtRec = (s: number) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
    };

    const addCaller = () => {
        if (!callerName.trim()) return;
        setCallers(p => [...p, { id: Date.now().toString(), name: callerName, status: 'waiting' }]);
        setCallerName('');
    };

    const parseShoutoutFromMessage = useCallback((m: any): ShoutoutRequest | null => {
        const raw = typeof m?.message === 'string' ? m.message : '';
        if (!raw.startsWith(PODCAST_SHOUTOUT_PREFIX)) return null;
        const payload = raw.slice(PODCAST_SHOUTOUT_PREFIX.length);
        const firstSep = payload.indexOf('|');
        if (firstSep <= 0) return null;
        const amountRaw = payload.slice(0, firstSep);
        const msgRaw = payload.slice(firstSep + 1).trim();
        const amount = Number(amountRaw);
        if (!Number.isFinite(amount) || amount <= 0 || !msgRaw) return null;
        const name = m?.profiles?.nickname || m?.profiles?.full_name || 'Oyente';
        return {
            id: m.id,
            name,
            msg: msgRaw,
            amount: Math.round(amount),
            status: readShoutoutIds.includes(m.id) ? 'read' : 'queue',
        };
    }, [readShoutoutIds]);

    const loadShoutouts = useCallback(async () => {
        if (!sessionId) return;
        try {
            const res = await fetch(`/api/live/chat?session_id=${sessionId}&include_system=1`);
            const data = await res.json();
            if (!Array.isArray(data?.messages)) return;
            const parsed = data.messages
                .map((m: any) => parseShoutoutFromMessage(m))
                .filter(Boolean) as ShoutoutRequest[];
            setShoutouts(parsed.reverse());
        } catch {
            // noop
        }
    }, [sessionId, parseShoutoutFromMessage]);

    useEffect(() => {
        loadShoutouts();
        const id = window.setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                loadShoutouts();
            }
        }, 3000);
        return () => clearInterval(id);
    }, [loadShoutouts]);

    const giftsTabLabel = brand.variant === 'beneficencia' ? '🎁 Donaciones' : '🎁 Regalos';
    const tabs = [
        ...(brand.variant === 'beneficencia' ? [{ id: 'podio' as const, l: '🏆 Top 3' }] : []),
        { id: 'llamadas' as const, l: '📞 Llamadas' },
        { id: 'saludos' as const, l: '💌 Saludos' },
        ...(brand.variant === 'beneficencia' ? [{ id: 'causa' as const, l: '❤️ CAUSA' }] : []),
        ...(brand.variant === 'beneficencia' ? [{ id: 'donores' as const, l: '🏆 Donadores' }] : []),
        ...(viewerGiftsSlot ? [{ id: 'gifts' as const, l: giftsTabLabel }] : []),
        ...(isHost ? [{ id: 'participants' as const, l: '👥 Personas' }] : []),
        ...(isHost ? [{ id: 'acceso' as const, l: '🔐 Acceso' }] : []),
        ...(isHost ? [{ id: 'estudio' as const, l: brand.studioTabLabel }] : []),
    ];

    return (
        <div data-toolbar-variant={brand.variant} className={`flex flex-col h-full bg-[#1a1b1e] min-h-0 ${compact ? 'touch-manipulation' : ''}`}>
            {/* Cabecera de marca (podcast vs beneficencia) */}
            <div className={`border-b border-white/10 bg-gradient-to-br from-black/40 to-transparent ${compact ? 'p-2 sm:p-3' : 'p-4'}`}>
                <div className="flex items-center justify-between mb-3">
                    <div>
                        <h2 className="text-[11px] font-black text-white tracking-[0.2em] uppercase opacity-90">{brand.barTitle}</h2>
                        <p className={`text-[9px] font-bold uppercase tracking-tighter flex items-center gap-1.5 ${brand.subtitleClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${brand.pulseDotClass}`} /> {brand.barSubtitle}
                        </p>
                    </div>
                    {isMonitoring && (
                        <div className="bg-orange-600/20 px-2 py-0.5 rounded border border-orange-500/30 flex items-center gap-1">
                            <Headphones className="w-2.5 h-2.5 text-orange-400" />
                            <span className="text-[8px] text-orange-400 font-bold uppercase">Monitor</span>
                        </div>
                    )}
                </div>

                {/* Real-time Spectrum Visualizer */}
                <div className="h-10 bg-black/40 rounded-lg overflow-hidden border border-white/5 relative group">
                    <canvas ref={canvasRef} width={320} height={40} className="w-full h-full" />
                    {!(isHost ? localAudioStream : hostAudioStream) && (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-[8px] text-gray-600 font-bold uppercase tracking-widest">Esperando señal de audio...</span>
                        </div>
                    )}
                </div>
                
                {/* VU Meter underlying bar */}
                <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div className={`h-full bg-gradient-to-r ${brand.vuBarGradient} transition-all duration-75`}
                            style={{ width: `${realAudioLevel}%` }} />
                    </div>
                    <span className="text-[9px] font-mono text-gray-500 w-8 text-right">{Math.round(realAudioLevel)}%</span>
                </div>
            </div>
            {/* Tabs — touch targets mínimos 44px; z-index por si algo del header solapa el primer botón */}
            <div className="relative z-10 flex border-b border-white/10 bg-[#1a1b1e] overflow-x-auto flex-shrink-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {tabs.map(t => (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id)}
                        className={`relative z-10 flex-shrink-0 text-[10px] font-bold transition-all touch-manipulation min-h-[44px] ${compact ? 'px-2.5 py-2' : 'px-3 py-2.5'} ${tab === t.id ? brand.tabActiveClass : 'text-gray-500 hover:text-gray-300'}`}
                    >
                        {t.l}
                    </button>
                ))}
            </div>

            <div className={`flex-1 overflow-y-auto space-y-3 live-scroll min-h-0 ${compact ? 'p-2 sm:p-3' : 'p-3'}`}>
                {tab === 'podio' ? (
                    <div className="space-y-3">
                        <h4 className="text-xs font-bold text-amber-200/90 uppercase flex items-center gap-1.5 tracking-wide">
                            Podio en vivo — mejores donadores
                        </h4>
                        <p className="text-[10px] text-gray-500 leading-relaxed">
                            Se actualiza con cada donación. El ranking es por monto total en esta transmisión.
                        </p>
                        <BeneficenciaTopDonorsStrip
                            sessionId={sessionId}
                            variant="sidebar"
                            hideAmounts={toolbarVariant === 'beneficencia' && !isHost}
                        />
                    </div>
                ) : tab === 'llamadas' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Phone className="w-3 h-3" /> Llamadas al aire
                        </h4>
                        {!isHost && (
                            <div className="bg-gradient-to-r from-blue-600/15 to-cyan-600/10 border border-blue-500/30 rounded-xl p-3 space-y-2">
                                <p className="text-[10px] text-blue-200 font-bold uppercase tracking-wider">Entrar al aire con tu micrófono</p>
                                <p className="text-[10px] text-gray-400">Cuando te aprueben, tu micro se activa como llamada en vivo.</p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (speakerStatus === 'requested') onCancelVoice?.();
                                        else onRequestVoice?.();
                                    }}
                                    disabled={requestingVoice || isSpeaker}
                                    className={`w-full py-2.5 rounded-xl text-xs font-black tracking-wider transition-all active:scale-[0.98] ${
                                        isSpeaker
                                            ? 'bg-emerald-600/80 text-white'
                                            : speakerStatus === 'requested'
                                                ? 'bg-blue-600 hover:bg-blue-500 text-white animate-pulse'
                                                : 'bg-gray-700 hover:bg-gray-600 text-white'
                                    } disabled:opacity-60`}
                                >
                                    {isSpeaker ? 'Micrófono activo (ya estás al aire)' : speakerStatus === 'requested' ? 'Cancelar solicitud' : 'Pedir entrar al aire'}
                                </button>
                            </div>
                        )}
                        {isHost && (
                            <div className="space-y-2">
                                <h5 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">Solicitudes reales de oyentes</h5>
                                {voiceRequests && voiceRequests.length > 0 ? voiceRequests.map((r: any) => {
                                    const userId = r.user_id as string;
                                    const displayName = r?.profiles?.nickname || `Oyente ${String(userId || '').slice(0, 6)}`;
                                    return (
                                        <div key={userId} className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-full bg-cyan-600/20 text-cyan-300 flex items-center justify-center text-[10px] font-bold">
                                                {(displayName || 'O').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-bold text-white truncate">{displayName}</p>
                                                <p className="text-[10px] text-gray-500">Solicita entrar al aire</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onApproveVoice?.(userId);
                                                    setOnAirSpeakers((prev) => prev.some((s) => s.userId === userId) ? prev : [...prev, { userId, name: displayName }]);
                                                }}
                                                className="bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black px-2.5 py-1.5 rounded-lg"
                                            >
                                                Conectar
                                            </button>
                                        </div>
                                    );
                                }) : (
                                    <p className="text-xs text-gray-600 text-center py-3">No hay solicitudes pendientes</p>
                                )}
                                {onAirSpeakers.length > 0 && (
                                    <div className="space-y-2 pt-1">
                                        <h5 className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Al aire ahora</h5>
                                        {onAirSpeakers.map((s) => (
                                            <div key={s.userId} className="bg-emerald-600/10 border border-emerald-500/30 rounded-xl p-2.5 flex items-center justify-between">
                                                <span className="text-xs font-bold text-emerald-300 truncate pr-2">{s.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onRevokeVoice?.(s.userId);
                                                        setOnAirSpeakers((prev) => prev.filter((x) => x.userId !== s.userId));
                                                    }}
                                                    className="bg-red-600 hover:bg-red-500 text-white text-[10px] font-black px-2.5 py-1 rounded-lg"
                                                >
                                                    Cortar
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                        {isHost && (
                            <div className="flex gap-2">
                                <input value={callerName} onChange={e => setCallerName(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addCaller()}
                                    placeholder="Nombre del invitado..."
                                    className="flex-1 bg-white/5 text-white text-xs rounded-lg px-3 py-2 border border-white/10" />
                                <button onClick={addCaller} className="bg-emerald-600 text-white p-2 rounded-lg">
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                        {callers.length > 0 ? callers.map(c => (
                            <div key={c.id} className={`bg-white/5 rounded-xl p-3 border flex items-center gap-3 ${c.status === 'onair' ? 'border-emerald-500 bg-emerald-500/10' : c.status === 'done' ? 'border-white/5 opacity-50' : 'border-white/10'}`}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${c.status === 'onair' ? 'bg-emerald-500 text-white animate-pulse' : 'bg-white/10 text-gray-400'}`}>
                                    {c.status === 'onair' ? <Headphones className="w-4 h-4" /> : <PhoneIncoming className="w-4 h-4" />}
                                </div>
                                <div className="flex-1">
                                    <p className="text-xs font-bold text-white">{c.name}</p>
                                    <p className="text-[10px] text-gray-500">
                                        {c.status === 'waiting' ? 'En espera' : c.status === 'onair' ? '🔴 Al aire' : 'Finalizado'}
                                    </p>
                                </div>
                                {isHost && c.status === 'waiting' && (
                                    <button onClick={() => setCallers(p => p.map(x => x.id === c.id ? { ...x, status: 'onair' } : x))}
                                        className="bg-emerald-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">
                                        Conectar
                                    </button>
                                )}
                                {isHost && c.status === 'onair' && (
                                    <button onClick={() => setCallers(p => p.map(x => x.id === c.id ? { ...x, status: 'done' } : x))}
                                        className="bg-red-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">
                                        Cortar
                                    </button>
                                )}
                            </div>
                        )) : (
                            <p className="text-xs text-gray-600 text-center py-8">No hay llamadas en cola</p>
                        )}

                        {/* Recording indicator */}
                        {isHost && (
                            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Disc3 className={`w-4 h-4 ${isRecording ? 'text-red-500 animate-spin' : 'text-gray-500'}`} />
                                        <span className="text-xs text-white font-bold">
                                            {isRecording ? `Grabando… ${fmtRec(recordTime)}` : 'Grabación (local)'}
                                        </span>
                                    </div>
                                    <button onClick={() => setIsRecording(!isRecording)}
                                        className={`text-[10px] font-bold px-3 py-1 rounded-lg ${isRecording ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}>
                                        {isRecording ? '⏹ Detener' : '⏺ Grabar'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                ) : tab === 'saludos' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Gift className="w-3 h-3" /> Saludos pagados
                        </h4>
                        <p className="text-[10px] text-gray-500">Los oyentes envían mensajes especiales</p>
                        {!isHost && (
                            <div className="bg-gradient-to-r from-emerald-600/15 to-cyan-600/10 border border-emerald-500/30 rounded-xl p-3 space-y-2.5">
                                <p className="text-[10px] text-emerald-300 font-bold uppercase tracking-wider">Enviar saludo con PocketCash</p>
                                <textarea
                                    value={viewerShoutoutText}
                                    onChange={(e) => setViewerShoutoutText(e.target.value)}
                                    maxLength={220}
                                    placeholder="Escribe tu saludo para leerlo al aire..."
                                    className="w-full min-h-[72px] bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-emerald-500/50"
                                />
                                <div className="flex items-center justify-between">
                                    <span className="text-[9px] text-gray-500">{viewerShoutoutText.length}/220</span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-gray-400 font-bold">Monto</span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            value={viewerShoutoutAmountInput}
                                            onChange={(e) => {
                                                const next = e.target.value.replace(/[^\d]/g, '').slice(0, 6);
                                                setViewerShoutoutAmountInput(next);
                                            }}
                                            onBlur={() => {
                                                const parsed = Number(viewerShoutoutAmountInput);
                                                if (!Number.isFinite(parsed) || parsed < 10) {
                                                    setViewerShoutoutAmountInput('10');
                                                } else {
                                                    setViewerShoutoutAmountInput(String(Math.round(parsed)));
                                                }
                                            }}
                                            className="w-24 bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-emerald-300 text-xs font-bold focus:outline-none focus:border-emerald-500/50"
                                        />
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    disabled={!viewerShoutoutText.trim() || !onCheckout || !Number.isFinite(Number(viewerShoutoutAmountInput)) || Number(viewerShoutoutAmountInput) < 10}
                                    onClick={() => {
                                        if (!onCheckout) return;
                                        const amount = Math.max(10, Math.round(Number(viewerShoutoutAmountInput) || 0));
                                        onCheckout({
                                            name: 'Saludo pagado (Podcast)',
                                            price: amount,
                                            description: viewerShoutoutText.trim(),
                                        });
                                        setViewerShoutoutText('');
                                        setViewerShoutoutAmountInput(String(amount));
                                    }}
                                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-50 disabled:grayscale text-white text-xs font-black tracking-wider transition-all active:scale-[0.98]"
                                >
                                    Enviar saludo pagado
                                </button>
                            </div>
                        )}
                        {shoutouts.length > 0 ? shoutouts.map(s => (
                            <div key={s.id} className={`bg-white/5 rounded-xl p-3 border ${s.status === 'queue' ? 'border-yellow-500/30' : 'border-white/5 opacity-50'}`}>
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-emerald-400">{s.name}</span>
                                    <span className="text-[10px] text-yellow-400 font-bold">${s.amount}</span>
                                </div>
                                <p className="text-xs text-white">{s.msg}</p>
                                {isHost && s.status === 'queue' && (
                                    <button onClick={() => {
                                        setReadShoutoutIds((prev) => prev.includes(s.id) ? prev : [...prev, s.id]);
                                        setShoutouts(p => p.map(x => x.id === s.id ? { ...x, status: 'read' } : x));
                                    }}
                                        className="mt-1.5 text-[10px] bg-emerald-600/20 text-emerald-400 px-2 py-0.5 rounded font-bold">
                                        ✓ Leído al aire
                                    </button>
                                )}
                            </div>
                        )) : (
                            <p className="text-xs text-gray-600 text-center py-8">No hay saludos aún</p>
                        )}
                    </>
                ) : tab === 'causa' ? (
                    <div className="space-y-4">
                        <h4 className={`text-xs font-bold uppercase flex items-center gap-1.5 ${brand.subtitleClass}`}>
                            <Heart className="w-3.5 h-3.5 shrink-0" /> Causa benéfica
                        </h4>
                        {isHost ? (
                            <>
                                <p className="text-[10px] text-gray-500 leading-relaxed">
                                    Configura qué verán los donantes en esta pestaña: la historia de tu causa y la meta en pesos mexicanos.
                                </p>
                                <label className="text-[10px] font-bold text-gray-400 block">Texto de la causa</label>
                                <textarea
                                    value={causaDraftText}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        setCausaDraftText(v);
                                        causaDraftRef.current = { text: v, goal: causaDraftGoal };
                                        schedulePersistHostCausaDraft();
                                    }}
                                    rows={5}
                                    maxLength={4000}
                                    placeholder="Ej.: Recaudamos fondos para el albergue…"
                                    className="w-full min-h-[100px] bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs placeholder-gray-600 focus:outline-none focus:border-rose-500/50 resize-y"
                                />
                                <label className="text-[10px] font-bold text-gray-400 block">Meta a recaudar (MXN)</label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={causaDraftGoal}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        setCausaDraftGoal(v);
                                        causaDraftRef.current = { text: causaDraftText, goal: v };
                                        schedulePersistHostCausaDraft();
                                    }}
                                    placeholder="Ej. 50000"
                                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm font-mono focus:outline-none focus:border-rose-500/50"
                                />
                                <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex items-start gap-2">
                                        <PanelBottom className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-[10px] font-bold text-white">Barra de meta en el video</p>
                                            <p className="text-[9px] text-gray-500 leading-snug">
                                                Activa o desactiva en vivo la barra animada abajo del stream (todos la ven al instante).
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={goalBarVisible}
                                        disabled={goalBarToggling}
                                        onClick={async () => {
                                            const next = !goalBarVisible;
                                            setGoalBarToggleErr(null);
                                            setGoalBarVisible(next);
                                            setGoalBarToggling(true);
                                            try {
                                                const { error } = await supabase
                                                    .from('live_sessions')
                                                    .update({ beneficencia_show_goal_bar: next })
                                                    .eq('id', sessionId);
                                                if (error) throw error;
                                                onBeneficenciaShowGoalBarChange?.(next);
                                            } catch (e: unknown) {
                                                setGoalBarVisible(!next);
                                                setGoalBarToggleErr(e instanceof Error ? e.message : 'No se pudo actualizar');
                                            } finally {
                                                setGoalBarToggling(false);
                                            }
                                        }}
                                        className={`shrink-0 relative h-7 w-12 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:opacity-50 ${
                                            goalBarVisible ? 'bg-rose-600' : 'bg-white/15'
                                        }`}
                                    >
                                        <span
                                            className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform ${
                                                goalBarVisible ? 'translate-x-5' : 'translate-x-0'
                                            }`}
                                        />
                                    </button>
                                </div>
                                {goalBarToggleErr && <p className="text-[10px] text-red-400">{goalBarToggleErr}</p>}
                                {causaSaveErr && <p className="text-[10px] text-red-400">{causaSaveErr}</p>}
                                <button
                                    type="button"
                                    disabled={causaSaving}
                                    onClick={async () => {
                                        setCausaSaveErr(null);
                                        setCausaSaving(true);
                                        try {
                                            const raw = causaDraftGoal.trim();
                                            const goalVal = raw === '' ? null : Number(raw);
                                            if (goalVal != null && (!Number.isFinite(goalVal) || goalVal < 0)) {
                                                setCausaSaveErr('Indica una meta válida o deja el campo vacío.');
                                                return;
                                            }
                                            const { error } = await supabaseLiveBrowser.from('live_sessions').update({
                                                beneficencia_cause_text: causaDraftText.trim() || null,
                                                beneficencia_goal_mxn: goalVal,
                                            }).eq('id', sessionId);
                                            if (error) throw error;
                                            try {
                                                sessionStorage.removeItem(benefCausaDraftKey(sessionId));
                                            } catch {
                                                /* noop */
                                            }
                                        } catch (e: unknown) {
                                            const msg = e instanceof Error ? e.message : 'No se pudo guardar';
                                            setCausaSaveErr(msg);
                                        } finally {
                                            setCausaSaving(false);
                                        }
                                    }}
                                    className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black tracking-wider transition-colors"
                                >
                                    {causaSaving ? 'Guardando…' : 'Guardar causa y meta'}
                                </button>
                            </>
                        ) : (
                            <div className="rounded-xl border border-rose-500/25 bg-rose-950/25 p-4 space-y-3">
                                {beneficenciaCauseText?.trim() ? (
                                    <p className="text-sm text-white/90 leading-relaxed whitespace-pre-wrap">{beneficenciaCauseText}</p>
                                ) : (
                                    <p className="text-xs text-gray-500 italic">El anfitrión aún no ha descrito la causa.</p>
                                )}
                                <div className="pt-3 border-t border-white/10">
                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Meta de recaudación</p>
                                    {beneficenciaGoalMxn != null && Number(beneficenciaGoalMxn) > 0 ? (
                                        <p className="text-2xl font-black text-rose-300 mt-1 tabular-nums">
                                            ${Number(beneficenciaGoalMxn).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}{' '}
                                            <span className="text-sm font-bold text-gray-500">MXN</span>
                                        </p>
                                    ) : (
                                        <p className="text-xs text-gray-500 mt-1">Sin meta publicada aún.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ) : tab === 'donores' ? (
                    <BeneficenciaDonorsLeaderboard
                        sessionId={sessionId}
                        layout="full"
                        hideAmounts={toolbarVariant === 'beneficencia' && !isHost}
                    />
                ) : tab === 'participants' ? (
                    <div className="h-full -m-3">
                        <ParticipantsPanelWithData
                            isHost={isHost}
                            sessionId={sessionId}
                            onClose={() => setTab('llamadas')}
                            onPromote={onPromote}
                            voiceRequests={voiceRequests}
                            onApproveVoice={onApproveVoice}
                        />
                    </div>
                ) : tab === 'gifts' && viewerGiftsSlot ? (
                    <div className="space-y-3 min-h-[min(320px,50vh)]">
                        {viewerGiftsSlot}
                    </div>
                ) : tab === 'acceso' ? (
                    <div className="space-y-3 min-h-[min(280px,45vh)]">
                        <HostAccessPanel sessionId={sessionId} isHost={isHost} />
                    </div>
                ) : tab === 'estudio' ? (
                    <div className="space-y-4">
                        {isHost &&
                            (toolbarVariant === 'beneficencia'
                                ? onShareBrowserTabAudioOnly || onStopScreenShare
                                : onShareBrowserTab || onShareDesktop || onShareBrowserTabAudioOnly || onStopScreenShare) && (
                            <div
                                className={`rounded-xl border p-3 space-y-2 ${
                                    toolbarVariant === 'beneficencia'
                                        ? 'border-rose-500/35 bg-gradient-to-br from-rose-500/10 to-transparent'
                                        : 'border-cyan-500/30 bg-gradient-to-br from-cyan-500/10 to-transparent'
                                }`}
                            >
                                <h4
                                    className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-2 ${
                                        toolbarVariant === 'beneficencia' ? 'text-rose-300' : 'text-cyan-400'
                                    }`}
                                >
                                    <AppWindow className="w-3.5 h-3.5" />
                                    {toolbarVariant === 'beneficencia'
                                        ? 'Audio de WhatsApp al público (sin mostrar ventana ni pestaña)'
                                        : 'Compartir al aire (WhatsApp Web, app de escritorio…)'}
                                </h4>
                                {toolbarVariant === 'beneficencia' ? (
                                    <>
                                        <p className="text-[9px] text-gray-400 leading-relaxed">
                                            El público <strong className="text-gray-300">solo escucha</strong> el audio de la pestaña (notas de voz y llamadas de WhatsApp Web).{' '}
                                            <strong className="text-gray-300">No ve tu pantalla ni la pestaña.</strong> En Chrome/Edge elige la pestaña de WhatsApp y activa{' '}
                                            <strong className="text-gray-300">«Compartir audio de la pestaña»</strong>. En Android suele funcionar con Chrome; en iPhone el sistema limita la captura — prueba Chrome o un PC.
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {onShareBrowserTabAudioOnly && (
                                                <button
                                                    type="button"
                                                    onClick={() => onShareBrowserTabAudioOnly()}
                                                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold transition-all border ${
                                                        screenShareMode === 'browser_audio'
                                                            ? 'bg-rose-600 border-rose-400 text-white ring-2 ring-rose-400/40'
                                                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                                                    }`}
                                                >
                                                    <AppWindow className="w-3.5 h-3.5" /> Solo audio (pestaña)
                                                </button>
                                            )}
                                            {screenShareMode && onStopScreenShare && (
                                                <button
                                                    type="button"
                                                    onClick={() => onStopScreenShare()}
                                                    className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold bg-red-600/90 border border-red-500/50 text-white hover:bg-red-500"
                                                >
                                                    <Square className="w-3.5 h-3.5" /> Detener audio
                                                </button>
                                            )}
                                        </div>
                                        {onShareBrowserTabAudioOnly && <MusicStreamingShareLinks variant={toolbarVariant} />}
                                    </>
                                ) : (
                                    <>
                                        <p className="text-[9px] text-gray-400 leading-relaxed">
                                            <strong className="text-emerald-200/90">Recomendado para WhatsApp:</strong> usa <strong className="text-gray-300">«Solo audio»</strong> — eliges pestaña (Web) o ventana (app Windows) y el público oye llamadas y notas sin ver tu pantalla.{' '}
                                            <strong className="text-gray-300">«Pestaña»</strong> comparte también la imagen de la pestaña; <strong className="text-gray-300">«Escritorio»</strong> muestra toda la pantalla. En <strong className="text-gray-300">Windows</strong> con Chrome/Edge, al elegir pantalla completa debes marcar <strong className="text-gray-300">«Compartir audio»</strong> o el público no oirá el sistema.
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {onShareBrowserTabAudioOnly && (
                                                <button
                                                    type="button"
                                                    onClick={() => onShareBrowserTabAudioOnly()}
                                                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold transition-all border ${
                                                        screenShareMode === 'browser_audio'
                                                            ? 'bg-emerald-600 border-emerald-400 text-white ring-2 ring-emerald-400/40'
                                                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                                                    }`}
                                                >
                                                    <AppWindow className="w-3.5 h-3.5" /> Solo audio (Web o app)
                                                </button>
                                            )}
                                            {onShareBrowserTab && (
                                                <button
                                                    type="button"
                                                    onClick={() => onShareBrowserTab()}
                                                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold transition-all border ${
                                                        screenShareMode === 'browser' || screenShareMode === 'window'
                                                            ? 'bg-emerald-600 border-emerald-400 text-white ring-2 ring-emerald-400/40'
                                                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                                                    }`}
                                                >
                                                    <AppWindow className="w-3.5 h-3.5" /> Pestaña + imagen
                                                </button>
                                            )}
                                            {onShareDesktop && (
                                                <button
                                                    type="button"
                                                    onClick={() => onShareDesktop()}
                                                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold transition-all border ${
                                                        screenShareMode === 'desktop'
                                                            ? 'bg-blue-600 border-blue-400 text-white ring-2 ring-blue-400/40'
                                                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                                                    }`}
                                                >
                                                    <Monitor className="w-3.5 h-3.5" /> Escritorio
                                                </button>
                                            )}
                                            {screenShareMode && onStopScreenShare && (
                                                <button
                                                    type="button"
                                                    onClick={() => onStopScreenShare()}
                                                    className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px] font-bold bg-red-600/90 border border-red-500/50 text-white hover:bg-red-500"
                                                >
                                                    <Square className="w-3.5 h-3.5" /> Detener
                                                </button>
                                            )}
                                        </div>
                                        {onShareBrowserTabAudioOnly && <MusicStreamingShareLinks variant={toolbarVariant} />}
                                    </>
                                )}
                            </div>
                        )}
                        <div className="text-center">
                            <h3 className="text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                <Plus className="w-3.5 h-3.5 text-cyan-400" />
                                Cámaras Adicionales
                            </h3>
                            <p className="text-gray-500 text-[8px] mt-0.5">Agrega cámaras QR flotantes</p>
                        </div>
                        <QRCameraManager sessionId={sessionId} compact />
                        <div className="h-px bg-white/10" />

                        {isHost && onBroadcastAV && (
                            <>
                                <h4 className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">📡 Qué transmites al aire</h4>
                                <p className="text-[9px] text-gray-500">Activa micrófono y/o cámara hacia los espectadores (LiveKit)</p>
                                <div className="grid grid-cols-1 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onBroadcastAV({ mic: true, cam: false })}
                                        className="w-full py-2.5 rounded-xl text-left px-3 text-xs font-bold bg-white/5 border border-white/10 hover:border-cyan-500/40 hover:bg-cyan-500/10 transition-all"
                                    >
                                        🎙 Solo voz (sin cámara)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onBroadcastAV({ mic: true, cam: true })}
                                        className="w-full py-2.5 rounded-xl text-left px-3 text-xs font-bold bg-white/5 border border-white/10 hover:border-emerald-500/40 hover:bg-emerald-500/10 transition-all"
                                    >
                                        🎥 Voz + cámara
                                    </button>
                                </div>
                                <div className="h-px bg-white/5" />
                            </>
                        )}
                        <DeviceSelector
                            sessionId={sessionId}
                            activeCameraId={activeCameraId}
                            onActiveCameraChange={onActiveCameraChange}
                        />
                        <div className="h-px bg-white/5" />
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
                                <div className="h-px bg-white/5" />
                            </>
                        )}
                        <h4 className="text-[10px] font-black text-orange-400 uppercase tracking-widest">📻 Logo del Show</h4>
                        <LogoUploader sessionId={sessionId} logoUrl={studioLogoUrl} onLogoChange={onStudioLogoChange} />
                        <div className="h-px bg-white/5" />

                        <h4 className="text-[10px] font-black text-orange-400 uppercase tracking-widest">🖼️ Fondo de Cámaras</h4>
                        <WallpaperUploader sessionId={sessionId} onWallpaperChange={onWallpaperChange} />
                        <div className="h-px bg-white/5" />

                        <h4 className="text-[10px] font-black text-orange-400 uppercase tracking-widest">🎤 Filtros de Voz</h4>
                        <div className="flex flex-col gap-2 mb-2 min-w-0">
                            <div className="w-full min-w-0">
                                <AudioEqualizer
                                    stream={localAudioStream ?? null}
                                    onProcessedStream={(s) => onProcessedAudioStream?.(s)}
                                    compact
                                    voiceVolume={isHost ? mixerVoiceVolume : undefined}
                                    voiceMuted={isHost ? mixerVoiceMuted : undefined}
                                    onVoiceVolumeChange={isHost ? onMixerVoiceVolume : undefined}
                                    hideVoiceOutputSlider={isHost && !!onMixerVoiceVolume}
                                />
                            </div>
                            <div className="flex justify-end shrink-0">
                                <button
                                    type="button"
                                    onClick={() => onToggleMonitoring?.()}
                                    className={`p-2.5 rounded-xl transition-all ${isMonitoring ? 'bg-orange-600 text-white animate-pulse' : 'bg-white/5 text-gray-500 hover:bg-white/10'}`}
                                    title="Monitoreo (escucharte a ti mismo)"
                                    aria-pressed={isMonitoring}
                                    aria-label="Monitoreo: escucharte a ti mismo"
                                >
                                    <Headphones className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-orange-400 uppercase tracking-widest">🖼️ Filtros de Imagen</h4>
                        <VideoFilters onFilterChange={(filter) => onVideoFilterChange?.(filter)} />
                        {/* YouTube al Aire oculto por el momento */}
                        {false && (
                        <>
                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-orange-400 uppercase tracking-widest">📺 YouTube al Aire</h4>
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
                                className="w-full bg-white/5 text-white text-xs rounded-lg px-3 py-2 border border-white/10"
                            />
                            {youtubeVideoId && (
                                <button
                                    type="button"
                                    onClick={() => onToggleYouTubeOnlyAudio?.()}
                                    className={`w-full py-2 rounded-lg text-xs font-bold transition-all ${isYouTubeOnlyAudio ? 'bg-orange-600 text-white' : 'bg-white/10 text-gray-300 hover:bg-white/20'}`}
                                >
                                    {isYouTubeOnlyAudio ? '🎧 Solo audio YouTube (sin video del reproductor)' : '📺 YouTube: video + audio en el reproductor'}
                                </button>
                            )}
                        </div>
                        </>
                        )}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
