'use client';

import { useState, useCallback, useRef, useEffect, createContext, useContext } from 'react';
import { Volume2, Eye } from 'lucide-react';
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
    /** Reservado por compatibilidad con el live (antes alimentaba ondas en pantalla). */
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
    audioStream: _audioStream,
    studioLogoUrl,
    studioVariant = 'podcast',
    sessionId,
    showBeneficenciaGoalBar = true,
}: PodcastVideoOverlayProps) {
    const [isMuted, setIsMuted] = useState(true);
    const overlayRef = useRef<HTMLDivElement>(null);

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

    const [qrOverlaySlotEl, setQrOverlaySlotEl] = useState<HTMLDivElement | null>(null);

    return (
        <QROverlaySlotContext.Provider value={qrOverlaySlotEl}>
        <div ref={overlayRef} className="absolute inset-0 overflow-hidden bg-black">
            {/* Slot para cámaras QR — z-[50] encima del panel inferior (z-30); se monta antes que children para que el ref exista */}
            {/* pointer-events-none: no bloquear clics en el video / overlays PNG; las cámaras QR portaled tienen pointer-events-auto */}
            <div ref={setQrOverlaySlotEl} className="pointer-events-none absolute inset-0 z-[50] min-w-0 min-h-0" aria-hidden />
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

            {/* Panel inferior — beneficencia: solo barra de meta (si el host la deja visible); podcast: vídeo limpio (ondas centrales retiradas). */}
            {studioVariant === 'beneficencia' && sessionId && showBeneficenciaGoalBar && (
                <div className="absolute bottom-2 left-2 right-2 z-30 sm:bottom-3 sm:left-3 sm:right-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] flex justify-center items-end">
                    <BeneficenciaGoalLiveBar sessionId={sessionId} variant="overlay" hideAmounts={!isOwnStream} />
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
