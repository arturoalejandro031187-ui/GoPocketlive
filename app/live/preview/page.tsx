'use client';

import { useState, useEffect, useRef, useCallback, Suspense, Fragment } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import {
    Radio, ArrowLeft, Camera, CameraOff, Mic, MicOff, Monitor, Settings,
    RefreshCw, ChevronDown, Wifi, Play, Square, FlipHorizontal2, Eye,
    Sliders, Sparkles, Activity, Globe, Key, UserCheck, Shield, Presentation,
    ImagePlus, Loader2,
} from 'lucide-react';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VideoFilters } from '@/components/studio/VideoFilters';
import { StreamHealthBar } from '@/components/studio/StreamHealthBar';
import { OBSPanel } from '@/components/studio/OBSPanel';
import HLSPlayer from '@/components/HLSPlayer';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { GoPocketLiveBrand } from '@/components/live/GoPocketLiveBrand';
import { accessFieldsForSession, generateLiveAccessCode } from '@/lib/live/session-access';

// ═══════════════════════════════════════════════════════════════════════════════
// GoPocket Web Studio — Complete Production Studio
// Desktop: Horizontal layout with Estudio Web / OBS tabs
// Mobile: Vertical TikTok-style layout with bottom controls
// ═══════════════════════════════════════════════════════════════════════════════

interface DeviceInfo {
    deviceId: string;
    label: string;
}

/** Si la URL no incluye `title`, usar un título limpio para la sesión pública. */
function defaultPreviewTitleForEventType(et: string): string {
    const id = et.replace(/-/g, '_').toLowerCase();
    const labels: Record<string, string> = {
        venta_live: 'Venta en vivo',
        masterclass: 'Masterclass',
        servicio: 'Servicio en vivo',
        podcast: 'Podcast en vivo',
        concierto: 'Concierto en vivo',
        rifa: 'Rifa en vivo',
        beneficencia: 'Beneficencia en vivo',
        streamer: 'Transmisión en vivo',
        despacho: 'Consulta en vivo',
        curso: 'Curso en vivo',
    };
    return labels[id] ?? 'Mi transmisión en vivo';
}

function ConflictOverlay({ sessionId: _sessionId, onResume, onTerminate, terminating }: {
    sessionId: string; onResume: () => void; onTerminate: () => void; terminating: boolean
}) {
    return (
        <div className="absolute inset-0 z-[100] bg-gray-900/40 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-300">
            <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 shadow-xl">
                <Radio className="w-14 h-14 text-red-500 mb-4 mx-auto animate-pulse" />
                <h2 className="text-gray-900 text-xl font-bold mb-2">Ya tienes una sesión activa</h2>
                <p className="text-gray-600 text-sm mb-8">
                    Para iniciar una nueva transmisión debes finalizar la actual, o simplemente puedes continuar con la que ya tienes abierta.
                </p>
                <div className="flex flex-col gap-3">
                    <button
                        type="button"
                        onClick={onResume}
                        className="w-full py-3.5 bg-gradient-to-r from-pink-500 to-red-500 text-white rounded-2xl font-bold text-sm hover:opacity-95 transition-all active:scale-95 shadow-md"
                    >
                        Continuar transmisión
                    </button>
                    <button
                        type="button"
                        onClick={onTerminate}
                        disabled={terminating}
                        className="w-full py-3.5 bg-red-50 text-red-700 border border-red-200 rounded-2xl font-bold text-sm hover:bg-red-100 transition-all active:scale-95 disabled:opacity-50"
                    >
                        {terminating ? 'Finalizando...' : 'Finalizar y empezar nueva'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function StudioContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const description = searchParams.get('description') || '';
    const eventTypeRaw = searchParams.get('event_type') || 'venta_live';
    /** DB y checks de token usan snake_case (ej. venta_live). */
    const eventType = eventTypeRaw.replace(/-/g, '_');
    const titleParam = searchParams.get('title')?.trim();
    const title = titleParam || defaultPreviewTitleForEventType(eventType);
    const accessTypeParam = searchParams.get('access_type') || 'public';
    const productIds = searchParams.get('products')?.split(',').filter(Boolean) || [];
    const isEmbedded = searchParams.get('embedded') === 'true';

    // En móviles evitamos el Studio legacy para no mostrar dos flujos de inicio.
    useEffect(() => {
        if (isEmbedded) return;
        if (typeof window === 'undefined') return;
        const ua = navigator.userAgent || '';
        const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
        if (isMobile) {
            router.replace('/live/go');
        }
    }, [isEmbedded, router]);

    // ── Access Type State ────────────────────────────────────────────────
    const [selectedAccessType, setSelectedAccessType] = useState(accessTypeParam);
    const [accessCode, setAccessCode] = useState<string | null>(null);

    useEffect(() => {
        if (selectedAccessType !== 'code') setAccessCode(null);
    }, [selectedAccessType]);

    // ── Device State ─────────────────────────────────────────────────────────
    const [cameras, setCameras] = useState<DeviceInfo[]>([]);
    const [microphones, setMicrophones] = useState<DeviceInfo[]>([]);
    const [selectedCamera, setSelectedCamera] = useState('');
    const [selectedMic, setSelectedMic] = useState('');
    const [cameraOn, setCameraOn] = useState(true);
    const [micOn, setMicOn] = useState(true);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

    // ── Stream State ─────────────────────────────────────────────────────────
    const [rawStream, setRawStream] = useState<MediaStream | null>(null);
    const [processedStream, setProcessedStream] = useState<MediaStream | null>(null); // after EQ
    const [isLive, setIsLive] = useState(false);
    const [sessionId, setSessionId] = useState('');
    const [goingLive, setGoingLive] = useState(false);
    const [elapsedSecs, setElapsedSecs] = useState(0);
    const [conflictSessionId, setConflictSessionId] = useState<string | null>(null);
    const [terminatingConflict, setTerminatingConflict] = useState(false);
    const [isInitializingOBS, setIsInitializingOBS] = useState(false);

    /** Miniatura tipo YouTube (1280×720 recomendado); se guarda en la sesión mientras exista. */
    const [thumbPendingFile, setThumbPendingFile] = useState<File | null>(null);
    const [thumbLocalPreview, setThumbLocalPreview] = useState<string | null>(null);
    const [thumbServerUrl, setThumbServerUrl] = useState<string | null>(null);
    const [thumbUploading, setThumbUploading] = useState(false);
    const [thumbError, setThumbError] = useState<string | null>(null);
    const thumbPendingRef = useRef<File | null>(null);
    const thumbInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        thumbPendingRef.current = thumbPendingFile;
    }, [thumbPendingFile]);

    useEffect(() => {
        return () => {
            if (thumbLocalPreview) URL.revokeObjectURL(thumbLocalPreview);
        };
    }, [thumbLocalPreview]);

    // ── UI State ─────────────────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState<'studio' | 'obs'>('studio');
    /** Si la sesión ya es OBS, mostrar de entrada la pestaña (embed dashboard / vuelta desde INICIAR LIVE con OBS). */
    useEffect(() => {
        if (!sessionId) return;
        let c = false;
        (async () => {
            try {
                const { data, error } = await supabaseLiveBrowser
                    .from('live_sessions')
                    .select('broadcast_mode')
                    .eq('id', sessionId)
                    .maybeSingle();
                if (c || error) return;
                if (data?.broadcast_mode === 'obs') setActiveTab('obs');
            } catch {
                /* noop */
            }
        })();
        return () => { c = true; };
    }, [sessionId]);
    const [videoFilter, setVideoFilterState] = useState(() => {
        if (typeof window !== 'undefined') {
            return sessionStorage.getItem('gopocket_studio_videoFilter') || 'none';
        }
        return 'none';
    });
    const setVideoFilter = (filter: string) => {
        setVideoFilterState(filter);
        sessionStorage.setItem('gopocket_studio_videoFilter', filter);
    };
    const [cinemaMode, setCinemaMode] = useState(false);
    const [showDevices, setShowDevices] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [authToken, setAuthToken] = useState('');
    const [profileData, setProfileData] = useState<{ full_name: string | null; avatar_url: string | null }>({ full_name: null, avatar_url: null });
    /** Código generado al crear/activar sesión «Por código» (visible antes de entrar al live). */
    const [revealedAccessCode, setRevealedAccessCode] = useState<string | null>(null);
    /** Tras INICIAR LIVE con «Por código»: bloquea el salto a /live hasta que el host copie o confirme. */
    const [accessCodeGate, setAccessCodeGate] = useState<{ sessionId: string; code: string } | null>(null);

    useEffect(() => {
        if (selectedAccessType !== 'code') setRevealedAccessCode(null);
    }, [selectedAccessType]);

    const videoRef = useRef<HTMLVideoElement>(null);

    // ── Mobile Detection ─────────────────────────────────────────────────────
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);

    // ── Load Profile & Auth + hidratar sesión en vivo (UUID en URL / embed) ────
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { router.push('/login'); return; }
            const { data: profile } = await supabase
                .from('profiles')
                .select('full_name, avatar_url')
                .eq('id', user.id)
                .single();
            if (profile) setProfileData(profile);
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) setAuthToken(session.access_token);

            const sid = searchParams.get('session_id')?.trim();
            if (sid) {
                if (!cancelled) setSessionId(sid);
                return;
            }

            // Sin ?session_id=: si esta cuenta ya tiene un live `live` para este event_type,
            // enlazar el UUID (vuelta al dashboard con transmisión en curso, OBS, pantalla completa).
            const { data: activeRow } = await supabaseLiveBrowser
                .from('live_sessions')
                .select('id')
                .eq('host_id', user.id)
                .eq('status', 'live')
                .eq('event_type', eventType)
                .order('started_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!cancelled && activeRow?.id) {
                setSessionId(activeRow.id);
                return;
            }

            if (session?.access_token) {
                try {
                    const res = await fetch('/api/events/mine', {
                        headers: { authorization: `Bearer ${session.access_token}` },
                    });
                    if (!res.ok) return;
                    const json = await res.json();
                    const events = Array.isArray(json.events) ? json.events : [];
                    const hit = events.find(
                        (e: { status?: string; event_type?: string; id?: string }) =>
                            e?.status === 'live' && e?.event_type === eventType && e?.id
                    );
                    if (!cancelled && hit?.id) setSessionId(String(hit.id));
                } catch {
                    /* noop */
                }
            }
        })();
        return () => { cancelled = true; };
    }, [searchParams, router, eventType]);

    /** Tras crear/activar sesión, reflejar `session_id` en la URL (compartir, OBS, enlace pantalla completa). */
    useEffect(() => {
        if (!sessionId) return;
        const cur = searchParams.get('session_id');
        if (cur === sessionId) return;
        const next = new URLSearchParams(searchParams.toString());
        next.set('session_id', sessionId);
        router.replace(`/live/preview?${next.toString()}`, { scroll: false });
    }, [sessionId, searchParams, router]);

    /** Dashboard embebido: avisar al padre el id de sesión para el enlace «Pantalla completa» con identificador. */
    useEffect(() => {
        if (!sessionId || !isEmbedded || typeof window === 'undefined') return;
        try {
            window.parent?.postMessage(
                { type: 'gopocket-studio-session', sessionId },
                window.location.origin
            );
        } catch {
            /* noop */
        }
    }, [sessionId, isEmbedded]);

    /** Miniatura persistida en `live_sessions.thumbnail_url` (si existe la columna / RLS permite lectura). */
    useEffect(() => {
        if (!sessionId) {
            setThumbServerUrl(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const { data } = await supabaseLiveBrowser
                    .from('live_sessions')
                    .select('thumbnail_url')
                    .eq('id', sessionId)
                    .maybeSingle();
                const row = data as { thumbnail_url?: string | null } | null;
                const u = typeof row?.thumbnail_url === 'string' ? row.thumbnail_url.trim() : '';
                if (!cancelled && u) setThumbServerUrl(u);
            } catch {
                /* noop */
            }
        })();
        return () => { cancelled = true; };
    }, [sessionId]);

    const flushLiveThumbnail = useCallback(async (sid: string, bearer: string, file: File | null) => {
        if (!file || !sid || !bearer) return;
        setThumbUploading(true);
        setThumbError(null);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('sessionId', sid);
            const r = await fetch('/api/live/session-thumbnail', {
                method: 'POST',
                headers: { authorization: `Bearer ${bearer}` },
                body: fd,
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) {
                throw new Error(typeof j.error === 'string' ? j.error : 'No se pudo subir la miniatura');
            }
            if (typeof j.url === 'string' && j.url) {
                setThumbServerUrl(j.url);
                setThumbPendingFile(null);
                thumbPendingRef.current = null;
                setThumbLocalPreview((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                });
            }
        } catch (e: unknown) {
            setThumbError(e instanceof Error ? e.message : 'Error al subir');
        } finally {
            setThumbUploading(false);
        }
    }, []);

    const onPickLiveThumbnail = useCallback(
        async (e: React.ChangeEvent<HTMLInputElement>) => {
            const input = e.target;
            const f = input.files?.[0];
            input.value = '';
            if (!f) return;
            if (!f.type.startsWith('image/')) {
                setThumbError('Selecciona una imagen (JPG, PNG, WebP…)');
                return;
            }
            if (f.size > 8 * 1024 * 1024) {
                setThumbError('Máximo 8 MB');
                return;
            }
            setThumbError(null);
            setThumbPendingFile(f);
            thumbPendingRef.current = f;
            setThumbLocalPreview((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return URL.createObjectURL(f);
            });
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const bearer = authSession?.access_token;
            if (sessionId && bearer) {
                await flushLiveThumbnail(sessionId, bearer, f);
            }
        },
        [sessionId, flushLiveThumbnail]
    );

    const clearLocalThumbnailPick = useCallback(() => {
        setThumbPendingFile(null);
        thumbPendingRef.current = null;
        setThumbLocalPreview((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return null;
        });
        setThumbError(null);
    }, []);

    // ── Enumerate Devices ────────────────────────────────────────────────────
    useEffect(() => {
        const enumerate = async () => {
            try {
                // Need to get permissions first
                const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                tempStream.getTracks().forEach(t => t.stop());

                const devices = await navigator.mediaDevices.enumerateDevices();
                const cams = devices.filter(d => d.kind === 'videoinput').map(d => ({
                    deviceId: d.deviceId,
                    label: d.label || `Cámara ${d.deviceId.slice(0, 4)}`,
                }));
                const mics = devices.filter(d => d.kind === 'audioinput').map(d => ({
                    deviceId: d.deviceId,
                    label: d.label || `Micrófono ${d.deviceId.slice(0, 4)}`,
                }));
                setCameras(cams);
                setMicrophones(mics);
                if (cams[0]) setSelectedCamera(cams[0].deviceId);
                if (mics[0]) setSelectedMic(mics[0].deviceId);
            } catch (e) {
                console.error('[Studio] Device enumeration failed:', e);
            }
        };
        enumerate();
    }, []);

    // ── Start/Stop Camera ────────────────────────────────────────────────────
    const startCamera = useCallback(async () => {
        try {
            // Stop existing stream
            if (rawStream) rawStream.getTracks().forEach(t => t.stop());

            const constraints: MediaStreamConstraints = {
                video: selectedCamera
                    ? { deviceId: { exact: selectedCamera }, width: { ideal: 1920 }, height: { ideal: 1080 } }
                    : { facingMode, width: { ideal: isMobile ? 720 : 1920 }, height: { ideal: isMobile ? 1280 : 1080 } },
                audio: selectedMic
                    ? { deviceId: { exact: selectedMic }, echoCancellation: true, noiseSuppression: true }
                    : { echoCancellation: true, noiseSuppression: true },
            };

            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            setRawStream(stream);

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (e) {
            console.error('[Studio] Camera start failed:', e);
        }
    }, [selectedCamera, selectedMic, facingMode, isMobile]);

    useEffect(() => {
        startCamera();
        return () => {
            if (rawStream) rawStream.getTracks().forEach(t => t.stop());
        };
    }, [selectedCamera, selectedMic]);

    // ── Toggle Camera/Mic ────────────────────────────────────────────────────
    const toggleCamera = () => {
        if (rawStream) {
            rawStream.getVideoTracks().forEach(t => { t.enabled = !cameraOn; });
            setCameraOn(!cameraOn);
        }
    };
    const toggleMic = () => {
        if (rawStream) {
            rawStream.getAudioTracks().forEach(t => { t.enabled = !micOn; });
            setMicOn(!micOn);
        }
    };

    // ── Flip Camera (Mobile) ─────────────────────────────────────────────────
    const flipCamera = async () => {
        const newFacing = facingMode === 'user' ? 'environment' : 'user';
        setFacingMode(newFacing);
        if (rawStream) rawStream.getTracks().forEach(t => t.stop());
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: newFacing, width: { ideal: 720 }, height: { ideal: 1280 } },
                audio: { echoCancellation: true, noiseSuppression: true },
            });
            setRawStream(stream);
            if (videoRef.current) videoRef.current.srcObject = stream;
        } catch (e) {
            console.error('[Studio] Flip camera error:', e);
        }
    };

    // ── Go Live ──────────────────────────────────────────────────────────────
    const initializeOBS = async () => {
        setIsInitializingOBS(true);
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const token = authSession?.access_token;
            if (!token) throw new Error('No autenticado');

            // Logic similar to goLive but only for creation
            const res = await fetch('/api', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    title,
                    description,
                    product_ids: productIds,
                    event_type: eventType,
                    access_type: selectedAccessType,
                    broadcast_mode: 'obs'
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                if (data.code === 'SESSION_ALREADY_EXISTS' && data.existing_id) {
                    setSessionId(data.existing_id);
                    await supabaseLiveBrowser.from('live_sessions')
                        .update({ broadcast_mode: 'obs' })
                        .eq('id', data.existing_id);
                    if (selectedAccessType === 'code') {
                        const { data: row } = await supabaseLiveBrowser
                            .from('live_sessions')
                            .select('access_code')
                            .eq('id', data.existing_id)
                            .maybeSingle();
                        if (row?.access_code) setRevealedAccessCode(String(row.access_code));
                    }
                    const pendingObs = thumbPendingRef.current;
                    if (pendingObs && token) {
                        await flushLiveThumbnail(data.existing_id, token, pendingObs);
                    }
                    return;
                }
                throw new Error(data.error || 'Error creando sesión');
            }
            setSessionId(data.session.id);
            if (data.session?.access_code) setRevealedAccessCode(String(data.session.access_code));
            else if (selectedAccessType !== 'code') setRevealedAccessCode(null);
            const pendingNewObs = thumbPendingRef.current;
            if (pendingNewObs && token) {
                await flushLiveThumbnail(data.session.id, token, pendingNewObs);
            }
        } catch (e: any) {
            alert(e.message || 'Error al inicializar OBS');
        } finally {
            setIsInitializingOBS(false);
        }
    };

    const goLive = async () => {
        setGoingLive(true);
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const token = authSession?.access_token;
            if (!token) throw new Error('No autenticado');

            // Check if we have an existing session (from URL or from in-tab generation)
            const sidFromUrl = searchParams.get('session_id');
            const existingSessionId = sidFromUrl || sessionId;
            let liveSessionId: string;
            /** Código de acceso ya conocido en este tick (API/update); el SELECT del cliente a veces devuelve vacío por RLS/proyecto Live. */
            let resolvedAccessCodeForGate = '';

            if (existingSessionId) {
                liveSessionId = existingSessionId;

                // 1) Modo de emisión y acceso ANTES de /activate — si activábamos primero, la API ponía
                //    broadcast_mode='browser' y /live podía leer la sesión sin OBS hasta el update (carrera).
                const accessUpdate: Record<string, unknown> = { access_type: selectedAccessType };
                if (selectedAccessType === 'code') {
                    accessUpdate.access_code = generateLiveAccessCode();
                }
                accessUpdate.broadcast_mode =
                    activeTab === 'obs' ? 'obs' : cinemaMode ? 'browser-hls' : 'browser';

                const { data: upd } = await supabaseLiveBrowser
                    .from('live_sessions')
                    .update(accessUpdate as never)
                    .eq('id', existingSessionId)
                    .select('access_code')
                    .maybeSingle();

                // 2) Marcar sesión como live (ya no pisa broadcast_mode si es 'obs' — ver /api/events/activate)
                const activateRes = await fetch('/api/events/activate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                    body: JSON.stringify({ session_id: existingSessionId }),
                });
                const activateData = await activateRes.json();
                if (!activateRes.ok) throw new Error(activateData.error || 'Error activando sesión');
                if (upd?.access_code) setRevealedAccessCode(String(upd.access_code));
                else if (selectedAccessType === 'code' && accessUpdate.access_code)
                    setRevealedAccessCode(String(accessUpdate.access_code));
                if (selectedAccessType === 'code') {
                    resolvedAccessCodeForGate = String(
                        upd?.access_code || accessUpdate.access_code || ''
                    ).trim();
                }
            } else {
                // Create session via API (legacy flow)
                const res = await fetch('/api', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        title,
                        description,
                        product_ids: productIds,
                        event_type: eventType,
                        access_type: selectedAccessType,
                        broadcast_mode: activeTab === 'obs' ? 'obs' : (cinemaMode ? 'browser-hls' : 'browser')
                    }),
                });
                const data = await res.json();
                if (!res.ok) {
                    if (data.code === 'SESSION_ALREADY_EXISTS' && data.existing_id) {
                        setConflictSessionId(data.existing_id);
                        return;
                    }
                    throw new Error(data.error || 'Error creando sesión');
                }
                liveSessionId = data.session.id;
                if (data.session.access_type === 'code') setAccessCode(data.session.access_code);
                if (data.session?.access_code) setRevealedAccessCode(String(data.session.access_code));
                else if (selectedAccessType !== 'code') setRevealedAccessCode(null);
                if (selectedAccessType === 'code') {
                    resolvedAccessCodeForGate = String(data.session?.access_code || '').trim();
                }
            }

            setSessionId(liveSessionId);

            const pendingGo = thumbPendingRef.current;
            if (pendingGo) {
                await flushLiveThumbnail(liveSessionId, token, pendingGo);
            }

            // Get LiveKit token (prewarm antes de entrar a la sala)
            const tokenRes = await fetch(`/api/token?room=${liveSessionId}&host=true`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const tokenData = await tokenRes.json();
            if (!tokenRes.ok) throw new Error(tokenData.error || 'Error obteniendo token');

            // Start Egress automatically if Cinema Mode is on (await so it's not aborted on navigate)
            if (activeTab === 'studio' && cinemaMode) {
                try {
                    const egressRes = await fetch('/api/egress/start', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                        body: JSON.stringify({ session_id: liveSessionId }),
                    });
                    if (!egressRes.ok) {
                        const errData = await egressRes.json().catch(() => ({}));
                        console.warn('[CinemaMode] Egress start failed:', errData?.error || egressRes.status);
                    }
                } catch (err) {
                    console.error('[CinemaMode] Failed to start egress:', err);
                }
            }

            // «Por código»: no navegar al instante (router.push desmontaba el preview y el código se «perdía»).
            if (selectedAccessType === 'code') {
                let finalCode = resolvedAccessCodeForGate;
                if (!finalCode) {
                    const { data: row } = await supabaseLiveBrowser
                        .from('live_sessions')
                        .select('access_code')
                        .eq('id', liveSessionId)
                        .maybeSingle();
                    finalCode = String(row?.access_code || '').trim();
                }
                try {
                    sessionStorage.setItem(
                        `gopocket_access_gate_${liveSessionId}`,
                        JSON.stringify({ code: finalCode, savedAt: Date.now() })
                    );
                } catch {
                    /* ignore */
                }
                setAccessCodeGate({ sessionId: liveSessionId, code: finalCode });
                return;
            }

            router.push(`/live/${liveSessionId}${activeTab === 'obs' ? '?obs=1' : ''}`);
        } catch (e: any) {
            alert(e.message || 'Error al iniciar el live');
        } finally {
            setGoingLive(false);
        }
    };

    const terminateExisting = async () => {
        if (!conflictSessionId || terminatingConflict) return;
        setTerminatingConflict(true);
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const token = authSession?.access_token;
            await fetch('/api/live', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ session_id: conflictSessionId, action: 'end' }),
            });
            setConflictSessionId(null);
            goLive(); // Retry
        } catch (e: any) {
            alert('Error al terminar la sesión anterior: ' + e.message);
        } finally {
            setTerminatingConflict(false);
        }
    };

    // ── Timer ────────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!isLive) return;
        const t = setInterval(() => setElapsedSecs(s => s + 1), 1000);
        return () => clearInterval(t);
    }, [isLive]);

    const formatTime = (s: number) => {
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        return h > 0
            ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
            : `${m}:${String(sec).padStart(2, '0')}`;
    };

    const hostName = profileData.full_name || 'Vendedor';

    const continueToLiveRoom = useCallback(() => {
        if (!accessCodeGate) return;
        router.push(`/live/${accessCodeGate.sessionId}${activeTab === 'obs' ? '?obs=1' : ''}`);
        setAccessCodeGate(null);
    }, [accessCodeGate, router]);

    const accessCodeGateModal = accessCodeGate ? (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-gray-900/30 backdrop-blur-sm p-4">
                <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
                    <h2 className="text-gray-900 text-lg font-black mb-1">Código de acceso listo</h2>
                    <p className="text-gray-600 text-xs mb-4 leading-relaxed">
                        Comparte este código con tus clientes. No se cerrará hasta que entres a la sala.
                    </p>
                    <div className="rounded-xl bg-purple-50 border border-purple-200 px-4 py-4 mb-4">
                        <p className="text-[10px] font-bold text-purple-700 uppercase tracking-wider mb-2">Código</p>
                        <p className="font-mono text-2xl sm:text-3xl font-black tracking-[0.35em] text-center text-gray-900 break-all">
                            {accessCodeGate.code || '—'}
                        </p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={async () => {
                                try {
                                    await navigator.clipboard.writeText(accessCodeGate.code || '');
                                } catch {
                                    /* ignore */
                                }
                            }}
                            className="w-full py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-900 text-sm font-bold border border-gray-200"
                        >
                            Copiar código
                        </button>
                        <button
                            type="button"
                            onClick={continueToLiveRoom}
                            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-red-500 hover:opacity-95 text-white text-sm font-black shadow-md"
                        >
                            Entrar a la sala
                        </button>
                    </div>
                </div>
            </div>
    ) : null;

    const thumbDisplaySrc = thumbServerUrl || thumbLocalPreview;

    /** Misma URL que la sala en vivo (`page.tsx`): MediaMTX → HLS para vista previa real de OBS. */
    const obsHlsPreviewUrl = sessionId ? `https://livekit.gopocket.com.mx/hls/${sessionId}.m3u8` : null;

    const liveThumbnailSection = (compact: boolean) => (
        <div className={compact ? 'rounded-xl border border-gray-200 bg-white p-3 space-y-2 shadow-sm' : 'border-t border-gray-200 pt-4 mt-2 space-y-2'}>
            <h3 className={`font-bold text-gray-500 uppercase flex items-center gap-1.5 ${compact ? 'text-[10px]' : 'text-xs'}`}>
                <ImagePlus className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} aria-hidden />
                Miniatura del live
            </h3>
            <p className={`text-gray-500 leading-snug ${compact ? 'text-[8px]' : 'text-[9px]'}`}>
                Recomendado <strong>1280 × 720 px</strong> (16:9, estilo YouTube). JPG o PNG, máx. 8 MB. Queda guardada en esta sesión.
            </p>
            <div
                className={`relative w-full overflow-hidden rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 ${
                    compact ? 'max-h-[104px]' : 'aspect-video max-h-[168px]'
                }`}
            >
                {thumbDisplaySrc ? (
                    <img src={thumbDisplaySrc} alt="" className="h-full w-full min-h-[80px] object-cover" />
                ) : (
                    <div className="flex min-h-[80px] flex-col items-center justify-center gap-1 p-3 text-center text-gray-400">
                        <ImagePlus className="w-7 h-7 opacity-40" aria-hidden />
                        <span className={compact ? 'text-[9px] font-semibold' : 'text-[10px] font-semibold'}>Toca para elegir imagen</span>
                    </div>
                )}
                <input
                    ref={thumbInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="absolute inset-0 cursor-pointer opacity-0"
                    onChange={onPickLiveThumbnail}
                    disabled={thumbUploading}
                    aria-label="Elegir miniatura del live"
                />
                {thumbUploading ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-[2px]">
                        <Loader2 className="h-8 w-8 animate-spin text-pink-600" aria-hidden />
                    </div>
                ) : null}
            </div>
            {thumbError ? <p className="text-[9px] font-semibold text-red-600">{thumbError}</p> : null}
            {!sessionId && thumbPendingFile ? (
                <p className="text-[9px] font-medium text-amber-800">Se subirá al pulsar INICIAR LIVE o al configurar OBS.</p>
            ) : null}
            {(thumbPendingFile || thumbLocalPreview) && !thumbUploading ? (
                <button type="button" onClick={clearLocalThumbnailPick} className="text-[10px] font-bold text-gray-500 hover:text-gray-800 underline">
                    Quitar imagen seleccionada
                </button>
            ) : null}
        </div>
    );

    // ═════════════════════════════════════════════════════════════════════════
    // MOBILE LAYOUT — Vertical TikTok-style
    // ═════════════════════════════════════════════════════════════════════════
    if (isMobile) {
        return (
            <Fragment>
            <div className="h-screen flex flex-col bg-[#F0F2F5] relative overflow-hidden">
                {/* Top Bar */}
                <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-3 py-3 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm">
                    <Link href="/dashboard/crear" className="p-2 rounded-full hover:bg-gray-100 border border-transparent">
                        <ArrowLeft className="w-5 h-5 text-gray-700" />
                    </Link>
                    <div className="flex items-center gap-2">
                        <StreamHealthBar isLive={isLive} compact theme="light" />
                        {isLive && (
                            <div className="flex items-center gap-1 bg-red-600 text-white text-[10px] font-black px-2 py-1 rounded-full animate-pulse shadow-sm">
                                <div className="w-1.5 h-1.5 bg-white rounded-full" /> {formatTime(elapsedSecs)}
                            </div>
                        )}
                    </div>
                    {!(eventType === 'servicio' && isEmbedded) ? (
                        <button type="button" onClick={() => setShowDevices(!showDevices)} className="p-2 rounded-full hover:bg-gray-100 border border-gray-200 bg-white">
                            <Settings className="w-5 h-5 text-gray-700" />
                        </button>
                    ) : (
                        <span className="w-10 shrink-0" aria-hidden />
                    )}
                </div>

                {/* Camera Preview — object-contain evita zoom en iOS (frame completo) */}
                <div className="flex-1 relative bg-gray-900">
                    <video ref={videoRef} autoPlay playsInline muted
                        className="w-full h-full object-contain"
                        style={{ filter: videoFilter !== 'none' ? videoFilter : undefined, transform: facingMode === 'user' ? 'scaleX(-1)' : undefined }} />

                    {!cameraOn && (
                        <div className="absolute inset-0 bg-gray-900 flex flex-col items-center justify-center">
                            <CameraOff className="w-16 h-16 text-gray-600 mb-3" />
                            <p className="text-gray-500 text-sm">Cámara apagada</p>
                        </div>
                    )}

                    {/* Flip Camera Button */}
                    <button type="button" onClick={flipCamera}
                        className="absolute top-20 right-3 p-3 bg-white/95 backdrop-blur-sm rounded-full text-gray-800 border border-gray-200 shadow-md hover:bg-gray-50 active:scale-90 transition-all">
                        <FlipHorizontal2 className="w-5 h-5" />
                    </button>

                    {/* Title overlay */}
                    <div className="absolute bottom-32 left-3 right-16 rounded-xl bg-white/95 border border-gray-200 px-3 py-2 shadow-md max-w-[85%]">
                        <p className="text-gray-900 font-bold text-sm">{title}</p>
                        <p className="text-gray-500 text-xs">{hostName} · {eventType}</p>
                    </div>
                </div>

                {/* Bottom Controls */}
                <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-white via-white/95 to-transparent pt-12 pb-6 px-4 space-y-3 border-t border-gray-100">
                    {/* Filters carousel */}
                    {/* <VideoFilters onFilterChange={setVideoFilter} compact /> */}

                    {/* EQ compact */}
                    {/* <AudioEqualizer stream={rawStream} onProcessedStream={setProcessedStream} compact /> */}

                    {liveThumbnailSection(true)}

                    {/* Control buttons */}
                    <div className="flex items-center justify-center gap-6">
                        <button type="button" onClick={toggleMic}
                            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all border shadow-sm ${micOn ? 'bg-gray-100 border-gray-200 text-gray-800' : 'bg-red-600 border-red-600 text-white'}`}>
                            {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                        </button>

                        <button type="button" onClick={goLive} disabled={goingLive}
                            className="w-16 h-16 rounded-full flex items-center justify-center bg-gradient-to-r from-pink-500 to-red-500 shadow-lg shadow-pink-500/30 hover:opacity-95 active:scale-90 transition-all disabled:opacity-50">
                            {goingLive ? (
                                <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                                <Radio className="w-7 h-7 text-white" />
                            )}
                        </button>

                        <button type="button" onClick={toggleCamera}
                            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all border shadow-sm ${cameraOn ? 'bg-gray-100 border-gray-200 text-gray-800' : 'bg-red-600 border-red-600 text-white'}`}>
                            {cameraOn ? <Camera className="w-5 h-5" /> : <CameraOff className="w-5 h-5" />}
                        </button>
                    </div>
                </div>

                {/* Device Picker Drawer */}
                {showDevices && (
                    <div className="absolute inset-0 z-30 bg-gray-900/25 backdrop-blur-sm" onClick={() => setShowDevices(false)}>
                        <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl p-5 max-h-[60vh] overflow-y-auto border-t border-gray-200 shadow-2xl" onClick={e => e.stopPropagation()}>
                            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-4" />
                            <h3 className="text-gray-900 text-sm font-bold mb-3">⚙️ Configuración</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-gray-500 text-[10px] font-bold uppercase tracking-wider">Cámara</label>
                                    <select value={selectedCamera} onChange={e => setSelectedCamera(e.target.value)}
                                        className="w-full mt-1 bg-gray-50 text-gray-900 text-sm rounded-xl px-3 py-2.5 outline-none border border-gray-200">
                                        {cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-gray-500 text-[10px] font-bold uppercase tracking-wider">Micrófono</label>
                                    <select value={selectedMic} onChange={e => setSelectedMic(e.target.value)}
                                        className="w-full mt-1 bg-gray-50 text-gray-900 text-sm rounded-xl px-3 py-2.5 outline-none border border-gray-200">
                                        {microphones.map(m => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {conflictSessionId && (
                    <ConflictOverlay
                        sessionId={conflictSessionId}
                        onResume={() => router.push(`/live/${conflictSessionId}${activeTab === 'obs' ? '?obs=1' : ''}`)}
                        onTerminate={terminateExisting}
                        terminating={terminatingConflict}
                    />
                )}
            </div>
            {accessCodeGateModal}
            </Fragment>
        );
    }

    // ═════════════════════════════════════════════════════════════════════════
    // DESKTOP LAYOUT — Horizontal with sidebar tabs
    // ═════════════════════════════════════════════════════════════════════════
    return (
        <>
        <div className="h-screen flex flex-col bg-[#F0F2F5] overflow-hidden">
            {/* Top Bar */}
            {!isEmbedded && (
                <header className="flex-shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                    <Link href="/dashboard/crear" className="flex items-center gap-1.5 text-gray-600 hover:text-gray-900 transition-colors text-sm font-semibold shrink-0">
                        <ArrowLeft className="w-4 h-4" /> Volver
                    </Link>
                    <div className="w-px h-5 bg-gray-200 shrink-0" />
                    <div className="flex items-center gap-2 min-w-0">
                        <Radio className="w-4 h-4 text-red-500 shrink-0" />
                        <GoPocketLiveBrand className="text-sm truncate" tone="onLight" />
                    </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <StreamHealthBar isLive={isLive} theme="light" />
                    {isLive && (
                        <div className="flex items-center gap-1.5 bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-lg animate-pulse shadow-sm">
                            <div className="w-2 h-2 bg-white rounded-full" /> EN VIVO · {formatTime(elapsedSecs)}
                        </div>
                    )}
                </div>
            </header>
            )}

            <div className="flex-1 flex min-h-0">
                {/* ── Left: Camera Preview ──────────────────────────────────── */}
                <div className={`flex-1 relative bg-gray-100 flex items-center justify-center border-r border-gray-200 ${isEmbedded ? 'p-0' : 'p-4'}`}>
                    <div className={`relative w-full h-full max-h-full flex items-center justify-center overflow-hidden border-gray-300 shadow-inner bg-black ${isEmbedded ? '' : 'rounded-xl border'}`}>
                    {activeTab === 'obs' && obsHlsPreviewUrl ? (
                        <>
                            <div className="absolute inset-0 min-h-0 min-w-0">
                                <HLSPlayer
                                    src={obsHlsPreviewUrl}
                                    className="w-full h-full"
                                    autoPlay
                                    muted
                                    videoObjectFit="contain"
                                />
                            </div>
                            <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-[min(100%,20rem)] rounded-xl border border-purple-200 bg-purple-50/95 px-3 py-2 shadow-md backdrop-blur-sm">
                                <p className="text-xs font-bold text-purple-900">Vista previa OBS (HLS)</p>
                                <p className="text-[10px] text-purple-800/90">Señal que recibe el servidor. Si está negra, pulsa «Iniciar transmisión» en OBS.</p>
                            </div>
                        </>
                    ) : activeTab === 'obs' && !sessionId ? (
                        <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
                            <Monitor className="h-14 w-14 text-purple-400" />
                            <p className="text-sm font-bold text-white">Aún no hay sesión para OBS</p>
                            <p className="text-xs text-white/60 max-w-sm">
                                En el panel derecho, pulsa «Generar Clave de Transmisión» (o crea la sesión). Después verás aquí la misma señal que verán los espectadores.
                            </p>
                        </div>
                    ) : (
                        <>
                            <video ref={videoRef} autoPlay playsInline muted
                                className="max-w-full max-h-full object-contain"
                                style={{ filter: videoFilter !== 'none' ? videoFilter : undefined, transform: 'scaleX(-1)' }} />

                            {!cameraOn && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-950/90">
                                    <CameraOff className="w-20 h-20 text-gray-500 mb-4" />
                                    <p className="text-gray-400 text-lg font-semibold">Cámara apagada</p>
                                </div>
                            )}

                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-white/95 backdrop-blur-md rounded-2xl px-4 py-2.5 border border-gray-200 shadow-lg">
                                <button type="button" onClick={toggleMic}
                                    className={`p-2.5 rounded-xl transition-all border ${micOn ? 'bg-gray-50 border-gray-200 text-gray-800 hover:bg-gray-100' : 'bg-red-600 border-red-600 text-white'}`}>
                                    {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                                </button>
                                <button type="button" onClick={toggleCamera}
                                    className={`p-2.5 rounded-xl transition-all border ${cameraOn ? 'bg-gray-50 border-gray-200 text-gray-800 hover:bg-gray-100' : 'bg-red-600 border-red-600 text-white'}`}>
                                    {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                                </button>
                                <div className="w-px h-6 bg-gray-200" />
                                <div className="relative">
                                    <select value={selectedCamera} onChange={e => setSelectedCamera(e.target.value)}
                                        className="bg-gray-50 text-gray-800 text-[10px] rounded-lg px-2 py-1.5 outline-none border border-gray-200 max-w-[120px] appearance-none cursor-pointer">
                                        {cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
                                    </select>
                                </div>
                                <div className="relative">
                                    <select value={selectedMic} onChange={e => setSelectedMic(e.target.value)}
                                        className="bg-gray-50 text-gray-800 text-[10px] rounded-lg px-2 py-1.5 outline-none border border-gray-200 max-w-[120px] appearance-none cursor-pointer">
                                        {microphones.map(m => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}
                                    </select>
                                </div>
                            </div>
                        </>
                    )}

                    {/* Title overlay — estudio web u OBS con sesión */}
                    {!(activeTab === 'obs' && obsHlsPreviewUrl) && (
                        <div className="absolute top-4 left-4 bg-white/95 backdrop-blur-sm rounded-xl px-3 py-2 border border-gray-200 shadow-md max-w-[min(100%,20rem)]">
                            <p className="text-gray-900 text-sm font-bold truncate">{title}</p>
                            <p className="text-gray-500 text-[10px] truncate">{hostName} · {eventType}</p>
                        </div>
                    )}
                    </div>
                </div>

                {/* ── Right: Sidebar ──────────────────────────────────────── */}
                <div className="w-[380px] flex-shrink-0 bg-white border-l border-gray-200 flex flex-col shadow-sm">
                    {/* Tab Switcher */}
                    <div className="flex-shrink-0 flex border-b border-gray-200 bg-gray-50/80">
                        <button type="button" onClick={() => setActiveTab('studio')}
                            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold transition-all ${activeTab === 'studio'
                                ? 'text-gray-900 border-b-2 border-pink-500 bg-white'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}>
                            <Camera className="w-3.5 h-3.5" /> Estudio Web
                        </button>
                        <button type="button" onClick={() => setActiveTab('obs')}
                            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold transition-all ${activeTab === 'obs'
                                ? 'text-gray-900 border-b-2 border-purple-600 bg-white'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}>
                            <Monitor className="w-3.5 h-3.5" /> Software Externo
                        </button>
                    </div>

                    {/* Tab Content */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 live-scroll">
                        {activeTab === 'studio' ? (
                            <>
                                {/* Audio EQ */}
                                {/* <AudioEqualizer stream={rawStream} onProcessedStream={setProcessedStream} /> */}

                                {/* Video Filters */}
                                {/* <VideoFilters onFilterChange={setVideoFilter} /> */}

                                {/* Cinema Mode Toggle — oculto por ahora */}
                                {false && (
                                <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl p-4 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className="p-1.5 bg-purple-500/20 rounded-lg">
                                                <Presentation className="w-4 h-4 text-purple-400" />
                                            </div>
                                            <div>
                                                <h4 className="text-gray-900 text-xs font-bold">Modo Cine (Beta)</h4>
                                                <p className="text-gray-600 text-[9px]">Calidad máxima + retraso de 30s</p>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={() => setCinemaMode(!cinemaMode)}
                                            className={`relative w-10 h-5 rounded-full transition-colors ${cinemaMode ? 'bg-purple-600' : 'bg-gray-700'}`}
                                        >
                                            <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${cinemaMode ? 'left-6' : 'left-1'}`} />
                                        </button>
                                    </div>
                                    {cinemaMode && (
                                        <p className="text-[8px] text-purple-300 bg-purple-500/10 p-2 rounded-lg leading-tight border border-purple-500/10 animate-pulse">
                                            🎥 Los espectadores verán tu señal con un retraso tipo TV para garantizar la máxima resolución 4K y fluidez.
                                        </p>
                                    )}
                                </div>
                                )}

                                {/* QR Camera Manager */}
                                {/* <QRCameraManager sessionId={sessionId} /> */}
                            </>
                        ) : (
                            <OBSPanel 
                                sessionId={sessionId} 
                                authToken={authToken} 
                                onInitialize={initializeOBS}
                                isInitializing={isInitializingOBS}
                                theme="light"
                            />
                        )}

                        {/* ── Access Type Selector ──────────────────── */}
                        <div className="border-t border-gray-200 pt-4 mt-2">
                            <h3 className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1.5 mb-2">
                                <Shield className="w-3 h-3" /> Tipo de Acceso
                            </h3>
                            <div className="grid grid-cols-3 gap-1.5">
                                {[
                                    { id: 'public', label: 'Público', icon: Globe, color: 'green', desc: 'Cualquiera entra' },
                                    { id: 'code', label: 'Por Código', icon: Key, color: 'purple', desc: 'Necesitan código' },
                                    { id: 'approval', label: 'Aprobación', icon: UserCheck, color: 'yellow', desc: 'Tú apruebas' },
                                ].map(opt => {
                                    const active = selectedAccessType === opt.id;
                                    const colors: Record<string, string> = {
                                        green: active ? 'bg-green-50 text-green-800 border-green-300' : '',
                                        purple: active ? 'bg-purple-50 text-purple-800 border-purple-300' : '',
                                        yellow: active ? 'bg-amber-50 text-amber-900 border-amber-300' : '',
                                    };
                                    return (
                                        <button type="button" key={opt.id} onClick={() => setSelectedAccessType(opt.id)}
                                            className={`flex flex-col items-center gap-1 p-2 rounded-xl text-[10px] font-bold transition-all border ${
                                                active ? colors[opt.color] : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                            }`}>
                                            <opt.icon className="w-4 h-4" />
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="text-[9px] text-gray-500 mt-1.5">
                                {selectedAccessType === 'public' && 'Cualquier persona con el enlace puede entrar.'}
                                {selectedAccessType === 'code' &&
                                    (revealedAccessCode
                                        ? 'Copia el código abajo y compártelo. También lo verás en el live (esquina inferior).'
                                        : 'Al pulsar INICIAR LIVE se generará el código aquí y en la sala.')}
                                {selectedAccessType === 'approval' &&
                                    'Tras iniciar, usa el panel «Acceso al live» en la esquina para aprobar o rechazar entradas.'}
                            </p>
                            {selectedAccessType === 'code' && revealedAccessCode && (
                                <div className="mt-2 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2">
                                    <p className="text-[8px] font-bold text-purple-700 uppercase tracking-wider mb-1">Tu código de acceso</p>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-lg font-black tracking-[0.25em] text-gray-900">
                                            {revealedAccessCode}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => navigator.clipboard.writeText(revealedAccessCode)}
                                            className="text-[10px] font-bold text-purple-700 hover:text-purple-900 px-2 py-1 rounded-lg bg-white border border-purple-200"
                                        >
                                            Copiar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {liveThumbnailSection(false)}
                    </div>

                    {/* Go Live Button */}
                    <div className="flex-shrink-0 p-4 border-t border-gray-200 bg-gray-50/80">
                        <button type="button" onClick={goLive} disabled={goingLive}
                            className="w-full py-4 bg-gradient-to-r from-pink-500 to-red-500 hover:opacity-95 text-white rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-pink-500/25">
                            {goingLive ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    Creando sesión...
                                </>
                            ) : (
                                <>
                                    <Radio className="w-5 h-5" />
                                    INICIAR LIVE
                                </>
                            )}
                        </button>
                        <p className="text-gray-500 text-[10px] text-center mt-2">
                            Al iniciar aceptas los términos de transmisión de GoPocket Live
                        </p>
                    </div>
                </div>

                {conflictSessionId && (
                    <ConflictOverlay
                        sessionId={conflictSessionId}
                        onResume={() => router.push(`/live/${conflictSessionId}${activeTab === 'obs' ? '?obs=1' : ''}`)}
                        onTerminate={terminateExisting}
                        terminating={terminatingConflict}
                    />
                )}
            </div>
        </div>
        {accessCodeGateModal}
        </>
    );
}

export default function GoPocketStudioPage() {
    return (
        <Suspense fallback={
            <div className="h-screen flex items-center justify-center bg-[#F0F2F5]">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-2 border-pink-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-gray-600 text-sm font-medium">Cargando estudio...</p>
                </div>
            </div>
        }>
            <StudioContent />
        </Suspense>
    );
}
