'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import {
    LiveKitRoom, useTracks, VideoTrack, useRoomContext,
    useConnectionState,
} from '@livekit/components-react';
import '@livekit/components-styles';
import { Track, ConnectionState, RoomEvent } from 'livekit-client';
import { RotateCcw, Radio, Wifi, WifiOff, Camera, Mic, MicOff, Smartphone, Monitor } from 'lucide-react';
import { GoPocketLiveBrand } from '@/components/live/GoPocketLiveBrand';

export type CameraDisplayMode = 'phone' | 'screen';

const RESOLUTIONS: Record<CameraDisplayMode, { width: number; height: number }> = {
    phone: { width: 720, height: 1280 },   // vertical (modo celular)
    screen: { width: 1280, height: 720 },   // horizontal (modo pantalla)
};

/** En iOS/Safari, pedir resolución exacta provoca recorte (zoom feo). No pedir resolución deja el frame nativo. */
function isIOS(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
}

/** Intenta bloquear orientación en móvil (Celular = portrait, Pantalla = landscape). Requiere fullscreen en algunos navegadores. */
function tryLockOrientation(mode: CameraDisplayMode) {
    if (typeof window === 'undefined' || !window.screen?.orientation?.lock) return;
    const orientation = mode === 'phone' ? 'portrait' : 'landscape';
    screen.orientation.lock(orientation).catch(() => {
        // En iOS Safari a menudo no está soportado; en algunos Android solo funciona en fullscreen
        try {
            const el = document.documentElement as any;
            if (el.requestFullscreen) el.requestFullscreen().then(() => screen.orientation?.lock?.(orientation).catch(() => {}));
        } catch { }
    });
}

function Camera2Content() {
    const params = useSearchParams();
    const code = params.get('c')?.trim() || null;

    const [token, setToken] = useState<string | null>(null);
    const [url, setUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!code) { setError('No se proporcionó código'); setLoading(false); return; }
        fetch(`/api/camera-token?code=${code}`)
            .then(r => r.json())
            .then(d => {
                if (d.token && d.url) { setToken(d.token); setUrl(d.url); }
                else setError(d.error || 'Código inválido o expirado');
            })
            .catch(() => setError('Error de conexión'))
            .finally(() => setLoading(false));
    }, [code]);

    if (loading) return (
        <div className="fixed inset-0 bg-black flex flex-col items-center justify-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
            <p className="text-white/60 text-sm">Verificando código...</p>
        </div>
    );

    if (error || !token || !url) return (
        <div className="fixed inset-0 bg-black flex flex-col items-center justify-center gap-4 p-8 text-center">
            <Radio className="w-12 h-12 text-red-400 animate-pulse" />
            <p className="text-white text-lg font-bold">Enlace inválido</p>
            <p className="text-gray-500 text-sm max-w-xs">{error || 'Escanea el QR desde el panel de control nuevamente.'}</p>
            <button onClick={() => window.location.reload()} className="mt-2 bg-red-600 text-white text-sm font-bold px-4 py-2 rounded-xl">
                Reintentar
            </button>
        </div>
    );

    const ios = typeof navigator !== 'undefined' && isIOS();
    return (
        <LiveKitRoom
            video={true}
            audio={false}
            token={token}
            serverUrl={url}
            connect={true}
            style={{ position: 'fixed', inset: 0, background: '#000' }}
            options={{
                publishDefaults: {
                    videoCodec: 'h264',
                    simulcast: false,
                    videoEncoding: { maxBitrate: 4_500_000, maxFramerate: 30 },
                },
                videoCaptureDefaults: {
                    facingMode: 'environment' as any,
                    frameRate: 30,
                    ...(ios ? {} : { resolution: { width: 1280, height: 720, frameRate: 30 } as any }),
                },
                adaptiveStream: false,
                dynacast: false,
            }}
        >
            <Camera2Inner />
        </LiveKitRoom>
    );
}

function Camera2Inner() {
    const room = useRoomContext();
    const connectionState = useConnectionState();
    const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
    const localTrack = tracks.find(t => t.participant.isLocal);
    const [facing, setFacing] = useState<'environment' | 'user'>('environment');
    const [camError, setCamError] = useState<string | null>(null);
    const [publishing, setPublishing] = useState(false);
    const [disconnected, setDisconnected] = useState(false);
    const [phoneMicOn, setPhoneMicOn] = useState(false);
    const [displayMode, setDisplayMode] = useState<CameraDisplayMode>('screen');

    const setCameraDisplayMetadata = useCallback((mode: CameraDisplayMode) => {
        try {
            const current = JSON.parse(room.localParticipant.metadata || '{}');
            room.localParticipant.setMetadata(JSON.stringify({ ...current, cameraDisplayMode: mode }));
        } catch { room.localParticipant.setMetadata(JSON.stringify({ cameraDisplayMode: mode })); }
    }, [room]);

    const setDisplayModeTo = async (next: CameraDisplayMode) => {
        if (next === displayMode) return;
        setDisplayMode(next);
        setCameraDisplayMetadata(next);
        tryLockOrientation(next);
        if (!localTrack) return;
        setPublishing(true);
        try {
            await room.localParticipant.setCameraEnabled(false);
            const opts: any = { frameRate: 30, facingMode: facing };
            if (!isIOS()) opts.resolution = RESOLUTIONS[next];
            await room.localParticipant.setCameraEnabled(true, opts);
        } catch (e) {
            console.error('[Cam2] Display mode switch failed:', e);
            setDisplayMode(displayMode);
            setCameraDisplayMetadata(displayMode);
        }
        setPublishing(false);
    };

    const togglePhoneMic = async () => {
        const newState = !phoneMicOn;
        await room.localParticipant.setMicrophoneEnabled(newState);
        setPhoneMicOn(newState);
    };

    // Auto-disconnect when live ends (room disconnects)
    useEffect(() => {
        const onDisconnect = () => {
            setDisconnected(true);
        };
        room.on(RoomEvent.Disconnected, onDisconnect);
        return () => { room.off(RoomEvent.Disconnected, onDisconnect); };
    }, [room]);

    // Manually enable camera after connection if it didn't auto-start. En iOS no pedir resolución para evitar zoom/recorte.
    useEffect(() => {
        if (connectionState !== ConnectionState.Connected) return;
        const timer = setTimeout(async () => {
            if (!localTrack && !publishing) {
                setPublishing(true);
                try {
                    const opts: any = { frameRate: 30, facingMode: facing };
                    if (!isIOS()) opts.resolution = RESOLUTIONS[displayMode];
                    await room.localParticipant.setCameraEnabled(true, opts);
                    setCameraDisplayMetadata(displayMode);
                } catch (e: any) {
                    console.error('[Cam2] Camera enable failed:', e);
                    setCamError(e.message || 'No se pudo activar la cámara. Verifica permisos.');
                }
                setPublishing(false);
            }
        }, 2000);
        return () => clearTimeout(timer);
    }, [connectionState, localTrack, publishing, displayMode, facing, setCameraDisplayMetadata]);

    const switchCamera = async () => {
        const newFacing = facing === 'environment' ? 'user' : 'environment';
        setFacing(newFacing);
        try {
            await room.localParticipant.setCameraEnabled(true, {
                facingMode: { ideal: newFacing },
            } as any);
        } catch (e) {
            console.error('[Cam2] Switch failed:', e);
        }
    };

    const disconnect = async () => {
        try {
            await room.localParticipant.setCameraEnabled(false);
            await room.disconnect();
        } catch { }
        setDisconnected(true);
    };

    // Show disconnected screen
    if (disconnected || connectionState === ConnectionState.Disconnected) {
        return (
            <div className="fixed inset-0 bg-black flex flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-gray-800 flex items-center justify-center">
                    <Camera className="w-8 h-8 text-gray-500" />
                </div>
                <p className="text-white text-lg font-bold">Cámara desconectada</p>
                <p className="text-gray-500 text-sm">El live ha finalizado o te has desconectado.</p>
                <button onClick={() => window.close()} className="mt-2 bg-gray-700 text-white text-sm font-bold px-5 py-2.5 rounded-xl">
                    Cerrar
                </button>
            </div>
        );
    }

    const connected = connectionState === ConnectionState.Connected;
    const connecting = connectionState === ConnectionState.Connecting;

    return (
        <div className="fixed inset-0 bg-black flex flex-col">
            <div className="flex-1 relative overflow-hidden">
                {localTrack ? (
                    <VideoTrack
                        trackRef={localTrack}
                        className="w-full h-full object-contain max-w-full max-h-full"
                        style={{ objectFit: 'contain', transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
                        {...{ playsInline: true } as any}
                    />
                ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                        {connecting || publishing ? (
                            <>
                                <div className="h-10 w-10 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
                                <p className="text-white/60 text-sm">{connecting ? 'Conectando al live...' : 'Activando cámara...'}</p>
                            </>
                        ) : camError ? (
                            <>
                                <Camera className="w-10 h-10 text-red-400" />
                                <p className="text-red-400 text-sm font-bold text-center px-8">{camError}</p>
                                <button onClick={() => { setCamError(null); room.localParticipant.setCameraEnabled(true).catch(() => { }); }}
                                    className="bg-red-600 text-white text-sm font-bold px-4 py-2 rounded-xl mt-2">
                                    Reintentar
                                </button>
                            </>
                        ) : connected ? (
                            <>
                                <Camera className="w-10 h-10 text-yellow-400 animate-pulse" />
                                <p className="text-white/60 text-sm">Esperando cámara...</p>
                            </>
                        ) : null}
                    </div>
                )}

                {/* Status badges */}
                <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
                    <div className={`flex items-center gap-1.5 text-white text-sm font-black px-3 py-1.5 rounded-xl shadow-lg ${connected && localTrack ? 'bg-red-600' : 'bg-gray-700'}`}>
                        <div className={`w-2 h-2 rounded-full ${connected && localTrack ? 'bg-white animate-pulse' : 'bg-gray-400'}`} />
                        CAM 2
                    </div>
                </div>
            </div>

            {/* Bottom controls */}
            <div className="flex-shrink-0 bg-black/90 px-4 py-4 flex flex-col gap-3 border-t border-white/10">
                <div className="flex items-center justify-between">
                    <div className="text-white/50 text-xs">
                        <div className="text-sm"><GoPocketLiveBrand /></div>
                        <p>{connected ? (localTrack ? 'Transmitiendo' : 'Esperando cámara') : 'Conectando...'}</p>
                    </div>
                    <div className="flex items-center gap-3">
                    <button
                        onClick={togglePhoneMic}
                        disabled={!connected}
                        className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-all disabled:opacity-30 ${phoneMicOn ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-white/10 text-white/50 hover:bg-white/20'}`}
                    >
                        {phoneMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                    </button>
                    <button
                        onClick={switchCamera}
                        disabled={!localTrack}
                        className="w-11 h-11 bg-white/10 rounded-full flex items-center justify-center text-white hover:bg-white/20 active:scale-95 transition-all disabled:opacity-30"
                    >
                        <RotateCcw className="w-5 h-5" />
                    </button>
                    <button
                        onClick={disconnect}
                        className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-3 rounded-xl transition-colors active:scale-95"
                    >
                        <WifiOff className="w-4 h-4" /> Desconectar
                    </button>
                    </div>
                </div>
                {/* Modo celular (vertical) vs Modo pantalla (horizontal) */}
                <div className="flex items-center gap-2">
                    <span className="text-white/50 text-xs font-medium">Tamaño del video:</span>
                    <button
                        onClick={() => setDisplayModeTo('phone')}
                        disabled={!localTrack || publishing}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl border transition-all disabled:opacity-40 active:scale-95"
                        title="Modo celular (vertical)"
                        style={{
                            backgroundColor: displayMode === 'phone' ? 'rgba(233, 30, 99, 0.2)' : 'rgba(255,255,255,0.08)',
                            borderColor: displayMode === 'phone' ? 'rgba(233, 30, 99, 0.5)' : 'rgba(255,255,255,0.15)',
                        }}
                    >
                        <Smartphone className="w-4 h-4 text-white" />
                        <span className="text-white text-xs font-bold">Celular</span>
                    </button>
                    <button
                        onClick={() => setDisplayModeTo('screen')}
                        disabled={!localTrack || publishing}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl border transition-all disabled:opacity-40 active:scale-95"
                        title="Modo pantalla (horizontal)"
                        style={{
                            backgroundColor: displayMode === 'screen' ? 'rgba(233, 30, 99, 0.2)' : 'rgba(255,255,255,0.08)',
                            borderColor: displayMode === 'screen' ? 'rgba(233, 30, 99, 0.5)' : 'rgba(255,255,255,0.15)',
                        }}
                    >
                        <Monitor className="w-4 h-4 text-white" />
                        <span className="text-white text-xs font-bold">Pantalla</span>
                    </button>
                </div>
                <p className="text-white/40 text-[10px]">Celular = vertical. Pantalla = horizontal. Si no gira solo, rota el dispositivo.</p>
            </div>
        </div>
    );
}

export default function Camera2Page() {
    return (
        <Suspense fallback={
            <div className="fixed inset-0 bg-black flex items-center justify-center">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
            </div>
        }>
            <Camera2Content />
        </Suspense>
    );
}
