'use client';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { supabase, supabaseLive } from '@/lib/supabase/multi-client';
import {
    Mic, MicOff, Video, VideoOff, PhoneOff,
    MessageSquare, HelpCircle, Users,
    Send, ChevronRight, Radio, Clock, BarChart2,
    CheckCircle, Loader2, Circle, ChevronDown, ChevronUp, Settings,
    Disc, StopCircle, X, MonitorUp, Pencil, FileText,
    SlidersHorizontal, Lock, Smile, RefreshCw, PlayCircle, Eye, EyeOff, Trash2, Maximize, Minimize, PlusCircle,
    VolumeX, UserX, Ban,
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
import { moderateLiveChatMessage } from '@/lib/live/liveChatMessageModerate';

const TEAL = '#00897B';
const TEAL_LIGHT = '#26C6DA';

const PODCAST_SHOUTOUT_PREFIX = '__POCKET_SHOUTOUT__|';
function isPodcastShoutoutMarker(text?: string) {
    return typeof text === 'string' && text.startsWith(PODCAST_SHOUTOUT_PREFIX);
}

/** Estado Base para Mecánicas de Casino en vivo */
export interface BlackjackGameState {
    roundId: number;
    deck: string[];
    hands: Record<string, string[]>;
    revealed: Record<string, boolean>;
    hitRequests: string[];
    status: Record<string, 'playing' | 'stood' | 'bust'>;
}

/** Mensaje de chat alineado con GET /api/live/chat (live_chat_messages + profiles) */
export interface BlackjackChatRow {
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

function BlackjackEmojiPicker({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) {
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
function BlackjackInner({
    isCamOn, isMicOn, showPoll, pollVotes,
    elapsed, fmt, hostName, isOwnStream, endLive, leaveRoom,
    setCam, setMic, setShowPoll,
    session,
    chatRows, chatInput, setChatInput, sendChat, chatSending, chatEndRef,
    qaItems, qaInput, setQaInput, addQA, answerQA,
    rightTab, setRightTab,
    showWhiteboard, setShowWhiteboard,
    showPDFReader, setShowPDFReader,
    pdfUrl, setPdfUrl, pdfName, setPdfName, pdfPage, setPdfPage,
    remoteHostState, sessionId, currentUserId, currentUserName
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
    const rawCamTracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
    const allCamTracks = useMemo(
        () => dedupeCameraTracksPerParticipant(rawCamTracks as any[]),
        [rawCamTracks],
    );
    const screenTracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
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

    const [showBlackjackEmoji, setShowBlackjackEmoji] = useState(false);
    /** Móvil web: iniciar con panel abierto para mantener paridad con columna lateral de escritorio. */
    const [drawerOpen, setDrawerOpen] = useState(true);
    /** iOS/Android: compartir pantalla en navegador suele ser inconsistente; ocultamos en puntero táctil. */
    const [coarsePointer, setCoarsePointer] = useState(false);
    /** En modo presentación móvil, abrimos el mismo panel en hoja inferior. */
    const [mobilePanelSheetOpen, setMobilePanelSheetOpen] = useState(false);
    const despachoFacingRef = useRef<'user' | 'environment'>('user');
    const [pendingEnd, setPendingEnd] = useState(false);
    const pendingEndTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(pointer: coarse)');
        const sync = () => setCoarsePointer(mq.matches);
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    }, []);

    // ── GAME STATE ENGINE (21 Black) ───────────────────────────────────────────
    const [gameState, setGameState] = useState<BlackjackGameState>({
        roundId: 0, deck: [], hands: {}, revealed: {}, hitRequests: [], status: {}
    });
    const gameStateRef = useRef<BlackjackGameState>(gameState);
    useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
    
    // Peek Local
    const [localPeeked, setLocalPeeked] = useState<Record<number, boolean>>({});
    const broadcastChannelRef = useRef<any>(null);

    useEffect(() => {
        if (!activeSessionId) return;
        const channel = supabaseLive.channel(`blackjack_game:${activeSessionId}`);
        broadcastChannelRef.current = channel;
        
        channel.on('broadcast', { event: 'game_state_update' }, (payload) => {
            if (payload.payload) {
                setGameState(payload.payload);
            }
        });

        channel.on('broadcast', { event: 'sync_request' }, () => {
            if (isOwnStream) {
                channel.send({
                    type: 'broadcast',
                    event: 'game_state_update',
                    payload: gameStateRef.current
                });
            }
        });

        channel.on('broadcast', { event: 'player_action' }, (payload) => {
            if (isOwnStream && payload.payload) {
                const action = payload.payload;
                const gs = { ...gameStateRef.current };
                if (action.type === 'HIT_REQUEST') {
                    if (!gs.hitRequests.includes(action.identity)) {
                        gs.hitRequests = [...gs.hitRequests, action.identity];
                        setGameState(gs);
                        channel.send({ type: 'broadcast', event: 'game_state_update', payload: gs });
                    }
                } else if (action.type === 'BUST_OR_STAND') {
                    gs.status = { ...gs.status, [action.identity]: action.value };
                    gs.revealed = { ...gs.revealed, [action.identity]: true };
                    // Quitar request de carta si se cerro
                    gs.hitRequests = gs.hitRequests.filter(id => id !== action.identity);
                    setGameState(gs);
                    channel.send({ type: 'broadcast', event: 'game_state_update', payload: gs });
                }
            }
        });

        channel.subscribe(async (status) => {
            if (status === 'SUBSCRIBED' && !isOwnStream) {
                channel.send({ type: 'broadcast', event: 'sync_request', payload: {} });
            }
        });

        return () => { supabaseLive.removeChannel(channel); };
    }, [activeSessionId, isOwnStream]);

    const shuffleDeck = () => {
        if (!isOwnStream) return;
        const suits = ['diamantes', 'corazones', 'picas', 'treboles'];
        const ranks = ['a', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'j', 'q', 'k'];
        const deck: string[] = [];
        for (const s of suits) {
            for (const r of ranks) {
                deck.push(`${s}_${r}.png`);
            }
        }
        // Fisher-Yates shuffle
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        const newState: BlackjackGameState = {
            roundId: gameState.roundId + 1,
            deck,
            hands: {},
            revealed: {},
            hitRequests: [],
            status: {}
        };
        setGameState(newState);
        setLocalPeeked({});
        broadcastChannelRef.current?.send({ type: 'broadcast', event: 'game_state_update', payload: newState });
    };

    const dealCards = () => {
        if (!isOwnStream) return;
        const newState = { ...gameStateRef.current };
        const newDeck = [...newState.deck];
        if (newDeck.length < 10) {
            alert('No hay suficientes cartas en el mazo. Por favor baraja.');
            return;
        }

        const newHands = { ...newState.hands };
        const targets: string[] = [];
        // 1. El host (Dealer) recibe mano (según regla 2)
        if (localParticipant?.identity) targets.push(localParticipant.identity);
        
        // 2. Jugadores sentados interactuando en las 4 esquinas
        const playerTracks = cameraTracksSorted.filter((t: any) => t.participant.identity !== session?.host_id && !(isOwnStream && t.participant.isLocal));
        const slots = [0, 1, 2, 3].map(i => playerTracks[i] || null);
        slots.forEach(t => {
            if (t?.participant?.identity) targets.push(t.participant.identity);
        });

        targets.forEach(identity => {
            if (!newHands[identity] || newHands[identity].length === 0) {
                const c1 = newDeck.pop();
                const c2 = newDeck.pop();
                if (c1 && c2) newHands[identity] = [c1, c2];
            }
        });

        newState.deck = newDeck;
        newState.hands = newHands;
        setGameState(newState);
        broadcastChannelRef.current?.send({ type: 'broadcast', event: 'game_state_update', payload: newState });
    };

    const dealOneCard = (identity: string) => {
        if (!isOwnStream) return;
        const newState = { ...gameStateRef.current };
        if (newState.deck.length < 1) return;
        
        const newCard = newState.deck.pop();
        if (newCard) {
            newState.hands[identity] = [...(newState.hands[identity] || []), newCard];
        }
        newState.hitRequests = newState.hitRequests.filter(id => id !== identity);
        
        setGameState(newState);
        broadcastChannelRef.current?.send({ type: 'broadcast', event: 'game_state_update', payload: newState });
    };

    const revealCards = (forceAll = false) => {
        const id = currentUserId || localParticipant?.identity;
        const newState = { ...gameStateRef.current };
        if (forceAll && isOwnStream) {
            Object.keys(newState.hands).forEach(ident => {
                newState.revealed[ident] = true;
            });
        } else if (id) {
            newState.revealed = { ...newState.revealed, [id]: true };
        }
        setGameState(newState);
        broadcastChannelRef.current?.send({ type: 'broadcast', event: 'game_state_update', payload: newState });
    };

    const requestHit = () => {
        const id = currentUserId || localParticipant?.identity;
        if (!id) return;
        if (isOwnStream) {
            dealOneCard(id);
        } else {
            broadcastChannelRef.current?.send({ type: 'broadcast', event: 'player_action', payload: { type: 'HIT_REQUEST', identity: id } });
        }
    };

    const submitStandOrBust = (value: 'stood' | 'bust') => {
        const id = currentUserId || localParticipant?.identity;
        if (!id) return;
        if (isOwnStream) {
            const gs = { ...gameStateRef.current };
            gs.status = { ...gs.status, [id]: value };
            gs.revealed = { ...gs.revealed, [id]: true };
            if (value === 'stood') {
                gs.hitRequests = gs.hitRequests.filter(pid => pid !== id);
            }
            setGameState(gs);
            broadcastChannelRef.current?.send({ type: 'broadcast', event: 'game_state_update', payload: gs });
        } else {
            broadcastChannelRef.current?.send({ type: 'broadcast', event: 'player_action', payload: { type: 'BUST_OR_STAND', identity: id, value } });
        }
    };

    const effectiveWhiteboard = isOwnStream ? showWhiteboard : remoteHostState?.isWhiteboardOn;
    const effectivePDFReader = isOwnStream ? showPDFReader : remoteHostState?.isPDFReaderOn;
    const effectivePdfUrl = isOwnStream ? pdfUrl : remoteHostState?.pdfUrl;
    
    // Si hay pantalla compartida, pizarra, o PDF (el orden es jerárquico solo para display)
    const hasPresentation = effectiveWhiteboard || effectivePDFReader || hasLiveScreenShare;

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
        try {
            if (document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
            } else if ((document.documentElement as any).webkitRequestFullscreen) {
                await (document.documentElement as any).webkitRequestFullscreen();
            }
            // Lock to landscape if supported
            if (screen.orientation && (screen.orientation as any).lock) {
                await (screen.orientation as any).lock('landscape').catch(() => {});
            }
        } catch (e) {
            console.warn('[BlackjackLiveRoom] Native fullscreen failed, using faux fullscreen.', e);
        }
        setIsFullscreen(true); // Forzar pseudo-fullscreen en mobile
    };

    const exitFullscreenLandscape = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else if ((document as any).webkitExitFullscreen) await (document as any).webkitExitFullscreen();
            
            if (screen.orientation && (screen.orientation as any).unlock) {
                (screen.orientation as any).unlock();
            }
        } catch (e) {
            console.warn('[BlackjackLiveRoom] Exit fullscreen failed:', e);
        }
        setIsFullscreen(false);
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

    const handleFlipDespachoCamera = useCallback(async () => {
        if (!localParticipant || !isCamOn || !isConnected) return;
        despachoFacingRef.current = despachoFacingRef.current === 'user' ? 'environment' : 'user';
        try {
            const pub = localParticipant.getTrackPublication(Track.Source.Camera);
            const prev = pub?.track;
            if (prev) {
                await localParticipant.unpublishTrack(prev);
                prev.stop();
            }
            const vt = await createLocalVideoTrack({
                facingMode: despachoFacingRef.current,
                resolution: { width: 1280, height: 720, frameRate: 24 },
            });
            await localParticipant.publishTrack(vt, { source: Track.Source.Camera });
        } catch (e) {
            console.warn('[Despacho] Voltear cámara:', e);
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

    const renderPlayerCards = (identity: string) => {
        if (!gameState.hands[identity] || gameState.hands[identity].length === 0) return null;
        const cards = gameState.hands[identity];
        // FIX: Usar estrictamente la identidad de LiveKit (que es la clave en gameState.hands), y solo usar fallback a currentUserId si es necesario
        const isMe = identity === localParticipant?.identity;
        const isRevealed = gameState.revealed[identity];
        const status = gameState.status[identity]; // 'playing', 'stood', 'bust'
        const isPublic = isRevealed || status === 'bust' || status === 'stood';

        return (
            <div className="flex flex-col items-center justify-center relative">
                {/* Status Badge */}
                {status && status !== 'playing' && (
                    <div className="absolute -top-8 z-50 bg-black/80 text-white text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/20 shadow-lg">
                        {status === 'bust' ? 'ME PASÉ' : 'CERRADO'}
                    </div>
                )}
                <div className="flex items-center justify-center -space-x-8 drop-shadow-[0_15px_25px_rgba(0,0,0,0.7)] relative">
                    <style>{`
                        .card-hover-fx { transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); cursor: ${isMe ? 'pointer' : 'default'}; }
                        .card-hover-fx:hover { transform: translateY(-15px) rotate(0deg) scale(1.1) !important; z-index: 50; }
                    `}</style>
                    {cards.map((c, idx) => {
                        const canSeeFace = isPublic || (isMe && localPeeked[idx]);
                        return (
                            <div 
                                key={idx} 
                                onClick={() => {
                                    if (isMe && !isPublic) {
                                        setLocalPeeked(prev => ({ ...prev, [idx]: !prev[idx] }));
                                    }
                                }}
                                className={`card-hover-fx w-9 sm:w-12 md:w-16 xl:w-24 aspect-[0.7] transform ${idx === 0 ? '-rotate-[8deg] -translate-y-2' : 'rotate-[8deg] translate-y-2'}`}
                                style={{ pointerEvents: 'auto' }} // Permitir hover/click aunque el contenedor sea pointer-events-none
                            >
                                <img src={canSeeFace ? `/cards/${c}` : `/cards/card_back.png`} alt="card" className="w-full h-full object-contain filter drop-shadow-md" />
                            </div>
                        );
                    })}
                </div>
                {/* Floating Player Controls */}
                {isMe && !isPublic && !isOwnStream && (
                    <div className="absolute -bottom-6 sm:-bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-1.5 sm:gap-2 z-[100]" style={{ pointerEvents: 'auto' }}>
                        <button onClick={requestHit} className="bg-blue-600 hover:bg-blue-500 text-white text-[9px] sm:text-[10px] font-bold px-2 sm:px-3 py-1 sm:py-1.5 rounded-full shadow-lg border border-white/20 whitespace-nowrap transition-transform active:scale-95">Pedir carta</button>
                        <button onClick={() => submitStandOrBust('stood')} className="bg-green-600 hover:bg-green-500 text-white text-[9px] sm:text-[10px] font-bold px-2 sm:px-3 py-1 sm:py-1.5 rounded-full shadow-lg border border-white/20 whitespace-nowrap transition-transform active:scale-95">Me Cierro</button>
                    </div>
                )}
            </div>
        );
    };

    const videoSectionChrome =
        hasPresentation && count >= 2
            ? 'min-w-0 min-h-0 flex-shrink-0 h-full p-2 w-[min(100%,24rem)] sm:w-[min(100%,26rem)] lg:min-w-[22rem] lg:max-w-[28rem] lg:w-[26rem]'
            : hasPresentation
                ? 'w-48 lg:w-64 flex-shrink-0 h-full p-2'
                : 'w-full h-full';

    const fauxFsClasses = isFullscreen ? 'max-lg:!fixed max-lg:!inset-0 max-lg:!z-[99999] max-lg:!w-screen max-lg:!h-[100dvh] max-lg:!rounded-none max-lg:!m-0 max-lg:!p-0 max-lg:shadow-none' : '';

    const videoSection = (
        <div ref={videoPanelRef} className={`relative overflow-hidden ${isFullscreen ? 'lg:rounded-2xl' : 'rounded-2xl'} ${videoSectionChrome} shadow-2xl ${fauxFsClasses}`} style={{ background: '#0D1117' }}>
            
            {/* Botón de cierre para Pseudo Fullscreen Móvil */}
            {isFullscreen && (
                <button onClick={exitFullscreenLandscape} className="absolute top-4 right-4 z-[100000] bg-black/60 p-2 rounded-full lg:hidden text-gray-300 hover:text-white backdrop-blur border border-white/10 touch-manipulation">
                    <Minimize className="w-5 h-5" />
                </button>
            )}

            {/* MESA BACKGROUND */}
            <div className="absolute inset-0 z-0">
                <img src="/blackjack_bg.png" className="w-full h-full object-cover object-center" alt="Blackjack Table" />
            </div>

            {!isConnected ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-20 bg-black/60 backdrop-blur-sm">
                    <Loader2 className="w-9 h-9 animate-spin" style={{ color: '#C89B3C' }} />
                    <p className="text-sm font-medium" style={{ color: '#C89B3C' }}>Conectando a la mesa...</p>
                </div>
            ) : (
                <div className="absolute inset-0 z-10">
                    {/* HOST / DEALER (Siempre en Top Center) */}
                    {(() => {
                        const hostTrack = cameraTracksSorted.find((t: any) => t.participant.identity === session?.host_id || (isOwnStream && t.participant.isLocal));
                        const isHostCamOn = !!hostTrack;
                        
                        return (
                            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-48 xl:w-56 aspect-[4/3] sm:aspect-video rounded-xl overflow-hidden border-2 shadow-2xl transition-all" style={{ borderColor: '#C89B3C', background: 'rgba(0,0,0,0.6)' }}>
                                <div className="absolute bottom-1 left-1 right-1 bg-black/70 backdrop-blur-sm px-2 py-1 flex items-center justify-between rounded z-20">
                                    <span className="text-[10px] text-white font-bold truncate pr-1">Dealer: {hostName}</span>
                                    {!isHostCamOn && <VideoOff className="w-3 h-3 text-red-400 shrink-0" />}
                                </div>
                                {isHostCamOn ? (
                                    <VideoTrack trackRef={hostTrack} className="absolute inset-0 w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-[#C89B3C]/50">
                                        <div className="w-12 h-12 rounded-full border border-[#C89B3C]/30 flex items-center justify-center mb-1">D</div>
                                        <span className="text-[10px]">Cámara inactiva</span>
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                    {/* JUGADORES (4 ESQUINAS) */}
                    {(() => {
                        // Excluir al host de los slots
                        const playerTracks = cameraTracksSorted.filter((t: any) => t.participant.identity !== session?.host_id && !(isOwnStream && t.participant.isLocal));
                        // Rellenar hasta 4 con nulls para mantener siempre las 4 esquinas visibles (las sillas vacías)
                        const slots = [0, 1, 2, 3].map(i => playerTracks[i] || null);
                        
                        const positions = [
                            'top-4 left-4',     // Slot 0: Top-Left
                            'top-4 right-4',    // Slot 1: Top-Right
                            'bottom-4 left-4',  // Slot 2: Bottom-Left
                            'bottom-4 right-4'  // Slot 3: Bottom-Right
                        ];

                        return slots.map((trackRef: any, i: number) => {
                            const isOccupied = !!trackRef;
                            const p = isOccupied ? trackRef.participant : null;
                            const label = p ? (p.name || p.identity || `Jugador ${i+1}`) : `Asiento ${i+1}`;
                            
                            return (
                                <div key={p?.sid || `empty-${i}`} className={`absolute ${positions[i]} w-32 xl:w-40 aspect-[4/3] rounded-xl overflow-hidden border transition-all ${isOccupied ? 'border-white/50 shadow-xl bg-black/50' : 'border-white/10 bg-black/20 border-dashed backdrop-blur-sm'}`}>
                                    <div className="absolute bottom-1 left-1 right-1 bg-black/70 px-1.5 py-0.5 rounded flex items-center justify-between z-20">
                                        <span className={`text-[9px] font-bold truncate ${isOccupied ? 'text-white' : 'text-gray-500'}`}>{label}</span>
                                    </div>
                                    {isOccupied ? (
                                        <VideoTrack trackRef={trackRef} className="absolute inset-0 w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
                                            <div className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center mb-1 text-[10px]">+</div >
                                            <span className="text-[8px] uppercase tracking-widest">Libre</span>
                                        </div>
                                    )}
                                </div>
                            );
                        });
                    })()}

                    {/* MESA DE CARTAS: POSICIONAMIENTO ABSOLUTO */}
                    <div className="absolute inset-0 z-30 pointer-events-none">
                        {/* Cartas del Dealer */}
                        {(() => {
                            const hostTrack = cameraTracksSorted.find((t: any) => t.participant.identity === session?.host_id || (isOwnStream && t.participant.isLocal));
                            if (hostTrack?.participant?.identity && gameState.hands[hostTrack.participant.identity]) {
                                return (
                                    <div className="absolute top-[32%] left-[50%] -translate-x-1/2 -translate-y-1/2">
                                        {renderPlayerCards(hostTrack.participant.identity)}
                                    </div>
                                );
                            }
                            return null;
                        })()}

                        {/* Cartas de los Jugadores alineadas a los recuadros del tapete */}
                        {(() => {
                            const playerTracks = cameraTracksSorted.filter((t: any) => t.participant.identity !== session?.host_id && !(isOwnStream && t.participant.isLocal));
                            const slots = [0, 1, 2, 3].map(i => playerTracks[i] || null);
                            
                            return slots.map((trackRef: any, i: number) => {
                                if (!trackRef || !trackRef.participant?.identity || !gameState.hands[trackRef.participant.identity]) return null;
                                
                                const identity = trackRef.participant.identity;
                                let format = '';
                                
                                // Slot 0 (Asiento 1 - Top Left) -> Far Left Box
                                if (i === 0) format = 'top-[57%] left-[17%] rotate-[40deg]';
                                // Slot 1 (Asiento 2 - Top Right) -> Far Right Box
                                else if (i === 1) format = 'top-[57%] left-[83%] -rotate-[40deg]';
                                // Slot 2 (Asiento 3 - Bottom Left) -> Mid Left Box
                                else if (i === 2) format = 'top-[78%] left-[32%] rotate-[18deg]';
                                // Slot 3 (Asiento 4 - Bottom Right) -> Mid Right Box
                                else if (i === 3) format = 'top-[78%] left-[68%] -rotate-[18deg]';
                                
                                return (
                                    <div key={identity} className={`absolute ${format} -translate-x-1/2 -translate-y-1/2`}>
                                        {renderPlayerCards(identity)}
                                    </div>
                                );
                            });
                        })()}
                    </div>
                </div>
            )}

            {/* Poll overlay */}
            {showPoll && (
                <div className="absolute bottom-2 left-2 z-10 rounded-xl p-3 w-40"
                    style={{ background: 'rgba(10,22,40,0.92)', backdropFilter: 'blur(12px)', border: `1px solid ${TEAL}40` }}>
                    <div className="flex items-center justify-between mb-1.5">
                        <p className="text-white text-[10px] font-bold">Sondeo</p>
                        <button onClick={() => setShowPoll(false)} className="text-gray-500 text-[10px] hover:text-white">✕</button>
                    </div>
                    <p className="text-gray-300 text-[10px] mb-2">¿Recibió orientación?</p>
                    {[{ label: 'Sí', pct: pollVotes.si, color: TEAL }, { label: 'No', pct: pollVotes.no, color: '#4A5568' }].map((v: any) => (
                        <div key={v.label} className="mb-1">
                            <div className="flex justify-between text-[10px] mb-0.5">
                                <span className="text-white">{v.label}</span>
                                <span style={{ color: v.color === TEAL ? TEAL_LIGHT : '#9CA3AF' }}>{v.pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${v.pct}%`, background: v.color }} />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );

    const presentationSection = hasPresentation ? (
        <div className="flex-1 w-full min-w-0 min-h-0 h-full relative z-0 rounded-2xl overflow-hidden border border-gray-800 bg-white lg:min-h-[min(42vh,620px)]">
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

    const mainStage = (
        <div className="flex h-full min-h-0 w-full min-w-0 flex-col gap-2 lg:flex-row lg:items-stretch">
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

            {isOwnStream && coarsePointer && isCamOn && isConnected && ctrlBtn(<RefreshCw className="w-5 h-5" />, 'Voltear', () => { void handleFlipDespachoCamera(); }, false)}

            {isOwnStream && ctrlBtn(<Pencil className="w-5 h-5" />, showWhiteboard ? 'Cerrar' : 'Pizarra', () => {
                setShowWhiteboard(!showWhiteboard);
                if (!showWhiteboard) setShowPDFReader(false);
            }, showWhiteboard)}

            {isOwnStream && ctrlBtn(<FileText className="w-5 h-5" />, showPDFReader ? 'Cerrar' : 'PDF', () => {
                setShowPDFReader(!showPDFReader);
                if (!showPDFReader) setShowWhiteboard(false);
            }, showPDFReader)}

            {isOwnStream && ctrlBtn(<BarChart2 className="w-5 h-5" />, 'Sondeo', () => setShowPoll((p: boolean) => !p), showPoll)}
            
            {/* CONTROLES CASINO */}
            {isOwnStream && ctrlBtn(<RefreshCw className="w-5 h-5" />, 'Barajar', shuffleDeck, false)}
            {isOwnStream && ctrlBtn(<PlayCircle className="w-5 h-5" />, 'Repartir', dealCards, false)}
            {isOwnStream && ctrlBtn(<Eye className="w-5 h-5" />, 'Girar Todo', () => revealCards(true), false)}

            {/* Aprobación del Host para dar carta individual */}
            {isOwnStream && gameState.hitRequests.map(id => (
                <div key={`hit-${id}`} className="animate-pulse">
                    {ctrlBtn(<PlusCircle className="w-5 h-5" />, `Dar a ${id.slice(-4)}`, () => dealOneCard(id), true)}
                </div>
            ))}
            
            {/* Pantalla Completa Manual para Móviles */}
            {!isOwnStream && ctrlBtn(
                isFullscreen ? <Minimize className="w-5 h-5"/> : <Maximize className="w-5 h-5" />, 
                'Pantalla Completa', 
                () => { isFullscreen ? exitFullscreenLandscape() : enterFullscreenLandscape() }, 
                isFullscreen
            )}

            {isOwnStream && (
                <LocalRecorder
                    sessionTitle={session?.title || '21 Black Live'}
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
    const tabs = (
        <div
            className="scrollbar-none flex touch-pan-x border-b flex-shrink-0 overflow-x-auto"
            style={{ borderColor: 'rgba(255,255,255,0.08)' }}
            role="tablist"
            aria-label="Panel de sala (despacho)"
        >
            {([
                { id: 'chat' as const, label: 'Chat', icon: MessageSquare },
                { id: 'qa' as const, label: 'Q&A', icon: HelpCircle },
                { id: 'participantes' as const, label: 'Personas', icon: Users },
                ...(isOwnStream ? [{ id: 'estudio' as const, label: 'Estudio', icon: SlidersHorizontal }] : []),
                ...(isOwnStream ? [{ id: 'acceso' as const, label: 'Acceso', icon: Lock }] : []),
            ]).map(t => (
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
                        {chatRows.map((m: BlackjackChatRow) => {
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
                                                            onClick={() => void moderateBlackjackChatMessage(m.id, 'hide')}
                                                            className="rounded p-1 text-gray-500 hover:bg-amber-500/15 hover:text-amber-300"
                                                        >
                                                            <EyeOff className="h-3.5 w-3.5" />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            title="Volver a mostrar"
                                                            onClick={() => void moderateBlackjackChatMessage(m.id, 'show')}
                                                            className="rounded p-1 text-gray-500 hover:bg-emerald-500/15 hover:text-emerald-300"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        title="Eliminar mensaje"
                                                        onClick={() => void moderateBlackjackChatMessage(m.id, 'delete')}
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
                                                        onClick={() => void moderateBlackjackChatUser(m.user_id, 'mute')}
                                                        className="rounded p-1 text-gray-500 hover:bg-yellow-500/15 hover:text-yellow-300"
                                                    >
                                                        <VolumeX className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Expulsar (30 min)"
                                                        onClick={() => void moderateBlackjackChatUser(m.user_id, 'kick')}
                                                        className="rounded p-1 text-gray-500 hover:bg-orange-500/15 hover:text-orange-300"
                                                    >
                                                        <UserX className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Bloquear"
                                                        onClick={() => void moderateBlackjackChatUser(m.user_id, 'ban')}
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
                            {showBlackjackEmoji && (
                                <BlackjackEmojiPicker
                                    onPick={(e) => { setChatInput((prev: string) => prev + e); }}
                                    onClose={() => setShowBlackjackEmoji(false)}
                                />
                            )}
                            <button
                                type="button"
                                onClick={() => setShowBlackjackEmoji((v) => !v)}
                                className="flex-shrink-0 p-1.5 rounded-lg transition-colors touch-manipulation"
                                style={{ color: showBlackjackEmoji ? TEAL_LIGHT : '#6B7280' }}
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
                                const aHost = session?.host_id && a.identity === session.host_id;
                                const bHost = session?.host_id && b.identity === session.host_id;
                                if (aHost && !bHost) return -1;
                                if (!aHost && bHost) return 1;
                                if (a.isLocal && !b.isLocal) return -1;
                                if (!a.isLocal && b.isLocal) return 1;
                                const na = (a.name || a.identity || '').toString();
                                const nb = (b.name || b.identity || '').toString();
                                return na.localeCompare(nb);
                            })
                            .map((p: any) => {
                                const isHostMember = !!(session?.host_id && p.identity === session.host_id);
                                let title: string;
                                if (p.isLocal) {
                                    title = isOwnStream ? `${hostName} (Tú)` : (currentUserName?.trim() || 'Tú');
                                } else if (isHostMember) {
                                    title = `${hostName} · Anfitrión`;
                                } else {
                                    const id = String(p.identity || '');
                                    if (id.startsWith('viewer-') || id.startsWith('anon-')) title = 'Invitado';
                                    else if (p.name && p.name !== id) title = p.name;
                                    else if (/^[0-9a-f-]{36}$/i.test(id)) title = `Usuario ${id.slice(0, 8)}…`;
                                    else title = id.length > 28 ? `${id.slice(0, 14)}…` : id;
                                }
                                const initial = (title.replace(/\s*\(Tú\)\s*$/i, '').trim()[0] || '?').toUpperCase();
                                return (
                                    <div key={p.sid || p.identity}
                                        className="rounded-xl p-2.5 flex items-center gap-2.5"
                                        style={{
                                            background: p.isLocal ? `${TEAL}12` : 'rgba(255,255,255,0.04)',
                                            border: `1px solid ${p.isLocal ? `${TEAL}35` : 'rgba(255,255,255,0.07)'}`,
                                        }}>
                                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                                            style={{ background: isHostMember ? TEAL : '#4B5563' }}>{initial}</div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-white truncate">{title}</p>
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

            {/* ── DESKTOP (lg+): side-by-side ─────────────────────────────── */}
            <div className="hidden lg:flex flex-1 overflow-hidden min-h-0">
                <div className="flex-1 flex flex-col min-w-0 p-2 gap-2">
                    <div className="flex-1 min-h-0">{mainStage}</div>
                    <div className="flex-shrink-0 py-1">{controls}</div>
                </div>
                <div className="w-72 flex-shrink-0 flex flex-col border-l min-h-0 overflow-hidden" style={{ background: '#0A1628', borderColor: 'rgba(255,255,255,0.07)' }}>
                    {tabs}
                    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">{panelBody}</div>
                </div>
            </div>

            {/* ── MOBILE (< lg): stacked ──────────────────────────────────── */}
            <div className="flex lg:hidden flex-col flex-1 overflow-hidden min-h-0">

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
                                <span className="min-w-0 truncate text-white text-xs font-bold opacity-80">
                                    {effectiveWhiteboard ? '✏️ Pizarra' : effectivePDFReader ? '📄 PDF' : '🖥 Pantalla'}
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setDrawerOpen(true);
                                            setMobilePanelSheetOpen(true);
                                        }}
                                        className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-white active:scale-95 touch-manipulation"
                                        style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)' }}
                                    >
                                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                        Sala
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); isFullscreen ? exitFullscreenLandscape() : enterFullscreenLandscape(); }}
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-xs font-bold active:scale-95 touch-manipulation"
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
                            <span className="text-xs font-bold text-white">Chat, Q&A y personas (igual que escritorio)</span>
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

// ─────────────────────────────────────────────────────────────────────────────
// Exported shell — holds state and mounts ONE LiveKitRoom
// ─────────────────────────────────────────────────────────────────────────────
export default function BlackjackLiveRoom({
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
    const [showPoll, setShowPoll] = useState(false);
    // elapsed: use external value from parent (authoritative timer) if available
    const elapsed = externalElapsedSecs ?? 0;
    const [rightTab, setRightTab] = useState<'chat' | 'qa' | 'participantes' | 'estudio' | 'acceso'>('chat');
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
                    console.log('[BlackjackLiveRoom] Egress iniciado:', data.egress_id);
                } else {
                    console.error('[BlackjackLiveRoom] Error al iniciar egress:', data.error);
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
                    console.log('[BlackjackLiveRoom] Egress detenido');
                } else {
                    console.error('[BlackjackLiveRoom] Error al detener egress:', data.error);
                    alert('No se pudo detener la grabación: ' + (data.error || 'Error desconocido'));
                }
            }
        } catch (e) {
            console.error('[BlackjackLiveRoom] toggleEgress error:', e);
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
                console.warn('[BlackjackLiveRoom] No se pudieron cargar las horas:', e);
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
                    console.warn('[BlackjackLiveRoom] Horas agotadas, terminando live...');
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
    const [chatRows, setChatRows] = useState<BlackjackChatRow[]>([]);
    const [chatSending, setChatSending] = useState(false);
    const [qaItems, setQaItems] = useState<QAItem[]>([]);
    const pollVotes = { si: 0, no: 0 };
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
                console.error('[21 Black chat] GET HTTP', res.status, data);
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
                    profiles: ((m as Record<string, unknown>).profiles as BlackjackChatRow['profiles']) ?? null,
                }))
                .filter((m) => m.message.trim() && !isPodcastShoutoutMarker(m.message));
            setChatRows(rows);
        } catch (e) {
            console.error('[21 Black chat] load', e);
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
            .channel(`blackjack_live_chat:${activeSessionId}`)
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
                    let profile: BlackjackChatRow['profiles'] = null;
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
                    const newRow: BlackjackChatRow = {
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

    const moderateBlackjackChatMessage = async (messageId: string, action: 'hide' | 'show' | 'delete') => {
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

    const moderateBlackjackChatUser = async (targetUserId: string, action: 'mute' | 'ban' | 'kick') => {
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
        const optimistic: BlackjackChatRow = {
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
                const saved: BlackjackChatRow = {
                    id: String(raw.id),
                    message: String(raw.message ?? raw.content ?? text),
                    created_at: String(raw.created_at ?? new Date().toISOString()),
                    user_id: String(raw.user_id ?? ''),
                    profiles: (raw.profiles as BlackjackChatRow['profiles']) ?? null,
                };
                setChatRows((p) => p.map((m) => (m.id === tempId ? saved : m)));
            } else {
                setChatRows((p) => p.filter((m) => m.id !== tempId));
                setChatInput(text);
                const err = (data as { error?: string }).error;
                console.error('[21 Black chat] POST', res.status, data);
                alert(err || `No se envió el chat (${res.status}). Revisa la consola.`);
            }
        } catch (e) {
            console.error('[21 Black chat] send', e);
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
                console.error('[21 Black Q&A] GET error', data);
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
            console.error('[21 Black Q&A] load', e);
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
            {/* TOP BAR */}
            <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 border-b"
                style={{ background: '#0A1628', borderColor: 'rgba(255,255,255,0.08)' }}>
                <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: TEAL }}>
                        <Radio className="w-3.5 h-3.5 text-white animate-pulse" />
                    </div>
                    <span className="text-white font-bold text-sm">GoPocket <span style={{ color: TEAL_LIGHT }}>Live</span> · 21 Black</span>
                </div>
                <div className="flex-1 mx-2 text-center">
                    <p className="text-white font-semibold text-xs truncate">{session?.title || 'Consulta en Vivo'}</p>
                    <div className="flex items-center justify-center gap-2 mt-0.5">
                        {isLive && <>
                            <span className="flex items-center gap-1 text-red-400 text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 bg-red-400 rounded-full animate-pulse" />EN VIVO
                            </span>
                            <span className="flex items-center gap-1 text-gray-400 text-[10px]">
                                <Clock className="w-3 h-3" />{fmt(elapsed)}
                            </span>
                            {/* Contador de horas restantes (solo host) */}
                            {isOwnStream && remainingSecs !== null && (
                                <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                    style={{
                                        background: isHoursImminent ? 'rgba(198,40,40,0.3)' : isHoursCritical ? 'rgba(230,81,0,0.25)' : isHoursWarning ? 'rgba(245,124,0,0.2)' : 'rgba(0,137,123,0.2)',
                                        color: isHoursImminent ? '#ef5350' : isHoursCritical ? '#ff7043' : isHoursWarning ? '#ffa726' : TEAL_LIGHT,
                                        border: `1px solid ${isHoursImminent ? '#ef535050' : isHoursCritical ? '#ff704350' : isHoursWarning ? '#ffa72650' : `${TEAL}50`}`
                                    }}>
                                    ⏱ {fmtRemaining(remainingSecs)}
                                </span>
                            )}
                        </>}
                    </div>
                </div>
                {isOwnStream && (
                    <button className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400">
                        <Settings className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* SINGLE LiveKitRoom — layout handled by BlackjackInner */}
            {livekitToken && livekitUrl ? (
                <LiveKitRoom
                    token={livekitToken}
                    serverUrl={livekitUrl}
                    connect={true}
                    audio={mic}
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
                    <BlackjackInner
                        isCamOn={cam} isMicOn={mic} session={session}
                        showPoll={showPoll} pollVotes={pollVotes}
                        elapsed={elapsed} fmt={fmt} hostName={hostName}
                        isOwnStream={isOwnStream} endLive={endLive} leaveRoom={() => (isOwnStream ? redirectToLivePreviewAfterEnd(session) : (window.location.href = currentUserId ? `/perfil/${encodeURIComponent(currentUserId)}` : '/live'))}
                        setCam={setCam} setMic={setMic}
                        setShowPoll={setShowPoll}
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
