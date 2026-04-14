'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
    LiveKitRoom,
    useTracks,
    VideoTrack,
    useLocalParticipant,
    useChat,
} from '@livekit/components-react';
import '@livekit/components-styles';
import { Track } from 'livekit-client';
import {
    Radio, Users, Clock, Video, VideoOff, Mic, MicOff,
    ShoppingBag, Copy, Check, Monitor, ExternalLink,
    MessageCircle, Send, X, Eye, Zap, Timer
} from 'lucide-react';

interface LiveControlRoomProps {
    session: any;
    livekitToken: string;
    livekitUrl: string;
    broadcastMode: 'browser' | 'obs';
    ingressData?: { url: string; streamKey: string } | null;
    viewerCount: number;
    liveElapsedSecs: number;
    remainingSecs: number;
    plan: string;
    myListings: any[];
    user: any;
    onEnd: () => void;
    ending: boolean;
}

function fmtTime(secs: number) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
}

function RoomInner({ session, broadcastMode, ingressData, viewerCount, liveElapsedSecs, remainingSecs, plan, myListings, user, onEnd, ending }: Omit<LiveControlRoomProps, 'livekitToken' | 'livekitUrl'>) {
    const [copiedUrl, setCopiedUrl] = useState(false);
    const [copiedKey, setCopiedKey] = useState(false);
    const [showChat, setShowChat] = useState(true);
    const [chatMsg, setChatMsg] = useState('');
    const chatEndRef = useRef<HTMLDivElement>(null);
    const { localParticipant } = useLocalParticipant();
    const [isCamOn, setIsCamOn] = useState(true);
    const [isMicOn, setIsMicOn] = useState(true);

    const tracks = useTracks(
        [{ source: Track.Source.Camera, withPlaceholder: true }],
        { onlySubscribed: false }
    );

    let chatMessages: any[] = [];
    let sendChat: ((msg: string) => void) | null = null;
    try {
        const chatHook = useChat();
        chatMessages = chatHook.chatMessages || [];
        sendChat = chatHook.send || null;
    } catch { }

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatMessages]);

    const toggleCam = useCallback(async () => {
        try {
            await localParticipant.setCameraEnabled(!isCamOn);
            setIsCamOn(!isCamOn);
        } catch (e) { console.error('Toggle cam error:', e); }
    }, [localParticipant, isCamOn]);

    const toggleMic = useCallback(async () => {
        try {
            await localParticipant.setMicrophoneEnabled(!isMicOn);
            setIsMicOn(!isMicOn);
        } catch (e) { console.error('Toggle mic error:', e); }
    }, [localParticipant, isMicOn]);

    const copyToClipboard = (text: string, setter: (v: boolean) => void) => {
        navigator.clipboard.writeText(text);
        setter(true);
        setTimeout(() => setter(false), 2000);
    };

    const localTrack = tracks.find(
        (t) => t.participant?.isLocal && t.source === Track.Source.Camera
    );

    const isLow = remainingSecs > 0 && remainingSecs < 600;

    return (
        <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-lg">
            {/* Header Bar */}
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-red-600 to-red-500">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">
                        <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                        <span className="text-white text-xs font-black tracking-wide">EN VIVO</span>
                    </div>
                    <span className="text-white/90 text-sm font-semibold truncate max-w-[200px]">{session.title}</span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 text-white/90 text-xs">
                        <Users className="w-3.5 h-3.5" /> {viewerCount}
                    </div>
                    <div className="flex items-center gap-1.5 text-white/90 text-xs">
                        <Clock className="w-3.5 h-3.5" /> {fmtTime(liveElapsedSecs)}
                    </div>
                    {remainingSecs > 0 && (
                        <div className={`flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full ${isLow ? 'bg-yellow-400 text-yellow-900 font-bold animate-pulse' : 'bg-white/20 text-white/90'}`}>
                            <Timer className="w-3.5 h-3.5" /> {fmtTime(remainingSecs)}
                        </div>
                    )}
                </div>
            </div>

            <div className="flex flex-col lg:flex-row">
                {/* Video Preview */}
                <div className="flex-1 bg-gray-900 aspect-video relative">
                    {broadcastMode === 'browser' && localTrack?.publication?.track ? (
                        <VideoTrack trackRef={localTrack} className="w-full h-full object-contain" />
                    ) : broadcastMode === 'obs' ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-white/60 gap-3">
                            <Monitor className="w-12 h-12" />
                            <p className="text-sm font-medium">Transmitiendo vía OBS</p>
                        </div>
                    ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-white/40">
                            <VideoOff className="w-12 h-12" />
                        </div>
                    )}
                </div>

                {/* Chat Panel */}
                {showChat && (
                    <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-gray-200 flex flex-col h-[350px] lg:h-auto">
                        <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                            <span className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                                <MessageCircle className="w-4 h-4 text-red-500" /> Chat en vivo
                            </span>
                            <button onClick={() => setShowChat(false)} className="text-gray-400 hover:text-gray-600">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 text-sm">
                            {chatMessages.map((m: any, i: number) => (
                                <div key={i} className="flex gap-1.5">
                                    <span className="font-semibold text-gray-700 shrink-0">{m.from?.name || 'Anónimo'}:</span>
                                    <span className="text-gray-600 break-words">{m.message}</span>
                                </div>
                            ))}
                            <div ref={chatEndRef} />
                        </div>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (chatMsg.trim() && sendChat) {
                                    sendChat(chatMsg.trim());
                                    setChatMsg('');
                                }
                            }}
                            className="flex items-center gap-2 px-3 py-2 border-t border-gray-100"
                        >
                            <input
                                value={chatMsg}
                                onChange={(e) => setChatMsg(e.target.value)}
                                placeholder="Escribe un mensaje..."
                                className="flex-1 text-sm rounded-lg border border-gray-200 px-3 py-1.5 outline-none focus:ring-2 focus:ring-red-400"
                            />
                            <button type="submit" className="text-red-500 hover:text-red-700">
                                <Send className="w-4 h-4" />
                            </button>
                        </form>
                    </div>
                )}
            </div>

            {/* OBS Credentials */}
            {broadcastMode === 'obs' && ingressData && (
                <div className="px-4 py-3 bg-blue-50 border-t border-blue-100">
                    <p className="text-xs font-bold text-blue-800 mb-2">Credenciales RTMP para OBS:</p>
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-blue-700 font-medium w-20">URL RTMP:</span>
                            <code className="text-xs bg-white px-2 py-1 rounded border border-blue-200 flex-1 truncate">{ingressData.url}</code>
                            <button onClick={() => copyToClipboard(ingressData.url, setCopiedUrl)} className="text-blue-500 hover:text-blue-700">
                                {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-blue-700 font-medium w-20">Stream Key:</span>
                            <code className="text-xs bg-white px-2 py-1 rounded border border-blue-200 flex-1 truncate">{ingressData.streamKey}</code>
                            <button onClick={() => copyToClipboard(ingressData.streamKey, setCopiedKey)} className="text-blue-500 hover:text-blue-700">
                                {copiedKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Controls Bar */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-t border-gray-200">
                <div className="flex items-center gap-2">
                    {broadcastMode === 'browser' && (
                        <>
                            <button onClick={toggleCam}
                                className={`p-2.5 rounded-xl transition-all ${isCamOn ? 'bg-gray-200 text-gray-700 hover:bg-gray-300' : 'bg-red-100 text-red-600'}`}>
                                {isCamOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                            </button>
                            <button onClick={toggleMic}
                                className={`p-2.5 rounded-xl transition-all ${isMicOn ? 'bg-gray-200 text-gray-700 hover:bg-gray-300' : 'bg-red-100 text-red-600'}`}>
                                {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                            </button>
                        </>
                    )}
                    {!showChat && (
                        <button onClick={() => setShowChat(true)}
                            className="p-2.5 rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 transition-all">
                            <MessageCircle className="w-5 h-5" />
                        </button>
                    )}
                    <a href={`/live/${session.id}`} target="_blank" rel="noopener noreferrer"
                        className="p-2.5 rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 transition-all">
                        <ExternalLink className="w-5 h-5" />
                    </a>
                </div>
                <button
                    onClick={onEnd}
                    disabled={ending}
                    className="bg-red-600 text-white font-bold px-6 py-2.5 rounded-xl text-sm hover:bg-red-700 transition-all disabled:opacity-50 flex items-center gap-2"
                >
                    {ending ? (
                        <span className="flex items-center gap-2">
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Finalizando...
                        </span>
                    ) : (
                        <>⛔ Finalizar Live</>
                    )}
                </button>
            </div>
        </div>
    );
}

export default function LiveControlRoom(props: LiveControlRoomProps) {
    const { livekitToken, livekitUrl, ...rest } = props;

    if (!livekitToken || !livekitUrl) {
        return (
            <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
                <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm text-gray-500">Conectando al servidor de transmisión...</p>
            </div>
        );
    }

    return (
        <LiveKitRoom
            token={livekitToken}
            serverUrl={livekitUrl}
            connect={true}
            video={props.broadcastMode === 'browser'}
            audio={props.broadcastMode === 'browser'}
            options={{
                videoCaptureDefaults: {
                    resolution: { width: 1280, height: 720, frameRate: 30 },
                    facingMode: 'user',
                },
                audioCaptureDefaults: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
                adaptiveStream: true,
                dynacast: true,
            }}
        >
            <RoomInner {...rest} />
        </LiveKitRoom>
    );
}
