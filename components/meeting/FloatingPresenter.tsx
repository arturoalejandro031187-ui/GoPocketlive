'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, X, Volume2, VolumeX, Maximize2, Minimize2, Music, Video, GripVertical, Expand, Lock as LockIcon, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

// ─── Types ───────────────────────────────────────────────────────────────────
interface FloatingYouTubePlayerProps {
    sessionId: string;
    isHost: boolean;
    videoId: string;
    onlyAudio?: boolean;
    onToggleAudioOnly?: (val: boolean) => void;
    onClose: () => void;
    /** Tamaño inicial (sincronizado host → viewers) */
    initialSize?: { width: number; height: number };
    /** Posición inicial (sincronizada host → viewers) */
    initialPosition?: { x: number; y: number };
    /** Host: notifica cambios de tamaño/posición */
    onSizeChange?: (size: { width: number; height: number }) => void;
    onPositionChange?: (pos: { x: number; y: number }) => void;
    /** Host: mezcladora (padre controla volumen/mute) */
    hostMixerVolume?: number;
    hostMixerMuted?: boolean;
    onHostMixerVolumeChange?: (v: number) => void;
    onHostMixerMutedChange?: (muted: boolean) => void;
    /** Viewer: sincronizado desde el host */
    viewerSyncVolume?: number;
    viewerSyncMuted?: boolean;
}

declare global {
    interface Window {
        YT: any;
        onYouTubeIframeAPIReady: (() => void) | undefined;
    }
}

// ─── YouTube API Loader ─────────────────────────────────────────────────────
let ytApiLoaded = false;
let ytApiReady = false;
const ytApiCallbacks: (() => void)[] = [];

function loadYouTubeAPI(): Promise<void> {
    return new Promise((resolve) => {
        if (ytApiReady) { resolve(); return; }
        ytApiCallbacks.push(resolve);
        if (ytApiLoaded) return;
        ytApiLoaded = true;
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
        window.onYouTubeIframeAPIReady = () => {
            ytApiReady = true;
            ytApiCallbacks.forEach(cb => cb());
            ytApiCallbacks.length = 0;
        };
    });
}

function ensureAudioEnabled(player: any, volume: number = 100): boolean {
    if (!player) return false;
    try {
        if (typeof player.unMute === 'function') player.unMute();
        if (typeof player.setVolume === 'function') player.setVolume(volume);
        return true;
    } catch { return false; }
}

function readPlayerMuted(player: any): boolean {
    try {
        if (!player || typeof player.isMuted !== 'function') return true;
        return !!player.isMuted();
    } catch {
        return true;
    }
}

export function FloatingYouTubePlayer({
    sessionId, isHost, videoId, onlyAudio = false, onToggleAudioOnly, onClose,
    initialSize, initialPosition, onSizeChange, onPositionChange,
    hostMixerVolume,
    hostMixerMuted,
    onHostMixerVolumeChange,
    onHostMixerMutedChange,
    viewerSyncVolume,
    viewerSyncMuted,
}: FloatingYouTubePlayerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<any>(null);
    const channelRef = useRef<any>(null);
    const syncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(!isHost);
    const [hasError, setHasError] = useState(false);
    const [playerReady, setPlayerReady] = useState(false);
    const [volume, setVolume] = useState(100);
    const hostMixerControlled = isHost && typeof onHostMixerVolumeChange === 'function';
    /** Evita closures obsoletas en timeouts del reproductor */
    const levelsRef = useRef({
        hostCtrl: false as boolean,
        hostVol: 100,
        hostMut: false,
        internalVol: 100,
    });
    levelsRef.current = {
        hostCtrl: hostMixerControlled,
        hostVol: hostMixerVolume ?? 100,
        hostMut: hostMixerMuted ?? false,
        internalVol: volume,
    };

    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [isMinimized, setIsMinimized] = useState(false);
    const defaultSize = { width: onlyAudio ? 320 : 400, height: onlyAudio ? 80 : 225 };
    const [size, setSize] = useState(initialSize || defaultSize);
    const [position, setPosition] = useState(initialPosition || { x: 20, y: 100 });

    /** Volumen/mute del host hacia el espectador (mezcladora) — ref para handlers de sync sin closures viejas */
    const viewerLevelsRef = useRef({ vol: 100, mut: false });
    useEffect(() => {
        viewerLevelsRef.current = {
            vol: viewerSyncVolume ?? 100,
            mut: viewerSyncMuted ?? false,
        };
    }, [viewerSyncVolume, viewerSyncMuted]);

    const scheduleViewerUnmuteAfterPlayback = useCallback(() => {
        if (isHost) return;
        const run = () => {
            try {
                if (!playerRef.current || viewerLevelsRef.current.mut) return;
                ensureAudioEnabled(playerRef.current, viewerLevelsRef.current.vol);
                setIsMuted(readPlayerMuted(playerRef.current));
            } catch {
                /* noop */
            }
        };
        run();
        [50, 150, 400, 900, 2000, 4000].forEach((ms) => setTimeout(run, ms));
    }, [isHost]);

    const barVolume = isHost
        ? (hostMixerControlled ? (hostMixerVolume ?? 100) : volume)
        : (viewerSyncVolume !== undefined ? viewerSyncVolume : volume);
    const toolbarMuted = isHost
        ? (hostMixerControlled ? (hostMixerMuted ?? false) : isMuted)
        : (viewerSyncMuted ? true : isMuted);
    /** Evita re-suscribir el canal de Supabase cada vez que cambia play/pause (rompía sync en móvil) */
    const isPlayingRef = useRef(false);
    isPlayingRef.current = isPlaying;

    useEffect(() => {
        if (initialSize) setSize(initialSize);
    }, [initialSize?.width, initialSize?.height]);
    useEffect(() => {
        if (initialPosition) setPosition(initialPosition);
    }, [initialPosition?.x, initialPosition?.y]);

    useEffect(() => {
        setSize(onlyAudio ? { width: 320, height: 80 } : { width: 400, height: 225 });
    }, [onlyAudio]);

    // Host: aplicar fader/mute de la mezcladora al reproductor
    useEffect(() => {
        if (!playerReady || !playerRef.current || !isHost || !hostMixerControlled) return;
        try {
            if (hostMixerMuted) {
                playerRef.current.mute?.();
                playerRef.current.setVolume?.(0);
            } else {
                playerRef.current.unMute?.();
                playerRef.current.setVolume?.(hostMixerVolume ?? 100);
            }
        } catch { /* noop */ }
    }, [playerReady, isHost, hostMixerControlled, hostMixerVolume, hostMixerMuted]);

    useEffect(() => {
        if (!playerReady || !playerRef.current || isHost) return;
        const vol = viewerSyncVolume ?? 100;
        const mut = viewerSyncMuted ?? false;
        try {
            if (mut) {
                playerRef.current.mute?.();
                playerRef.current.setVolume?.(0);
                setIsMuted(true);
            } else {
                playerRef.current.unMute?.();
                playerRef.current.setVolume?.(vol);
                const stillMutedNow = readPlayerMuted(playerRef.current);
                setIsMuted(stillMutedNow);
                // iOS/Safari puede mantener mute por autoplay policy; reintentamos.
                [120, 400, 900, 1800, 3500].forEach((ms) => {
                    setTimeout(() => {
                        try {
                            if (!playerRef.current || (viewerSyncMuted ?? false)) return;
                            playerRef.current.unMute?.();
                            playerRef.current.setVolume?.(viewerSyncVolume ?? 100);
                            setIsMuted(readPlayerMuted(playerRef.current));
                        } catch {
                            /* noop */
                        }
                    }, ms);
                });
                // play/pause lo aplica `yt:sync` / `yt:play` / `yt:pause`; llamar playVideo aquí en cada cambio de volumen cortaba el audio
            }
        } catch { /* noop */ }
    }, [playerReady, isHost, viewerSyncVolume, viewerSyncMuted]);

    // ── Load Player ──────────────────────────────────────────────────────────
    useEffect(() => {
        let mounted = true;
        (async () => {
            await loadYouTubeAPI();
            if (!mounted || !containerRef.current) return;

            const elId = `floating-yt-${sessionId}`;
            containerRef.current.innerHTML = `<div id="${elId}"></div>`;

            playerRef.current = new window.YT.Player(elId, {
                videoId,
                host: 'https://www.youtube-nocookie.com',
                width: '100%',
                height: '100%',
                playerVars: {
                    autoplay: 1,
                    controls: 0,
                    disablekb: 1,
                    fs: 0,
                    modestbranding: 1,
                    rel: 0,
                    playsinline: 1,
                    enablejsapi: 1,
                    origin: window.location.origin,
                    mute: isHost ? 0 : 1,
                },
                events: {
                    onReady: () => {
                        if (!mounted) return;
                        setPlayerReady(true);
                        setDuration(playerRef.current?.getDuration?.() || 0);
                        const iframe = containerRef.current?.querySelector?.('iframe');
                        if (iframe) {
                            const allow = iframe.getAttribute('allow') || '';
                            if (!allow.includes('autoplay')) {
                                iframe.setAttribute('allow', (allow ? `${allow}; ` : '') + 'autoplay; encrypted-media');
                            }
                        }
                        if (!isHost) playerRef.current?.mute?.();
                        else {
                            const L = levelsRef.current;
                            const v = L.hostCtrl ? L.hostVol : L.internalVol;
                            if (L.hostCtrl && L.hostMut) playerRef.current?.mute?.();
                            else {
                                ensureAudioEnabled(playerRef.current, v);
                                setIsMuted(false);
                                playerRef.current?.playVideo?.();
                            }
                            // Políticas de autoplay: a veces YouTube queda mute tras 1–2 s; reintentar
                            [120, 600, 1500, 2500, 4500].forEach((ms) => {
                                setTimeout(() => {
                                    if (!mounted) return;
                                    const L2 = levelsRef.current;
                                    const v2 = L2.hostCtrl ? L2.hostVol : L2.internalVol;
                                    if (L2.hostCtrl && L2.hostMut) playerRef.current?.mute?.();
                                    else {
                                        ensureAudioEnabled(playerRef.current, v2);
                                        setIsMuted(false);
                                        playerRef.current?.playVideo?.();
                                    }
                                }, ms);
                            });
                        }
                    },
                    onStateChange: (event: any) => {
                        if (!mounted) return;
                        const state = event.data;
                        if (state === 1) {
                            setIsPlaying(true);
                            if (isHost) {
                                const L = levelsRef.current;
                                const v = L.hostCtrl ? L.hostVol : L.internalVol;
                                if (!L.hostCtrl || !L.hostMut) {
                                    ensureAudioEnabled(playerRef.current, v);
                                    setIsMuted(false);
                                }
                                channelRef.current?.send({ type: 'broadcast', event: 'yt:play', payload: { time: playerRef.current?.getCurrentTime() } });
                            } else {
                                // Tras play/seek YouTube suele dejar mute al espectador; re-aplicar audio según mezcladora del host
                                if (!viewerLevelsRef.current.mut) {
                                    scheduleViewerUnmuteAfterPlayback();
                                }
                            }
                        } else if (state === 2 || state === 0) {
                            setIsPlaying(false);
                            // Pausa explícita y fin de video: los espectadores deben alinearse (no solo por yt:sync periódico)
                            if (isHost && (state === 2 || state === 0)) {
                                channelRef.current?.send({
                                    type: 'broadcast',
                                    event: 'yt:pause',
                                    payload: { time: playerRef.current?.getCurrentTime?.() ?? 0 },
                                });
                            }
                        }
                    }
                }
            });
            const p = playerRef.current;
            (p as any).addEventListener('onError', (e: any) => {
                const code = e.data;
                console.warn('[YouTubePlayer] Error code:', code);
                if (code === 150 || code === 101) {
                    setHasError(true);
                }
            });
        })();
        return () => {
            mounted = false;
            try {
                playerRef.current?.destroy?.();
            } catch {
                /* noop */
            }
            playerRef.current = null;
            setPlayerReady(false);
        };
    }, [videoId, sessionId, isHost, scheduleViewerUnmuteAfterPlayback]);

    // ── Sync Channel (Supabase broadcast) — intervalo corto + sin re-mount por isPlaying ──
    const YT_SYNC_MS = 900;
    const YT_DRIFT_SEC = 0.65;

    useEffect(() => {
        const channel = supabase.channel(`yt_floating_sync:${sessionId}`);
        channelRef.current = channel;

        const sendSync = () => {
            try {
                if (!channelRef.current || !playerRef.current?.getCurrentTime) return;
                const t = playerRef.current.getCurrentTime();
                if (typeof t !== 'number' || Number.isNaN(t)) return;
                channelRef.current.send({
                    type: 'broadcast',
                    event: 'yt:sync',
                    payload: {
                        time: t,
                        playing: isPlayingRef.current,
                    },
                });
                setCurrentTime(t);
            } catch {
                /* noop */
            }
        };

        const requestSyncFromHost = () => {
            try {
                channel.send({ type: 'broadcast', event: 'yt:request_sync', payload: { ts: Date.now() } });
            } catch {
                /* noop */
            }
        };

        if (!isHost) {
            let retryTimers: ReturnType<typeof setTimeout>[] = [];
            channel
                .on('broadcast', { event: 'yt:play' }, ({ payload }) => {
                    playerRef.current?.seekTo?.(payload.time, true);
                    playerRef.current?.playVideo?.();
                    scheduleViewerUnmuteAfterPlayback();
                })
                .on('broadcast', { event: 'yt:pause' }, ({ payload }) => {
                    playerRef.current?.seekTo?.(payload.time, true);
                    playerRef.current?.pauseVideo?.();
                })
                .on('broadcast', { event: 'yt:sync' }, ({ payload }) => {
                    const t = typeof payload.time === 'number' ? payload.time : 0;
                    const drift = Math.abs((playerRef.current?.getCurrentTime?.() || 0) - t);
                    if (drift > YT_DRIFT_SEC) playerRef.current?.seekTo?.(t, true);
                    if (payload.playing) {
                        playerRef.current?.playVideo?.();
                        scheduleViewerUnmuteAfterPlayback();
                    } else {
                        playerRef.current?.pauseVideo?.();
                    }
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        requestSyncFromHost();
                        // iOS / redes móviles: varios intentos hasta que el host responda
                        retryTimers = [200, 900, 2200, 5000].map((ms) =>
                            setTimeout(requestSyncFromHost, ms)
                        );
                    }
                });
            return () => {
                retryTimers.forEach(clearTimeout);
                supabase.removeChannel(channel);
            };
        }

        channel
            .on('broadcast', { event: 'yt:request_sync' }, () => {
                sendSync();
            })
            .subscribe((status) => {
                if (status !== 'SUBSCRIBED') return;
                // Importante: no enviar broadcast hasta estar suscrito (si no, Supabase puede descartar el mensaje)
                sendSync();
                if (syncIntervalRef.current) clearInterval(syncIntervalRef.current);
                syncIntervalRef.current = setInterval(sendSync, YT_SYNC_MS);
            });

        return () => {
            if (syncIntervalRef.current) clearInterval(syncIntervalRef.current);
            syncIntervalRef.current = null;
            supabase.removeChannel(channel);
            channelRef.current = null;
        };
    }, [sessionId, isHost, scheduleViewerUnmuteAfterPlayback]);

    // Host: al estar listo el reproductor, empujar estado actual (útil si los viewers ya pidieron sync antes)
    useEffect(() => {
        if (!isHost || !playerReady || !channelRef.current) return;
        const t = setTimeout(() => {
            try {
                if (!playerRef.current?.getCurrentTime) return;
                const time = playerRef.current.getCurrentTime();
                if (typeof time !== 'number' || Number.isNaN(time)) return;
                channelRef.current?.send({
                    type: 'broadcast',
                    event: 'yt:sync',
                    payload: { time, playing: isPlayingRef.current },
                });
            } catch {
                /* noop */
            }
        }, 80);
        return () => clearTimeout(t);
    }, [isHost, playerReady, videoId]);

    const handlePlayPause = () => {
        if (!isHost) return;
        if (isPlaying) playerRef.current?.pauseVideo();
        else {
            const L = levelsRef.current;
            const v = L.hostCtrl ? L.hostVol : L.internalVol;
            ensureAudioEnabled(playerRef.current, v);
            playerRef.current?.playVideo();
        }
    };

    const handleMute = () => {
        if (isHost && hostMixerControlled && onHostMixerMutedChange) {
            onHostMixerMutedChange(!(hostMixerMuted ?? false));
            return;
        }
        if (isMuted) {
            try {
                const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
                if (AudioCtx) {
                    const ctx = new AudioCtx();
                    if (ctx.state === 'suspended') ctx.resume();
                }
            } catch {}
            const L = levelsRef.current;
            const v = isHost
                ? (L.hostCtrl ? L.hostVol : L.internalVol)
                : viewerLevelsRef.current.vol;
            ensureAudioEnabled(playerRef.current, v);
            setIsMuted(false);
            playerRef.current?.playVideo?.();
        } else {
            playerRef.current?.mute();
            setIsMuted(true);
        }
    };

    const handleViewerGestureUnlock = useCallback(() => {
        if (isHost) return;
        try {
            const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (AudioCtx) {
                const ctx = new AudioCtx();
                if (ctx.state === 'suspended') ctx.resume();
            }
        } catch {
            /* noop */
        }
        if (viewerLevelsRef.current.mut) return;
        try {
            if (!playerRef.current) return;
            ensureAudioEnabled(playerRef.current, viewerLevelsRef.current.vol);
            playerRef.current.playVideo?.();
            setIsMuted(readPlayerMuted(playerRef.current));
        } catch {
            /* noop */
        }
    }, [isHost]);

    // ── Render ───────────────────────────────────────────────────────────────
    const handleExpand = () => {
        const w = Math.floor(window.innerWidth * 0.8);
        const h = Math.floor(window.innerHeight * 0.6);
        setSize({ width: w, height: h });
        onSizeChange?.({ width: w, height: h });
    };

    const handleResize = (w: number, h: number) => {
        const newSize = { width: Math.max(280, w), height: Math.max(160, h) };
        setSize(newSize);
        onSizeChange?.(newSize);
    };

    return (
        <motion.div
            drag
            dragMomentum={false}
            dragElastic={0}
            onPointerDownCapture={handleViewerGestureUnlock}
            initial={{ x: position.x, y: position.y, opacity: 0, scale: 0.9 }}
            animate={{
                x: position.x,
                y: position.y,
                opacity: 1,
                scale: 1,
                width: isMinimized ? 200 : size.width,
                height: isMinimized ? 48 : size.height,
            }}
            onDragEnd={() => {
                if (!wrapperRef.current) return;
                const rect = wrapperRef.current.getBoundingClientRect();
                const pos = { x: rect.left, y: rect.top };
                setPosition(pos);
                if (isHost) onPositionChange?.(pos);
            }}
            ref={wrapperRef}
            className={`fixed z-[15000] bg-gray-900/90 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden flex flex-col group`}
            style={{ touchAction: 'none', left: 0, top: 0 }}
        >
            {/* Toolbar / Drag Handle */}
            <div className="flex items-center justify-between px-3 py-2 bg-white/5 cursor-move active:cursor-grabbing border-b border-white/10 shrink-0">
                <div className="flex items-center gap-2 overflow-hidden">
                    <GripVertical className="w-3.5 h-3.5 text-white/40" />
                    <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-red-500 animate-pulse' : 'bg-gray-500'}`} />
                    <span className="text-[10px] font-bold text-white/80 uppercase tracking-tighter truncate">
                        {onlyAudio ? 'Audio Player' : 'Live Video'}
                    </span>
                    {onlyAudio && <Music className="w-3 h-3 text-red-400 animate-bounce" />}
                </div>
                
                <div className="flex items-center gap-1.5 grayscale group-hover:grayscale-0 transition-all">
                    <button onClick={() => setIsMinimized(!isMinimized)} className="p-1 px-1.5 hover:bg-white/10 rounded-md text-white/60 hover:text-white transition-colors">
                        {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                    </button>
                    {isHost && !onlyAudio && !isMinimized && (
                        <button onClick={handleExpand} className="p-1 px-1.5 hover:bg-white/10 rounded-md text-white/60 hover:text-white transition-colors" title="Expandir">
                            <Expand className="w-3.5 h-3.5" />
                        </button>
                    )}
                    {isHost && (
                        <button onClick={onClose} className="p-1 px-1.5 hover:bg-red-500/20 rounded-md text-white/60 hover:text-red-400 transition-colors">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Video Area (Hidden in Only Audio Mode) */}
            <AnimatePresence>
                {!isMinimized && (
                    <motion.div 
                        initial={{ opacity: 0 }} 
                        animate={{ opacity: 1 }} 
                        exit={{ opacity: 0 }}
                        className="flex-1 min-h-0 relative flex flex-col"
                    >
                        <div 
                            ref={containerRef} 
                            className={`w-full h-full bg-black transition-opacity duration-500 ${onlyAudio ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${!isHost ? 'pointer-events-none' : ''}`}
                            style={onlyAudio ? { visibility: 'hidden', position: 'absolute', top: 0, left: 0, width: '1px', height: '1px' } : {}}
                        />
                        
                        {/* Audio Mode Graphic (Waveform placeholder or icon) */}
                        {onlyAudio && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-red-600/20 to-black gap-2">
                                <Music className="w-8 h-8 text-red-500 animate-pulse" />
                                <span className="text-[10px] text-white/60 font-medium">Transmitiendo solo audio...</span>
                            </div>
                        )}
                        {/* Diagnostic/Error Overlay */}
                        {hasError && (
                            <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-4 text-center z-[100] animate-in fade-in zoom-in duration-300">
                                <div className="w-12 h-12 rounded-full bg-amber-500/20 flex items-center justify-center mb-3">
                                    <LockIcon className="w-6 h-6 text-amber-500" />
                                </div>
                                <h3 className="text-white font-bold text-sm mb-1">Restricción de YouTube</h3>
                                <p className="text-gray-400 text-[10px] leading-relaxed max-w-xs">
                                    YouTube reporta que el video no puede reproducirse (posible conflicto de cuenta).
                                </p>
                                <div className="mt-4 p-2 bg-white/5 rounded-lg border border-white/10 flex flex-col gap-2 w-full">
                                    <span className="text-emerald-400 text-[9px] font-bold uppercase tracking-wider">Soluciones sugeridas</span>
                                    <div className="flex flex-col gap-1.5 text-[10px] text-gray-300 text-left">
                                        <div className="flex items-center gap-2">
                                            <div className="w-1 h-1 rounded-full bg-emerald-500" />
                                            <span>Usa una ventana de <strong className="text-white">Incógnito</strong></span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-1 h-1 rounded-full bg-emerald-500" />
                                            <span>Cierra sesiones en otros dispositivos</span>
                                        </div>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => window.location.reload()}
                                    className="mt-4 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold rounded-lg transition-all"
                                >
                                    Refrescar página
                                </button>
                            </div>
                        )}

                        {!isHost && isMuted && !viewerSyncMuted && (
                            <div 
                                onClick={() => {
                                    handleViewerGestureUnlock();
                                    handleMute();
                                }}
                                className="absolute inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-center justify-center cursor-pointer hover:bg-black/40 transition-all p-4 text-center"
                            >
                                <div className="bg-red-600 text-white text-[12px] font-black px-5 py-3 rounded-full flex items-center gap-3 shadow-[0_0_30px_rgba(220,38,38,0.5)] animate-bounce border-2 border-white/20">
                                    <VolumeX className="w-5 h-5" />
                                    ACTIVAR AUDIO YOUTUBE
                                </div>
                            </div>
                        )}

                        {/* Controls Bar: solo visible para el host; espectadores solo ven el video */}
                        {isHost && (
                            <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between gap-3 overflow-hidden">
                                <div className="flex items-center gap-2">
                                    <button onClick={handlePlayPause} className="w-7 h-7 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-all">
                                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                                    </button>
                                    <span className="text-[9px] text-white/60 font-mono tabular-nums">
                                        {Math.floor(currentTime/60)}:{(Math.floor(currentTime%60)).toString().padStart(2,'0')}
                                    </span>
                                </div>

                                <div className="flex items-center gap-3">
                                    <button 
                                        onClick={() => onToggleAudioOnly?.(!onlyAudio)} 
                                        className={`p-1.5 rounded-lg transition-all ${onlyAudio ? 'bg-red-600 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'}`}
                                        title={onlyAudio ? "Activar Video" : "Solo Música"}
                                    >
                                        {onlyAudio ? <Video className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                                    </button>
                                    <div className="flex items-center gap-1.5 bg-white/5 py-1 px-2 rounded-lg">
                                        <button
                                            type="button"
                                            onClick={handleMute}
                                            className="text-white/60 hover:text-white transition-colors"
                                        >
                                            {toolbarMuted ? <VolumeX className="w-3 h-3 text-red-400" /> : <Volume2 className="w-3 h-3" />}
                                        </button>
                                        <input
                                            type="range"
                                            min={0}
                                            max={100}
                                            value={barVolume}
                                            onChange={(e) => {
                                                const v = parseInt(e.target.value, 10);
                                                if (hostMixerControlled && onHostMixerVolumeChange) {
                                                    onHostMixerVolumeChange(v);
                                                    playerRef.current?.setVolume?.(v);
                                                    if (v > 0 && (hostMixerMuted ?? false) && onHostMixerMutedChange) onHostMixerMutedChange(false);
                                                } else {
                                                    setVolume(v);
                                                    playerRef.current?.setVolume?.(v);
                                                    if (v > 0 && isMuted) handleMute();
                                                }
                                            }}
                                            className="w-12 h-0.5 accent-red-500 bg-white/20 appearance-none cursor-pointer"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
            
            {/* Resize Handle (Bottom-Right) */}
            {!isMinimized && !onlyAudio && isHost && (
                <div 
                    className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize z-[60]"
                    onMouseDown={(e) => {
                        const startX = e.clientX;
                        const startY = e.clientY;
                        const startW = size.width;
                        const startH = size.height;
                        const onMove = (me: MouseEvent) => handleResize(startW + (me.clientX - startX), startH + (me.clientY - startY));
                        const onUp = () => {
                            window.removeEventListener('mousemove', onMove);
                            window.removeEventListener('mouseup', onUp);
                        };
                        window.addEventListener('mousemove', onMove);
                        window.addEventListener('mouseup', onUp);
                    }}
                />
            )}
        </motion.div>
    );
}
