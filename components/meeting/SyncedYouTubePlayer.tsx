'use client';

/**
 * YouTube sincronizado vía Supabase `yt_sync:${sessionId}` (Masterclass / Meet en el layout principal).
 * No combinar con FloatingYouTubePlayer en la misma sesión: canales distintos.
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Play, Pause, X, Volume2, VolumeX } from 'lucide-react';

interface SyncedYouTubePlayerProps {
    sessionId: string;
    isHost: boolean;
    videoId: string;
    onClose: () => void;
}

declare global {
    interface Window {
        YT: any;
        onYouTubeIframeAPIReady: (() => void) | undefined;
    }
}

function ensureAudioEnabled(player: any, volume: number = 100): boolean {
    if (!player) return false;
    try {
        if (typeof player.unMute === 'function') player.unMute();
        if (typeof player.setVolume === 'function') player.setVolume(volume);
        return true;
    } catch {
        return false;
    }
}

let ytApiLoaded = false;
let ytApiReady = false;
const ytApiCallbacks: (() => void)[] = [];

function loadYouTubeAPI(): Promise<void> {
    return new Promise((resolve) => {
        if (ytApiReady) {
            resolve();
            return;
        }
        ytApiCallbacks.push(resolve);
        if (ytApiLoaded) return;
        ytApiLoaded = true;
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
        window.onYouTubeIframeAPIReady = () => {
            ytApiReady = true;
            ytApiCallbacks.forEach((cb) => cb());
            ytApiCallbacks.length = 0;
        };
    });
}

const SYNC_MS = 1000;

export function SyncedYouTubePlayer({ sessionId, isHost, videoId, onClose }: SyncedYouTubePlayerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<any>(null);
    const channelRef = useRef<any>(null);
    const syncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const isPlayingRef = useRef(false);

    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(!isHost);
    const [volume, setVolume] = useState(100);
    const volumeRef = useRef(100);
    useEffect(() => {
        volumeRef.current = volume;
    }, [volume]);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [playerReady, setPlayerReady] = useState(false);
    const viewerUnmuteAttemptedRef = useRef(false);

    isPlayingRef.current = isPlaying;

    useEffect(() => {
        let mounted = true;
        (async () => {
            await loadYouTubeAPI();
            if (!mounted || !containerRef.current) return;

            const el = document.createElement('div');
            el.id = `yt-player-${sessionId}-${videoId}`;
            containerRef.current.innerHTML = '';
            containerRef.current.appendChild(el);

            playerRef.current = new window.YT.Player(el.id, {
                videoId,
                width: '100%',
                height: '100%',
                playerVars: {
                    autoplay: 0,
                    controls: isHost ? 1 : 0,
                    disablekb: isHost ? 0 : 1,
                    modestbranding: 1,
                    rel: 0,
                    fs: 0,
                    iv_load_policy: 3,
                    playsinline: 1,
                    enablejsapi: 1,
                },
                events: {
                    onReady: () => {
                        if (!mounted) return;
                        setPlayerReady(true);
                        setDuration(playerRef.current?.getDuration?.() || 0);
                        if (!isHost) {
                            // Viewers: mute first (browsers allow muted autoplay), then request sync.
                            // This ensures the video starts playing visually immediately on desktop PC.
                            playerRef.current?.mute?.();
                            // Attempt muted autoplay — shows video even before user interacts
                            try { playerRef.current?.playVideo?.(); } catch { /* noop */ }
                            // Request current position/state from host immediately
                            // (channel may already be subscribed when player becomes ready)
                            if (channelRef.current) {
                                channelRef.current.send({ type: 'broadcast', event: 'yt:request_state', payload: {} });
                            }
                        } else {
                            setTimeout(() => ensureAudioEnabled(playerRef.current, volumeRef.current), 0);
                        }
                        const iframe = containerRef.current?.querySelector?.('iframe');
                        if (iframe) {
                            const allow = iframe.getAttribute('allow') || '';
                            if (!allow.includes('autoplay')) {
                                iframe.setAttribute('allow', (allow ? `${allow}; ` : '') + 'autoplay; encrypted-media');
                            }
                        }
                    },
                    onStateChange: (event: any) => {
                        if (!mounted) return;
                        const state = event.data;
                        if (state === 1) setIsPlaying(true);
                        if (state === 2 || state === 0) setIsPlaying(false);

                        if (isHost && state === 1) {
                            ensureAudioEnabled(playerRef.current, volumeRef.current);
                        }

                        if (isHost && channelRef.current) {
                            if (state === 1) {
                                channelRef.current.send({
                                    type: 'broadcast',
                                    event: 'yt:play',
                                    payload: { time: playerRef.current?.getCurrentTime() || 0 },
                                });
                            } else if (state === 2 || state === 0) {
                                channelRef.current.send({
                                    type: 'broadcast',
                                    event: 'yt:pause',
                                    payload: { time: playerRef.current?.getCurrentTime() || 0 },
                                });
                            }
                        }
                    },
                },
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
    }, [videoId, sessionId, isHost]);

    const sendSync = useCallback(() => {
        try {
            if (!channelRef.current || !playerRef.current?.getCurrentTime) return;
            const t = playerRef.current.getCurrentTime();
            if (typeof t !== 'number' || Number.isNaN(t)) return;
            const state = playerRef.current.getPlayerState?.();
            channelRef.current.send({
                type: 'broadcast',
                event: 'yt:sync',
                payload: {
                    time: t,
                    playing: state === 1,
                },
            });
            setCurrentTime(t);
            setDuration(playerRef.current.getDuration?.() || 0);
        } catch {
            /* noop */
        }
    }, []);

    useEffect(() => {
        if (!sessionId) return;
        const channel = supabase.channel(`yt_sync:${sessionId}`);
        channelRef.current = channel;

        if (!isHost) {
            channel
                .on('broadcast', { event: 'yt:play' }, (msg: any) => {
                    const { time } = msg.payload;
                    if (playerRef.current?.seekTo) {
                        playerRef.current.seekTo(time, true);
                        playerRef.current.playVideo();
                        setIsPlaying(true);
                    }
                })
                .on('broadcast', { event: 'yt:pause' }, (msg: any) => {
                    const { time } = msg.payload;
                    if (playerRef.current?.seekTo) {
                        playerRef.current.seekTo(time, true);
                        playerRef.current.pauseVideo();
                        setIsPlaying(false);
                    }
                })
                .on('broadcast', { event: 'yt:seek' }, (msg: any) => {
                    const { time } = msg.payload;
                    if (playerRef.current?.seekTo) playerRef.current.seekTo(time, true);
                })
                .on('broadcast', { event: 'yt:sync' }, (msg: any) => {
                    const { time, playing } = msg.payload;
                    if (!playerRef.current?.getCurrentTime) return;
                    const viewerTime = playerRef.current.getCurrentTime();
                    const drift = Math.abs(viewerTime - time);
                    if (drift > 1.25) playerRef.current.seekTo(time, true);
                    if (playing && !isPlayingRef.current) {
                        playerRef.current.playVideo();
                        setIsPlaying(true);
                    } else if (!playing && isPlayingRef.current) {
                        playerRef.current.pauseVideo();
                        setIsPlaying(false);
                    }
                })
                .on('broadcast', { event: 'yt:close' }, () => {
                    onClose();
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        channel.send({ type: 'broadcast', event: 'yt:request_state', payload: {} });
                    }
                });
        } else {
            channel
                .on('broadcast', { event: 'yt:request_state' }, () => {
                    sendSync();
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        sendSync();
                        if (syncIntervalRef.current) clearInterval(syncIntervalRef.current);
                        syncIntervalRef.current = setInterval(sendSync, SYNC_MS);
                    }
                });
        }

        return () => {
            if (syncIntervalRef.current) {
                clearInterval(syncIntervalRef.current);
                syncIntervalRef.current = null;
            }
            supabase.removeChannel(channel);
            channelRef.current = null;
        };
    }, [sessionId, isHost, onClose, sendSync]);

    const handleViewerAreaInteraction = useCallback(() => {
        if (isHost) return;
        const player = playerRef.current;
        if (!player) return;
        const ok = ensureAudioEnabled(player, volume);
        if (ok) viewerUnmuteAttemptedRef.current = true;
        setIsMuted(!ok);
        const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
        if (state === 1) {
            try {
                player.playVideo?.();
            } catch {
                /* noop */
            }
        }
    }, [isHost, volume]);

    const handlePlayPause = useCallback(() => {
        if (!isHost || !playerRef.current) return;
        const state = playerRef.current.getPlayerState?.();
        if (state === 1) {
            playerRef.current.pauseVideo();
        } else {
            ensureAudioEnabled(playerRef.current, volume);
            playerRef.current.playVideo();
        }
    }, [isHost, volume]);

    const handleClose = useCallback(() => {
        if (isHost && channelRef.current) {
            channelRef.current.send({ type: 'broadcast', event: 'yt:close', payload: {} });
        }
        playerRef.current?.destroy?.();
        onClose();
    }, [isHost, onClose]);

    const handleMute = useCallback(() => {
        if (!playerRef.current) return;
        if (isMuted) {
            ensureAudioEnabled(playerRef.current, volume);
            setIsMuted(false);
        } else {
            playerRef.current.mute?.();
            setIsMuted(true);
        }
    }, [isMuted, volume]);

    const handleVolumeChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const val = parseInt(e.target.value, 10);
            setVolume(val);
            if (playerRef.current?.setVolume) {
                playerRef.current.setVolume(val);
                if (val > 0 && isMuted) {
                    ensureAudioEnabled(playerRef.current, val);
                    setIsMuted(false);
                }
            }
        },
        [isMuted]
    );

    const formatTime = (s: number) => {
        const m = Math.floor(s / 60);
        const sec = Math.floor(s % 60);
        return `${m}:${sec.toString().padStart(2, '0')}`;
    };

    return (
        <div className="relative flex h-full w-full flex-col bg-black">
            <div className="absolute left-0 right-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 py-2">
                <div className="flex items-center gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600">
                        <Play className="h-3 w-3 fill-white text-white" />
                    </div>
                    <span className="text-xs font-bold text-white">YouTube</span>
                    {isHost && (
                        <span className="rounded-full bg-green-400/10 px-2 py-0.5 text-[9px] text-green-400">HOST</span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <div className="group-hover:opacity-100 flex items-center gap-2 rounded-lg border border-white/5 bg-white/10 px-3 py-1.5 opacity-0 transition-opacity lg:opacity-100">
                        <Volume2 className="h-3.5 w-3.5 text-white/60" />
                        <input
                            type="range"
                            min={0}
                            max={100}
                            value={volume}
                            onChange={handleVolumeChange}
                            className="h-1 w-20 cursor-pointer appearance-none rounded-lg bg-white/20 accent-red-500 lg:w-24"
                        />
                        <span className="w-6 text-right font-mono text-[10px] text-white/60">{volume}%</span>
                    </div>
                    <button
                        type="button"
                        onClick={handleMute}
                        className={`rounded-lg p-1.5 transition-all ${isMuted ? 'animate-pulse bg-red-600/80 text-white hover:bg-red-600' : 'bg-white/10 text-white hover:bg-white/20'}`}
                    >
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    {isHost && (
                        <button type="button" onClick={handleClose} className="rounded-lg bg-red-600/80 p-1.5 text-white transition-colors hover:bg-red-600">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
            </div>

            <div ref={containerRef} className="min-h-0 w-full flex-1" style={{ pointerEvents: isHost ? 'auto' : 'none' }} />

            {isHost && playerReady && (
                <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center gap-3 bg-gradient-to-t from-black/80 to-transparent px-4 py-2">
                    <button type="button" onClick={handlePlayPause} className="rounded-full bg-white/20 p-2 text-white transition-colors hover:bg-white/30">
                        {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-white" />}
                    </button>
                    <span className="font-mono text-xs text-white">
                        {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                </div>
            )}

            {!isHost && isMuted && (
                <div
                    className="absolute inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-4 bg-black/60"
                    role="button"
                    tabIndex={0}
                    style={{ pointerEvents: 'auto', touchAction: 'manipulation' }}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleViewerAreaInteraction();
                        handleMute();
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleViewerAreaInteraction();
                            handleMute();
                        }
                    }}
                    aria-label="Activar sonido de YouTube"
                >
                    <div className="flex min-w-[280px] animate-pulse items-center justify-center gap-3 rounded-2xl border-2 border-red-500 bg-black/90 px-6 py-4 text-sm font-bold text-white shadow-2xl transition-all hover:bg-black active:scale-95">
                        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-red-600">
                            <VolumeX className="h-5 w-5" />
                        </div>
                        <span>Toca aquí para escuchar el audio de YouTube</span>
                    </div>
                    <p className="text-xs text-white/80">(Un toque activa el sonido.)</p>
                </div>
            )}
        </div>
    );
}
