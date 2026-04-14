'use client';

import { useState, useCallback, useRef, useEffect, createContext, useContext } from 'react';
import { Volume2, Podcast, Eye } from 'lucide-react';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import { BeneficenciaGoalLiveBar } from '@/components/live/BeneficenciaGoalLiveBar';

/** Contexto para que LiveVideo renderice las cámaras QR flotantes POR ENCIMA del panel del podcast (z-30) */
export const QROverlaySlotContext = createContext<HTMLDivElement | null>(null);
export const useQROverlaySlot = () => useContext(QROverlaySlotContext);

interface PodcastVideoOverlayProps {
    children: React.ReactNode; 
    isLive: boolean;
    isOwnStream: boolean;
    viewerCount?: number;
    totalEarnings?: number;
    isRecording?: boolean;
    recordTime?: number;
    /** 0 = Host, 1 = Celular, 2 = Invitado — sincronizado host → espectadores */
    studioCamSlot?: number;
    onStudioCamSlotChange?: (slot: number) => void;
    audioStream?: MediaStream | null;
    /** Logo del estudio (sincronizado host → viewers) */
    studioLogoUrl?: string | null;
    /** Textos del HUD: podcast (radio) vs beneficencia (causa) */
    studioVariant?: 'podcast' | 'beneficencia';
    sessionId?: string;
    /** Beneficencia: mostrar barra de meta en el overlay (sync desde live_sessions; false = oculta) */
    showBeneficenciaGoalBar?: boolean;
}

export function PodcastVideoOverlay({
    children,
    isLive,
    isOwnStream,
    viewerCount = 0,
    totalEarnings: _totalEarnings = 0,
    isRecording: _isRecording = false,
    recordTime: _recordTime = 0,
    studioCamSlot = 0,
    onStudioCamSlotChange,
    audioStream,
    studioLogoUrl,
    studioVariant = 'podcast',
    sessionId,
    showBeneficenciaGoalBar = true,
}: PodcastVideoOverlayProps) {
    const camSlot = Math.min(2, Math.max(0, studioCamSlot));
    /** Fase animada para espectadores (sin medir mic del host en cliente) */
    const [viewerWaveTick, setViewerWaveTick] = useState(0);
    useEffect(() => {
        if (isOwnStream || !isLive || studioVariant !== 'podcast') return;
        const id = window.setInterval(() => setViewerWaveTick((t) => t + 1), 120);
        return () => clearInterval(id);
    }, [isOwnStream, isLive, studioVariant]);

    const [isMuted, setIsMuted] = useState(true);
    const [vuLevel, setVuLevel] = useState(0);
    const overlayRef = useRef<HTMLDivElement>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animationRef = useRef<number | null>(null);
    const vuSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

    let room: ReturnType<typeof useRoomContext> | null = null;
    try {
        room = useRoomContext();
    } catch {
        // Room context no disponible
    }

    // Espectadores WebRTC: si ya desbloquearon audio con AudioUnlockOverlay, ocultar también esta capa
    useEffect(() => {
        if (!room || isOwnStream) return;
        const sync = () => {
            try {
                if (room!.canPlaybackAudio) setIsMuted(false);
            } catch { /* noop */ }
        };
        sync();
        room.on(RoomEvent.AudioPlaybackStatusChanged, sync);
        return () => { room!.off(RoomEvent.AudioPlaybackStatusChanged, sync); };
    }, [room, isOwnStream]);

    // ── VU Meter Logic (Singleton Pattern) ──
    const audioCtxRefGlobal = useRef<AudioContext | null>(null);

    const initVisualizer = useCallback((stream: MediaStream) => {
        try {
            const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (!AudioCtx) return;

            let ctx = audioCtxRefGlobal.current;
            if (!ctx) {
                ctx = new AudioCtx();
                audioCtxRefGlobal.current = ctx;
            }
            if (ctx.state === 'suspended') ctx.resume();

            const source = ctx.createMediaStreamSource(stream);
            vuSourceRef.current = source;
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            analyserRef.current = analyser;

            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            const update = () => {
                if (!analyserRef.current) return;
                analyserRef.current.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
                const avg = sum / bufferLength;
                setVuLevel(avg); // 0-255 scale
                animationRef.current = requestAnimationFrame(update);
            };
            update();
        } catch (e) {
            console.error('[Architect] VU Meter Init Error:', e);
        }
    }, []);

    const stopVisualizer = useCallback(() => {
        if (animationRef.current) {
            cancelAnimationFrame(animationRef.current);
            animationRef.current = null;
        }
        if (vuSourceRef.current) {
            try {
                vuSourceRef.current.disconnect();
            } catch {
                /* noop */
            }
            vuSourceRef.current = null;
        }
        if (analyserRef.current) {
            try {
                analyserRef.current.disconnect();
            } catch {
                /* noop */
            }
            analyserRef.current = null;
        }
        setVuLevel(0);
    }, []);

    // VU solo podcast (ondas + panel Master Mic); beneficencia no lo usa en overlay
    useEffect(() => {
        if (audioStream && isOwnStream && studioVariant === 'podcast') {
            initVisualizer(audioStream);
        }
        return () => stopVisualizer();
    }, [audioStream, isOwnStream, studioVariant, initVisualizer, stopVisualizer]);

    // Unmute handler: Robust multi-engine activation
    const handleUnmute = useCallback(async () => {
        setIsMuted(false);
        if (room) {
            try { await room.startAudio(); } catch (e) { console.error('[Architect] LiveKit startAudio failed:', e); }
        }
        if (overlayRef.current) {
            overlayRef.current.querySelectorAll('audio, video').forEach((el: any) => {
                el.muted = false; el.volume = 1;
                el.play().catch(() => {});
            });
        }
        try {
            const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (AudioCtx) {
                const tempCtx = new AudioCtx();
                if (tempCtx.state === 'suspended') await tempCtx.resume();
            }
        } catch {}
    }, [room]);

    const camLabels = ['🎤 Host', '📱 Celular', '👥 Invitado'];
    const [qrOverlaySlotEl, setQrOverlaySlotEl] = useState<HTMLDivElement | null>(null);

    return (
        <QROverlaySlotContext.Provider value={qrOverlaySlotEl}>
        <div ref={overlayRef} className="absolute inset-0 overflow-hidden bg-black">
            {/* Slot para cámaras QR — z-[50] encima del panel inferior (z-30); se monta antes que children para que el ref exista */}
            <div ref={setQrOverlaySlotEl} className="absolute inset-0 z-[50] min-w-0 min-h-0" aria-hidden />
            {/* Capa base: mismo video LiveKit + fondo + filtros que el host (antes estaba invisible) */}
            <div className="absolute inset-0 z-0 min-h-0 min-w-0">
                {children}
            </div>

            {/* Top HUD — host y espectadores ven lo mismo; safe-area para móviles con notch */}
            <div className="pointer-events-none absolute z-20 flex justify-between items-start gap-2 top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] sm:top-4 sm:left-4 sm:right-4">
                <div className="flex flex-wrap gap-2">
                    <span className="bg-black/60 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg border border-white/5 backdrop-blur-md flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-orange-400 shrink-0" /> {viewerCount}
                    </span>
                    {isLive && (
                        <span className={`${studioVariant === 'beneficencia' ? 'bg-rose-600 shadow-rose-600/20' : 'bg-orange-600 shadow-orange-600/20'} text-white text-[10px] font-black px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-lg`}>
                            <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse shrink-0" />
                            {studioVariant === 'beneficencia' ? 'CAUSA EN VIVO' : 'PODCAST EN VIVO'}
                        </span>
                    )}
                </div>
                <div
                    className={`shrink-0 px-3 py-1.5 rounded-md border-2 font-black text-[10px] tracking-[0.2em] transition-all duration-500 ${
                        isLive
                            ? 'bg-red-600/10 border-red-600 text-red-500 shadow-[0_0_20px_rgba(220,38,38,0.3)] animate-pulse'
                            : 'bg-white/5 border-white/10 text-white/20'
                    }`}
                >
                    ON AIR
                </div>
            </div>

            {/* Ondas + marca centro — solo podcast; beneficencia: vídeo limpio (meta va abajo) */}
            {studioVariant === 'podcast' && (
                <>
                    <div className="pointer-events-none absolute top-[18%] left-0 right-0 z-10 flex h-20 items-center justify-center gap-[3px] px-8 sm:top-[22%] sm:h-24 sm:px-12">
                        {Array.from({ length: 40 }).map((_, i) => {
                            const level = isOwnStream
                                ? vuLevel
                                : isLive
                                  ? 28 + Math.sin(viewerWaveTick * 0.12 + i * 0.4) * 14
                                  : 4;
                            const baseHeight = level > 10 ? 36 : 5;
                            const pulse = level > 10 ? Math.sin(i * 0.5) * 18 : Math.sin(i * 0.5) * 2;
                            const waveHeight = isLive ? pulse + baseHeight + level * 0.35 : 5;
                            return (
                                <div
                                    key={i}
                                    className="w-[3px] rounded-full bg-gradient-to-t from-orange-600/25 to-orange-500/85 transition-all duration-75"
                                    style={{
                                        height: `${Math.min(100, waveHeight)}%`,
                                        opacity: isLive ? 0.35 + Math.min(0.45, level / 400) : 0.12,
                                    }}
                                />
                            );
                        })}
                    </div>

                    <div className="pointer-events-none absolute bottom-[26%] left-0 right-0 z-10 flex justify-center px-4 sm:bottom-[24%]">
                        <div className="rounded-2xl border border-white/10 bg-black/35 px-4 py-2 backdrop-blur-md">
                            <div className="flex items-center gap-2 justify-center">
                                <Podcast className={`h-6 w-6 shrink-0 sm:h-7 sm:w-7 ${isLive ? 'text-orange-400' : 'text-white/25'}`} />
                                <div className="text-left">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-white/90 sm:text-[10px]">GOPOCKET STUDIO</p>
                                    <p className="text-[9px] font-bold uppercase tracking-tight text-orange-400/90 sm:text-[10px]">
                                        {camLabels[camSlot] ?? camLabels[0]}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            {/* Logo del estudio — safe-area en móvil */}
            {studioLogoUrl && (
                <div className="pointer-events-none absolute bottom-3 left-3 z-20 sm:bottom-4 sm:left-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
                    <img
                        src={studioLogoUrl}
                        alt=""
                        className="h-10 max-w-[100px] rounded-lg border border-white/10 bg-black/50 object-contain p-1 sm:h-12 sm:max-w-[120px]"
                    />
                </div>
            )}

            {/* Panel inferior — beneficencia: solo barra de meta (si el host la deja visible); podcast: VU + cámaras (solo host). No mezclar: si ocultas la meta en causa, no debe reaparecer la barra de radio. */}
            {studioVariant === 'beneficencia' && sessionId && showBeneficenciaGoalBar && (
                <div className="absolute bottom-2 left-2 right-2 z-30 sm:bottom-3 sm:left-3 sm:right-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] flex justify-center items-end">
                    <BeneficenciaGoalLiveBar sessionId={sessionId} variant="overlay" hideAmounts={!isOwnStream} />
                </div>
            )}
            {studioVariant === 'podcast' && isOwnStream && (
                <div className="absolute bottom-3 left-3 right-3 z-30 sm:bottom-4 sm:left-4 sm:right-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
                    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/65 p-3 shadow-2xl backdrop-blur-2xl sm:flex-row sm:items-center sm:gap-6 sm:p-4">
                        <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-center justify-between px-0.5">
                                <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-white/60">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" /> Master Mic
                                </span>
                                <span className="font-mono text-[10px] font-bold text-orange-400">{Math.round(vuLevel / 2.55)}%</span>
                            </div>
                            <div className="relative flex h-2 overflow-hidden rounded-full bg-white/5 p-0.5">
                                <div
                                    className="rounded-sm bg-gradient-to-r from-green-500 via-yellow-500 to-red-500 transition-all duration-75"
                                    style={{ width: `${Math.min(100, (vuLevel / 255) * 100)}%` }}
                                />
                                {vuLevel > 200 && <div className="pointer-events-none absolute inset-0 animate-pulse bg-red-600/20" />}
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {camLabels.map((l, i) => (
                                <button
                                    key={l}
                                    type="button"
                                    onClick={() => onStudioCamSlotChange?.(i)}
                                    className={`rounded-xl px-3 py-2 text-[9px] font-black transition-all sm:px-4 sm:text-[10px] ${
                                        camSlot === i
                                            ? 'bg-orange-600 text-white shadow-lg shadow-orange-600/30'
                                            : 'bg-white/5 text-white/60 hover:bg-white/10'
                                    }`}
                                >
                                    {l}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Espectadores: desbloquear audio (encima de todo); botón táctil grande */}
            {!isOwnStream && isMuted && (
                <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/60 p-6 text-center backdrop-blur-md safe-area-inset">
                    <button type="button" onClick={handleUnmute} className="group flex flex-col items-center gap-6 min-h-[44px] min-w-[120px] touch-manipulation active:scale-95">
                        <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-orange-600 shadow-[0_0_50px_rgba(234,88,12,0.5)] transition-transform group-hover:scale-110">
                            <Volume2 className="h-10 w-10 text-white" />
                            <div className="absolute inset-0 animate-ping rounded-full border-4 border-white/20" />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-2xl font-black uppercase tracking-tighter text-white">Activar audio</h3>
                            <p className="text-sm font-medium text-white/60">Toca para escuchar el podcast en vivo</p>
                        </div>
                    </button>
                </div>
            )}
        </div>
        </QROverlaySlotContext.Provider>
    );
}
