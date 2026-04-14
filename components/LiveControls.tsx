'use client';
import { useState } from 'react';
import { Mic, MicOff, Video, VideoOff, Monitor, Volume2, VolumeX, PhoneOff, Camera, SwitchCamera, Maximize, Users, MessageSquare, MoreVertical, Hand, Share2, Settings } from 'lucide-react';

interface LiveControlsProps {
    accentColor?: string;
    onEnd?: () => void;
    children?: React.ReactNode;
    showChat?: boolean;
    showParticipants?: boolean;
}

export function LiveControls({ accentColor = '#f44336', onEnd, children, showChat = true, showParticipants = true }: LiveControlsProps) {
    const [micOn, setMicOn] = useState(true);
    const [camOn, setCamOn] = useState(true);
    const [screenShare, setScreenShare] = useState(false);
    const [volume, setVolume] = useState(80);
    const [showVolume, setShowVolume] = useState(false);
    const [activeCamera, setActiveCamera] = useState(0);
    const [viewMode, setViewMode] = useState<'speaker' | 'gallery' | 'presentation'>('speaker');

    const cameras = ['Cámara principal', 'Cámara 2 (celular)', 'Pantalla compartida'];

    return (
        <div className="flex flex-col h-full">
            {/* Video Area */}
            <div className="flex-1 bg-gray-900 relative overflow-hidden rounded-t-xl">
                {/* Main Video */}
                <div className="absolute inset-0 flex items-center justify-center">
                    {camOn ? (
                        <div className="w-full h-full bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center">
                            <div className="text-center">
                                <div className="w-24 h-24 rounded-full bg-gray-700 flex items-center justify-center mx-auto mb-3">
                                    <Video className="w-10 h-10 text-gray-500" />
                                </div>
                                <p className="text-gray-500 text-sm">Vista previa de cámara</p>
                                <p className="text-gray-600 text-xs mt-1">{cameras[activeCamera]}</p>
                            </div>
                        </div>
                    ) : (
                        <div className="w-full h-full bg-gray-950 flex items-center justify-center">
                            <div className="w-20 h-20 rounded-full bg-gray-800 flex items-center justify-center">
                                <VideoOff className="w-8 h-8 text-gray-600" />
                            </div>
                        </div>
                    )}
                </div>

                {/* Screen Share Overlay */}
                {screenShare && (
                    <div className="absolute inset-0 bg-blue-900/20 border-2 border-blue-500 flex items-center justify-center">
                        <div className="bg-blue-600 text-white px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2 shadow-lg">
                            <Monitor className="w-4 h-4" /> Compartiendo pantalla
                        </div>
                    </div>
                )}

                {/* Camera Switcher */}
                <div className="absolute top-3 left-3 flex gap-1">
                    {cameras.map((cam, i) => (
                        <button key={i} onClick={() => setActiveCamera(i)}
                            className={`text-[10px] font-medium px-2 py-1 rounded-lg backdrop-blur transition-all ${activeCamera === i ? 'bg-white text-gray-900' : 'bg-black/40 text-white/70 hover:bg-black/60'}`}>
                            {i === 0 ? '📷 Principal' : i === 1 ? '📱 Celular' : '🖥️ Pantalla'}
                        </button>
                    ))}
                </div>

                {/* View Mode */}
                <div className="absolute top-3 right-3 flex gap-1">
                    {(['speaker', 'gallery', 'presentation'] as const).map(mode => (
                        <button key={mode} onClick={() => setViewMode(mode)}
                            className={`text-[10px] font-medium px-2 py-1 rounded-lg backdrop-blur ${viewMode === mode ? 'bg-white text-gray-900' : 'bg-black/40 text-white/70 hover:bg-black/60'}`}>
                            {mode === 'speaker' ? 'Speaker' : mode === 'gallery' ? 'Galería' : 'Presentación'}
                        </button>
                    ))}
                </div>

                {/* Live Badge */}
                <div className="absolute bottom-3 left-3 flex items-center gap-2">
                    <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded flex items-center gap-1">
                        <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" /> EN VIVO
                    </span>
                    <span className="bg-black/50 text-white text-[10px] font-bold px-2 py-1 rounded backdrop-blur flex items-center gap-1">
                        <Users className="w-3 h-3" /> 0
                    </span>
                </div>

                {/* Event specific overlays */}
                {children && (
                    <div className="absolute bottom-3 right-3">{children}</div>
                )}
            </div>

            {/* Controls Bar */}
            <div className="bg-gray-950 px-4 py-3 flex items-center justify-center gap-2 rounded-b-xl">
                {/* Mic */}
                <button onClick={() => setMicOn(!micOn)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${micOn ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-red-600 text-white'}`}>
                    {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>

                {/* Camera */}
                <button onClick={() => setCamOn(!camOn)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${camOn ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-red-600 text-white'}`}>
                    {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>

                {/* Screen Share */}
                <button onClick={() => setScreenShare(!screenShare)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${screenShare ? 'bg-blue-600 text-white' : 'bg-gray-800 text-white hover:bg-gray-700'}`}>
                    <Monitor className="w-4 h-4" />
                </button>

                {/* Volume */}
                <div className="relative">
                    <button onClick={() => setShowVolume(!showVolume)}
                        className="w-10 h-10 rounded-full bg-gray-800 text-white flex items-center justify-center hover:bg-gray-700">
                        {volume > 0 ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    </button>
                    {showVolume && (
                        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 bg-gray-800 rounded-xl p-3 shadow-xl w-10 h-32 flex flex-col items-center">
                            <input type="range" min="0" max="100" value={volume} onChange={e => setVolume(parseInt(e.target.value))}
                                className="accent-white w-24 -rotate-90 origin-center" style={{ position: 'absolute', top: '50%', transform: 'rotate(-90deg)' }} />
                        </div>
                    )}
                </div>

                {/* Switch Camera */}
                <button onClick={() => setActiveCamera((activeCamera + 1) % cameras.length)}
                    className="w-10 h-10 rounded-full bg-gray-800 text-white flex items-center justify-center hover:bg-gray-700">
                    <SwitchCamera className="w-4 h-4" />
                </button>

                {/* Hand Raise */}
                <button className="w-10 h-10 rounded-full bg-gray-800 text-white flex items-center justify-center hover:bg-gray-700">
                    <Hand className="w-4 h-4" />
                </button>

                {/* End */}
                <button onClick={onEnd}
                    className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 ml-2">
                    <PhoneOff className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}
