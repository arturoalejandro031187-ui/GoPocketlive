'use client';

/**
 * LiveTikTokViewer — UI de visualización de lives para navegadores móviles (iOS / Android).
 * 
 * Estrategia de reproducción:
 *   1. Intenta WHEP (WebRTC) directo con RTCPeerConnection nativo (tiempo real, 0 latencia).
 *   2. Si WHEP falla o el navegador no lo soporta → fallback a HLS via <video> con el URL
 *      del egress del live (latencia ~8-12 s, pero siempre funciona en Safari iOS).
 * 
 * Token: el viewer usa un AccessToken de LiveKit con `canSubscribe: true` y `canPublish: false`,
 * firmado en el servidor (endpoint /api/live/whep-token). TTL corto: 4 horas.
 * Esto es diferente al token del HOST (que lleva canPublish: true).
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Eye, Heart, Send, Gift, Radio, AlertTriangle, Volume2, VolumeX, Mic, Camera, Cast } from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface SessionData {
    id: string;
    title: string;
    status: string;
    host_id: string;
    viewer_count: number;
    egress_hls_url: string | null;
    started_at: string | null;
    broadcast_mode: string | null;
    profiles: {
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    } | null;
}

interface ChatMessage {
    id: string;
    message: string;
    created_at: string;
    user_id: string | null;
    profiles: {
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    } | null;
}

type StreamMode = 'idle' | 'connecting-whep' | 'whep' | 'hls' | 'error';
const QUICK_CHAT_EMOJIS = ['😀', '😂', '😍', '❤️', '🔥', '👏', '🎉', '🙏', '💯', '🎁'];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** URL del thumbail por convención del servidor LiveKit */
function thumbUrl(sessionId: string) {
    return `https://livekit.gopocket.com.mx/thumbs/${sessionId}.jpg`;
}

/** "hace 5 min" */
function elapsed(iso: string | null): string {
    if (!iso) return 'En vivo';
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (!Number.isFinite(m) || m < 0) return 'En vivo';
    if (m < 1) return 'En vivo ahora';
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h`;
}

/** Nombre del host */
function hostName(s: SessionData): string {
    return s.profiles?.nickname || s.profiles?.full_name || 'Streamer';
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

function isGiftVideoMediaUrl(url: string): boolean {
    const path = url.split('?')[0].toLowerCase();
    return path.endsWith('.webm') || path.endsWith('.mp4') || path.endsWith('.mov') || path.endsWith('.m4v');
}

/** ID estable por pestaña/sesión para deduplicar vistas en iOS/Android */
function getViewerId(sessionId: string): string {
    const key = `live_mobile_viewer_id_${sessionId}`;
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
    try {
        const existing = sessionStorage.getItem(key);
        if (existing) return existing;
        const created = createUuid();
        sessionStorage.setItem(key, created);
        return created;
    } catch {
        return createUuid();
    }
}

// ─── WHEP connect ─────────────────────────────────────────────────────────────

/**
 * Intenta conectar vía WHEP a LiveKit. Devuelve el RTCPeerConnection si tiene éxito.
 * Nota: la URL y cabeceras exactas dependen de la versión de tu servidor LiveKit.
 * LiveKit >= 1.5 expone WHEP en: wss://<host>/whep?access_token=<jwt>
 * Pero la negociación HTTP usa POST https://<host>/whep (Content-Type: application/sdp).
 */
async function connectWhep(
    sessionId: string,
    token: string,
    videoEl: HTMLVideoElement,
    onConnected: () => void,
    onFailed: () => void,
): Promise<RTCPeerConnection | null> {
    const LIVEKIT_HTTP = 'https://livekit.gopocket.com.mx';

    try {
        const pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });

        // Añadir tracks de recepción para video y audio
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        // Cuando llega el stream remoto, enlazar al <video>
        const remoteStream = new MediaStream();
        pc.ontrack = (evt) => {
            evt.streams[0]?.getTracks().forEach(t => remoteStream.addTrack(t));
            videoEl.srcObject = remoteStream;
            videoEl.play().catch(() => {});
            onConnected();
        };

        // Crear oferta SDP local
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        // POST al endpoint WHEP de LiveKit
        // LiveKit soporta el token como header "Authorization: Bearer <token>"
        // o como query param ?access_token=<token>. Probamos header primero.
        const whepUrl = `${LIVEKIT_HTTP}/whep?room=${encodeURIComponent(sessionId)}&access_token=${encodeURIComponent(token)}`;
        const resp = await fetchWithTimeout(whepUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/sdp',
                'Authorization': `Bearer ${token}`,
            },
            body: offer.sdp,
        });

        if (!resp.ok) {
            console.warn('[WHEP] HTTP error:', resp.status, await resp.text());
            pc.close();
            onFailed();
            return null;
        }

        const answerSdp = await resp.text();
        await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

        return pc;
    } catch (err) {
        console.warn('[WHEP] Connection error:', err);
        onFailed();
        return null;
    }
}

import LiveGiftPanel from './LiveGiftPanel';
import { AccessGateOverlay } from './AccessGateOverlay';

// ─── Componente principal ─────────────────────────────────────────────────────

export default function LiveTikTokViewer({ sessionId }: { sessionId: string }) {
    const [session, setSession] = useState<SessionData | null>(null);
    const [loading, setLoading] = useState(true);
    const [streamMode, setStreamMode] = useState<StreamMode>('idle');
    const [viewerCount, setViewerCount] = useState(0);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [chatInput, setChatInput] = useState('');
    const [sending, setSending] = useState(false);
    const [reactions, setReactions] = useState<{ id: number; emoji: string }[]>([]);
    const [giftOpen, setGiftOpen] = useState(false);
    const [userToken, setUserToken] = useState<string | null>(null);
    // Arrancamos en mute para respetar autoplay policies y evitar pantalla negra.
    const [isSoundOn, setIsSoundOn] = useState(false);
    const [showEmojiRow, setShowEmojiRow] = useState(false);
    const [giftVideoQueue, setGiftVideoQueue] = useState<{ id: string; src: string }[]>([]);
    const [hasVideoFrame, setHasVideoFrame] = useState(false);
    const [accessDenied, setAccessDenied] = useState<{ accessType: 'code' | 'approval' | 'invitation'; accessStatus: 'none' | 'pending' | 'rejected' | 'unauthenticated' | 'approved'; } | null>(null);
    const [retryAccess, setRetryAccess] = useState(0);

    const videoRef = useRef<HTMLVideoElement>(null);
    const pcRef = useRef<RTCPeerConnection | null>(null);
    const hlsRef = useRef<any>(null);
    const chatEndRef = useRef<HTMLDivElement>(null);
    const viewerIdRef = useRef('');
    const seenGiftVideoIdsRef = useRef<Set<string>>(new Set());

    // ── Auth — usa el cliente de auth (no el de live data) ───────────────────
    useEffect(() => {
        // supabase = cliente del proyecto auth (donde el usuario inició sesión)
        // supabaseLiveBrowser puede ser un proyecto separado sin auth
        supabase.auth.getSession().then(({ data }) => {
            setUserToken(data.session?.access_token ?? null);
        });
        // Escuchar cambios de sesión (login/logout)
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setUserToken(session?.access_token ?? null);
        });
        return () => subscription.unsubscribe();
    }, []);

    // ── Cargar datos de la sesión ──────────────────────────────────────────────
    useEffect(() => {
        let gone = false;
        (async () => {
            try {
                // 1. Verificar acceso al live (códigos, aprobaciones)
                const accessRes = await fetchWithTimeout(`/api/live/access?session_id=${encodeURIComponent(sessionId)}&_ts=${Date.now()}`);
                const accessData = await accessRes.json().catch(() => ({ hasAccess: false, status: 'error' }));
                
                if (!gone && !accessData.hasAccess && accessData.status !== 'public') {
                    setAccessDenied({
                        accessType: (accessData.accessType as any) || 'code',
                        accessStatus: (accessData.status as any) || 'none'
                    });
                    setLoading(false);
                    return; // Detenemos la carga si no hay acceso
                }

                // 2. Cargar sesión principal
                const res = await fetchWithTimeout(
                    `/api/viewers?session_id=${encodeURIComponent(sessionId)}&_ts=${Date.now()}`,
                    { cache: 'no-store' },
                );
                const apiData = await res.json();
                if (!gone && apiData.ok) {
                    // Ahora sí obtener el resto de campos vía Supabase live (perfiles)
                    const { data } = await supabaseLiveBrowser
                        .from('live_sessions')
                        .select('id,title,status,host_id,viewer_count,egress_hls_url,started_at,broadcast_mode,profiles(full_name,nickname,avatar_url)')
                        .eq('id', sessionId)
                        .single();
                    if (!gone) {
                        if (data) {
                            // Priorizar datos de la API (más fiables) sobre Supabase client
                            const merged = {
                                ...data,
                                status: apiData.status || data.status,
                                egress_hls_url: apiData.egress_hls_url || data.egress_hls_url,
                                viewer_count: apiData.viewer_count ?? data.viewer_count ?? 0,
                            } as SessionData;
                            setSession(merged);
                            setViewerCount(merged.viewer_count || 0);
                        } else {
                            // Supabase client falló (400 del DB incorrecto) → usar solo API data
                            setSession({
                                id: sessionId,
                                title: 'En vivo',
                                status: apiData.status || 'live',
                                host_id: '',
                                viewer_count: apiData.viewer_count ?? 0,
                                egress_hls_url: apiData.egress_hls_url ?? null,
                                started_at: null,
                                broadcast_mode: null,
                                profiles: null,
                            });
                            setViewerCount(apiData.viewer_count ?? 0);
                        }
                    }
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_live_tiktok_session_load_error' });
            }
            if (!gone) setLoading(false);
        })();

        // Polling de viewer count cada 10s (supabaseLiveBrowser falla en proyecto separado)
        const pollViewers = async () => {
            if (gone) return;
            try {
                const r = await fetchWithTimeout(
                    `/api/viewers?session_id=${encodeURIComponent(sessionId)}&_ts=${Date.now()}`,
                    { cache: 'no-store' },
                );
                const d = await r.json();
                if (!gone && typeof d.viewer_count === 'number') setViewerCount(d.viewer_count);
            } catch { /* silencioso */ }
        };
        void pollViewers();
        const viewerInterval = setInterval(pollViewers, 3000);
        const onVisible = () => {
            if (document.visibilityState === 'visible') void pollViewers();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            gone = true;
            clearInterval(viewerInterval);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [sessionId, retryAccess]);

    useEffect(() => {
        viewerIdRef.current = getViewerId(sessionId);
    }, [sessionId]);

    // ── Chat: carga inicial + polling cada 4s (supabaseLiveBrowser falla en DB separado) ──
    useEffect(() => {
        let gone = false;
        const seenIds = new Set<string>();

        const fetchChat = async () => {
            if (gone) return;
            try {
                const r = await fetchWithTimeout(
                    `/api/live/chat?session_id=${encodeURIComponent(sessionId)}&limit=50&_ts=${Date.now()}`,
                    { cache: 'no-store' },
                );
                const d = await r.json();
                if (!gone && Array.isArray(d.messages)) {
                    const newMsgs = (d.messages as ChatMessage[]).filter((m) => !seenIds.has(m.id));
                    if (newMsgs.length > 0) {
                        newMsgs.forEach((m) => seenIds.add(m.id));
                        setMessages((prev) => {
                            const merged = [...prev];
                            for (const m of newMsgs) {
                                if (!merged.find((x) => x.id === m.id)) merged.push(m);
                            }
                            return merged.slice(-50);
                        });
                    }
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_live_tiktok_chat_load_error' });
            }
        };

        void fetchChat();
        const chatInterval = setInterval(fetchChat, 4_000);
        return () => { gone = true; clearInterval(chatInterval); };
    }, [sessionId]);

    // ── Auto-scroll chat ───────────────────────────────────────────────────────
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const cleanupPlayback = useCallback(() => {
        pcRef.current?.close();
        pcRef.current = null;
        if (hlsRef.current) {
            hlsRef.current.destroy();
            hlsRef.current = null;
        }
        if (videoRef.current) {
            try {
                videoRef.current.pause();
                videoRef.current.removeAttribute('src');
                videoRef.current.srcObject = null;
                videoRef.current.load();
            } catch {
                // noop
            }
        }
    }, []);

    // ── Iniciar reproducción ───────────────────────────────────────────────────
    const startStream = useCallback(async () => {
        if (!session || !videoRef.current) return;
        setHasVideoFrame(false);
        setStreamMode('connecting-whep');
        cleanupPlayback();

        // Desbloqueo forzado para iOS Safari: llamar a play() en el mismo hilo del clic
        videoRef.current.play().catch(() => {});

        // Obtener token de viewer (canSubscribe: true, canPublish: false)
        let viewerToken: string | null = null;
        try {
            const res = await fetchWithTimeout(`/api/live/whep-token?session_id=${encodeURIComponent(sessionId)}`);
            const json = await res.json();
            viewerToken = json.token ?? null;
        } catch {
            viewerToken = null;
        }

        // Intentar WHEP si el browser lo soporta y tenemos token
        if (viewerToken && typeof RTCPeerConnection !== 'undefined') {
            const pc = await connectWhep(
                sessionId,
                viewerToken,
                videoRef.current,
                () => setStreamMode('whep'),     // éxito
                () => {                           // fallo → HLS
                    setStreamMode('hls');
                    startHlsFallback();
                },
            );
            if (pc) pcRef.current = pc;
        } else {
            // Sin soporte WebRTC o sin token: ir directo a HLS
            setStreamMode('hls');
            startHlsFallback();
        }
    }, [session, sessionId, cleanupPlayback]);

    /** Fallback: HLS vía el egress de LiveKit o el proxy */
    const startHlsFallback = useCallback(async () => {
        if (!videoRef.current || !session) return;
        const video = videoRef.current;
        pcRef.current?.close();
        pcRef.current = null;
        if (hlsRef.current) {
            hlsRef.current.destroy();
            hlsRef.current = null;
        }
        const baseHls = session.egress_hls_url
            || `https://livekit.gopocket.com.mx/live/${sessionId}/index.m3u8`;
        const sep = baseHls.includes('?') ? '&' : '?';
        const hlsSrc = `${baseHls}${sep}_ts=${Date.now()}`;
        const canNative = !!video.canPlayType('application/vnd.apple.mpegurl');

        if (canNative) {
            video.src = hlsSrc;
            video.load();
            video.play().catch(() => {});
            return;
        }

        try {
            const mod = await import('hls.js');
            const Hls = mod.default;
            if (!Hls.isSupported()) {
                video.src = hlsSrc;
                video.load();
                video.play().catch(() => {});
                return;
            }
            const hls = new Hls({
                lowLatencyMode: true,
                liveDurationInfinity: true,
                maxBufferLength: 15,
                backBufferLength: 30,
            });
            hlsRef.current = hls;
            hls.loadSource(hlsSrc);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                video.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_: unknown, data: { fatal?: boolean }) => {
                if (!data?.fatal) return;
                try {
                    hls.destroy();
                } catch {
                    // noop
                }
                if (hlsRef.current === hls) hlsRef.current = null;
                video.src = hlsSrc;
                video.load();
                video.play().catch(() => {});
            });
        } catch {
            video.src = hlsSrc;
            video.load();
            video.play().catch(() => {});
        }
    }, [session, sessionId]);

    // Limpiar WebRTC al desmontar
    useEffect(() => {
        return () => { cleanupPlayback(); };
    }, [cleanupPlayback]);

    // ── Tracking de vistas en móviles (join + heartbeat + leave) ──────────────
    useEffect(() => {
        if (!sessionId) return;
        let stopped = false;
        const viewerId = viewerIdRef.current || getViewerId(sessionId);
        viewerIdRef.current = viewerId;

        const postViewerAction = async (action: 'join' | 'heartbeat' | 'leave') => {
            try {
                const res = await fetchWithTimeout('/api/viewers', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        session_id: sessionId,
                        action,
                        viewer_id: viewerId,
                    }),
                });
                const data = await res.json().catch(() => ({} as { viewer_count?: number }));
                if (!stopped && typeof data.viewer_count === 'number') {
                    setViewerCount(data.viewer_count);
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_live_tiktok_viewer_ping_error' });
            }
        };

        const sendLeaveBeacon = () => {
            const payload = JSON.stringify({
                session_id: sessionId,
                action: 'leave',
                viewer_id: viewerId,
            });
            if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                const blob = new Blob([payload], { type: 'application/json' });
                navigator.sendBeacon('/api/viewers', blob);
                return;
            }
            void postViewerAction('leave');
        };

        void postViewerAction('join');
        void postViewerAction('heartbeat');
        const heartbeatId = setInterval(() => { void postViewerAction('heartbeat'); }, 25_000);

        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') void postViewerAction('heartbeat');
        };
        const onPageHide = () => sendLeaveBeacon();

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);

        return () => {
            stopped = true;
            clearInterval(heartbeatId);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('pagehide', onPageHide);
            sendLeaveBeacon();
        };
    }, [sessionId]);

    // ── Gift videos (host y espectador) ───────────────────────────────────────
    useEffect(() => {
        if (!sessionId) return;
        let stopped = false;
        let initialized = false;
        const seenIds = new Set<string>();

        const enqueueGiftVideo = (id: string, src?: string | null) => {
            if (!src || !isGiftVideoMediaUrl(src)) return;
            if (seenGiftVideoIdsRef.current.has(id)) return;
            seenGiftVideoIdsRef.current.add(id);
            setGiftVideoQueue((q) => [...q, { id, src }]);
        };

        const pollGifts = async () => {
            if (stopped) return;
            try {
                const res = await fetchWithTimeout(`/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
                const data = await res.json().catch(() => ({} as { ok?: boolean; gifts?: any[] }));
                if (!data?.ok || !Array.isArray(data.gifts)) return;

                if (!initialized) {
                    data.gifts.forEach((g: any) => {
                        if (g?.id) seenIds.add(String(g.id));
                    });
                    initialized = true;
                    return;
                }

                const ordered = [...data.gifts].reverse();
                for (const g of ordered) {
                    const gid = String(g?.id || '');
                    if (!gid || seenIds.has(gid)) continue;
                    seenIds.add(gid);
                    enqueueGiftVideo(gid, typeof g?.mediaUrl === 'string' ? g.mediaUrl : null);
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_live_tiktok_gifts_load_error' });
            }
        };

        void pollGifts();
        const id = setInterval(pollGifts, 1500);
        return () => { stopped = true; clearInterval(id); };
    }, [sessionId]);

    // ── Bocina local del reproductor (SVG) ────────────────────────────────────
    useEffect(() => {
        if (!videoRef.current) return;
        videoRef.current.muted = !isSoundOn;
        videoRef.current.play().catch(() => { });
    }, [isSoundOn, streamMode]);

    // Watchdog: si no llega frame, forzar fallback HLS/reintento para evitar pantalla negra.
    useEffect(() => {
        if (streamMode === 'idle' || !session) return;
        if (hasVideoFrame) return;
        const id = window.setTimeout(() => {
            setStreamMode('hls');
            startHlsFallback();
        }, 3200);
        return () => window.clearTimeout(id);
    }, [streamMode, hasVideoFrame, session, startHlsFallback]);

    // ── Enviar mensaje de chat (via API propia — supabaseLiveBrowser falla en DB separado) ──
    const sendMessage = async () => {
        const msg = chatInput.trim();
        if (!msg || sending) return;
        setSending(true);
        setChatInput('');
        try {
            const res = await fetchWithTimeout('/api/live/chat', {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    ...(userToken ? { authorization: `Bearer ${userToken}` } : {}),
                },
                body: JSON.stringify({ session_id: sessionId, message: msg }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({} as { error?: string }));
                if (res.status === 401 || res.status === 403) {
                    alert(data.error || 'Inicia sesión para enviar mensajes');
                } else {
                    alert(data.error || 'No se pudo enviar el mensaje');
                }
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_live_tiktok_chat_send_error' });
        }
        setSending(false);
    };

    // ── Reacción flotante (TikTok style) ──────────────────────────────────────
    const sendReaction = (emoji: string) => {
        const id = Date.now();
        setReactions(prev => [...prev, { id, emoji }]);
        setTimeout(() => setReactions(prev => prev.filter(r => r.id !== id)), 2200);
    };

    // ── Render ─────────────────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-10 h-10 border-3 border-red-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-white/60 text-sm font-medium">Conectando al live…</span>
                </div>
            </div>
        );
    }

    if (accessDenied) {
        return (
            <AccessGateOverlay
                sessionId={sessionId}
                accessType={accessDenied.accessType}
                accessStatus={accessDenied.accessStatus}
                sessionTitle={session?.title}
                onAccessGranted={() => {
                    setAccessDenied(null);
                    setLoading(true);
                    setRetryAccess(c => c + 1);
                }}
            />
        );
    }

    const isSessionLive = session?.status === 'live' || session?.status === 'active';

    if (!session || !isSessionLive) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center text-white">
                <div className="flex flex-col items-center gap-4 px-6 text-center">
                    <Radio className="w-12 h-12 text-gray-600" />
                    <h2 className="text-lg font-bold">El live ha terminado</h2>
                    <p className="text-gray-400 text-sm">Esta transmisión ya no está activa</p>
                    <a href="/" className="mt-2 bg-red-600 text-white px-6 py-2.5 rounded-full text-sm font-bold">
                        Ver otros lives
                    </a>
                </div>
            </div>
        );
    }

    const name = hostName(session);
    const avatarSrc = session.profiles?.avatar_url;
    const initial = name[0]?.toUpperCase() ?? 'L';

    return (
        <div className="fixed inset-0 bg-black overflow-hidden touch-none select-none"
            style={{ fontFamily: '-apple-system, system-ui, sans-serif' }}>

            {/* ── Video / Stream ─────────────────────────────────────────────── */}
            <video
                ref={videoRef}
                className="absolute inset-0 w-full h-full object-cover"
                autoPlay
                playsInline
                muted={!isSoundOn || streamMode === 'idle'}
                poster={thumbUrl(sessionId)}
                onLoadedData={() => setHasVideoFrame(true)}
                onPlaying={() => setHasVideoFrame(true)}
                onError={() => {
                    setHasVideoFrame(false);
                    setStreamMode('hls');
                    startHlsFallback();
                }}
                style={{ display: streamMode === 'idle' ? 'none' : 'block' }}
            />

            {/* Poster antes de que empiece o si aún no hay frame (evita pantalla negra) */}
            {(streamMode === 'idle' || !hasVideoFrame) && (
                <img
                    src={thumbUrl(sessionId)}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover"
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
            )}

            {/* Gradiente para legibilidad del chat */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

            {/* ── Overlay superior: info del host ───────────────────────────── */}
            <div className="absolute top-0 left-0 right-0 p-4 flex items-center gap-3 z-40">
                {/* Avatar host */}
                <div className="relative">
                    {avatarSrc
                        ? <img src={avatarSrc} alt="" className="w-10 h-10 rounded-full object-cover border-2 border-red-500" />
                        : <div className="w-10 h-10 rounded-full bg-red-600 border-2 border-red-500 flex items-center justify-center text-white font-bold text-sm">{initial}</div>
                    }
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-red-500 rounded-full border-2 border-black animate-pulse" />
                </div>

                <div className="flex-1 min-w-0">
                    <p className="text-white font-bold text-sm truncate">{name}</p>
                    <p className="text-red-400 text-xs font-semibold">
                        ● EN VIVO · {elapsed(session.started_at)}
                    </p>
                </div>

                {/* Espectadores */}
                <div className="flex items-center gap-1.5 bg-black/40 backdrop-blur-sm rounded-full px-3 py-1.5">
                    <Eye className="w-3.5 h-3.5 text-white" />
                    <span className="text-white text-xs font-bold">
                        {viewerCount > 999 ? `${(viewerCount / 1000).toFixed(1)}K` : Math.max(0, Number(viewerCount || 0))}
                    </span>
                </div>
            </div>

            {/* Badge fijo de viewers (extra robusto en navegadores móviles con notch/UI overlays) */}
            <div className="fixed top-4 right-4 z-[60] flex items-center gap-1.5 bg-black/55 backdrop-blur-sm rounded-full px-3 py-1.5 border border-white/15">
                <Eye className="w-3.5 h-3.5 text-white" />
                <span className="text-white text-xs font-bold">
                    {viewerCount > 999 ? `${(viewerCount / 1000).toFixed(1)}K` : Math.max(0, Number(viewerCount || 0))}
                </span>
            </div>

            {/* ── Botón de Reproducir (si todavía no inició) ────────────────── */}
            {streamMode === 'idle' && (
                <div className="absolute inset-0 flex items-center justify-center z-20">
                    <button
                        onClick={startStream}
                        className="flex flex-col items-center gap-3"
                    >
                        <div className="w-20 h-20 rounded-full bg-red-600/90 backdrop-blur-sm flex items-center justify-center shadow-2xl shadow-red-900/60 active:scale-95 transition-transform">
                            <svg className="w-8 h-8 text-white fill-white ml-1.5" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z" />
                            </svg>
                        </div>
                        <span className="text-white font-bold text-sm bg-black/40 backdrop-blur-sm px-4 py-1.5 rounded-full">
                            Ver en vivo
                        </span>
                    </button>
                </div>
            )}

            {/* ── Conectando indicator ──────────────────────────────────────── */}
            {streamMode === 'connecting-whep' && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2">
                    <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-white/80 text-xs font-medium">Conectando…</span>
                </div>
            )}

            {/* Fallback HLS badge */}
            {streamMode === 'hls' && (
                <div className="absolute top-16 right-4 z-20 flex items-center gap-1.5 bg-black/50 backdrop-blur-sm rounded-full px-2.5 py-1 text-[10px] text-white/60 font-medium">
                    <AlertTriangle className="w-3 h-3 text-yellow-400" />
                    Modo estándar
                </div>
            )}

            {/* ── Reacciones flotantes TikTok ───────────────────────────────── */}
            <div className="absolute bottom-36 right-4 z-20 flex flex-col-reverse gap-1 pointer-events-none" style={{ minHeight: 120 }}>
                {reactions.map(r => (
                    <div key={r.id}
                        className="text-2xl animate-bounce"
                        style={{ animation: 'floatUp 2.2s ease-out forwards' }}
                    >
                        {r.emoji}
                    </div>
                ))}
            </div>

            {/* ── Overlay video de regalo transparente ─────────────────────── */}
            {giftVideoQueue[0] && (
                <div className="fixed inset-0 z-[90] pointer-events-none flex items-center justify-center">
                    <video
                        src={giftVideoQueue[0].src}
                        autoPlay
                        muted
                        playsInline
                        className="max-h-[88vh] w-auto max-w-[min(95vw,520px)] object-contain [mix-blend-mode:normal]"
                        style={{ filter: 'drop-shadow(0 12px 30px rgba(0,0,0,0.45))', backgroundColor: 'transparent' }}
                        onEnded={() => setGiftVideoQueue((q) => q.slice(1))}
                        onError={() => setGiftVideoQueue((q) => q.slice(1))}
                    />
                </div>
            )}

            {/* ── Chat flotante ─────────────────────────────────────────────── */}
            <div className="absolute bottom-24 left-0 right-16 z-10 px-3 flex flex-col gap-1 max-h-52 overflow-hidden">
                {messages.slice(-12).map(msg => {
                    const uname = msg.profiles?.nickname || msg.profiles?.full_name || 'Usuario';
                    return (
                        <div key={msg.id} className="flex items-start gap-1.5">
                            <span className="text-[11px] font-bold text-white/80 shrink-0">{uname}:</span>
                            <span className="text-[11px] text-white leading-tight break-words">{msg.message}</span>
                        </div>
                    );
                })}
                <div ref={chatEndRef} />
            </div>

            {/* ── Controles inferiores ──────────────────────────────────────── */}
            <div className="absolute bottom-0 left-0 right-0 z-20 px-3 pb-6 pt-3 flex items-center gap-2"
                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 100%)' }}>

                {/* Input de chat */}
                <div className="flex-1 flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-full px-4 py-2.5">
                    <button
                        type="button"
                        onClick={() => setShowEmojiRow((v) => !v)}
                        className="text-white/85 text-sm leading-none"
                        title="Emojis"
                    >
                        😊
                    </button>
                    <input
                        type="text"
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') sendMessage(); }}
                        placeholder="Escribe algo…"
                        maxLength={200}
                        className="flex-1 bg-transparent text-white placeholder-white/50 text-sm outline-none"
                        style={{ minWidth: 0 }}
                    />
                    {chatInput.trim() && (
                        <button onClick={sendMessage} disabled={sending}>
                            <Send className="w-4 h-4 text-white" />
                        </button>
                    )}
                </div>

                {/* Bocina (SVG) */}
                <button
                    onClick={() => setIsSoundOn((v) => !v)}
                    className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center text-lg active:scale-90 transition-transform"
                    title={isSoundOn ? 'Silenciar audio' : 'Activar audio'}
                >
                    {isSoundOn ? <Volume2 className="w-5 h-5 text-white" /> : <VolumeX className="w-5 h-5 text-white" />}
                </button>

                {/* Reacciones rápidas (SVG) */}
                <button
                    onClick={() => sendReaction('❤️')}
                    className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center text-lg active:scale-90 transition-transform"
                    title="Enviar corazón"
                >
                    <Heart className="w-5 h-5 text-white" />
                </button>
                <button
                    onClick={() => sendReaction('🎤')}
                    className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center text-lg active:scale-90 transition-transform"
                    title="Enviar micrófono"
                >
                    <Mic className="w-5 h-5 text-white" />
                </button>
                <button
                    onClick={() => sendReaction('📷')}
                    className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center text-lg active:scale-90 transition-transform"
                    title="Enviar cámara"
                >
                    <Camera className="w-5 h-5 text-white" />
                </button>
                <button
                    onClick={async (e) => {
                        e.stopPropagation();
                        const el = videoRef.current as any;
                        if (!el) return;
                        if (el.remote) {
                            try { await el.remote.prompt(); }
                            catch (err: any) {
                                if (err.name !== 'NotAllowedError') alert('No se encontraron TVs o dispositivos Cast en tu red Wi-Fi.');
                            }
                        } else if (el.webkitShowPlaybackTargetPicker) {
                            el.webkitShowPlaybackTargetPicker();
                        } else {
                            alert('Compartir a TV no está soportado en tu navegador actual.');
                        }
                    }}
                    className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center text-lg active:scale-90 transition-transform"
                    title="Transmitir a TV"
                >
                    <Cast className="w-5 h-5 text-white" />
                </button>

                {/* Regalos */}
                <button
                    onClick={() => {
                        if (!userToken) { alert('Inicia sesión para enviar un regalo'); return; }
                        setGiftOpen(true);
                    }}
                    className="w-11 h-11 rounded-full bg-[#E91E63] flex items-center justify-center shadow-lg shadow-pink-900/40 active:scale-90 transition-transform"
                >
                    <Gift className="w-5 h-5 text-white" />
                </button>
            </div>

            {showEmojiRow && (
                <div className="absolute bottom-[88px] left-3 right-3 z-20 rounded-2xl bg-black/55 backdrop-blur-md px-3 py-2.5 border border-white/10">
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                        {QUICK_CHAT_EMOJIS.map((emoji) => (
                            <button
                                key={emoji}
                                type="button"
                                onClick={() => setChatInput((prev) => `${prev}${emoji}`)}
                                className="text-xl leading-none active:scale-90 transition-transform"
                                title={`Agregar ${emoji}`}
                            >
                                {emoji}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Modal de regalos */}
            <LiveGiftPanel
                open={giftOpen}
                onClose={() => setGiftOpen(false)}
                sessionId={sessionId}
                hostId={session.host_id}
                recipientName={name}
                token={userToken}
            />

            {/* Estilos para la animación de los emojis flotantes */}
            <style>{`
                @keyframes floatUp {
                    0% { opacity: 1; transform: translateY(0) scale(1); }
                    80% { opacity: 0.8; }
                    100% { opacity: 0; transform: translateY(-80px) scale(1.4); }
                }
            `}</style>
        </div>
    );
}
