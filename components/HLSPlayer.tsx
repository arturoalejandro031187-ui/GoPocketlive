'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import { Volume2, VolumeX, PictureInPicture2 } from 'lucide-react';
import { extractYouTubeId } from '@/lib/utils/youtube';

interface HLSPlayerProps {
    src: string;
    className?: string;
    autoPlay?: boolean;
    muted?: boolean;
    /** `cover` llena el marco (sin bandas negras; puede recortar). Por defecto `contain`. */
    videoObjectFit?: 'contain' | 'cover';
    onError?: (error: string) => void;
    onPlaying?: () => void;
    onWaiting?: () => void;
}

interface QualityLevel {
    index: number;
    height: number;
    width: number;
    bitrate: number;
    label: string;
}

/**
 * HLS Player — reproductor estilo YouTube con selector de calidad.
 * Soporta múltiples resoluciones (720p, 480p, 360p) con cambio dinámico.
 */
export default function HLSPlayer({
    src,
    className = '',
    autoPlay = true,
    muted = true,
    videoObjectFit = 'contain',
    onError,
    onPlaying,
    onWaiting,
}: HLSPlayerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const [status, setStatus] = useState<'loading' | 'playing' | 'error' | 'waiting'>('loading');
    const [qualities, setQualities] = useState<QualityLevel[]>([]);
    const [currentQuality, setCurrentQuality] = useState<number>(-1); // -1 = Auto
    const [showControls, setShowControls] = useState(false);
    const [showQualityMenu, setShowQualityMenu] = useState(false);
    const [isMuted, setIsMuted] = useState(muted);
    const [volume, setVolume] = useState(0.8);
    const retryCount = useRef(0);
    const maxRetries = 30;
    const hideTimer = useRef<NodeJS.Timeout | null>(null);
    const [isPiP, setIsPiP] = useState(false);
    const pipSupported = typeof document !== 'undefined' && document.pictureInPictureEnabled;

    // Auto-hide controls
    const showControlsTemporarily = useCallback(() => {
        setShowControls(true);
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => {
            setShowControls(false);
            setShowQualityMenu(false);
        }, 4000);
    }, []);

    useEffect(() => {
        const video = videoRef.current;
        console.log('[HLS] Init effect, src:', src, 'video:', !!video);
        if (!video || !src) return;

        const destroy = () => {
            if (hlsRef.current) {
                hlsRef.current.destroy();
                hlsRef.current = null;
            }
        };

        const startHls = () => {
            destroy();
            if (Hls.isSupported()) {
                const isMobile = /Android|webOS|iPhone|iPad|iPod/i.test(navigator.userAgent) || (typeof window !== 'undefined' && window.innerWidth < 768);
                const hls = new Hls({
                enableWorker: true,
                lowLatencyMode: false,
                // Buffer más generoso — reduce cortes de audio/video en redes inestables
                backBufferLength: isMobile ? 120 : 180,
                maxBufferLength: isMobile ? 60 : 120,
                maxMaxBufferLength: isMobile ? 120 : 300,
                // Mayor margen del live edge — evita quedarse sin buffer
                liveSyncDuration: isMobile ? 40 : 40,
                liveMaxLatencyDuration: isMobile ? 90 : 100,
                maxBufferHole: 0.8, // Tolerancia a huecos en el stream
                maxLiveSyncPlaybackRate: 1,
                initialLiveManifestSize: 3,
                liveDurationInfinity: true,
                // ABR más conservador en móvil (2 Mbps inicio) para redes inestables
                abrEwmaDefaultEstimate: isMobile ? 2_000_000 : 4_000_000,
                abrBandWidthFactor: isMobile ? 0.7 : 0.85,
                abrBandWidthUpFactor: isMobile ? 0.4 : 0.5,
                abrMaxWithRealBitrate: true,
                fragLoadingMaxRetry: 20,
                manifestLoadingMaxRetry: 20,
                levelLoadingMaxRetry: 20,
                fragLoadingRetryDelay: 1000,
                manifestLoadingRetryDelay: 1000,
            });

                // Usamos el proxy para el manifiesto inicial
                const proxiedSrc = src.includes('r2.dev') 
                    ? `/api/video-proxy?url=${encodeURIComponent(src)}` 
                    : src;

                console.log('[HLS] Loading source:', proxiedSrc);
                hls.loadSource(proxiedSrc);
                hls.attachMedia(video);

                // Extract quality levels when manifest is parsed
                hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
                    console.log('[HLS] Manifest parsed! Levels:', data.levels.length);
                    setStatus('playing');
                    retryCount.current = 0;

                    // Build quality options with professional labels
                    const levels: QualityLevel[] = data.levels.map((level, index) => {
                        let label = `${level.height}p`;
                        if (level.height >= 1080) label += ' HD Ultra';
                        else if (level.height >= 720) label += ' HD';
                        
                        return {
                            index,
                            height: level.height,
                            width: level.width,
                            bitrate: level.bitrate,
                            label: label,
                        };
                    });
                    // Sort by resolution descending
                    levels.sort((a, b) => b.height - a.height);
                    setQualities(levels);

                    if (autoPlay) {
                        video.play().catch(() => { });
                    }

                    // Mantener margen del live edge para evitar cortes — saltar si estamos muy cerca
                    const jumpToBuffer = () => {
                        if (!video.seekable || video.seekable.length === 0) return;
                        const end = video.seekable.end(video.seekable.length - 1);
                        const gap = end - video.currentTime;
                        // Si estamos a menos de 15s del borde, retroceder para tener buffer
                        if (gap >= 0 && gap < 15) {
                            const target = Math.max(0, end - 30);
                            video.currentTime = target;
                        }
                    };
                    setTimeout(jumpToBuffer, 5000);
                });

                // Track quality changes
                hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
                    // Only update if in auto mode
                    if (hls.autoLevelEnabled) {
                        setCurrentQuality(-1);
                    }
                });

                hls.on(Hls.Events.ERROR, (_event, data) => {
                    // hls.js marca muchos fallos como no fatales (buffer, nivel, etc.): no usar console.error ahí.
                    if (data.fatal) {
                        console.warn('[HLS] Fallo de reproducción:', data.type, data.details, data.url || '');
                    } else if (process.env.NODE_ENV === 'development') {
                        console.debug('[HLS] Aviso (recuperable):', data.type, data.details);
                    }
                    if (data.fatal) {
                        switch (data.type) {
                            case Hls.ErrorTypes.NETWORK_ERROR:
                                if (retryCount.current < maxRetries) {
                                    retryCount.current++;
                                    setStatus('waiting');
                                    const delay = Math.min(1000 * retryCount.current, 5000); // Backoff progresivo
                                    console.warn(`[HLS] Network error, retrying in ${delay}ms (attempt ${retryCount.current}/${maxRetries})`);
                                    setTimeout(() => { if (hlsRef.current) hlsRef.current.loadSource(proxiedSrc); }, delay);
                                } else {
                                    setStatus('error');
                                    onError?.('No se pudo conectar al stream (Error de Red)');
                                }
                                break;
                            case Hls.ErrorTypes.MEDIA_ERROR:
                                hls.recoverMediaError();
                                break;
                            default:
                                setStatus('error');
                                onError?.('Error de reproducción');
                                break;
                        }
                    }
                });

                hlsRef.current = hls;
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                // Safari — native HLS
                const proxiedSrc = src.includes('r2.dev') 
                    ? `/api/video-proxy?url=${encodeURIComponent(src)}` 
                    : src;
                
                video.src = proxiedSrc;
                video.addEventListener('loadedmetadata', () => {
                    setStatus('playing');
                    if (autoPlay) video.play().catch(() => { });
                    
                    const jumpToBuffer = () => {
                        if (!video.seekable || video.seekable.length === 0) return;
                        const end = video.seekable.end(video.seekable.length - 1);
                        const gap = end - video.currentTime;
                        if (gap >= 0 && gap < 15) {
                            video.currentTime = Math.max(0, end - 30);
                        }
                    };
                    setTimeout(jumpToBuffer, 3000);
                });
                video.addEventListener('error', () => {
                    if (retryCount.current < maxRetries) {
                        retryCount.current++;
                        setStatus('waiting');
                        const delay = Math.min(1000 * retryCount.current, 5000);
                        console.warn(`[Native HLS] Error, retrying in ${delay}ms...`);
                        setTimeout(() => { video.src = proxiedSrc; }, delay);
                    } else {
                        setStatus('error');
                        onError?.('Error de reproducción (Safari Native)');
                    }
                });
            } else {
                setStatus('error');
                onError?.('Tu navegador no soporta HLS');
            }
        };

        startHls();
        return destroy;
    }, [src, autoPlay]);

    // Playing/waiting events
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        const handlePlaying = () => { setStatus('playing'); onPlaying?.(); };
        const handleWaiting = () => { setStatus('waiting'); onWaiting?.(); };
        video.addEventListener('playing', handlePlaying);
        video.addEventListener('waiting', handleWaiting);
        return () => {
            video.removeEventListener('playing', handlePlaying);
            video.removeEventListener('waiting', handleWaiting);
        };
    }, [onPlaying, onWaiting]);

    // Móvil: al ir a segundo plano, pausar salvo si está en PiP (entonces sigue reproduciendo)
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const handleVisibility = () => {
            if (document.hidden) {
                // En PiP: no pausar — el video sigue en la ventana flotante
                if (document.pictureInPictureElement === video) return;
                video.pause();
            } else {
                if (document.pictureInPictureElement === video) return;
                video.play().catch(() => {
                    if (!video.muted) {
                        video.muted = true;
                        setIsMuted(true);
                    }
                    video.play().catch(() => {});
                });
            }
        };

        const onEnterPiP = () => setIsPiP(true);
        const onLeavePiP = () => setIsPiP(false);
        video.addEventListener('enterpictureinpicture', onEnterPiP);
        video.addEventListener('leavepictureinpicture', onLeavePiP);

        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            video.removeEventListener('enterpictureinpicture', onEnterPiP);
            video.removeEventListener('leavepictureinpicture', onLeavePiP);
        };
    }, []);

    const togglePiP = useCallback(async () => {
        const video = videoRef.current;
        if (!video || !pipSupported) return;
        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else {
                await video.requestPictureInPicture();
            }
        } catch (e) {
            console.warn('[HLS] PiP failed:', e);
        }
    }, []);

    // Change quality
    const changeQuality = useCallback((levelIndex: number) => {
        const hls = hlsRef.current;
        if (!hls) return;
        if (levelIndex === -1) {
            hls.currentLevel = -1; // Auto
            hls.nextLevel = -1;
        } else {
            hls.currentLevel = levelIndex;
            hls.nextLevel = levelIndex;
        }
        setCurrentQuality(levelIndex);
        setShowQualityMenu(false);
    }, []);

    // Toggle mute
    const toggleMute = useCallback(() => {
        if (videoRef.current) {
            videoRef.current.muted = !videoRef.current.muted;
            setIsMuted(videoRef.current.muted);
            if (!videoRef.current.muted) videoRef.current.volume = volume;
        }
    }, [volume]);

    const handleVolumeChange = useCallback((val: number) => {
        setVolume(val);
        if (videoRef.current) {
            if (val === 0) { videoRef.current.muted = true; setIsMuted(true); }
            else if (videoRef.current.muted) { videoRef.current.muted = false; setIsMuted(false); }
        }
    }, []);

    // Get current quality label
    const getCurrentLabel = () => {
        if (currentQuality === -1) {
            const hls = hlsRef.current;
            if (hls && hls.currentLevel >= 0 && qualities.length > 0) {
                const level = qualities.find(q => q.index === hls.currentLevel);
                return `Auto (${level?.label || '...'})`;
            }
            return 'Auto';
        }
        return qualities.find(q => q.index === currentQuality)?.label || '';
    };

    // YouTube Detection
    const isYouTube = src.includes('youtube.com') || src.includes('youtu.be');
    const [ytMuted, setYtMuted] = useState(muted);

    const getYouTubeEmbedUrl = (url: string) => {
        const videoId = extractYouTubeId(url) || '';
        // Ensure volume is passed if possible, though iframe API is better for real-time
        return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=${ytMuted ? 1 : 0}&controls=0&modestbranding=1&rel=0&iv_load_policy=3&loop=1&playlist=${videoId}`;
    };

    if (isYouTube) {
        return (
            <div className={`relative w-full h-full min-h-0 min-w-0 bg-black overflow-hidden ${className}`}>
                <iframe
                    key={`yt-${ytMuted}`}
                    src={getYouTubeEmbedUrl(src)}
                    className="w-[100.5%] h-[100.5%] absolute -top-[0.25%] -left-[0.25%] pointer-events-none"
                    allow="autoplay; encrypted-media"
                    allowFullScreen
                />
                <div className="absolute inset-0 z-10" /> {/* Transparent layer to prevent direct interaction with YT UI */}

                {/* Speaker Button for YouTube - MOVED TO BOTTOM RIGHT */}
                {ytMuted && (
                    <button
                        onClick={(e) => { e.stopPropagation(); setYtMuted(false); }}
                        className="absolute bottom-6 right-6 z-30 flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-[10px] font-black px-4 py-2 rounded-xl shadow-2xl transition-all animate-pulse border border-white/20"
                    >
                        <VolumeX className="w-3.5 h-3.5" />
                        ACTIVAR SONIDO
                    </button>
                )}

                {!ytMuted && (
                    <div className="absolute bottom-6 right-6 z-30 flex items-center gap-3 bg-black/60 backdrop-blur-md px-3 py-2 rounded-xl border border-white/10 group-hover:bg-black/80 transition-all">
                        <button onClick={() => setYtMuted(true)} className="text-white hover:text-red-400 transition-colors">
                            <Volume2 className="w-4 h-4" />
                        </button>
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={volume}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setVolume(val);
                                // For YouTube we reload or use API if available, but for now we'll just show the visual change
                                // since we're using a simple iframe for now.
                            }}
                            className="w-16 h-1 accent-red-500 cursor-pointer"
                        />
                    </div>
                )}

                {/* ─── GoPocket logo watermark ─── */}
                <div className="absolute top-3 left-3 z-20 pointer-events-none opacity-60">
                    <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center shadow-lg">
                        <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`relative w-full h-full min-h-0 min-w-0 bg-black ${className}`}
            onClick={showControlsTemporarily}
            onMouseMove={showControlsTemporarily}
        >
            <video
                ref={videoRef}
                className={`h-full w-full ${videoObjectFit === 'cover' ? 'object-cover' : 'object-contain'}`}
                style={{ filter: 'url(#hd-sharpen) url(#tiktok-pop) brightness(1.02) contrast(1.02)', minWidth: 0, minHeight: 0 }}
                autoPlay={autoPlay}
                muted={isMuted}
                playsInline
                controls={false}
                onContextMenu={(e) => e.preventDefault()} // Disable right click
            />

            {/* Buffering / Loading state (branding GoPocketLIVE) */}
            {(status === 'waiting' || status === 'loading') && (
                <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black pointer-events-none gap-4">
                    <div className="flex items-center gap-2">
                        <span className="text-white text-2xl font-black tracking-tight">GoPocket</span>
                        <span className="rounded-md bg-red-600/90 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-white">
                            LIVE
                        </span>
                    </div>
                    <div className="flex items-center gap-2 text-white/75">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        <p className="text-sm font-bold">Cargando...</p>
                    </div>
                </div>
            )}

            {/* ─── GoPocket logo watermark ─── */}
            <div className="absolute top-3 left-3 z-20 pointer-events-none opacity-60">
                <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center shadow-lg">
                    <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                </div>
            </div>

            {/* ─── SPEAKER BUTTON MOVED TO BOTTOM RIGHT ─── */}
            {isMuted && (
                <button
                    onClick={(e) => { e.stopPropagation(); toggleMute(); }}
                    className="absolute bottom-6 right-6 z-30 flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-[10px] font-black px-4 py-2 rounded-xl shadow-2xl transition-all animate-pulse shadow-red-600/20 border border-white/20"
                >
                    <VolumeX className="w-3.5 h-3.5" />
                    ACTIVAR SONIDO
                </button>
            )}

            {!isMuted && status === 'playing' && (
                <div className="absolute bottom-6 right-6 z-30 flex items-center gap-3 bg-black/60 backdrop-blur-md px-3 py-2 rounded-xl border border-white/10 hover:bg-black/80 transition-all">
                    <button onClick={toggleMute} className="text-white hover:text-red-400 transition-colors">
                        <Volume2 className="w-4 h-4" />
                    </button>
                    <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={volume}
                        onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                        className="w-16 h-1 accent-red-500 cursor-pointer"
                    />
                </div>
            )}

            {/* ─── BOTTOM CONTROLS BAR ─── */}
            <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-3 transition-opacity duration-300 ${showControls || status !== 'playing' ? 'opacity-100' : 'opacity-0'}`}>
                <div className="flex items-center justify-end gap-2">
                    {/* PiP: permite seguir viendo al cambiar de app (móvil) */}
                    {pipSupported && (
                        <button
                            onClick={(e) => { e.stopPropagation(); togglePiP(); }}
                            className={`flex items-center text-white p-1.5 rounded-lg transition-all ${isPiP ? 'bg-cyan-600/80' : 'bg-white/10 hover:bg-white/20'} active:scale-95`}
                            title={isPiP ? 'Salir de PiP' : 'Reproducir en ventana flotante (sigue al cambiar de app)'}
                        >
                            <PictureInPicture2 className="w-4 h-4" />
                        </button>
                    )}
                    {/* Volume control */}
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={(e) => { e.stopPropagation(); toggleMute(); }}
                            className="flex items-center text-white p-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
                        >
                            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={isMuted ? 0 : volume}
                            onChange={(e) => { e.stopPropagation(); handleVolumeChange(parseFloat(e.target.value)); }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-16 h-1 accent-red-500 cursor-pointer"
                        />
                    </div>

                    {/* Quality selector */}
                    {qualities.length > 1 && (
                        <div className="relative">
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowQualityMenu(v => !v); }}
                                className="flex items-center gap-1.5 text-white text-xs font-bold px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
                            >
                                ⚙️ {getCurrentLabel()}
                            </button>

                            {/* Quality menu */}
                            {showQualityMenu && (
                                <div className="absolute bottom-full right-0 mb-2 bg-black/90 backdrop-blur-md rounded-xl overflow-hidden shadow-xl ring-1 ring-white/20 min-w-[140px] z-50">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); changeQuality(-1); }}
                                        className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${currentQuality === -1
                                            ? 'bg-red-600 text-white'
                                            : 'text-white/80 hover:bg-white/10'
                                            }`}
                                    >
                                        Auto
                                    </button>
                                    {qualities.map((q) => (
                                        <button
                                            key={q.index}
                                            onClick={(e) => { e.stopPropagation(); changeQuality(q.index); }}
                                            className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${currentQuality === q.index
                                                ? 'bg-red-600 text-white'
                                                : 'text-white/80 hover:bg-white/10'
                                                }`}
                                        >
                                            {q.label}
                                            <span className="text-white/40 text-xs ml-2">{Math.round(q.bitrate / 1000)}k</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
