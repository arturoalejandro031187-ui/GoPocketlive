'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
    useTracks,
    VideoTrack,
    useLocalParticipant,
    useMaybeRoomContext,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Maximize2, Minimize2, Move, Pencil } from 'lucide-react';
import { AnnotationOverlay } from './AnnotationOverlay';

interface MeetingVideoLayoutProps {
    /** Are we currently sharing screen? */
    isScreenSharing: boolean;
    /** Is whiteboard currently shown? */
    isWhiteboardOn: boolean;
    /** Is slide mode on? */
    isSlideModeOn: boolean;
    /** Is YouTube mode on? */
    isYouTubeOn?: boolean;
    /** Is PDF reader mode on? */
    isPDFReaderOn?: boolean;
    /** Current slide image URL (data URL from PDF render) */
    slideImageUrl?: string;
    /** The liveVideo element (the normal camera view) */
    cameraContent: React.ReactNode;
    /** Whiteboard component to render when whiteboard is active */
    whiteboardContent?: React.ReactNode;
    /** YouTube player component to render when YouTube is active */
    youtubeContent?: React.ReactNode;
    /** PDF Reader component to render when PDF reader is active */
    pdfReaderContent?: React.ReactNode;
    /** Is the current user the host? */
    isOwnStream: boolean;
    /** CSS filter to apply on the camera video (e.g. brightness, contrast) */
    videoFilter?: string;
    /** External annotation active state (controlled from toolbar) */
    isAnnotationsActive?: boolean;
    /** Callback to toggle annotations from toolbar */
    onToggleAnnotations?: (active: boolean) => void;
    /** Is HLS (buffered) signal active? If so, ignore real-time WebRTC tracks. */
    isHLSActive?: boolean;
    /** Additional children (subtitles, ads, etc.) */
    children?: React.ReactNode;
}

/**
 * MeetingVideoLayout — Manages the layout when content is being shared.
 * 
 * When screen sharing, whiteboard, or slides are active:
 * - The shared content fills the main area
 * - The camera becomes a small, draggable PiP overlay in the corner
 * - Host can toggle annotation tools to draw on the shared content
 * 
 * When nothing is being shared:
 * - The camera fills the entire area as usual
 */
export function MeetingVideoLayout({
    isScreenSharing,
    isWhiteboardOn,
    isSlideModeOn,
    isYouTubeOn,
    isPDFReaderOn,
    slideImageUrl,
    cameraContent,
    whiteboardContent,
    youtubeContent,
    pdfReaderContent,
    isOwnStream,
    videoFilter,
    isAnnotationsActive: externalAnnotations,
    onToggleAnnotations,
    isHLSActive,
    children
}: MeetingVideoLayoutProps) {
    // Screen share tracks (from LiveKit) — detect remote screen shares
    // IMPORTANTE: useMaybeRoomContext no lanza cuando no hay LiveKitRoom (retorna undefined).
    // Pasamos room a useTracks explícitamente para evitar que llame useRoomContext() internamente
    // y tire "No room provided" cuando el layout se renderiza en el path HLS-sin-token.
    const room = useMaybeRoomContext();

    let screenTracks: any[] = [];
    try {
        screenTracks = useTracks(
            [Track.Source.ScreenShare],
            { onlySubscribed: false, room }
        );
    } catch {
        // Safe fallback — no room context available
    }

    const screenTrack = screenTracks.find(t =>
        t.publication?.kind === Track.Kind.Video &&
        t.source === Track.Source.ScreenShare
    );

    // Force subscription to screen track (Critical for iOS and some desktop browsers)
    useEffect(() => {
        if (screenTrack?.publication && !screenTrack.publication.isSubscribed) {
            console.log('[MeetingLayout] Force subscribing to screen track...');
            (screenTrack.publication as any).setSubscribed?.(true);
        }
    }, [screenTrack]);

    // Show slides/PDF even when HLS — viewer renders them client-side (HLS stream is camera only)
    // contentActive: determina si el layout entra en modo PiP (contenido compartido en principal, cámara en esquina).
    // YouTube, Slides, PDF y Whiteboard son SIEMPRE excepciones al modo HLS:
    // estos contenidos se renderizan client-side vía Supabase broadcast, independientemente del stream de video.
    // Solo los screen tracks de LiveKit se ignoran cuando HLS está activo (viewers de CDN no tienen WebRTC directo).
    const contentActive = (isScreenSharing || isWhiteboardOn || isSlideModeOn || isYouTubeOn || isPDFReaderOn || !!screenTrack)
        && (!isHLSActive || isSlideModeOn || isPDFReaderOn || isYouTubeOn || isWhiteboardOn);
    const [pipMinimized, setPipMinimized] = useState(false);
    const [internalAnnotations, setInternalAnnotations] = useState(false);

    // Use external annotation state when provided (controlled from toolbar), else internal
    const annotationsActive = externalAnnotations ?? internalAnnotations;
    const setAnnotationsActive = (v: boolean) => {
        if (onToggleAnnotations) onToggleAnnotations(v);
        else setInternalAnnotations(v);
    };

    // ── Draggable PiP state ──────────────────────────────────────────────
    const pipRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const dragState = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });
    const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null); // null = default bottom-right

    const onPointerDown = useCallback((e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const pip = pipRef.current;
        const container = containerRef.current;
        if (!pip || !container) return;

        // Get current position
        const pipRect = pip.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        dragState.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: pipRect.left - containerRect.left,
            origY: pipRect.top - containerRect.top,
        };

        pip.setPointerCapture(e.pointerId);
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent) => {
        if (!dragState.current.dragging) return;
        e.preventDefault();
        const container = containerRef.current;
        const pip = pipRef.current;
        if (!container || !pip) return;

        const containerRect = container.getBoundingClientRect();
        const pipW = pip.offsetWidth;
        const pipH = pip.offsetHeight;

        let newX = dragState.current.origX + (e.clientX - dragState.current.startX);
        let newY = dragState.current.origY + (e.clientY - dragState.current.startY);

        // Clamp inside container
        newX = Math.max(0, Math.min(newX, containerRect.width - pipW));
        newY = Math.max(0, Math.min(newY, containerRect.height - pipH));

        setPipPos({ x: newX, y: newY });
    }, []);

    const onPointerUp = useCallback((e: React.PointerEvent) => {
        dragState.current.dragging = false;
    }, []);

    // Turn off annotations when sharing stops
    useEffect(() => {
        if (!contentActive) setAnnotationsActive(false);
    }, [contentActive]);

    // If content is NOT active, render normally — camera fills area
    if (!contentActive) {
        return (
            <div className="w-full h-full min-h-0 min-w-0 relative" style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}>
                {cameraContent}
                {children}
            </div>
        );
    }

    // Content IS active — PiP mode
    return (
        <div ref={containerRef} className="w-full h-full min-h-0 min-w-0 relative">
            {/* ── Main Area: Shared Content ─────────────────────────── */}
            <div className="absolute inset-0 overflow-hidden isolate">
                {/* Screen Share Content — render if track exists (for both host AND viewers) */}
                {screenTrack && (
                    <div className="w-full h-full bg-black flex items-center justify-center">
                        <VideoTrack
                            trackRef={screenTrack}
                            className="w-full h-full object-contain"
                        />
                    </div>
                )}

                {/* Screen sharing active but no track yet (host only) */}
                {isScreenSharing && !screenTrack && (
                    <div className="w-full h-full bg-gradient-to-br from-gray-900 to-black flex flex-col items-center justify-center">
                        <div className="w-16 h-16 rounded-2xl bg-blue-500/20 flex items-center justify-center mb-4 animate-pulse">
                            <Maximize2 className="w-8 h-8 text-blue-400" />
                        </div>
                        <p className="text-white font-medium">Compartiendo pantalla...</p>
                        <p className="text-white/40 text-sm mt-1">Esperando contenido</p>
                    </div>
                )}

                {/* YouTube: el reproductor real es FloatingYouTubePlayer (sync global). Sin segundo iframe aquí. */}
                {isYouTubeOn && !screenTrack && !isWhiteboardOn && (
                    youtubeContent ?? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-gray-900 to-black px-6 text-center">
                            <div className="rounded-2xl border border-red-500/30 bg-red-600/10 px-4 py-3">
                                <p className="text-sm font-bold text-white">YouTube en vivo</p>
                                <p className="mt-1 text-[11px] text-white/60">
                                    El video se reproduce en la <strong className="text-red-300">ventana flotante</strong> (esquina). Arrástrala o amplía desde la barra superior.
                                </p>
                            </div>
                        </div>
                    )
                )}

                {/* PDF Reader fills main area (High priority for document sharing) */}
                {isPDFReaderOn && !screenTrack && !isYouTubeOn && (
                    <div className="w-full h-full overflow-hidden bg-gray-800">
                        {pdfReaderContent}
                    </div>
                )}

                {/* Slide Mode fills main area (Priority right below screen share/youtube/pdf) */}
                {isSlideModeOn && !screenTrack && !isYouTubeOn && !isPDFReaderOn && (
                    slideImageUrl ? (
                        <div className="w-full h-full bg-black flex items-center justify-center animate-in fade-in duration-500">
                            <img src={slideImageUrl} alt="Diapositiva" className="max-w-full max-h-full object-contain shadow-2xl" />
                        </div>
                    ) : (
                        <div className="w-full h-full bg-gradient-to-br from-gray-900 to-black flex flex-col items-center justify-center">
                            <div className="w-16 h-16 rounded-2xl bg-purple-500/20 flex items-center justify-center mb-4">
                                <Maximize2 className="w-8 h-8 text-purple-400" />
                            </div>
                            <p className="text-white font-medium">Modo Diapositivas</p>
                            <p className="text-white/40 text-sm mt-1">Carga un PDF o presentación</p>
                        </div>
                    )
                )}

                {/* Whiteboard: contenedor flex para que la pizarra respete altura real (móvil + barra fija portal) */}
                {isWhiteboardOn && !screenTrack && !isSlideModeOn && !isPDFReaderOn && (
                    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
                        {whiteboardContent}
                    </div>
                )}

            </div>

            {/* ── Anotaciones sobre el contenido principal (YouTube, slides, pantalla, etc.) — debe montarse también con YouTube para que publishData/DataReceived sincronicen a espectadores. */}
            <AnnotationOverlay
                isActive={annotationsActive}
                onClose={() => setAnnotationsActive(false)}
                isHost={isOwnStream}
            />

            {/* ── PiP Camera Overlay (Draggable) — minimizado: barra visible sin hover; tap expande; sin drag global en móvil */}
            <div
                ref={pipRef}
                onPointerDown={pipMinimized ? undefined : onPointerDown}
                onPointerMove={pipMinimized ? undefined : onPointerMove}
                onPointerUp={pipMinimized ? undefined : onPointerUp}
                onClick={pipMinimized ? () => setPipMinimized(false) : undefined}
                role={pipMinimized ? 'button' : undefined}
                tabIndex={pipMinimized ? 0 : undefined}
                aria-label={pipMinimized ? 'Expandir ventana flotante' : undefined}
                onKeyDown={
                    pipMinimized
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setPipMinimized(false);
                            }
                        }
                        : undefined
                }
                className={`absolute z-50 ${pipMinimized ? 'w-16 h-16' : isWhiteboardOn ? 'h-[min(9.5rem,32dvh)] w-[min(11rem,42dvw)] max-[1024px]:h-[min(7.5rem,28dvh)] max-[1024px]:w-36' : 'h-[165px] w-[220px] lg:h-[210px] lg:w-[280px]'} rounded-2xl overflow-hidden shadow-2xl shadow-black/50 ring-2 ring-white/20 hover:ring-white/40 group select-none ${pipMinimized ? '' : 'touch-none'}`}
                style={{
                    left: pipPos ? `${pipPos.x}px` : 'auto',
                    top: pipPos ? `${pipPos.y}px` : isWhiteboardOn ? '12px' : 'auto',
                    right: pipPos ? 'auto' : '12px',
                    bottom: pipPos ? 'auto' : isWhiteboardOn ? 'auto' : '16px',
                    cursor: pipMinimized ? 'pointer' : 'grab',
                    backdropFilter: 'blur(4px)',
                }}
            >
                {/* Camera Video */}
                {!pipMinimized && (
                    <div className="w-full h-full" style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}>
                        {cameraContent}
                    </div>
                )}

                {/* Minimized state */}
                {pipMinimized && (
                    <div className="w-full h-full bg-gray-800 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-red-500 flex items-center justify-center text-white font-bold text-lg animate-pulse">
                            {String.fromCodePoint(0x1F4F9)}
                        </div>
                    </div>
                )}

                {/* Controls overlay — visible en táctil y cuando está minimizado (no solo hover) */}
                <div
                    className={`absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent transition-opacity duration-200 pointer-events-none ${
                        pipMinimized ? 'opacity-100' : 'opacity-100 max-md:opacity-100 md:opacity-0 md:group-hover:opacity-100'
                    }`}
                >
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-auto">
                        <div className="flex items-center gap-1">
                            <Move className="w-3.5 h-3.5 text-white/60" />
                            <span className="text-[9px] text-white/60">Arrastra</span>
                        </div>
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPipMinimized(!pipMinimized); }}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="p-1.5 bg-black/60 hover:bg-black/80 rounded-lg text-white/80 hover:text-white transition-all"
                            title={pipMinimized ? 'Expandir' : 'Minimizar'}
                        >
                            {pipMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                        </button>
                    </div>
                </div>

                {/* Live indicator */}
                <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/60 backdrop-blur-sm rounded-full px-2 py-0.5">
                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-white text-[9px] font-bold">CÁMARA</span>
                </div>
            </div>

            {/* Additional content (subtitles, ads, etc.) */}
            {children}
        </div>
    );
}
