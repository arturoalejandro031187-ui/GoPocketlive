'use client';

import React from 'react';
import {
    Mic, MicOff, Video, VideoOff,
    MessageSquare, Users, Settings, PhoneOff, Info,
    ShieldCheck, Music, Pencil, Presentation,
    Monitor, AppWindow, Hand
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
    isScreenSharing,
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
    if (!visible) return null;

    return (
        <div className={`fixed bottom-0 left-0 right-0 h-14 flex items-center justify-between px-4 z-[100] border-t transition-all ${isConcert ? 'bg-black border-pink-500/20 shadow-[0_-10px_50px_rgba(233,30,99,0.1)]' : 'bg-[#202124] border-white/5'}`}>
            {/* Meeting Info */}
            <div className="flex items-center gap-4 text-white/90 min-w-[200px]">
                <div className={`text-sm font-black border-r px-4 mr-2 italic tracking-tighter ${isConcert ? 'text-pink-500 border-pink-500/20' : 'text-white/90 border-white/10'}`}>
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} | {isMasterclass ? 'MASTERCLASS' : isConcert ? 'CONCIERTO LIVE' : 'GOPOCKET MEET'}
                </div>
                <div className="flex items-center gap-2 opacity-60 hover:opacity-100 transition-opacity cursor-pointer">
                    <Info className="w-4 h-4" />
                    <span className="text-sm">Detalles de la reunión</span>
                </div>
            </div>

            {/* Main Controls */}
            <div className="flex items-center gap-1.5">
                {/* Mic Toggle */}
                <button
                    onClick={onToggleMic}
                    disabled={!canPublish && !isHost}
                    className={`p-2 rounded-full transition-all duration-200 border ${isMicOn
                        ? 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                        : 'bg-red-500 border-transparent hover:bg-red-600 text-white'
                        } ${(!canPublish && !isHost) ? 'opacity-40 cursor-not-allowed' : ''}`}
                    title={(!canPublish && !isHost) ? 'No tienes permiso para hablar' : (isMicOn ? 'Silenciar micrófono' : 'Activar micrófono')}
                >
                    {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
 
                {/* Cam Toggle */}
                <button
                    onClick={onToggleCam}
                    disabled={!canPublish && !isHost}
                    className={`p-2 rounded-full transition-all duration-200 border ${isCamOn
                        ? 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                        : 'bg-red-500 border-transparent hover:bg-red-600 text-white'
                        } ${(!canPublish && !isHost) ? 'opacity-40 cursor-not-allowed' : ''}`}
                    title={(!canPublish && !isHost) ? 'No tienes permiso para transmitir' : (isCamOn ? 'Desactivar cámara' : 'Activar cámara')}
                >
                    {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>

                {/* Flip Camera — mobile only, shown when cam is on */}
                {onFlipCamera && isCamOn && (
                    <button
                        onClick={onFlipCamera}
                        className="p-2 rounded-full transition-all duration-200 border bg-[#3c4043] border-transparent hover:bg-[#434649] text-white md:hidden"
                        title="Cambiar cámara (frontal/trasera)"
                    >
                        <span className="text-sm">🔄</span>
                    </button>
                )}

                {/* Captions (Subtitles) — host only in masterclass */}
                {(!isMasterclass || isHost) && (
                <button
                    onClick={onToggleSubtitles}
                    className={`p-2 rounded-full transition-all duration-200 border ${isSubtitlesOn
                        ? 'bg-blue-600 border-transparent text-white'
                        : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                        }`}
                    title="Subtítulos"
                >
                    <div className={`w-4 h-4 border-2 ${isSubtitlesOn ? 'border-white' : 'border-white/80'} rounded flex items-center justify-center text-[8px] font-bold`}>CC</div>
                </button>
                )}


                {/* Share Window / Desktop — hide for viewers in masterclass */}
                {(!isMasterclass || isHost) && (<>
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
                    className={`p-2 rounded-full transition-all duration-200 border ${shareMode === 'window'
                        ? 'bg-green-600 border-transparent text-white ring-2 ring-green-400/50'
                        : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                        }`}
                    title="Compartir ventana / pestaña"
                >
                    <AppWindow className="w-4 h-4" />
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
                    className={`p-2 rounded-full transition-all duration-200 border ${shareMode === 'desktop'
                        ? 'bg-blue-600 border-transparent text-white ring-2 ring-blue-400/50'
                        : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                        } ${(!canPublish && !isHost) ? 'opacity-40 cursor-not-allowed' : ''}`}
                    title={(!canPublish && !isHost) ? 'No tienes permiso para compartir pantalla' : 'Compartir escritorio completo'}
                >
                    <Monitor className="w-4 h-4" />
                </button>
                </>)}

 
                {/* Raise Hand (Viewer only) */}
                {!isHost && onToggleHand && (
                    <button
                        onClick={onToggleHand}
                        className={`p-2 rounded-full transition-all duration-200 border ${isHandRaised
                            ? 'bg-yellow-500 border-transparent text-gray-900 ring-2 ring-yellow-400/50'
                            : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                            }`}
                        title={isHandRaised ? 'Bajar la mano' : 'Levantar la mano'}
                    >
                        <Hand className={`w-4 h-4 ${isHandRaised ? 'animate-bounce' : ''}`} />
                    </button>
                )}

                {/* Presentation / Slide Mode — HOST only in masterclass */}
                {isMasterclass && isHost && onToggleSlideMode && (
                    <button
                        onClick={onToggleSlideMode}
                        className={`p-2 rounded-full transition-all duration-200 border ${isSlideModeOn
                            ? 'bg-purple-600 border-transparent text-white'
                            : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                            }`}
                        title="Mostrar diapositivas"
                    >
                        <Presentation className="w-4 h-4" />
                    </button>
                )}

                {/* Whiteboard / Pencil — HOST only in masterclass */}
                {isMasterclass && isHost && onToggleWhiteboard && (
                    <button
                        onClick={onToggleWhiteboard}
                        className={`p-2 rounded-full transition-all duration-200 border ${isWhiteboardOn
                            ? 'bg-yellow-500 border-transparent text-gray-900'
                            : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                            }`}
                        title="Pizarra"
                    >
                        <Pencil className="w-4 h-4" />
                    </button>
                )}

                {/* Annotate — HOST only in masterclass */}
                {isMasterclass && isHost && onToggleAnnotations && (
                    <button
                        onClick={onToggleAnnotations}
                        className={`p-2 rounded-full transition-all duration-200 border ${isAnnotationsOn
                            ? 'bg-blue-600 border-transparent text-white'
                            : 'bg-[#3c4043] border-transparent hover:bg-[#434649] text-white'
                            }`}
                        title="Anotar sobre pantalla"
                    >
                        <Pencil className="w-4 h-4" />
                    </button>
                )}

                {/* Hang Up (End Call) */}
                <button
                    onClick={onHangUp}
                    className={`p-2 rounded-full text-white transition-all duration-200 ml-2 hover:scale-110 active:scale-95 px-5 flex items-center gap-1.5 font-bold ${isConcert ? 'bg-pink-600 hover:bg-pink-700 shadow-lg shadow-pink-600/20' : 'bg-red-600 hover:bg-red-700'}`}
                    title={isConcert ? 'Salir del concierto' : 'Salir de la reunión'}
                >
                    <PhoneOff className="w-4 h-4" />
                    {isConcert && <span className="text-[10px] uppercase tracking-widest font-black">Salir</span>}
                </button>
            </div>

            {/* Side Actions (Chat, Participants, Tools) */}
            <div className="flex items-center gap-1.5 min-w-[200px] justify-end">
                <button
                    onClick={onToggleParticipants}
                    className={`p-2 rounded-full transition-all duration-200 ${showParticipants ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5'
                        }`}
                    title="Mostrar a todos"
                >
                    <Users className="w-4 h-4" />
                </button>

                <button
                    onClick={onToggleChat}
                    className={`p-2 rounded-full transition-all duration-200 ${showChat ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5'
                        }`}
                    title="Chatear con todos"
                >
                    <MessageSquare className="w-4 h-4" />
                </button>

                <button
                    onClick={onToggleTools}
                    className={`p-2 rounded-full transition-all duration-200 ${showTools ? (isConcert ? 'bg-pink-500/20 text-pink-500' : 'bg-blue-600/20 text-blue-400') : 'text-gray-400 hover:bg-white/5'
                        }`}
                    title={isConcert ? 'Setlist y Actividades' : 'Actividades'}
                >
                    {isConcert ? <Music className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
                </button>

                {isHost && (
                    <button
                        className="p-2 rounded-full text-gray-400 hover:bg-white/5 transition-all duration-200"
                        title="Controles del organizador"
                    >
                        <ShieldCheck className="w-4 h-4" />
                    </button>
                )}
            </div>
        </div>
    );
}
