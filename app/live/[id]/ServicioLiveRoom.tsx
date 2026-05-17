'use client';
import { useState, useEffect, useRef, useMemo, useCallback, type Dispatch, type SetStateAction } from 'react';
import { supabase, supabaseLive } from '@/lib/supabase/multi-client';
import {
    Mic, MicOff, Video, VideoOff, PhoneOff,
    MessageSquare, HelpCircle, Users,
    Send, ChevronRight, ChevronLeft, Radio, Clock, BarChart2,
    CheckCircle, Loader2, Circle, ChevronDown, ChevronUp,
    Disc, StopCircle, X, MonitorUp, Pencil, FileText, RefreshCw,
    SlidersHorizontal, Lock, Smile, VolumeX, UserX, Ban, Eye, EyeOff, Trash2,
    Plus, PanelRightOpen,
} from 'lucide-react';
import {
    LiveKitRoom,
    useTracks,
    useLocalParticipant,
    VideoTrack,
    RoomAudioRenderer,
    useConnectionState,
    useParticipants,
    useRoomContext,
} from '@livekit/components-react';
import { Track, ConnectionState, RoomEvent, createLocalVideoTrack } from 'livekit-client';
import { LocalRecorder } from '@/components/meeting/LocalRecorder';
import { WhiteboardPanel } from '@/components/meeting/WhiteboardPanel';
import { PDFReaderPanel } from '@/components/meeting/PDFReaderPanel';
import { HostAccessPanel } from '@/components/meeting/HostAccessPanel';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { DeviceSelector } from '@/components/live/DeviceSelector';
import { redirectToLivePreviewAfterEnd } from '@/lib/live/postEndRedirect';
import { liveChatAvatarSrc } from '@/lib/live/liveChatProfileDisplay';
import { extractProfileUserIdFromLiveKitIdentity, liveKitHostIdentityForRoom } from '@/lib/live/livekitIdentity';
import { moderateLiveChatMessage } from '@/lib/live/liveChatMessageModerate';

const TEAL = '#00897B';
const TEAL_LIGHT = '#26C6DA';

const PODCAST_SHOUTOUT_PREFIX = '__POCKET_SHOUTOUT__|';
function isPodcastShoutoutMarker(text?: string) {
    return typeof text === 'string' && text.startsWith(PODCAST_SHOUTOUT_PREFIX);
}

/** Mensaje de chat alineado con GET /api/live/chat (live_chat_messages + profiles) */
export interface ServicioChatRow {
    id: string;
    message: string;
    created_at: string;
    user_id: string;
    is_hidden?: boolean;
    profiles?: {
        id?: string;
        full_name?: string | null;
        nickname?: string | null;
        avatar_url?: string | null;
        store_logo_url?: string | null;
        is_business?: boolean;
    } | null;
}

const SERVICIO_QUICK_EMOJIS = [
    '😊', '😂', '❤️', '👍', '🎉', '🙏', '😍', '🔥', '💯', '⭐',
    '👏', '✅', '💪', '😎', '✨', '👀', '💬', '🙌', '🤔', '👋',
];

function ServicioEmojiPicker({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) {
    return (
        <div
            className="absolute bottom-full mb-2 left-0 z-[60] rounded-2xl shadow-2xl p-3 w-[min(18rem,calc(100vw-2rem))] border"
            style={{
                background: '#0A1628',
                borderColor: 'rgba(38,198,218,0.35)',
                boxShadow: `0 12px 40px rgba(0,0,0,0.45), 0 0 0 1px ${TEAL}22`,
            }}
        >
            <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: TEAL_LIGHT }}>Emojis</span>
                <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 text-gray-500">
                    <X className="w-4 h-4" />
                </button>
            </div>
            <div className="grid grid-cols-8 gap-1">
                {SERVICIO_QUICK_EMOJIS.map((e) => (
                    <button
                        key={e}
                        type="button"
                        onClick={() => onPick(e)}
                        className="text-lg p-1 rounded-lg hover:bg-white/10 active:scale-110 transition-transform touch-manipulation"
                    >
                        {e}
                    </button>
                ))}
            </div>
        </div>
    );
}
interface QAItem { id: string; user: string; question: string; status: 'pending' | 'answered'; answer?: string; }

export interface ServicioPoll {
    id: string;
    question: string;
    options: { text: string; votes: number }[];
    active: boolean;
}

/** LiveKit puede devolver varias entradas de cámara por participante (p. ej. capas / solo suscrito). Misma key en React = vídeo negro o celdas rotas. */
function dedupeCameraTracksPerParticipant(trackRefs: any[]): any[] {
    const bySid = new Map<string, any>();
    const score = (tr: any) => {
        const pub = tr?.publication;
        let s = 0;
        if (pub?.track) s += 8;
        if (pub?.isSubscribed || tr?.participant?.isLocal) s += 4;
        if (!pub?.isMuted) s += 2;
        const mt = pub?.track?.mediaStreamTrack;
        if (mt && mt.readyState === 'live') s += 2;
        if (mt?.enabled) s += 1;
        return s;
    };
    for (const tr of trackRefs) {
        const sid = tr?.participant?.sid;
        if (!sid) continue;
        const cur = bySid.get(sid);
        if (!cur || score(tr) > score(cur)) bySid.set(sid, tr);
    }
    return [...bySid.values()];
}

// ─────────────────────────────────────────────────────────────────────────────
// Inner layout — must live inside <LiveKitRoom>
// ─────────────────────────────────────────────────────────────────────────────
function ServicioInner({
    isCamOn, isMicOn,
    polls,
    votedPolls,
    showCreatePoll, setShowCreatePoll,
    newPoll, setNewPoll,
    createPoll, closePoll, votePoll,
    elapsed, fmt, hostName, isOwnStream, endLive, leaveRoom,
    setCam, setMic,
    session,
    chatRows, chatInput, setChatInput, sendChat, chatSending, chatEndRef,
    qaItems, qaInput, setQaInput, addQA, answerQA,
    rightTab, setRightTab,
    showWhiteboard, setShowWhiteboard,
    showPDFReader, setShowPDFReader,
    pdfUrl, setPdfUrl, pdfName, setPdfName, pdfPage, setPdfPage,
    remoteHostState, sessionId, currentUserId, currentUserName,
    panelFocusNonce,
}: any) {
    const activeSessionId = sessionId || session?.id || '';
    const [replyingToId, setReplyingToId] = useState<string | null>(null);
    const [replyText, setReplyText] = useState('');
    const { localParticipant } = useLocalParticipant();
    const connectionState = useConnectionState();
    const room = useRoomContext();
    const participantsFromHook = useParticipants({ room });
    /** El Map remoteParticipants muta sin cambiar la ref de room; hace falta re-render al conectar/desconectar. */
    const [participantEpoch, setParticipantEpoch] = useState(0);
    useEffect(() => {
        if (!room) return;
        const bump = () => setParticipantEpoch((n) => n + 1);
        room.on(RoomEvent.ParticipantConnected, bump);
        room.on(RoomEvent.ParticipantDisconnected, bump);
        room.on(RoomEvent.Connected, bump);
        return () => {
            room.off(RoomEvent.ParticipantConnected, bump);
            room.off(RoomEvent.ParticipantDisconnected, bump);
            room.off(RoomEvent.Connected, bump);
        };
    }, [room]);
    /** En algunos builds el hook llega vacío aunque la sala ya tenga participantes; respaldo vía Room API. */
    const participants = useMemo(() => {
        const hook = Array.isArray(participantsFromHook) ? participantsFromHook : [];
        if (hook.length > 0) return hook;
        if (!room || connectionState !== ConnectionState.Connected) return [];
        const out: typeof hook = [];
        if (localParticipant) out.push(localParticipant as (typeof hook)[0]);
        room.remoteParticipants.forEach((p) => out.push(p as (typeof hook)[0]));
        return out;
        // participantEpoch: fuerza recalc cuando cambia el mapa remoto
    }, [participantsFromHook, room, localParticipant, connectionState, participantEpoch]);

    const [participantProfileMap, setParticipantProfileMap] = useState<Record<string, { name: string; avatar?: string }>>({});
    const participantUserIds = useMemo(() => {
        const ids = new Set<string>();
        for (const p of participants) {
            const u = extractProfileUserIdFromLiveKitIdentity(p.identity);
            if (u) ids.add(u);
        }
        if (session?.host_id) ids.add(String(session.host_id));
        if (currentUserId) ids.add(String(currentUserId));
        return Array.from(ids);
    }, [participants, session?.host_id, currentUserId, participantEpoch]);
    const participantIdsKey = useMemo(() => participantUserIds.slice().sort().join(','), [participantUserIds]);

    useEffect(() => {
        if (participantUserIds.length === 0) return;
        let cancelled = false;
        void (async () => {
            const { data: profiles } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .in('id', participantUserIds);
            if (cancelled) return;
            const next: Record<string, { name: string; avatar?: string }> = {};
            (profiles || []).forEach((row: { id: string; full_name?: string | null; nickname?: string | null; avatar_url?: string | null }) => {
                const name = (row.nickname || row.full_name || '').trim() || 'Usuario';
                next[row.id] = { name, avatar: row.avatar_url || undefined };
            });
            setParticipantProfileMap((prev) => ({ ...prev, ...next }));
        })();
        return () => {
            cancelled = true;
        };
    }, [participantIdsKey]);

    const hostLiveKitIdentity = useMemo(() => {
        if (!session?.host_id || !activeSessionId) return null;
        return liveKitHostIdentityForRoom(String(session.host_id), activeSessionId);
    }, [session?.host_id, activeSessionId]);

    const resolveParticipantUi = useCallback(
        (p: { identity?: string; name?: string; metadata?: string; isLocal?: boolean }) => {
            let metadata: { displayName?: string; avatar?: string } = {};
            try {
                if (p.metadata) metadata = JSON.parse(p.metadata);
            } catch {
                /* ignore */
            }
            const uid = extractProfileUserIdFromLiveKitIdentity(p.identity);
            const resolved = uid ? participantProfileMap[uid] : undefined;
            const isHostMember = !!(hostLiveKitIdentity && p.identity === hostLiveKitIdentity);
            const isAnon = String(p.identity || '').startsWith('anon-');
            const lkName = typeof p.name === 'string' ? p.name.trim() : '';
            const metaName = metadata.displayName?.trim();

            let title: string;
            if (p.isLocal) {
                if (isOwnStream) {
                    title = `${resolved?.name || hostName} (Tú)`;
                } else {
                    title = resolved?.name || metaName || currentUserName?.trim() || 'Tú';
                }
            } else if (isHostMember) {
                title = `${resolved?.name || hostName || 'Anfitrión'} · Anfitrión`;
            } else {
                title =
                    (resolved?.name && String(resolved.name).trim()) ||
                    metaName ||
                    (lkName && lkName !== p.identity ? lkName : '') ||
                    (isAnon ? 'Invitado' : uid ? `Usuario ${uid.slice(0, 8)}…` : String(p.identity || 'Invitado'));
            }
            const avatarUrl = resolved?.avatar || metadata.avatar;
            const initialBase = title.replace(/\s*\(Tú\)\s*$/i, '').replace(/\s*·\s*Anfitrión\s*$/i, '').trim();
            const initial = (initialBase[0] || '?').toUpperCase();
            return { title, avatarUrl, initial, isHostMember };
        },
        [participantProfileMap, hostLiveKitIdentity, isOwnStream, hostName, currentUserName],
    );

    const rawCamTracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
    const allCamTracks = useMemo(
        () => dedupeCameraTracksPerParticipant(rawCamTracks as any[]),
        [rawCamTracks],
    );
    const screenTracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
    /**
     * Con onlySubscribed:false, LiveKit a veces deja entradas de pantalla sin MediaStream activo
     * (p. ej. resto local). Eso hacía screenTracks.length > 0 solo en el host: tapaba pizarra/PDF
     * mientras el espectador sí los veía (él sí tenía length === 0).
     */
    const liveScreenShareTracks = useMemo(() => {
        const arr = Array.isArray(screenTracks) ? (screenTracks as any[]) : [];
        return arr.filter((tr) => {
            const pub = tr?.publication;
            if (!pub?.track) return false;
            if (pub.isMuted) return false;
            const mt = pub.track.mediaStreamTrack;
            if (mt && mt.readyState === 'ended') return false;
            return true;
        });
    }, [screenTracks]);
    const hasLiveScreenShare = liveScreenShareTracks.length > 0;
    const videoPanelRef = useRef<HTMLDivElement>(null);
    /**
     * Ref al MediaStream del micrófono local para que LocalRecorder
     * lo mezcle al audio de la grabación (evita grabación muda cuando
     * el usuario no activa «Compartir audio de la pestaña»).
     */
    const localMicStreamRef = useRef<MediaStream | null>(null);

    useEffect(() => {
        const buildMicStream = () => {
            if (!localParticipant) { localMicStreamRef.current = null; return; }
            const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
            const micTrack = micPub?.track?.mediaStreamTrack;
            localMicStreamRef.current = (micTrack && micTrack.readyState === 'live')
                ? new MediaStream([micTrack])
                : null;
        };
        buildMicStream();
    }, [localParticipant, isMicOn]);

    const [showServicioEmoji, setShowServicioEmoji] = useState(false);
    /** Móvil web: mismo criterio que escritorio — panel de chat/Q&A visible al entrar (lg+ sigue usando columna fija). */
    const [drawerOpen, setDrawerOpen] = useState(true);
    /** iOS/Android: compartir pantalla vía navegador suele fallar; alineado con masterclass móvil. */
    const [coarsePointer, setCoarsePointer] = useState(false);
    /** Con PDF/pizarra/pantalla a pantalla completa en móvil, el cajón lateral no existe: misma UI en hoja inferior. */
    const [mobilePanelSheetOpen, setMobilePanelSheetOpen] = useState(false);
    const servicioFacingRef = useRef<'user' | 'environment'>('user');
    /** Web móvil (táctil, ≤1023px): solo espectadores usan panel lateral plegable — Safari iOS / Chrome Android. */
    const [servicioPanelNarrow, setServicioPanelNarrow] = useState(false);
    /** Espectador + pantalla estrecha: panel Chat/Q&A deslizante desde la derecha (cerrado por defecto = más vídeo). */
    const [servicioViewerSidePanelOpen, setServicioViewerSidePanelOpen] = useState(false);

    /** Al elegir pestaña desde el menú del host (barra superior), asegurar paneles visibles en móvil/presentación. */
    useEffect(() => {
        if (!panelFocusNonce) return;
        setDrawerOpen(true);
        setMobilePanelSheetOpen(true);
    }, [panelFocusNonce]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(pointer: coarse)');
        const sync = () => setCoarsePointer(mq.matches);
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    }, []);

    /** Panel lateral para espectadores: solo web móvil (táctil). Evita activarlo en escritorio con ventana estrecha. */
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(max-width: 1023px) and (pointer: coarse)');
        const sync = () => setServicioPanelNarrow(mq.matches);
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    }, []);

    useEffect(() => {
        if (!servicioPanelNarrow) setServicioViewerSidePanelOpen(false);
    }, [servicioPanelNarrow]);

    useEffect(() => {
        if (!servicioPanelNarrow || isOwnStream || !servicioViewerSidePanelOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setServicioViewerSidePanelOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [servicioPanelNarrow, isOwnStream, servicioViewerSidePanelOpen]);

    /** Id de encuesta cuyo overlay en vídeo el usuario cerró con ✕ (se vuelve a mostrar si hay otra encuesta activa). */
    const [dismissedOverlayPollId, setDismissedOverlayPollId] = useState<string | null>(null);
    const [pendingEnd, setPendingEnd] = useState(false);
    const pendingEndTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const activeServicioPoll = useMemo(
        () => (Array.isArray(polls) ? polls : []).find((p: ServicioPoll) => p.active),
        [polls],
    );
    const showPollOverlay = !!(activeServicioPoll && dismissedOverlayPollId !== activeServicioPoll.id);

    const effectiveWhiteboard = isOwnStream ? showWhiteboard : remoteHostState?.isWhiteboardOn;
    const effectivePDFReader = isOwnStream ? showPDFReader : remoteHostState?.isPDFReaderOn;
    const effectivePdfUrl = isOwnStream ? pdfUrl : remoteHostState?.pdfUrl;
    
    // Si hay pantalla compartida, pizarra, o PDF (el orden es jerárquico solo para display)
    const hasPresentation = effectiveWhiteboard || effectivePDFReader || hasLiveScreenShare;
    /** Pizarra visible en el panel central (no pantalla compartida encima). Móvil: más alto que PDF para aprovechar el viewport. */
    const servicioWhiteboardVisible = !!(effectiveWhiteboard && !hasLiveScreenShare);

    useEffect(() => {
        if (!hasPresentation) setMobilePanelSheetOpen(false);
    }, [hasPresentation]);

    // ── Fullscreen + Landscape lock (YouTube style) ────────────────────────
    const [isPortrait, setIsPortrait] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showMobileControls, setShowMobileControls] = useState(true);
    const presentationContainerRef = useRef<HTMLDivElement>(null);
    const mobileControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Auto-hide controls 3s after last interaction (YouTube style)
    const showControlsTemporarily = () => {
        setShowMobileControls(true);
        if (mobileControlsTimer.current) clearTimeout(mobileControlsTimer.current);
        mobileControlsTimer.current = setTimeout(() => setShowMobileControls(false), 3000);
    };

    // When presentation starts, show controls briefly then hide
    useEffect(() => {
        if (hasPresentation) {
            showControlsTemporarily();
        } else {
            setShowMobileControls(true);
            if (mobileControlsTimer.current) clearTimeout(mobileControlsTimer.current);
        }
        return () => { if (mobileControlsTimer.current) clearTimeout(mobileControlsTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasPresentation]);

    useEffect(() => {
        const checkOrientation = () => setIsPortrait(window.innerHeight > window.innerWidth);
        checkOrientation();
        window.addEventListener('resize', checkOrientation);
        return () => window.removeEventListener('resize', checkOrientation);
    }, []);

    // Track fullscreen state changes
    useEffect(() => {
        const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
    }, []);

    const enterFullscreenLandscape = async () => {
        const el = presentationContainerRef.current;
        if (!el) return;
        try {
            await el.requestFullscreen();
            // Lock to landscape if supported
            if (screen.orientation && (screen.orientation as any).lock) {
                await (screen.orientation as any).lock('landscape').catch(() => {});
            }
        } catch (e) {
            console.warn('[ServicioLiveRoom] Fullscreen failed:', e);
        }
    };

    const exitFullscreenLandscape = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            if (screen.orientation && (screen.orientation as any).unlock) {
                (screen.orientation as any).unlock();
            }
        } catch (e) {
            console.warn('[ServicioLiveRoom] Exit fullscreen failed:', e);
        }
    };

    const handleHostEnd = () => {
        if (pendingEnd) {
            if (pendingEndTimer.current) clearTimeout(pendingEndTimer.current);
            setPendingEnd(false);
            endLive();
        } else {
            setPendingEnd(true);
            pendingEndTimer.current = setTimeout(() => {
                setPendingEnd(false);
                pendingEndTimer.current = null;
            }, 5000);
        }
    };

    const handleLeave = async () => {
        try { await room.disconnect(); } catch { }
        window.location.href =
            currentUserId ? `/perfil/${encodeURIComponent(currentUserId)}` : '/live';
    };

    useEffect(() => {
        localParticipant?.setCameraEnabled(isCamOn).catch(console.error);
    }, [localParticipant, isCamOn]);

    useEffect(() => {
        localParticipant?.setMicrophoneEnabled(isMicOn).catch(console.error);
    }, [localParticipant, isMicOn]);

    const isConnected = connectionState === ConnectionState.Connected;

    const handleFlipServicioCamera = useCallback(async () => {
        if (!localParticipant || !isCamOn || !isConnected) return;
        servicioFacingRef.current = servicioFacingRef.current === 'user' ? 'environment' : 'user';
        try {
            const pub = localParticipant.getTrackPublication(Track.Source.Camera);
            const prev = pub?.track;
            if (prev) {
                await localParticipant.unpublishTrack(prev);
                prev.stop();
            }
            const vt = await createLocalVideoTrack({
                facingMode: servicioFacingRef.current,
                resolution: { width: 1280, height: 720, frameRate: 24 },
            });
            await localParticipant.publishTrack(vt, { source: Track.Source.Camera });
        } catch (e) {
            console.warn('[Servicio] Voltear cámara:', e);
        }
    }, [localParticipant, isCamOn, isConnected]);

    const count = allCamTracks.length;
    /** Local a la izquierda, remotos a la derecha — mismo orden que “mitad y mitad” en escritorio */
    const cameraTracksSorted = [...allCamTracks].sort((a: any, b: any) => {
        if (a.participant.isLocal === b.participant.isLocal) return 0;
        return a.participant.isLocal ? -1 : 1;
    });

    const gridStyle: React.CSSProperties = (() => {
        // minmax evita filas a altura 0 (vídeo negro con absolute inset-0)
        const row1 = 'minmax(140px, 1fr)';
        const row2 = 'minmax(140px, 1fr)';
        const base = { minHeight: 0, height: '100%' as const };
        if (hasPresentation) {
            if (count <= 1) {
                return { ...base, gridTemplateColumns: '1fr', gridTemplateRows: row1, gap: '0.5rem' };
            }
            if (count === 2) {
                return { ...base, gridTemplateColumns: '1fr 1fr', gridTemplateRows: row1, gap: '0.35rem' };
            }
            return { ...base, gridTemplateColumns: '1fr 1fr', gridTemplateRows: `${row1} ${row2}`, gap: '0.35rem' };
        }
        if (count <= 1) return { gridTemplateColumns: '1fr', gridTemplateRows: row1, minHeight: 0, height: '100%' };
        if (count === 2) return { ...base, gridTemplateColumns: '1fr 1fr', gridTemplateRows: row1, gap: '0.5rem' };
        return { gridTemplateColumns: '1fr 1fr', gridTemplateRows: `${row1} ${row2}`, gap: '0.5rem', minHeight: 0, height: '100%' };
    })();

    /** Con PDF: cámaras con altura cómoda + scroll. Con pizarra: cámaras más bajas en móvil para que la pizarra use flex-1. */
    const videoSectionChrome =
        hasPresentation && count >= 2
            ? servicioWhiteboardVisible
                ? 'min-w-0 min-h-0 max-lg:h-auto max-lg:min-h-[min(22vh,200px)] max-lg:max-h-[min(34vh,300px)] shrink-0 p-2 w-[min(100%,24rem)] sm:w-[min(100%,26rem)] lg:h-full lg:flex-shrink-0 lg:max-h-none lg:min-h-0 lg:min-w-[22rem] lg:max-w-[28rem] lg:w-[26rem]'
                : 'min-w-0 min-h-0 max-lg:h-auto max-lg:min-h-[min(30vh,260px)] max-lg:max-h-[min(40vh,320px)] shrink-0 p-2 w-[min(100%,24rem)] sm:w-[min(100%,26rem)] lg:h-full lg:flex-shrink-0 lg:max-h-none lg:min-h-0 lg:min-w-[22rem] lg:max-w-[28rem] lg:w-[26rem]'
            : hasPresentation
                ? servicioWhiteboardVisible
                    ? 'w-full shrink-0 h-auto min-h-[min(20vh,180px)] max-lg:max-h-[min(28vh,260px)] p-2 lg:h-full lg:min-h-0 lg:max-h-none lg:w-64 lg:flex-shrink-0'
                    : 'w-full shrink-0 h-auto min-h-[min(30vh,260px)] max-lg:min-h-[min(32vh,280px)] p-2 lg:h-full lg:min-h-0 lg:max-h-none lg:w-64 lg:flex-shrink-0'
                : 'w-full h-full';

    const videoSection = (
        <div 
            ref={videoPanelRef} 
            className={`relative rounded-2xl overflow-hidden ${videoSectionChrome}`} 
            style={{ background: '#0A1828' }}
        >
            {!isConnected ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-9 h-9 animate-spin" style={{ color: TEAL_LIGHT }} />
                    <p className="text-sm font-medium" style={{ color: TEAL_LIGHT }}>Conectando...</p>
                </div>
            ) : count === 0 ? (
                <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-6 p-4">
                    {participants.length === 0 ? (
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-20 h-20 rounded-full flex items-center justify-center border-2"
                                style={{ background: `${TEAL}20`, borderColor: `${TEAL}40` }}>
                                <VideoOff className="w-8 h-8" style={{ color: `${TEAL_LIGHT}60` }} />
                            </div>
                            <p className="text-sm" style={{ color: `${TEAL_LIGHT}60` }}>Esperando participantes...</p>
                        </div>
                    ) : participants.map((p: any) => {
                        const ui = resolveParticipantUi(p);
                        const label = ui.title;
                        return (
                            <div key={p.sid} className="flex flex-col items-center gap-2 max-w-[44%]">
                                <div
                                    className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white overflow-hidden border-2"
                                    style={{ background: p.isLocal ? TEAL : '#374151', borderColor: p.isLocal ? `${TEAL}88` : 'rgba(255,255,255,0.12)' }}
                                >
                                    {ui.avatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={ui.avatarUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        ui.initial
                                    )}
                                </div>
                                <p className="text-xs text-gray-400 text-center truncate w-full" title={label}>{label}</p>
                                <p className="text-[10px] text-gray-600">Cámara apagada</p>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="absolute inset-0 grid p-1 min-h-0 min-w-0" style={gridStyle}>
                    {cameraTracksSorted.map((trackRef: any) => {
                        const p = trackRef.participant;
                        const pub = trackRef.publication;
                        const trackSid = pub?.trackSid || pub?.track?.sid || 'cam';
                        const ui = resolveParticipantUi(p);
                        const labelFull = ui.title;
                        const labelShort =
                            labelFull.length > 20 ? `${labelFull.slice(0, 18)}…` : labelFull;
                        return (
                            <div
                                key={`${p.sid}-${trackSid}`}
                                className="relative rounded-xl overflow-hidden min-h-0 min-w-0 h-full w-full"
                                style={{ background: '#0D2137', border: p.isLocal ? `2px solid ${TEAL}` : '2px solid rgba(255,255,255,0.1)' }}
                            >
                                <VideoTrack
                                    trackRef={trackRef}
                                    className="absolute inset-0 h-full w-full object-cover"
                                    style={p.isLocal ? { transform: 'scaleX(-1)' } : {}}
                                />
                                <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 rounded-lg px-2 py-0.5 pointer-events-none"
                                    style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}>
                                    <div
                                        className="w-4 h-4 rounded-full flex items-center justify-center text-[7px] font-bold text-white shrink-0 overflow-hidden"
                                        style={{ background: p.isLocal ? TEAL : '#374151' }}
                                    >
                                        {ui.avatarUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={ui.avatarUrl} alt="" className="h-full w-full object-cover" />
                                        ) : (
                                            (p.isLocal && !isOwnStream ? 'T' : ui.initial).slice(0, 2)
                                        )}
                                    </div>
                                    <span className="text-white text-[10px] font-semibold truncate min-w-0" title={labelFull}>
                                        {count === 2 ? labelShort : labelFull}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Sondeo en vivo (misma API que masterclass) */}
            {showPollOverlay && activeServicioPoll && (() => {
                const totalVotes = activeServicioPoll.options.reduce((s: number, o: { votes: number }) => s + (o.votes || 0), 0);
                return (
                    <div
                        className="absolute bottom-2 left-2 z-10 rounded-xl p-3 max-w-[min(16rem,calc(100%-1rem))]"
                        style={{ background: 'rgba(10,22,40,0.92)', backdropFilter: 'blur(12px)', border: `1px solid ${TEAL}40` }}
                    >
                        <div className="flex items-center justify-between mb-1.5 gap-1">
                            <p className="text-white text-[10px] font-bold">Sondeo</p>
                            <button
                                type="button"
                                onClick={() => setDismissedOverlayPollId(activeServicioPoll.id)}
                                className="text-gray-500 text-[10px] hover:text-white shrink-0"
                            >
                                ✕
                            </button>
                        </div>
                        <p className="text-gray-300 text-[10px] mb-2 leading-snug break-words">{activeServicioPoll.question}</p>
                        {activeServicioPoll.options.map((o: { text: string; votes: number }, i: number) => {
                            const pct = totalVotes > 0 ? Math.round(((o.votes || 0) / totalVotes) * 100) : 0;
                            const barColor = i % 2 === 0 ? TEAL : '#4A5568';
                            return (
                                <div key={`${activeServicioPoll.id}-o-${i}`} className="mb-1">
                                    <div className="flex justify-between text-[10px] mb-0.5 gap-1 min-w-0">
                                        <span className="text-white truncate" title={o.text}>{o.text}</span>
                                        <span className="shrink-0" style={{ color: i % 2 === 0 ? TEAL_LIGHT : '#9CA3AF' }}>{pct}%</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                        <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: barColor }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                );
            })()}
        </div>
    );

    const presentationSection = hasPresentation ? (
        <div
            className={
                servicioWhiteboardVisible
                    ? 'relative z-0 flex min-h-[min(32vh,360px)] w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-800 bg-white max-lg:min-h-0 max-lg:flex-1 max-lg:max-h-none lg:min-h-[min(42vh,620px)]'
                    : 'relative z-0 min-h-[min(32vh,360px)] w-full min-w-0 flex-1 overflow-hidden rounded-2xl border border-gray-800 bg-white max-lg:max-h-[min(52vh,520px)] max-lg:flex-none lg:min-h-[min(42vh,620px)] lg:max-h-none'
            }
        >
            {hasLiveScreenShare && (
                <VideoTrack trackRef={liveScreenShareTracks[0]} className="w-full h-full object-contain bg-black" />
            )}
            {effectiveWhiteboard && !hasLiveScreenShare && (
                <div className="w-full h-full absolute inset-0">
                    <WhiteboardPanel sessionId={activeSessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} />
                </div>
            )}
            {effectivePDFReader && !hasLiveScreenShare && !effectiveWhiteboard && (
                <div className="w-full h-full absolute inset-0 bg-[#323639]">
                    <PDFReaderPanel 
                         sessionId={activeSessionId}
                         isHost={isOwnStream}
                         onClose={() => setShowPDFReader(false)}
                         externalPdfUrl={effectivePdfUrl}
                         externalPdfName={isOwnStream ? pdfName : remoteHostState?.pdfName}
                         externalPdfPage={isOwnStream ? pdfPage : (remoteHostState?.pdfPage || 1)}
                         onPdfLoad={(url, name) => {
                             setPdfUrl(url);
                             setPdfName(name);
                             setPdfPage(1);
                         }}
                         onPageChange={(page) => setPdfPage(page)}
                    />
                </div>
            )}
        </div>
    ) : null;

    /* lg:flex-row. Pizarra en móvil: columna flex-1 para que la pizarra llene el hueco entre cabecera y cámaras. */
    const mainStage = (
        <div
            className={`flex w-full min-w-0 flex-col gap-2 lg:h-full lg:min-h-0 lg:flex-row lg:items-stretch ${
                servicioWhiteboardVisible
                    ? 'max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col'
                    : hasPresentation
                      ? 'max-lg:h-auto max-lg:min-h-0'
                      : 'h-full min-h-0'
            }`}
        >
            {presentationSection}
            {videoSection}
        </div>
    );

    // ── Control buttons ────────────────────────────────────────────────────────
    const ctrlBtn = (icon: React.ReactNode, label: string, onClick: () => void, active: boolean, danger = false) => (
        <button onClick={onClick}
            className="flex flex-col items-center gap-0.5 rounded-2xl transition-all active:scale-95 touch-manipulation"
            style={{
                width: 56, padding: '8px 0',
                background: danger ? 'rgba(244,67,54,0.18)' : active ? `${TEAL}25` : 'rgba(255,255,255,0.06)',
                color: danger ? '#f44336' : active ? TEAL_LIGHT : '#9CA3AF',
            }}>
            {icon}
            <span className="text-[9px] font-semibold mt-0.5">{label}</span>
        </button>
    );

    const controls = (
        <div className="flex items-center justify-center gap-2 flex-wrap">
            {ctrlBtn(isCamOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />, isCamOn ? 'Cámara' : 'Sin cám.', () => {
                if (!isCamOn && !isOwnStream && allCamTracks.length >= 8) {
                    alert('Límite alcanzado: Ya hay 8 cámaras activas en la sesión.');
                    return;
                }
                setCam((p: boolean) => !p);
            }, isCamOn)}
            {ctrlBtn(isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />, isMicOn ? 'Mic' : 'Silenciado', () => setMic((p: boolean) => !p), isMicOn)}
            
            {isOwnStream && !coarsePointer && ctrlBtn(<MonitorUp className="w-5 h-5" />, localParticipant?.isScreenShareEnabled ? 'Detener' : 'Compartir', async () => {
                if (localParticipant) {
                    await localParticipant.setScreenShareEnabled(!localParticipant.isScreenShareEnabled, { audio: true });
                }
            }, !!localParticipant?.isScreenShareEnabled)}

            {isOwnStream && coarsePointer && isCamOn && isConnected && ctrlBtn(<RefreshCw className="w-5 h-5" />, 'Voltear', () => { void handleFlipServicioCamera(); }, false)}

            {isOwnStream && ctrlBtn(<Pencil className="w-5 h-5" />, showWhiteboard ? 'Cerrar' : 'Pizarra', () => {
                setShowWhiteboard(!showWhiteboard);
                if (!showWhiteboard) setShowPDFReader(false);
            }, showWhiteboard)}

            {isOwnStream && ctrlBtn(<FileText className="w-5 h-5" />, showPDFReader ? 'Cerrar' : 'PDF', () => {
                setShowPDFReader(!showPDFReader);
                if (!showPDFReader) setShowWhiteboard(false);
            }, showPDFReader)}

            {isOwnStream && ctrlBtn(<BarChart2 className="w-5 h-5" />, 'Sondeo', () => {
                setDismissedOverlayPollId(null);
                setRightTab('encuestas');
                setDrawerOpen(true);
                if (hasPresentation) setMobilePanelSheetOpen(true);
            }, rightTab === 'encuestas')}
            {isOwnStream && (
                <LocalRecorder
                    sessionTitle={session?.title || 'Live Servicio'}
                    hostName={hostName}
                    panelRef={videoPanelRef}
                    localRecordingAudioStreamRef={localMicStreamRef}
                />
            )}
            {isOwnStream ? (
                /* Host: doble confirmación para terminar el live */
                <button onClick={handleHostEnd}
                    className="flex flex-col items-center gap-0.5 rounded-2xl transition-all active:scale-95 touch-manipulation"
                    style={{
                        width: pendingEnd ? 72 : 56, padding: '8px 0',
                        background: pendingEnd ? 'rgba(244,67,54,0.35)' : 'rgba(244,67,54,0.18)',
                        color: '#f44336',
                        outline: pendingEnd ? '2px solid #f44336' : 'none',
                        transition: 'all 0.2s'
                    }}>
                    <PhoneOff className="w-5 h-5" />
                    <span className="text-[9px] font-semibold mt-0.5">
                        {pendingEnd ? '¿Terminar?' : 'Terminar'}
                    </span>
                </button>
            ) : (
                /* Cliente: solo salir de la sala, el live sigue para el host */
                ctrlBtn(<PhoneOff className="w-5 h-5" />, 'Salir', handleLeave, false, true)
            )}
        </div>
    );

    // ── Right panel content ────────────────────────────────────────────────────
    const tabRowItems: { id: 'chat' | 'qa' | 'encuestas' | 'participantes' | 'estudio' | 'acceso'; label: string; icon: typeof MessageSquare }[] =
        useMemo(() => {
            const base: { id: 'chat' | 'qa' | 'encuestas' | 'participantes' | 'estudio' | 'acceso'; label: string; icon: typeof MessageSquare }[] = [
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'qa', label: 'Q&A', icon: HelpCircle },
                { id: 'encuestas', label: 'Sondeo', icon: BarChart2 },
                { id: 'participantes', label: 'Personas', icon: Users },
            ];
            if (isOwnStream) {
                base.push({ id: 'estudio', label: 'Estudio', icon: SlidersHorizontal });
                base.push({ id: 'acceso', label: 'Acceso', icon: Lock });
            }
            return base;
        }, [isOwnStream]);

    const tabs = (
        <div
            className="scrollbar-none flex touch-pan-x flex-shrink-0 overflow-x-auto border-b"
            style={{ borderColor: 'rgba(255,255,255,0.08)' }}
            role="tablist"
            aria-label="Panel de sala (servicio)"
        >
            {tabRowItems.map((t) => (
                <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    className="flex min-h-[44px] min-w-[3.25rem] flex-shrink-0 items-center justify-center gap-0.5 px-2.5 py-2 text-[10px] font-bold transition-all"
                    style={{
                        color: rightTab === t.id ? TEAL_LIGHT : '#6B7280',
                        borderBottom: rightTab === t.id ? `2px solid ${TEAL_LIGHT}` : '2px solid transparent',
                        background: rightTab === t.id ? `${TEAL}10` : 'transparent',
                    }}
                >
                    <t.icon className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="whitespace-nowrap">{t.label}</span>
                </button>
            ))}
        </div>
    );

    /** Espectador en móvil: columna fija oculta; panel desde la derecha (como Masterclass). */
    const servicioViewerNarrowDrawer = !isOwnStream && servicioPanelNarrow;

    const panelBody = (
        <>
            {rightTab === 'chat' && (
                <div className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 p-3 space-y-3 overflow-y-auto overscroll-contain">
                        {chatRows.length === 0 && (
                            <p className="text-center text-gray-600 text-xs mt-6 px-2">
                                Aún no hay mensajes. Escribe abajo para chatear con la sala (se sincroniza en vivo).
                            </p>
                        )}
                        {chatRows.map((m: ServicioChatRow) => {
                            const profileLabel = m.profiles?.nickname?.trim() || m.profiles?.full_name?.trim() || '';
                            const label =
                                profileLabel
                                || (session?.host_id && m.user_id === session.host_id ? hostName : null)
                                || (currentUserId && m.user_id === currentUserId ? 'Tú' : null)
                                || 'Usuario';
                            const avatarUrl = liveChatAvatarSrc(m.profiles);
                            const initial = (label[0] || '?').toUpperCase();
                            const t = m.created_at
                                ? new Date(m.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                                : '';
                            const showMod =
                                isOwnStream &&
                                m.user_id &&
                                currentUserId &&
                                m.user_id !== currentUserId &&
                                (!session?.host_id || m.user_id !== session.host_id);
                            const showMsgMod = isOwnStream && !String(m.id).startsWith('temp-');
                            return (
                                <div
                                    key={m.id}
                                    className={`group flex gap-2 ${String(m.id).startsWith('temp-') ? 'opacity-70' : ''} ${m.is_hidden ? 'rounded-lg border border-amber-500/25 bg-amber-500/5 px-1 py-0.5' : ''}`}
                                >
                                    <div
                                        className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white"
                                        style={{ background: TEAL }}
                                    >
                                        {avatarUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                                        ) : (
                                            initial
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-[10px] font-bold" style={{ color: TEAL_LIGHT }}>{label}</span>
                                            {m.profiles?.is_business && (
                                                <span className="rounded border border-blue-500/30 bg-blue-500/15 px-1 text-[8px] font-bold text-blue-200">
                                                    Negocio
                                                </span>
                                            )}
                                            <span className="text-[9px] text-gray-600">{t}</span>
                                            {m.is_hidden && (
                                                <span className="rounded border border-amber-500/35 bg-amber-500/15 px-1 text-[8px] font-bold text-amber-200">
                                                    Oculto
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-xs leading-tight text-gray-300 break-words whitespace-pre-wrap">{m.message}</p>
                                    </div>
                                    {(showMsgMod || showMod) && (
                                        <div className="flex shrink-0 flex-col items-end gap-1 self-start">
                                            {showMsgMod && (
                                                <div className="flex items-center gap-0.5">
                                                    {!m.is_hidden ? (
                                                        <button
                                                            type="button"
                                                            title="Ocultar a espectadores"
                                                            onClick={() => void moderateServicioChatMessage(m.id, 'hide')}
                                                            className="rounded p-1 text-gray-500 hover:bg-amber-500/15 hover:text-amber-300"
                                                        >
                                                            <EyeOff className="h-3.5 w-3.5" />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            title="Volver a mostrar"
                                                            onClick={() => void moderateServicioChatMessage(m.id, 'show')}
                                                            className="rounded p-1 text-gray-500 hover:bg-emerald-500/15 hover:text-emerald-300"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        title="Eliminar mensaje"
                                                        onClick={() => void moderateServicioChatMessage(m.id, 'delete')}
                                                        className="rounded p-1 text-gray-500 hover:bg-red-500/15 hover:text-red-300"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                            {showMod && (
                                                <div className="flex items-center gap-0.5">
                                                    <button
                                                        type="button"
                                                        title="Silenciar"
                                                        onClick={() => void moderateServicioChatUser(m.user_id, 'mute')}
                                                        className="rounded p-1 text-gray-500 hover:bg-yellow-500/15 hover:text-yellow-300"
                                                    >
                                                        <VolumeX className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Expulsar (30 min)"
                                                        onClick={() => void moderateServicioChatUser(m.user_id, 'kick')}
                                                        className="rounded p-1 text-gray-500 hover:bg-orange-500/15 hover:text-orange-300"
                                                    >
                                                        <UserX className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Bloquear"
                                                        onClick={() => void moderateServicioChatUser(m.user_id, 'ban')}
                                                        className="rounded p-1 text-gray-500 hover:bg-red-500/15 hover:text-red-300"
                                                    >
                                                        <Ban className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        <div ref={chatEndRef} />
                    </div>
                    <div className="p-3 border-t flex-shrink-0" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
                        <div className="relative flex items-center gap-1.5 rounded-xl px-2 py-2 pl-2"
                            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                            {showServicioEmoji && (
                                <ServicioEmojiPicker
                                    onPick={(e) => { setChatInput((prev: string) => prev + e); }}
                                    onClose={() => setShowServicioEmoji(false)}
                                />
                            )}
                            <button
                                type="button"
                                onClick={() => setShowServicioEmoji((v) => !v)}
                                className="flex-shrink-0 p-1.5 rounded-lg transition-colors touch-manipulation"
                                style={{ color: showServicioEmoji ? TEAL_LIGHT : '#6B7280' }}
                                title="Emojis"
                            >
                                <Smile className="w-4 h-4" />
                            </button>
                            <input
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        void sendChat();
                                    }
                                }}
                                placeholder="Escribe un mensaje..."
                                className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder-gray-600 outline-none"
                                disabled={chatSending}
                            />
                            <button
                                type="button"
                                onClick={() => void sendChat()}
                                disabled={chatSending || !chatInput.trim()}
                                style={{ color: TEAL_LIGHT }}
                                className="hover:opacity-70 flex-shrink-0 disabled:opacity-30 p-1"
                            >
                                <Send className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {rightTab === 'qa' && (
                <div className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 p-3 space-y-2 overflow-y-auto overscroll-contain">
                        {qaItems.length === 0 && <p className="text-center text-gray-600 text-xs mt-8">Sin preguntas aún.</p>}
                        {qaItems.map((q: QAItem, i: number) => (
                            <div key={q.id} className="rounded-xl p-3"
                                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                                <div className="flex items-start gap-2">
                                    <span className="text-[10px] font-bold text-gray-500 mt-0.5">{i + 1}.</span>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs text-white font-medium leading-tight">{q.question}</p>
                                        <p className="text-[9px] text-gray-500 mt-0.5 mb-1">{q.user}</p>
                                        {q.answer && (
                                            <div className="mt-1 p-2 rounded-lg bg-black/20 border border-white/5 relative">
                                                <p className="text-[10px] text-gray-300 relative z-10"><span style={{ color: TEAL_LIGHT }} className="font-bold">Respuesta:</span> {q.answer}</p>
                                            </div>
                                        )}
                                    </div>
                                    {q.status === 'answered' && (
                                        <span className="flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0"
                                            style={{ background: `${TEAL}20`, color: TEAL_LIGHT }}>
                                            <CheckCircle className="w-2.5 h-2.5" />Ok
                                        </span>
                                    )}
                                    {q.status === 'pending' && isOwnStream && replyingToId !== q.id && (
                                        <button onClick={() => { setReplyingToId(q.id); setReplyText(''); }}
                                            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 transition-all hover:bg-teal-500/30"
                                            style={{ background: `${TEAL}20`, color: TEAL_LIGHT }}>
                                            Resp.
                                        </button>
                                    )}
                                </div>
                                {replyingToId === q.id && (
                                    <div className="mt-2 flex flex-col gap-1.5 pl-4">
                                        <input 
                                            autoFocus
                                            value={replyText} 
                                            onChange={e => setReplyText(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    answerQA(q.id, replyText);
                                                    setReplyingToId(null);
                                                }
                                            }}
                                            placeholder="Escribe tu respuesta..."
                                            className="w-full bg-black/40 text-[10px] text-white placeholder-gray-600 rounded-md px-2 py-1.5 outline-none border border-white/10"
                                        />
                                        <div className="flex items-center gap-1.5 justify-end">
                                            <button onClick={() => setReplyingToId(null)} className="text-[9px] text-gray-500 hover:text-white px-2 py-1 transition-colors">Cancelar</button>
                                            <button onClick={() => {
                                                answerQA(q.id, replyText);
                                                setReplyingToId(null);
                                            }} className="text-[9px] font-bold text-white px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 transition-colors">Enviar</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    {!isOwnStream && (
                        <div className="p-3 border-t flex-shrink-0" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
                            <div className="flex items-center gap-2 rounded-xl px-3 py-2"
                                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <input value={qaInput} onChange={e => setQaInput(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addQA()}
                                    placeholder="Escribe una pregunta..."
                                    className="flex-1 bg-transparent text-xs text-white placeholder-gray-600 outline-none" />
                                <button onClick={addQA} style={{ color: TEAL_LIGHT }} className="hover:opacity-70 flex-shrink-0">
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
            {rightTab === 'encuestas' && (
                <div className="flex flex-col flex-1 min-h-0 p-3 gap-2 overflow-y-auto overscroll-contain">
                    {isOwnStream && (
                        <button
                            type="button"
                            onClick={() => setShowCreatePoll(true)}
                            className="w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold text-white touch-manipulation"
                            style={{ background: TEAL }}
                        >
                            <Plus className="w-4 h-4" /> Crear sondeo en vivo
                        </button>
                    )}
                    {showCreatePoll && isOwnStream && (
                        <div className="rounded-xl p-3 space-y-2" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <input
                                value={newPoll.question}
                                onChange={(e) => setNewPoll({ ...newPoll, question: e.target.value })}
                                placeholder="Pregunta"
                                className="w-full rounded-lg px-2 py-1.5 text-xs text-white placeholder-gray-600 outline-none"
                                style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.1)' }}
                            />
                            {newPoll.options.map((o: string, i: number) => (
                                <input
                                    key={i}
                                    value={o}
                                    onChange={(e) => {
                                        const opts = [...newPoll.options];
                                        opts[i] = e.target.value;
                                        setNewPoll({ ...newPoll, options: opts });
                                    }}
                                    placeholder={`Opción ${i + 1}`}
                                    className="w-full rounded-lg px-2 py-1.5 text-xs text-white placeholder-gray-600 outline-none"
                                    style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.1)' }}
                                />
                            ))}
                            <button
                                type="button"
                                onClick={() => setNewPoll({ ...newPoll, options: [...newPoll.options, ''] })}
                                className="text-[10px] font-semibold"
                                style={{ color: TEAL_LIGHT }}
                            >
                                + Agregar opción
                            </button>
                            <div className="flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => void createPoll()}
                                    className="flex-1 rounded-lg py-1.5 text-[11px] font-bold text-white"
                                    style={{ background: TEAL }}
                                >
                                    Lanzar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCreatePoll(false)}
                                    className="rounded-lg px-3 py-1.5 text-[11px] text-gray-400"
                                    style={{ background: 'rgba(255,255,255,0.06)' }}
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                    )}
                    {(polls as ServicioPoll[]).map((p) => (
                        <div
                            key={p.id}
                            className="rounded-xl p-3"
                            style={{
                                background: 'rgba(255,255,255,0.04)',
                                border: `1px solid ${p.active ? `${TEAL}55` : 'rgba(255,255,255,0.08)'}`,
                            }}
                        >
                            <div className="flex items-start justify-between gap-2 mb-2">
                                <h5 className="text-xs font-bold text-white leading-tight">{p.question}</h5>
                                {p.active && isOwnStream && (
                                    <button
                                        type="button"
                                        onClick={() => void closePoll(p.id)}
                                        className="text-[10px] font-bold shrink-0 text-red-400"
                                    >
                                        Cerrar
                                    </button>
                                )}
                            </div>
                            {p.options.map((o, i) => {
                                const sum = p.options.reduce((s, x) => s + (x.votes || 0), 0);
                                const barW = sum > 0 ? Math.max(4, (o.votes / sum) * 100) : 4;
                                return (
                                    <div key={`${p.id}-opt-${i}`} className="mb-1.5">
                                        <div className="flex justify-between text-[10px] text-gray-400 gap-1">
                                            <span className="truncate min-w-0">{o.text}</span>
                                            <span className="shrink-0">{o.votes}</span>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                            <div
                                                className="h-full rounded-full transition-all"
                                                style={{ width: `${barW}%`, background: TEAL }}
                                            />
                                        </div>
                                        {!isOwnStream && p.active && !votedPolls.has(p.id) && (
                                            <button
                                                type="button"
                                                onClick={() => void votePoll(p.id, i)}
                                                className="mt-1 w-full rounded py-1 text-[10px] font-bold transition-colors touch-manipulation"
                                                style={{ background: `${TEAL}28`, color: TEAL_LIGHT }}
                                            >
                                                Votar
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                            {!isOwnStream && votedPolls.has(p.id) && (
                                <p className="text-[10px] mt-1" style={{ color: TEAL_LIGHT }}>✓ Ya votaste</p>
                            )}
                        </div>
                    ))}
                    {(polls as ServicioPoll[]).length === 0 && !showCreatePoll && (
                        <p className="text-center text-gray-600 text-xs mt-6 px-2">
                            {isOwnStream
                                ? 'Crea un sondeo para ver resultados en vivo aquí y en el vídeo.'
                                : 'Cuando el anfitrión lance un sondeo, podrás votar aquí.'}
                        </p>
                    )}
                </div>
            )}
            {rightTab === 'participantes' && (
                <div className="flex-1 p-3 space-y-2 overflow-y-auto min-h-0">
                    {participants.length === 0 ? (
                        <p className="text-[10px] text-gray-500 text-center py-6 px-2">
                            {connectionState === ConnectionState.Connected
                                ? 'No hay participantes listados aún. Si acabas de entrar, espera unos segundos.'
                                : 'Conectando a la sala…'}
                        </p>
                    ) : (
                        [...participants]
                            .sort((a: any, b: any) => {
                                const aHost = !!(hostLiveKitIdentity && a.identity === hostLiveKitIdentity);
                                const bHost = !!(hostLiveKitIdentity && b.identity === hostLiveKitIdentity);
                                if (aHost && !bHost) return -1;
                                if (!aHost && bHost) return 1;
                                if (a.isLocal && !b.isLocal) return -1;
                                if (!a.isLocal && b.isLocal) return 1;
                                const na = resolveParticipantUi(a).title;
                                const nb = resolveParticipantUi(b).title;
                                return na.localeCompare(nb);
                            })
                            .map((p: any) => {
                                const ui = resolveParticipantUi(p);
                                const title = ui.title;
                                const isHostMember = ui.isHostMember;
                                return (
                                    <div key={p.sid || p.identity}
                                        className="rounded-xl p-2.5 flex items-center gap-2.5"
                                        style={{
                                            background: p.isLocal ? `${TEAL}12` : 'rgba(255,255,255,0.04)',
                                            border: `1px solid ${p.isLocal ? `${TEAL}35` : 'rgba(255,255,255,0.07)'}`,
                                        }}>
                                        <div
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0 overflow-hidden"
                                            style={{ background: isHostMember ? TEAL : '#4B5563' }}
                                        >
                                            {ui.avatarUrl ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={ui.avatarUrl} alt="" className="h-full w-full object-cover" />
                                            ) : (
                                                ui.initial
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-white truncate" title={title}>{title}</p>
                                            <p className="text-[9px] text-gray-500">
                                                {p.isLocal ? 'Este dispositivo' : (isHostMember ? 'En vivo' : 'Conectado')}
                                                {typeof p.isMicrophoneEnabled === 'boolean' && (
                                                    <span className="ml-1">{p.isMicrophoneEnabled ? '· Mic' : '· Mic off'}</span>
                                                )}
                                            </p>
                                        </div>
                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: TEAL }} title="En sala" />
                                    </div>
                                );
                            })
                    )}
                </div>
            )}
            {rightTab === 'estudio' && (
                <div className="flex flex-col flex-1 min-h-0 p-3 gap-3 overflow-y-auto overscroll-contain">
                    <div
                        className="text-[10px] text-gray-500 leading-snug rounded-lg p-2.5"
                        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
                    >
                        Consulta 1 a 1: audio y vídeo van directo a LiveKit para la menor latencia. No usamos aquí el ecualizador / filtros del modo radio-rifa. Puedes elegir cámara y micrófono abajo; si eres anfitrión, también cámaras extra por QR.
                    </div>
                    {isOwnStream && activeSessionId ? (
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: TEAL_LIGHT }}>
                                Cámaras QR
                            </p>
                            <QRCameraManager sessionId={activeSessionId} compact />
                        </div>
                    ) : (
                        <p className="text-[10px] text-gray-500">
                            Solo el anfitrión puede generar códigos QR para cámaras adicionales.
                        </p>
                    )}
                    <div className="space-y-2 min-h-0">
                        <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: TEAL_LIGHT }}>
                            Dispositivos
                        </p>
                        <DeviceSelector sessionId={activeSessionId || undefined} compact />
                    </div>
                </div>
            )}
            {rightTab === 'acceso' && (
                <div className="flex flex-col flex-1 min-h-0 overflow-y-auto overscroll-contain">
                    {isOwnStream && activeSessionId ? (
                        <div className="p-2 pb-6">
                            <HostAccessPanel sessionId={activeSessionId} isHost />
                        </div>
                    ) : (
                        <div className="flex flex-col flex-1 items-center justify-center p-4 text-center gap-3">
                            <Lock className="w-8 h-8 text-gray-600" />
                            <p className="text-xs text-gray-500 leading-relaxed">
                                El tipo de acceso (público, código o aprobación) lo define el anfitrión. Si no puedes entrar, pide el enlace o el código al profesional.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </>
    );

    return (
        <>
            <RoomAudioRenderer />

            {/* ── Vídeo + panel: anfitrión siempre columna fija; espectador en ≤1023px usa cajón lateral (Masterclass). ── */}
            <div className="flex flex-1 overflow-hidden min-h-0">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2">
                    <div
                        className={`flex min-h-0 flex-1 flex-col ${
                            hasPresentation && !servicioWhiteboardVisible
                                ? 'max-lg:overflow-y-auto max-lg:overscroll-y-contain max-lg:[-webkit-overflow-scrolling:touch] lg:overflow-hidden'
                                : 'overflow-hidden'
                        }`}
                    >
                        {mainStage}
                    </div>
                    <div className="flex-shrink-0 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">{controls}</div>
                </div>
                {!servicioViewerNarrowDrawer && (
                    <div
                        className="flex w-72 min-h-0 flex-shrink-0 flex-col overflow-hidden border-l"
                        style={{ background: '#0A1628', borderColor: 'rgba(255,255,255,0.07)' }}
                    >
                        {tabs}
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{panelBody}</div>
                    </div>
                )}
            </div>

            {servicioViewerNarrowDrawer && servicioViewerSidePanelOpen && (
                <>
                    <button
                        type="button"
                        className="fixed inset-0 z-[10050] bg-black/45"
                        aria-label="Cerrar panel de sala"
                        onClick={() => setServicioViewerSidePanelOpen(false)}
                    />
                    <div
                        id="servicio-viewer-side-toolbar"
                        className="fixed right-0 top-0 z-[10051] flex h-[100dvh] max-h-[100dvh] w-[min(320px,88vw)] max-w-[320px] flex-col border-l border-white/10 shadow-2xl"
                        style={{ background: '#0A1628' }}
                    >
                        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-2 py-2">
                            <span className="truncate pl-1 text-xs font-bold text-white">Chat y paneles</span>
                            <button
                                type="button"
                                onClick={() => setServicioViewerSidePanelOpen(false)}
                                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white/85 hover:bg-white/10"
                                aria-label="Ocultar panel"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        {tabs}
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{panelBody}</div>
                    </div>
                </>
            )}

            {servicioViewerNarrowDrawer && !servicioViewerSidePanelOpen && (
                <button
                    type="button"
                    className="fixed right-0 top-[max(6rem,26svh)] z-[10052] flex max-w-[3.35rem] touch-manipulation flex-col items-center gap-1 rounded-l-xl border border-white/20 border-r-0 bg-[#0A1628] py-2.5 pl-2.5 pr-1.5 text-white shadow-[0_4px_24px_rgba(0,0,0,0.45)] active:scale-[0.98]"
                    onClick={() => setServicioViewerSidePanelOpen(true)}
                    aria-expanded={false}
                    aria-controls="servicio-viewer-side-toolbar"
                >
                    <PanelRightOpen className="h-4 w-4 shrink-0 text-teal-300" aria-hidden />
                    <span className="max-w-[2.4rem] text-center text-[8px] font-bold leading-tight text-white/90">
                        Chat y paneles
                    </span>
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden />
                </button>
            )}

            {/* ── Layout apilado legacy (desactivado: se usa siempre la columna anterior) ──────────────────────────────────── */}
            <div className="hidden flex-col flex-1 overflow-hidden min-h-0">

                {hasPresentation ? (
                    /* ── Presentation mode: TRUE fullscreen — covers entire viewport ── */
                    <div
                        ref={presentationContainerRef}
                        className="fixed inset-0 z-[1000] flex flex-col bg-[#0D1117]"
                        onClick={showControlsTemporarily}
                    >
                        {/* === Presentation content — fills fixed container === */}
                        <div className="flex-1 relative min-h-0 overflow-hidden">
                        {hasLiveScreenShare && (
                            <VideoTrack trackRef={liveScreenShareTracks[0]} className="absolute inset-0 w-full h-full object-contain bg-black" />
                        )}
                        {effectiveWhiteboard && !hasLiveScreenShare && (
                            /* Deja hueco inferior para barra de controles móvil + píxeles seguros — la pizarra se ve completa (hojas + herramientas) */
                            <div className="absolute inset-x-0 top-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom,0px))]">
                                <WhiteboardPanel sessionId={activeSessionId} isHost={isOwnStream} onClose={() => setShowWhiteboard(false)} />
                            </div>
                        )}
                        {effectivePDFReader && !hasLiveScreenShare && !effectiveWhiteboard && (
                            <div className="absolute inset-x-0 top-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom,0px))] bg-[#323639]">
                                <PDFReaderPanel
                                    sessionId={activeSessionId}
                                    isHost={isOwnStream}
                                    onClose={() => setShowPDFReader(false)}
                                    externalPdfUrl={effectivePdfUrl}
                                    externalPdfName={isOwnStream ? pdfName : remoteHostState?.pdfName}
                                    externalPdfPage={isOwnStream ? pdfPage : (remoteHostState?.pdfPage || 1)}
                                    onPdfLoad={(url, name) => { setPdfUrl(url); setPdfName(name); setPdfPage(1); }}
                                    onPageChange={(page) => setPdfPage(page)}
                                />
                            </div>
                        )}

                        {/* Cameras PiP — encima del hueco de controles en móvil */}
                        <div className="absolute left-2 bottom-[calc(10rem+env(safe-area-inset-bottom,0px))] flex flex-row gap-1 z-[200]">
                            {allCamTracks.slice(0, 2).map((trackRef: any) => (
                                <div key={trackRef.participant.sid}
                                    className="w-14 rounded-lg overflow-hidden border shadow-xl"
                                    style={{ borderColor: TEAL, height: 72 }}>
                                    <VideoTrack trackRef={trackRef} className="w-full h-full object-cover"
                                        style={trackRef.participant.isLocal ? { transform: 'scaleX(-1)' } : {}} />
                                </div>
                            ))}
                        </div>

                        {/* ── Overlay controls — fade in/out on tap ── */}
                        <div
                            className="absolute inset-0 z-[500] flex flex-col justify-between pointer-events-none transition-opacity duration-300"
                            style={{ opacity: showMobileControls ? 1 : 0 }}
                        >
                            {/* Top gradient + fullscreen button */}
                            <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 pt-3 pb-8"
                                style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, transparent 100%)' }}>
                                <span className="min-w-0 text-xs font-bold text-white/80 truncate">
                                    {effectiveWhiteboard ? '✏️ Pizarra' : effectivePDFReader ? '📄 PDF' : '🖥 Pantalla'}
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setMobilePanelSheetOpen(true);
                                            setDrawerOpen(true);
                                        }}
                                        className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-white active:scale-95 touch-manipulation"
                                        style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)' }}
                                    >
                                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                        Sala
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); isFullscreen ? exitFullscreenLandscape() : enterFullscreenLandscape(); }}
                                        className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-white text-xs font-bold active:scale-95 touch-manipulation"
                                        style={{ background: 'rgba(0,137,123,0.92)', border: '1px solid rgba(255,255,255,0.3)' }}
                                    >
                                        {isFullscreen
                                            ? <><span style={{ fontSize: 14 }}>✕</span><span>Salir</span></>
                                            : <><span style={{ fontSize: 14 }}>⛶</span><span>Pantalla completa</span></>
                                        }
                                    </button>
                                </div>
                            </div>

                            {/* Bottom gradient + control bar */}
                            <div className="pointer-events-auto pb-1"
                                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 100%)' }}>
                                {controls}
                            </div>
                        </div>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Normal: cameras in fixed-height block */}
                        <div className="flex-shrink-0 mx-2 mt-2 transition-all duration-300 relative"
                            style={{ height: drawerOpen ? '38vw' : '56vw', minHeight: 130 }}>
                            {videoSection}
                        </div>

                        {/* Controls row */}
                        <div className="flex-shrink-0 py-3 px-2" style={{ background: 'rgba(10,22,40,0.96)' }}>
                            {controls}
                        </div>

                        {/* Drawer handle */}
                        <button
                            onClick={() => setDrawerOpen((p: boolean) => !p)}
                            className="flex-shrink-0 flex items-center justify-center gap-1.5 py-1.5 w-full border-t border-b touch-manipulation"
                            style={{
                                background: drawerOpen ? `${TEAL}18` : 'rgba(255,255,255,0.03)',
                                borderColor: 'rgba(255,255,255,0.07)',
                                color: drawerOpen ? TEAL_LIGHT : '#6B7280'
                            }}>
                            {drawerOpen
                                ? <><ChevronDown className="w-4 h-4" /><span className="text-[11px] font-bold">Ocultar panel</span></>
                                : <><ChevronUp className="w-4 h-4" /><span className="text-[11px] font-bold">Chat y herramientas</span></>
                            }
                        </button>

                        {/* Drawer body */}
                        {drawerOpen && (
                            <div className="flex flex-col flex-1 min-h-0 overflow-hidden" style={{ background: '#0A1628' }}>
                                {tabs}
                                <div className="flex flex-col flex-1 min-h-0 overflow-hidden">{panelBody}</div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Móvil web: mismo panel de pestañas que escritorio encima de PDF/pizarra/pantalla (lg+ no usa hoja). */}
            {mobilePanelSheetOpen && (
                <div className="lg:hidden">
                    <button
                        type="button"
                        aria-label="Cerrar panel de sala"
                        className="fixed inset-0 z-[1100] bg-black/55"
                        onClick={() => setMobilePanelSheetOpen(false)}
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Panel de sala"
                        className="fixed inset-x-0 bottom-0 z-[1110] flex max-h-[min(85dvh,640px)] flex-col rounded-t-2xl border border-white/10 shadow-2xl"
                        style={{
                            background: '#0A1628',
                            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                        }}
                    >
                        <div className="flex flex-shrink-0 items-center justify-between border-b border-white/10 px-3 py-2.5">
                            <span className="text-xs font-bold text-white">Chat, Q&amp;A, sondeo… (igual que escritorio)</span>
                            <button
                                type="button"
                                onClick={() => setMobilePanelSheetOpen(false)}
                                className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"
                            >
                                <X className="h-5 w-5" aria-hidden />
                            </button>
                        </div>
                        {tabs}
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{panelBody}</div>
                    </div>
                </div>
            )}
        </>
    );
}

/** Botón + menú vertical de pestañas (host). Compartido barra móvil / escritorio. */
function ServicioHostBarTools({
    menuOpen,
    setMenuOpen,
    setRightTab,
    setPanelFocusNonce,
    showWhiteboard,
    setShowWhiteboard,
    showPDFReader,
    setShowPDFReader,
    wrapperClassName,
    stopPropagationOnToggle,
}: {
    menuOpen: boolean;
    setMenuOpen: Dispatch<SetStateAction<boolean>>;
    setRightTab: (t: 'chat' | 'qa' | 'encuestas' | 'participantes' | 'estudio' | 'acceso') => void;
    setPanelFocusNonce: Dispatch<SetStateAction<number>>;
    showWhiteboard: boolean;
    setShowWhiteboard: (v: boolean) => void;
    showPDFReader: boolean;
    setShowPDFReader: (v: boolean) => void;
    wrapperClassName: string;
    stopPropagationOnToggle?: boolean;
}) {
    return (
        <div className={wrapperClassName}>
            <button
                type="button"
                onClick={(e) => {
                    if (stopPropagationOnToggle) e.stopPropagation();
                    setMenuOpen((o) => !o);
                }}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/90 transition-colors hover:bg-white/10"
                title="Menú de sala"
            >
                <SlidersHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
                <>
                    <button
                        type="button"
                        className="fixed inset-0 z-[10020] bg-black/40"
                        aria-label="Cerrar menú"
                        onClick={() => setMenuOpen(false)}
                    />
                    <div
                        role="menu"
                        className="absolute right-0 top-full z-[10021] mt-1.5 w-[min(17rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-white/10 bg-[#141516] py-1 shadow-2xl"
                    >
                        {(
                            [
                                { id: 'chat' as const, icon: MessageSquare, label: 'Chat' },
                                { id: 'qa' as const, icon: HelpCircle, label: 'Q&A' },
                                { id: 'encuestas' as const, icon: BarChart2, label: 'Sondeo' },
                                { id: 'participantes' as const, icon: Users, label: 'Personas' },
                                { id: 'estudio' as const, icon: SlidersHorizontal, label: 'Estudio' },
                                { id: 'acceso' as const, icon: Lock, label: 'Acceso' },
                            ] as const
                        ).map((row) => (
                            <button
                                key={row.id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setRightTab(row.id);
                                    setPanelFocusNonce((n) => n + 1);
                                    setMenuOpen(false);
                                }}
                                className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-white/90 transition-colors hover:bg-white/10"
                            >
                                <row.icon className="h-4 w-4 shrink-0 text-teal-300" aria-hidden />
                                <span className="font-semibold">{row.label}</span>
                            </button>
                        ))}
                        <div className="my-1 border-t border-white/10" />
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setShowWhiteboard(!showWhiteboard);
                                if (!showWhiteboard) setShowPDFReader(false);
                                setPanelFocusNonce((n) => n + 1);
                                setMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-white/90 transition-colors hover:bg-white/10"
                        >
                            <Pencil className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
                            <span className="font-semibold">{showWhiteboard ? 'Cerrar pizarra' : 'Pizarra'}</span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setShowPDFReader(!showPDFReader);
                                if (!showPDFReader) setShowWhiteboard(false);
                                setPanelFocusNonce((n) => n + 1);
                                setMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-white/90 transition-colors hover:bg-white/10"
                        >
                            <FileText className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                            <span className="font-semibold">{showPDFReader ? 'Cerrar PDF' : 'Lector PDF'}</span>
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Exported shell — holds state and mounts ONE LiveKitRoom
// ─────────────────────────────────────────────────────────────────────────────
export default function ServicioLiveRoom({
    session, isOwnStream, livekitToken, livekitUrl, endLive, hostName, elapsedSecs: externalElapsedSecs,
    showWhiteboard, setShowWhiteboard,
    showPDFReader, setShowPDFReader,
    pdfUrl, setPdfUrl, pdfName, setPdfName, pdfPage, setPdfPage,
    remoteHostState,
    sessionId,
    currentUserId,
    currentUserName,
}: {
    session: any; isOwnStream: boolean; livekitToken: string;
    livekitUrl: string; endLive: () => void; hostName: string; elapsedSecs?: number;
    showWhiteboard?: boolean; setShowWhiteboard?: (v: boolean) => void;
    showPDFReader?: boolean; setShowPDFReader?: (v: boolean) => void;
    pdfUrl?: string | null; setPdfUrl?: (url: string | null) => void;
    pdfName?: string | null; setPdfName?: (name: string | null) => void;
    pdfPage?: number; setPdfPage?: (page: number) => void;
    remoteHostState?: any;
    sessionId?: string;
    currentUserId?: string;
    currentUserName?: string | null;
}) {
    const [mic, setMic] = useState(true);
    const [cam, setCam] = useState(true);
    // elapsed: use external value from parent (authoritative timer) if available
    const elapsed = externalElapsedSecs ?? 0;
    const [rightTab, setRightTab] = useState<'chat' | 'qa' | 'encuestas' | 'participantes' | 'estudio' | 'acceso'>('chat');
    /** Menú vertical en la barra (host), mismo criterio que Masterclass: abre pestañas / acciones rápidas. */
    const [servicioHostToolsOpen, setServicioHostToolsOpen] = useState(false);
    const [panelFocusNonce, setPanelFocusNonce] = useState(0);
    const [chatInput, setChatInput] = useState('');
    const [qaInput, setQaInput] = useState('');

    // ── Grabación real (egress API) ───────────────────────────
    // Sincroniza con session.egress_id para que si ya hay un egress activo,
    // el botón muestre el estado correcto al montar.
    const [egressActive, setEgressActive] = useState<boolean>(() => !!session?.egress_id);
    const [egressLoading, setEgressLoading] = useState(false);

    // Si session.egress_id cambia (e.g. via realtime), sincronizar
    useEffect(() => {
        setEgressActive(!!session?.egress_id);
    }, [session?.egress_id]);

    const toggleEgress = async () => {
        if (egressLoading) return;
        setEgressLoading(true);
        try {
            if (!egressActive) {
                // Iniciar grabación
                const res = await fetch('/api/egress/start', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ session_id: session?.id }),
                });
                const data = await res.json();
                if (data.ok || data.already_active) {
                    setEgressActive(true);
                    console.log('[ServicioLiveRoom] Egress iniciado:', data.egress_id);
                } else {
                    console.error('[ServicioLiveRoom] Error al iniciar egress:', data.error);
                    alert('No se pudo iniciar la grabación: ' + (data.error || 'Error desconocido'));
                }
            } else {
                // Detener grabación
                const res = await fetch('/api/egress/stop', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ session_id: session?.id }),
                });
                const data = await res.json();
                if (data.ok) {
                    setEgressActive(false);
                    console.log('[ServicioLiveRoom] Egress detenido');
                } else {
                    console.error('[ServicioLiveRoom] Error al detener egress:', data.error);
                    alert('No se pudo detener la grabación: ' + (data.error || 'Error desconocido'));
                }
            }
        } catch (e) {
            console.error('[ServicioLiveRoom] toggleEgress error:', e);
        } finally {
            setEgressLoading(false);
        }
    };

    // ── Horas restantes ──────────────────────────────────────
    const [remainingSecs, setRemainingSecs] = useState<number | null>(null);
    const [hoursLoaded, setHoursLoaded] = useState(false);
    const autoEndedRef = useRef(false);

    // Fetch horas restantes al montar (solo para el host)
    useEffect(() => {
        if (!isOwnStream || !session?.status) return;
        const fetchHours = async () => {
            try {
                const res = await fetch('/api/live/hours');
                if (!res.ok) return;
                const data = await res.json();
                // Calcular segundos totales (horas gratis + compradas)
                const freeMinutes = data.free_mins_remaining_today ?? 0;
                const extraMinutes = data.extra_mins_balance ?? 0;
                const totalSecs = (freeMinutes + extraMinutes) * 60;
                // Descontar el tiempo que ya lleva el live
                const alreadyUsedSecs = externalElapsedSecs ?? 0;
                const net = Math.max(0, totalSecs - alreadyUsedSecs);
                setRemainingSecs(net);
                setHoursLoaded(true);
            } catch (e) {
                console.warn('[ServicioLiveRoom] No se pudieron cargar las horas:', e);
            }
        };
        fetchHours();
    }, [isOwnStream, session?.status]);

    // Descuento segundo a segundo
    useEffect(() => {
        if (!isOwnStream || !hoursLoaded) return;
        if (session?.status !== 'live') return;
        const interval = setInterval(() => {
            setRemainingSecs(prev => {
                if (prev === null) return prev;
                const next = Math.max(0, prev - 1);
                // Auto-terminar cuando llegue a 0
                if (next === 0 && !autoEndedRef.current) {
                    autoEndedRef.current = true;
                    console.warn('[ServicioLiveRoom] Horas agotadas, terminando live...');
                    setTimeout(() => endLive(), 1000); // 1s de gracia
                }
                return next;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, [isOwnStream, hoursLoaded, session?.status, endLive]);

    const fmtRemaining = (s: number) => {
        if (s >= 3600) {
            const h = Math.floor(s / 3600);
            const m = Math.floor((s % 3600) / 60);
            return `${h}h ${m}m`;
        }
        if (s >= 60) return `${Math.floor(s / 60)}m ${s % 60}s`;
        return `${s}s`;
    };
    const isHoursWarning = remainingSecs !== null && remainingSecs <= 600 && remainingSecs > 300; // < 10 min
    const isHoursCritical = remainingSecs !== null && remainingSecs <= 300; // < 5 min
    const isHoursImminent = remainingSecs !== null && remainingSecs <= 60; // < 1 min
    const [chatRows, setChatRows] = useState<ServicioChatRow[]>([]);
    const [chatSending, setChatSending] = useState(false);
    const [qaItems, setQaItems] = useState<QAItem[]>([]);
    const [polls, setPolls] = useState<ServicioPoll[]>([]);
    const [votedPolls, setVotedPolls] = useState<Set<string>>(() => new Set());
    const [showCreatePoll, setShowCreatePoll] = useState(false);
    const [newPoll, setNewPoll] = useState({ question: '', options: ['', ''] as string[] });
    const chatEndRef = useRef<HTMLDivElement>(null);
    const chatReloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isLive = session?.status === 'live';

    useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatRows]);

    const fmt = (s: number) => {
        const h = Math.floor(s / 3600).toString().padStart(2, '0');
        const m = Math.floor((s % 3600) / 60).toString().padStart(2, '0');
        const sec = (s % 60).toString().padStart(2, '0');
        return h === '00' ? `${m}:${sec}` : `${h}:${m}:${sec}`;
    };

    const loadChatMessages = useCallback(async () => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        try {
            const token = (await supabase.auth.getSession()).data.session?.access_token;
            const headers: Record<string, string> = {};
            if (token) headers.Authorization = `Bearer ${token}`;
            const res = await fetch(`/api/live/chat?session_id=${encodeURIComponent(activeSessionId)}`, { headers });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Servicio chat] GET HTTP', res.status, data);
                return;
            }
            const rawList = (data as { messages?: unknown }).messages;
            const list = Array.isArray(rawList) ? rawList : [];
            const rows = list
                .map((m) => ({
                    id: String((m as Record<string, unknown>).id),
                    message: String((m as Record<string, unknown>).message ?? (m as Record<string, unknown>).content ?? ''),
                    created_at: String((m as Record<string, unknown>).created_at ?? ''),
                    user_id: String((m as Record<string, unknown>).user_id ?? ''),
                    is_hidden: !!(m as Record<string, unknown>).is_hidden,
                    profiles: ((m as Record<string, unknown>).profiles as ServicioChatRow['profiles']) ?? null,
                }))
                .filter((m) => m.message.trim() && !isPodcastShoutoutMarker(m.message));
            setChatRows(rows);
        } catch (e) {
            console.error('[Servicio chat] load', e);
        }
    }, [sessionId, session?.id]);

    const scheduleChatReloadFromApi = useCallback(() => {
        if (chatReloadTimerRef.current) clearTimeout(chatReloadTimerRef.current);
        chatReloadTimerRef.current = setTimeout(() => {
            chatReloadTimerRef.current = null;
            void loadChatMessages();
        }, 400);
    }, [loadChatMessages]);

    useEffect(() => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        void loadChatMessages();
        const channel = supabaseLive
            .channel(`servicio_live_chat:${activeSessionId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'live_chat_messages',
                    filter: `session_id=eq.${activeSessionId}`,
                },
                async (payload) => {
                    const msg = payload.new as Record<string, unknown>;
                    const body = String(msg?.message ?? msg?.content ?? '').trim();
                    if (!body || isPodcastShoutoutMarker(body)) return;
                    const uid = String(msg.user_id || '');
                    const bpId = msg.business_profile_id as string | undefined;
                    let profile: ServicioChatRow['profiles'] = null;
                    try {
                        if (bpId) {
                            const { data: bp } = await supabaseLive
                                .from('business_profiles')
                                .select('id, name, avatar_url, handle')
                                .eq('id', bpId)
                                .maybeSingle();
                            if (bp) {
                                profile = {
                                    id: uid,
                                    full_name: bp.name,
                                    avatar_url: bp.avatar_url,
                                    nickname: bp.handle,
                                    is_business: true,
                                };
                            }
                        } else {
                            const { data: p } = await supabaseLive
                                .from('profiles')
                                .select('id, full_name, nickname, avatar_url')
                                .eq('id', uid)
                                .maybeSingle();
                            profile = p ?? null;
                        }
                    } catch {
                        profile = null;
                    }
                    if (!profile) scheduleChatReloadFromApi();
                    const newRow: ServicioChatRow = {
                        id: String(msg.id),
                        message: body,
                        created_at: String(msg.created_at || new Date().toISOString()),
                        user_id: uid,
                        is_hidden: !!(msg as { is_hidden?: boolean }).is_hidden,
                        profiles: profile,
                    };
                    setChatRows((prev) => {
                        if (prev.some((r) => r.id === newRow.id)) return prev;
                        const filtered = prev.filter(
                            (m) =>
                                !(
                                    m.id.startsWith('temp-') &&
                                    m.message === body &&
                                    m.user_id === uid
                                ),
                        );
                        return [...filtered, newRow];
                    });
                },
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'live_chat_messages',
                    filter: `session_id=eq.${activeSessionId}`,
                },
                () => { void loadChatMessages(); },
            )
            .subscribe();
        return () => {
            if (chatReloadTimerRef.current) clearTimeout(chatReloadTimerRef.current);
            supabaseLive.removeChannel(channel);
        };
    }, [loadChatMessages, scheduleChatReloadFromApi, sessionId, session?.id]);

    useEffect(() => {
        const id = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') void loadChatMessages();
        }, 4000);
        return () => clearInterval(id);
    }, [loadChatMessages]);

    const moderateServicioChatMessage = async (messageId: string, action: 'hide' | 'show' | 'delete') => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Inicia sesión para moderar');
            return;
        }
        if (action === 'delete' && !confirm('¿Eliminar este mensaje para todos?')) return;
        const r = await moderateLiveChatMessage(activeSessionId, messageId, action, token);
        if (!r.ok) alert(r.error || 'No se pudo completar');
        void loadChatMessages();
    };

    const moderateServicioChatUser = async (targetUserId: string, action: 'mute' | 'ban' | 'kick') => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Inicia sesión para moderar');
            return;
        }
        try {
            const res = await fetch('/api/live/chat/moderate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ session_id: activeSessionId, target_user_id: targetUserId, action }),
            });
            const data = await res.json().catch(() => ({}));
            alert((data as { message?: string }).message || (data as { error?: string }).error || 'Listo');
        } catch {
            alert('No se pudo aplicar la moderación');
        }
    };

    const sendChat = async () => {
        const text = chatInput.trim();
        if (!text || chatSending) return;
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        if (!currentUserId) {
            alert('Inicia sesión para chatear.');
            return;
        }
        setChatSending(true);
        const tempId = `temp-${Date.now()}`;
        const optimistic: ServicioChatRow = {
            id: tempId,
            message: text,
            created_at: new Date().toISOString(),
            user_id: currentUserId,
            profiles: {
                id: currentUserId,
                nickname: currentUserName?.trim() || null,
                full_name: null,
                avatar_url: null,
            },
        };
        setChatRows((p) => [...p, optimistic]);
        setChatInput('');
        try {
            const token = (await supabase.auth.getSession()).data.session?.access_token;
            if (!token) {
                alert('Tu sesión expiró, recarga la página.');
                setChatRows((p) => p.filter((m) => m.id !== tempId));
                setChatInput(text);
                return;
            }
            const res = await fetch('/api/live/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ session_id: activeSessionId, message: text }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && (data as { ok?: boolean }).ok && (data as { message?: Record<string, unknown> }).message) {
                const raw = (data as { message: Record<string, unknown> }).message;
                const saved: ServicioChatRow = {
                    id: String(raw.id),
                    message: String(raw.message ?? raw.content ?? text),
                    created_at: String(raw.created_at ?? new Date().toISOString()),
                    user_id: String(raw.user_id ?? ''),
                    profiles: (raw.profiles as ServicioChatRow['profiles']) ?? null,
                };
                setChatRows((p) => p.map((m) => (m.id === tempId ? saved : m)));
            } else {
                setChatRows((p) => p.filter((m) => m.id !== tempId));
                setChatInput(text);
                const err = (data as { error?: string }).error;
                console.error('[Servicio chat] POST', res.status, data);
                alert(err || `No se envió el chat (${res.status}). Revisa la consola.`);
            }
        } catch (e) {
            console.error('[Servicio chat] send', e);
            setChatRows((p) => p.filter((m) => m.id !== tempId));
            setChatInput(text);
            alert('Error de red al enviar el mensaje.');
        } finally {
            setChatSending(false);
        }
    };

    // ── Q&A: GET vía API (service role) — el cliente supabaseLive a menudo no puede leer live_* con JWT en proyecto Live aparte
    const loadQA = useCallback(async () => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        try {
            const res = await fetch(`/api/live/qa?session_id=${encodeURIComponent(activeSessionId)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Servicio Q&A] GET error', data);
                return;
            }
            const rows = Array.isArray((data as { items?: unknown }).items) ? (data as { items: any[] }).items : [];
            const mapped: QAItem[] = [...rows]
                .reverse()
                .map((row: any) => ({
                    id: row.id,
                    user: (row.user_name && String(row.user_name).trim()) || 'Usuario',
                    question: row.question,
                    status: row.is_answered ? 'answered' : 'pending',
                    answer: row.answer || undefined,
                }));
            setQaItems(mapped);
        } catch (e) {
            console.error('[Servicio Q&A] load', e);
        }
    }, [sessionId, session?.id]);

    useEffect(() => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        void loadQA();
        const poll = setInterval(() => void loadQA(), 12000);
        const sub = supabaseLive.channel(`qa-servicio:${activeSessionId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_qa_items', filter: `session_id=eq.${activeSessionId}` }, () => void loadQA())
            .subscribe();
        return () => {
            clearInterval(poll);
            supabaseLive.removeChannel(sub);
        };
    }, [loadQA, sessionId, session?.id]);

    const addQA = async () => {
        const activeSessionId = sessionId || session?.id;
        const text = qaInput.trim();
        if (!text || !activeSessionId) return;
        if (!currentUserId) {
            alert('Inicia sesión para enviar preguntas.');
            return;
        }
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Sesión no válida. Vuelve a iniciar sesión.');
            return;
        }
        setQaInput('');
        try {
            const res = await fetch('/api/live/qa', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    session_id: activeSessionId,
                    question: text,
                    user_name: (currentUserName && currentUserName.trim()) ? currentUserName.trim().slice(0, 120) : 'Participante',
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[QA] API err', data);
                alert((data as { error?: string }).error || 'No se pudo enviar la pregunta.');
                setQaInput(text);
            } else {
                void loadQA();
            }
        } catch (e) {
            console.error('[QA] insert err', e);
            alert('No se pudo enviar la pregunta.');
            setQaInput(text);
        }
    };

    const answerQA = async (id: string, text: string = '') => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Sesión no válida.');
            return;
        }
        
        const answerText = text.trim() || undefined;
        const prev = qaItems;
        setQaItems(p => p.map(q => q.id === id ? { ...q, status: 'answered' as const, answer: answerText } : q));
        try {
            const res = await fetch('/api/live/qa', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    session_id: activeSessionId,
                    question_id: id,
                    action: 'answer',
                    answer: answerText || null,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[QA] PATCH err', data);
                setQaItems(prev);
                alert((data as { error?: string }).error || 'No se pudo marcar la pregunta.');
            }
        } catch (e) {
            console.error('[QA] update err', e);
            setQaItems(prev);
            alert('No se pudo marcar la pregunta.');
        }
    };

    const loadPollsFromDb = useCallback(async () => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        try {
            const token = (await supabase.auth.getSession()).data.session?.access_token;
            const headers: Record<string, string> = {};
            if (token) headers.Authorization = `Bearer ${token}`;
            const res = await fetch(`/api/live/polls?session_id=${encodeURIComponent(activeSessionId)}`, { headers });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Servicio polls] load', data);
                return;
            }
            const pData = Array.isArray((data as { polls?: unknown }).polls)
                ? (data as { polls: any[] }).polls
                : [];
            const votedIds: string[] = Array.isArray((data as { voted_poll_ids?: unknown }).voted_poll_ids)
                ? (data as { voted_poll_ids: string[] }).voted_poll_ids
                : [];
            const mapped: ServicioPoll[] = [];
            for (const p of pData) {
                const optionsRaw = p.options;
                const options: { text: string; votes: number }[] = [];
                if (Array.isArray(optionsRaw)) {
                    for (const o of optionsRaw) {
                        if (typeof o === 'string') options.push({ text: o, votes: 0 });
                        else if (o && typeof o === 'object') {
                            options.push({
                                text: String((o as { text?: string }).text || ''),
                                votes: Number((o as { votes?: number }).votes) || 0,
                            });
                        }
                    }
                }
                mapped.push({
                    id: p.id,
                    question: p.question,
                    options,
                    active: p.is_active !== false,
                });
            }
            setPolls(mapped);
            setVotedPolls(new Set(votedIds));
        } catch (e) {
            console.error('[Servicio polls] load', e);
        }
    }, [sessionId, session?.id]);

    useEffect(() => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        void loadPollsFromDb();
        const ch = supabaseLive
            .channel(`servicio_poll_pg:${activeSessionId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_polls', filter: `session_id=eq.${activeSessionId}` },
                () => { void loadPollsFromDb(); },
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_poll_votes' },
                () => { void loadPollsFromDb(); },
            )
            .subscribe();
        const iv = setInterval(() => { void loadPollsFromDb(); }, 5000);
        return () => {
            supabaseLive.removeChannel(ch);
            clearInterval(iv);
        };
    }, [loadPollsFromDb, sessionId, session?.id]);

    const createPoll = async () => {
        if (!isOwnStream) return;
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const opts = newPoll.options.map((o) => o.trim()).filter(Boolean);
        if (!newPoll.question.trim() || opts.length < 2) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Inicia sesión para lanzar un sondeo.');
            return;
        }
        try {
            const res = await fetch('/api/live/polls', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    session_id: activeSessionId,
                    question: newPoll.question.trim(),
                    options: opts,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo crear el sondeo');
                return;
            }
            setNewPoll({ question: '', options: ['', ''] });
            setShowCreatePoll(false);
            await loadPollsFromDb();
        } catch {
            alert('Error de red');
        }
    };

    const closePoll = async (pollId: string) => {
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) return;
        try {
            const res = await fetch('/api/live/polls', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ session_id: activeSessionId, poll_id: pollId, action: 'close' }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo cerrar');
                return;
            }
            await loadPollsFromDb();
        } catch {
            alert('Error de red');
        }
    };

    const votePoll = async (pollId: string, optionIndex: number) => {
        if (votedPolls.has(pollId)) return;
        const activeSessionId = sessionId || session?.id;
        if (!activeSessionId) return;
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) {
            alert('Inicia sesión para votar.');
            return;
        }
        const poll = polls.find((p) => p.id === pollId);
        if (!poll || !poll.active) return;
        try {
            const res = await fetch('/api/live/polls', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    session_id: activeSessionId,
                    poll_id: pollId,
                    action: 'vote',
                    option_index: optionIndex,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo votar');
                return;
            }
            setVotedPolls((prev) => new Set(prev).add(pollId));
            await loadPollsFromDb();
        } catch {
            alert('Error de red');
        }
    };

    return (
        <div className="fixed inset-0 z-[10000] flex flex-col" style={{ background: '#0D1B2A', fontFamily: 'Inter, sans-serif' }}>
            {/* HORAS INMIENTES: banner de advertencia */}
            {isOwnStream && isHoursImminent && remainingSecs !== null && (
                <div className="flex-shrink-0 flex items-center justify-center gap-2 px-3 py-2 text-white text-xs font-bold animate-pulse"
                    style={{ background: '#c62828' }}>
                    <span>⚠️ Tu tiempo de live se acaba en {fmtRemaining(remainingSecs)} — el live se terminará automáticamente</span>
                </div>
            )}
            {isOwnStream && isHoursCritical && !isHoursImminent && remainingSecs !== null && (
                <div className="flex-shrink-0 flex items-center justify-center gap-2 px-3 py-1.5 text-white text-xs font-semibold"
                    style={{ background: '#e65100' }}>
                    <span>⏰ Te quedan {fmtRemaining(remainingSecs)} de live — <a href="/dashboard/tienda-lives" target="_blank" className="underline font-bold">Comprar más horas</a></span>
                </div>
            )}
            {/* TOP BAR (cabecera de sesión — siempre visible; la retráctil en móvil es la barra de pestañas Chat/Q&A en ServicioInner). */}
            <div
                className="relative z-[10003] flex flex-shrink-0 items-center justify-between border-b px-3 py-2"
                style={{ background: '#0A1628', borderColor: 'rgba(255,255,255,0.08)' }}
            >
                <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: TEAL }}>
                        <Radio className="h-3.5 w-3.5 animate-pulse text-white" />
                    </div>
                    <span className="truncate text-sm font-bold text-white">
                        GoPocket <span style={{ color: TEAL_LIGHT }}>Live</span> · Servicio
                    </span>
                </div>
                <div className="mx-1 min-w-0 flex-1 text-center sm:mx-2">
                    <p className="truncate text-xs font-semibold text-white">{session?.title || 'Consulta en Vivo'}</p>
                    <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2">
                        {isLive && (
                            <>
                                <span className="flex items-center gap-1 text-[10px] font-bold text-red-400">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
                                    EN VIVO
                                </span>
                                <span className="flex items-center gap-1 text-[10px] text-gray-400">
                                    <Clock className="h-3 w-3" />
                                    {fmt(elapsed)}
                                </span>
                                {isOwnStream && remainingSecs !== null && (
                                    <span
                                        className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                                        style={{
                                            background: isHoursImminent
                                                ? 'rgba(198,40,40,0.3)'
                                                : isHoursCritical
                                                  ? 'rgba(230,81,0,0.25)'
                                                  : isHoursWarning
                                                    ? 'rgba(245,124,0,0.2)'
                                                    : 'rgba(0,137,123,0.2)',
                                            color: isHoursImminent
                                                ? '#ef5350'
                                                : isHoursCritical
                                                  ? '#ff7043'
                                                  : isHoursWarning
                                                    ? '#ffa726'
                                                    : TEAL_LIGHT,
                                            border: `1px solid ${
                                                isHoursImminent
                                                    ? '#ef535050'
                                                    : isHoursCritical
                                                      ? '#ff704350'
                                                      : isHoursWarning
                                                        ? '#ffa72650'
                                                        : `${TEAL}50`
                                            }`,
                                        }}
                                    >
                                        ⏱ {fmtRemaining(remainingSecs)}
                                    </span>
                                )}
                            </>
                        )}
                    </div>
                </div>
                {isOwnStream && (
                    <ServicioHostBarTools
                        menuOpen={servicioHostToolsOpen}
                        setMenuOpen={setServicioHostToolsOpen}
                        setRightTab={setRightTab}
                        setPanelFocusNonce={setPanelFocusNonce}
                        showWhiteboard={!!showWhiteboard}
                        setShowWhiteboard={setShowWhiteboard ?? (() => {})}
                        showPDFReader={!!showPDFReader}
                        setShowPDFReader={setShowPDFReader ?? (() => {})}
                        wrapperClassName="relative shrink-0"
                    />
                )}
            </div>

            {/* SINGLE LiveKitRoom — layout handled by ServicioInner */}
            {livekitToken && livekitUrl ? (
                <LiveKitRoom
                    token={livekitToken}
                    serverUrl={livekitUrl}
                    connect={true}
                    audio={isOwnStream ? true : mic}
                    video={cam}
                    className="flex-1 flex flex-col min-h-0 overflow-hidden"
                    style={{ background: 'transparent' }}
                    options={{
                        videoCaptureDefaults: {
                            resolution: { width: 1280, height: 720, frameRate: 24 },
                            facingMode: 'user',
                        },
                        publishDefaults: {
                            videoCodec: 'h264',
                            simulcast: true,
                        },
                        dynacast: true,
                        adaptiveStream: true,
                    }}
                >
                    <ServicioInner
                        isCamOn={cam} isMicOn={mic} session={session}
                        polls={polls}
                        votedPolls={votedPolls}
                        showCreatePoll={showCreatePoll}
                        setShowCreatePoll={setShowCreatePoll}
                        newPoll={newPoll}
                        setNewPoll={setNewPoll}
                        createPoll={createPoll}
                        closePoll={closePoll}
                        votePoll={votePoll}
                        elapsed={elapsed} fmt={fmt} hostName={hostName}
                        isOwnStream={isOwnStream} endLive={endLive} leaveRoom={() => (isOwnStream ? redirectToLivePreviewAfterEnd(session) : (window.location.href = currentUserId ? `/perfil/${encodeURIComponent(currentUserId)}` : '/live'))}
                        setCam={setCam} setMic={setMic}
                        chatRows={chatRows} chatInput={chatInput}
                        setChatInput={setChatInput} sendChat={sendChat} chatSending={chatSending}
                        chatEndRef={chatEndRef} qaItems={qaItems}
                        qaInput={qaInput} setQaInput={setQaInput}
                        addQA={addQA} answerQA={answerQA}
                        rightTab={rightTab} setRightTab={setRightTab}
                        showWhiteboard={showWhiteboard ?? false}
                        setShowWhiteboard={setShowWhiteboard ?? (() => {})}
                        showPDFReader={showPDFReader ?? false}
                        setShowPDFReader={setShowPDFReader ?? (() => {})}
                        pdfUrl={pdfUrl ?? null}
                        setPdfUrl={setPdfUrl ?? (() => {})}
                        pdfName={pdfName ?? null}
                        setPdfName={setPdfName ?? (() => {})}
                        pdfPage={pdfPage ?? 1}
                        setPdfPage={setPdfPage ?? (() => {})}
                        remoteHostState={remoteHostState ?? {}}
                        sessionId={sessionId ?? session?.id}
                        currentUserId={currentUserId}
                        currentUserName={currentUserName ?? undefined}
                        panelFocusNonce={panelFocusNonce}
                    />
                </LiveKitRoom>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-10 h-10 animate-spin" style={{ color: TEAL_LIGHT }} />
                    <p className="text-sm" style={{ color: TEAL_LIGHT }}>Conectando al servidor...</p>
                </div>
            )}
        </div>
    );
}
