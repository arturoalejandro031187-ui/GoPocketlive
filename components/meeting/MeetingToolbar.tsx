'use client';

import React, { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    Mic, MicOff, Video, VideoOff,
    MessageSquare, Users, Settings, PhoneOff, Info,
    ShieldCheck, Music, PencilLine, Presentation,
    Monitor, AppWindow, Hand, SquarePen,
} from 'lucide-react';

interface MeetingToolbarProps {
    isMicOn: boolean;
    isCamOn: boolean;
    isScreenSharing: boolean;
    showChat: boolean;
    showParticipants: boolean;
    showTools: boolean;
    onToggleMic: () => void;
    onToggleCam: () => void;
    onToggleScreenShare: () => void;
    onShareWindow?: () => void;
    onShareDesktop?: () => void;
    onStopSharing?: () => void;
    shareMode?: 'window' | 'desktop' | null;
    onToggleChat: () => void;
    onToggleParticipants: () => void;
    onToggleTools: () => void;
    onHangUp: () => void;
    isHost?: boolean;
    isConcert?: boolean;
    isMasterclass?: boolean;
    isWhiteboardOn?: boolean;
    isSlideModeOn?: boolean;
    isAnnotationsOn?: boolean;
    isSubtitlesOn?: boolean;
    onToggleWhiteboard?: () => void;
    onToggleSlideMode?: () => void;
    onToggleAnnotations?: () => void;
    onToggleSubtitles?: () => void;
    onToggleHand?: () => void;
    isHandRaised?: boolean;
    canPublish?: boolean;
    onFlipCamera?: () => void;
    /** Si es false, no se muestra la barra inferior estilo Pro (solo controles alternativos en la página) */
    visible?: boolean;
}

export function MeetingToolbar({
    isMicOn,
    isCamOn,
    isScreenSharing: _isScreenSharing,
    showChat,
    showParticipants,
    showTools,
    onToggleMic,
    onToggleCam,
    onToggleScreenShare,
    onShareWindow,
    onShareDesktop,
    onStopSharing,
    shareMode = null,
    onToggleChat,
    onToggleParticipants,
    onToggleTools,
    onHangUp,
    isHost = false,
    isConcert = false,
    isMasterclass = false,
    isWhiteboardOn = false,
    isSlideModeOn = false,
    isAnnotationsOn = false,
    isSubtitlesOn = false,
    onToggleWhiteboard,
    onToggleSlideMode,
    onToggleAnnotations,
    onToggleSubtitles,
    onToggleHand,
    isHandRaised = false,
    canPublish = true,
    onFlipCamera,
    visible = true,
}: MeetingToolbarProps) {
    const [portalReady, setPortalReady] = useState(false);
    useLayoutEffect(() => {
        setPortalReady(true);
    }, []);

    if (!visible) return null;

    const outerOverflow = isMasterclass ? 'overflow-x-hidden' : 'overflow-x-auto';
    /** Panel derecho fijo 320px: no usar solo pr-* — el fondo del fixed seguiría tapando el chat; acotar con right- */
    const outerHorizontal = isMasterclass ? 'left-0 right-[320px]' : 'left-0 right-0';
    const rowClass = isMasterclass
        ? 'flex min-h-12 w-full min-w-0 flex-nowrap items-center gap-2 px-2 py-1.5 sm:gap-3 sm:px-3'
        : 'flex min-h-14 min-w-full w-max flex-nowrap items-center justify-between gap-2 px-2 py-2 sm:gap-4 sm:px-4';
    const btnPad = isMasterclass ? 'p-1.5' : 'p-2';
    const ico = isMasterclass ? 'h-3.5 w-3.5' : 'h-4 w-4';

    const meetingInfoEl = (
        <div className={`flex shrink-0 items-center text-white/90 ${isMasterclass ? 'gap-1.5 sm:gap-2' : 'gap-2 sm:gap-4'}`}>
            <div
                className={`shrink-0 whitespace-nowrap border-r font-black italic tracking-tighter ${
                    isMasterclass
                        ? `pr-2 text-[11px] sm:px-2 sm:pr-2 sm:text-xs ${isConcert ? 'border-pink-500/20 text-pink-500' : 'border-white/10 text-white/90'}`
                        : `pr-2 text-xs sm:px-4 sm:pr-4 sm:text-sm ${isConcert ? 'border-pink-500/20 text-pink-500' : 'border-white/10 text-white/90'}`
                }`}
            >
                {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} |{' '}
                {isMasterclass ? 'MASTERCLASS' : isConcert ? 'CONCIERTO LIVE' : 'GOPOCKET MEET'}
            </div>
            <div
                className="flex shrink-0 cursor-pointer items-center gap-1.5 opacity-60 transition-opacity hover:opacity-100 sm:gap-2"
                title="Detalles de la reunión"
            >
                <Info className="h-4 w-4 shrink-0" />
                <span className={`hidden truncate text-sm sm:inline ${isMasterclass ? 'max-w-[5.5rem] lg:max-w-[9rem]' : 'max-w-[9rem] md:max-w-none'}`}>
                    {isMasterclass ? 'Detalles' : 'Detalles de la reunión'}
                </span>
            </div>
        </div>
    );

    const mainControlsEl = (
        <div className={`flex shrink-0 flex-nowrap items-center gap-1.5 px-1 sm:px-2 ${isMasterclass ? 'gap-1' : ''}`}>
            <button
                onClick={onToggleMic}
                disabled={!canPublish && !isHost}
                className={`rounded-full border transition-all duration-200 ${btnPad} ${
                    isMicOn
                        ? 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                        : 'border-transparent bg-red-500 text-white hover:bg-red-600'
                } ${!canPublish && !isHost ? 'cursor-not-allowed opacity-40' : ''}`}
                title={
                    !canPublish && !isHost ? 'No tienes permiso para hablar' : isMicOn ? 'Silenciar micrófono' : 'Activar micrófono'
                }
            >
                {isMicOn ? <Mic className={ico} /> : <MicOff className={ico} />}
            </button>

            <button
                onClick={onToggleCam}
                disabled={!canPublish && !isHost}
                className={`rounded-full border ${btnPad} transition-all duration-200 ${
                    isCamOn
                        ? 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                        : 'border-transparent bg-red-500 text-white hover:bg-red-600'
                } ${!canPublish && !isHost ? 'cursor-not-allowed opacity-40' : ''}`}
                title={
                    !canPublish && !isHost ? 'No tienes permiso para transmitir' : isCamOn ? 'Desactivar cámara' : 'Activar cámara'
                }
            >
                {isCamOn ? <Video className={ico} /> : <VideoOff className={ico} />}
            </button>

            {onFlipCamera && isCamOn && (
                <button
                    onClick={onFlipCamera}
                    className={`rounded-full border border-transparent bg-[#3c4043] ${btnPad} text-white transition-all duration-200 hover:bg-[#434649]`}
                    title="Cambiar cámara (frontal/trasera)"
                >
                    <span className="text-sm">🔄</span>
                </button>
            )}

            {(!isMasterclass || isHost) && (
                <button
                    onClick={onToggleSubtitles}
                    className={`rounded-full border ${btnPad} transition-all duration-200 ${
                        isSubtitlesOn
                            ? 'border-transparent bg-blue-600 text-white'
                            : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                    }`}
                    title="Subtítulos"
                >
                    <div
                        className={`flex h-4 w-4 items-center justify-center rounded border-2 text-[8px] font-bold ${
                            isSubtitlesOn ? 'border-white' : 'border-white/80'
                        }`}
                    >
                        CC
                    </div>
                </button>
            )}

            {(!isMasterclass || isHost) && (
                <>
                    <button
                        onClick={() => {
                            if (shareMode === 'window') {
                                onStopSharing?.();
                            } else if (onShareWindow) {
                                onShareWindow();
                            } else {
                                onToggleScreenShare();
                            }
                        }}
                        className={`rounded-full border ${btnPad} transition-all duration-200 ${
                            shareMode === 'window'
                                ? 'border-transparent bg-green-600 text-white ring-2 ring-green-400/50'
                                : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                        }`}
                        title="Compartir ventana / pestaña"
                    >
                        <AppWindow className={ico} />
                    </button>

                    <button
                        onClick={() => {
                            if (shareMode === 'desktop') {
                                onStopSharing?.();
                            } else if (onShareDesktop) {
                                onShareDesktop();
                            } else {
                                onToggleScreenShare();
                            }
                        }}
                        disabled={!canPublish && !isHost}
                        className={`rounded-full border ${btnPad} transition-all duration-200 ${
                            shareMode === 'desktop'
                                ? 'border-transparent bg-blue-600 text-white ring-2 ring-blue-400/50'
                                : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                        } ${!canPublish && !isHost ? 'cursor-not-allowed opacity-40' : ''}`}
                        title={
                            !canPublish && !isHost ? 'No tienes permiso para compartir pantalla' : 'Compartir escritorio completo'
                        }
                    >
                        <Monitor className={ico} />
                    </button>
                </>
            )}

            {!isHost && onToggleHand && (
                <button
                    onClick={onToggleHand}
                    className={`rounded-full border ${btnPad} transition-all duration-200 ${
                        isHandRaised
                            ? 'border-transparent bg-yellow-500 text-gray-900 ring-2 ring-yellow-400/50'
                            : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                    }`}
                    title={isHandRaised ? 'Bajar la mano' : 'Levantar la mano'}
                >
                    <Hand className={`${ico} ${isHandRaised ? 'animate-bounce' : ''}`} />
                </button>
            )}

            {isMasterclass && isHost && onToggleSlideMode && (
                <button
                    onClick={onToggleSlideMode}
                    className={`rounded-full border ${btnPad} transition-all duration-200 ${
                        isSlideModeOn
                            ? 'border-transparent bg-purple-600 text-white'
                            : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                    }`}
                    title="Mostrar diapositivas"
                >
                    <Presentation className={ico} />
                </button>
            )}

            {isMasterclass && isHost && onToggleWhiteboard && (
                <button
                    onClick={onToggleWhiteboard}
                    className={`rounded-full border ${btnPad} transition-all duration-200 ${
                        isWhiteboardOn
                            ? 'border-transparent bg-yellow-500 text-gray-900'
                            : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                    }`}
                    title="Pizarra"
                >
                    <SquarePen className={ico} />
                </button>
            )}

            {isMasterclass && isHost && onToggleAnnotations && (
                <button
                    onClick={onToggleAnnotations}
                    className={`rounded-full border ${btnPad} transition-all duration-200 ${
                        isAnnotationsOn
                            ? 'border-transparent bg-blue-600 text-white'
                            : 'border-transparent bg-[#3c4043] text-white hover:bg-[#434649]'
                    }`}
                    title="Anotar sobre pantalla"
                >
                    <PencilLine className={ico} />
                </button>
            )}

            <button
                onClick={onHangUp}
                className={`ml-1 flex shrink-0 items-center gap-1.5 rounded-full font-bold text-white transition-all duration-200 hover:scale-105 active:scale-95 sm:ml-2 ${btnPad} ${isMasterclass ? 'px-3 sm:px-4' : 'px-4 sm:px-5'} ${
                    isConcert ? 'bg-pink-600 shadow-lg shadow-pink-600/20 hover:bg-pink-700' : 'bg-red-600 hover:bg-red-700'
                }`}
                title={isConcert ? 'Salir del concierto' : 'Salir de la reunión'}
            >
                <PhoneOff className={ico} />
                {isConcert && <span className="text-[10px] font-black uppercase tracking-widest">Salir</span>}
            </button>
        </div>
    );

    const sideActionsEl = (
        <div className="flex shrink-0 flex-nowrap items-center justify-end gap-1.5 pl-1 sm:pl-2">
            <button
                onClick={onToggleParticipants}
                className={`rounded-full p-2 transition-all duration-200 ${
                    showParticipants ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5'
                }`}
                title="Mostrar a todos"
            >
                <Users className="h-4 w-4" />
            </button>

            <button
                onClick={onToggleChat}
                className={`rounded-full p-2 transition-all duration-200 ${
                    showChat ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5'
                }`}
                title="Chatear con todos"
            >
                <MessageSquare className="h-4 w-4" />
            </button>

            <button
                onClick={onToggleTools}
                className={`rounded-full p-2 transition-all duration-200 ${
                    showTools
                        ? isConcert
                            ? 'bg-pink-500/20 text-pink-500'
                            : 'bg-blue-600/20 text-blue-400'
                        : 'text-gray-400 hover:bg-white/5'
                }`}
                title={isConcert ? 'Setlist y Actividades' : 'Actividades'}
            >
                {isConcert ? <Music className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
            </button>

            {isHost && (
                <button
                    type="button"
                    className="rounded-full p-2 text-gray-400 transition-all duration-200 hover:bg-white/5"
                    title="Controles del organizador"
                >
                    <ShieldCheck className="h-4 w-4" />
                </button>
            )}
        </div>
    );

    const toolbarInner = (
        <div className={rowClass}>
            {meetingInfoEl}
            {isMasterclass ? (
                <div className="flex min-h-0 min-w-0 flex-1 justify-start overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x py-0.5">
                    {mainControlsEl}
                </div>
            ) : (
                <>
                    {mainControlsEl}
                    {sideActionsEl}
                </>
            )}
        </div>
    );

    const bar = (
        <div
            className={`pointer-events-auto fixed bottom-0 z-[200000] border-t transition-all ${outerHorizontal} ${outerOverflow} overflow-y-hidden overscroll-x-contain touch-pan-x pb-[env(safe-area-inset-bottom,0px)] ${
                isConcert
                    ? 'border-pink-500/20 bg-black shadow-[0_-10px_50px_rgba(233,30,99,0.1)]'
                    : 'border-white/5 bg-[#202124]'
            }`}
            style={{ WebkitOverflowScrolling: 'touch' }}
        >
            {/*
              Masterclass/curso: barra acotada con right-[320px] (no solo padding) para no tapar el sidebar/chat;
              sin iconos Personas/Chat/Actividades (van en el sidebar). Otros meets: ancho completo.
            */}
            {toolbarInner}
        </div>
    );

    if (portalReady && typeof document !== 'undefined') {
        return createPortal(bar, document.body);
    }

    return bar;
}
