'use client';

import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize, MoreVertical, MessageCircle, Cast, AlertTriangle, UserMinus, Download, Share2 } from 'lucide-react';
import { recordUserVideoPlay, recordUserVideoView } from '@/lib/storage/videoStatsClient';
import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';
import { PostFeedMediaUnavailable } from '@/components/social/PostFeedMediaUnavailable';

/** Solo un vídeo nativo del feed activo a la vez (estilo Threads / Reels en lista). */
let feedActiveVideo: HTMLVideoElement | null = null;

function setActiveVideo(el: HTMLVideoElement | null) {
    if (feedActiveVideo && feedActiveVideo !== el) {
        feedActiveVideo.pause();
    }
    feedActiveVideo = el;
}

/** Ratio mínimo del **contenedor** visible para autoplay (bajo = antes al hacer scroll). */
const PLAY_THRESHOLD = 0.14;
/** Histeresis: si ya está reproduciendo, no pausar hasta estar bastante menos visible. */
const PAUSE_THRESHOLD = 0.035;
/** Si el centro del clip está en la mitad vertical de la ventana, damos play aunque el ratio sea bajo (clips altos). */
const CENTER_BIAS_PX = 140;

/** MediaError codes (HEVC en Windows a veces sí dispara 3/4). */
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

/**
 * Tras `playing`, si aún no hay `videoWidth`/`Height`, puede ser HEVC (pantalla negra).
 * Con varios vídeos visibles en el feed el primer fotograma puede tardar; no disparar antes de tiempo.
 */
const DECODE_WATCH_MS = 2000;
/** `timeupdate`: tiempo mínimo de reproducción antes de sospechar códec sin superficie. */
const TIMEUPDATE_MIN_SEC = 1.5;
/** Constante de tiempo (s) para la barra estimada (asíntota hacia 99%; no usar % fijo que congele en ~91 y parezca “atascado”). */
const TRANSCODE_BAR_TAU_SEC = 7.2;
/** Tope visual de la barra mientras sigue el overlay; 100% solo cuando el vídeo ya reproduce o hay metadatos listos. */
const TRANSCODE_BAR_ASYMPTOTE_MAX = 99.4;
/** Si el overlay “Procesando…” no se cierra (p. ej. dimensiones 0 pero buffer listo), forzar cierre y un bust de caché. */
const TRANSCODE_OVERLAY_FORCE_DISMISS_MS = 45_000;
/** Mostrar botón para cerrar el overlay sin esperar al timeout largo. */
const TRANSCODE_OVERLAY_DISMISS_BUTTON_MS = 20_000;
/** Si `playing` dispara pero videoWidth=0, disparar detección HEVC inmediata sin esperar el timer largo. */
const HEVC_FAST_DETECT_MS = 1500;

function videoSrcWithBuster(url: string, buster: string) {
    if (!buster) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}t=${buster}`;
}

const DECODED_KEY_PREFIX = 'gp-feed-video-decoded:v1:';

function decodedStorageKey(url: string) {
    return DECODED_KEY_PREFIX + normalizePublicVideoUrl(url);
}

/** Este URL ya mostró fotogramas en este navegador (session + local = sobrevive recargas y nuevas pestañas). */
function hasDecodedOk(url: string): boolean {
    if (typeof window === 'undefined') return false;
    const key = decodedStorageKey(url);
    try {
        if (window.sessionStorage.getItem(key) === '1') return true;
        if (window.localStorage.getItem(key) === '1') return true;
    } catch {
        /* */
    }
    return false;
}

function setDecodedOk(url: string) {
    if (typeof window === 'undefined') return;
    const key = decodedStorageKey(url);
    try {
        window.sessionStorage.setItem(key, '1');
        window.localStorage.setItem(key, '1');
    } catch {
        /* private / quota */
    }
}

function clearDecodedOk(url: string) {
    if (typeof window === 'undefined') return;
    const key = decodedStorageKey(url);
    try {
        window.sessionStorage.removeItem(key);
        window.localStorage.removeItem(key);
    } catch {
        /* */
    }
}

type FeedAutoplayVideoProps = {
    url: string;
    alt: string;
    /** Miniatura (p. ej. JPEG subida con el vídeo) hasta que haya fotograma decodificado. */
    posterUrl?: string | null;
    /**
     * `contain`: muestra el vídeo completo (9:16 estilo móvil/TikTok, letterboxing).
     * `cover`: rellena el recuadro 16:9 y recorta (comportamiento anterior en el muro).
     */
    contentFit?: 'contain' | 'cover';
    /** Clases del `<video>` (p. ej. `object-cover`). Si no pasas, depende de `contentFit`. */
    className?: string;
    /**
     * Contenedor observado por IntersectionObserver.
     * Con `contain`, suele ser flex centrado + `max-h` (sin `aspect-video` fijo).
     */
    frameClassName?: string;
    /**
     * Con `contentFit="contain"`, límite de altura del `<video>` (clips 9:16 hasta este tope; bandas negras laterales).
     * Recomendado: `max-h-[min(92vh,560px)]` muro · `max-h-[min(85vh,720px)]` publicación fijada.
     */
    containMaxHeightClass?: string;
    storageFileId?: string | null;
    onStatsUpdate?: (counts: { view_count: number; play_count: number }) => void;
    onLoadError?: () => void;
    onCommentClick?: () => void;
    onReportClick?: () => void;
    onBlockClick?: () => void;
    onDownloadClick?: () => void;
    onShareClick?: () => void;
};

/** Intenta play silenciado; si aún no hay datos, espera a `canplay`. Devuelve función de limpieza. */
function tryPlayMuted(el: HTMLVideoElement, userUnmuted: boolean): () => void {
    if (!userUnmuted) {
        el.muted = true;
        el.defaultMuted = true;
    }
    const attempt = () => {
        void el.play().catch(() => {});
    };
    if (el.readyState >= 2) {
        attempt();
        return () => {};
    }
    const onCanPlay = () => {
        attempt();
        el.removeEventListener('canplay', onCanPlay);
    };
    el.addEventListener('canplay', onCanPlay);
    return () => {
        el.removeEventListener('canplay', onCanPlay);
    };
}

function shouldPlayEntry(entry: IntersectionObserverEntry, wasVisible: boolean): boolean {
    if (!entry.isIntersecting) return false;
    const ratioGate = wasVisible ? PAUSE_THRESHOLD : PLAY_THRESHOLD;
    if (entry.intersectionRatio >= ratioGate) return true;
    const r = entry.boundingClientRect;
    const mid = (r.top + r.bottom) / 2;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const zoneBias = wasVisible ? CENTER_BIAS_PX + 60 : CENTER_BIAS_PX;
    const zoneTop = vh * 0.12 - zoneBias;
    const zoneBottom = vh * 0.88 + zoneBias;
    const centerRatioGate = wasVisible ? 0.03 : 0.06;
    return mid >= zoneTop && mid <= zoneBottom && entry.intersectionRatio >= centerRatioGate;
}

export function FeedAutoplayVideo({
    url,
    alt,
    posterUrl,
    contentFit = 'contain',
    className = '',
    frameClassName,
    containMaxHeightClass = 'max-h-[min(92vh,560px)]',
    storageFileId = null,
    onStatsUpdate,
    onLoadError,
    onCommentClick,
    onReportClick,
    onBlockClick,
    onDownloadClick,
    onShareClick,
}: FeedAutoplayVideoProps) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const viewSentRef = useRef(false);
    const visibleRef = useRef(false);
    const autoplayWantedRef = useRef(false);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const canPlayCleanupRef = useRef<(() => void) | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [showTapToPlay, setShowTapToPlay] = useState(false);
    const [isTranscoding, setIsTranscoding] = useState(false);
    const [showTranscodeDismissButton, setShowTranscodeDismissButton] = useState(false);
    const [transcodeBarPct, setTranscodeBarPct] = useState(0);
    const [retryBuster, setRetryBuster] = useState('');
    /** Reintentos mientras Hetzner reemplaza el MP4 en R2 (mismo key). */
    const transcodingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const transcodingMaxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const decodeWatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const timeupdateTranscodeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const transcodeBarRafRef = useRef<number>(0);
    const transcodeBarActiveRef = useRef(false);
    /** Evita `setIsTranscoding(false)` en cada `timeupdate` (decenas de veces/s) y reduce parpadeos. */
    const isTranscodingRef = useRef(false);
    /** Tras dismiss forzado o 3 min, no volver a mostrar el overlay en este URL (evita bucle con el “watchdog”). */
    const skipTranscodeOverlayRef = useRef(false);

    // Custom Player State
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [isMuted, setIsMuted] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [showMoreMenu, setShowMoreMenu] = useState(false);
    const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pauseUiDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** El usuario pausó manualmente; el observer no debe volver a hacer play. */
    const userPausedRef = useRef(false);
    /** El usuario desilució manualmente; tryPlayMuted no debe volver a silenciar. */
    const userUnmutedRef = useRef(false);
    /** Previene contabilizar múltiples reproducciones por loop: solo se cuenta una vez por sesión visible. */
    const playCountedRef = useRef(false);

    const coverMode = contentFit === 'cover';
    const frameCls =
        frameClassName ||
        (coverMode
            ? 'relative w-full aspect-video max-h-[min(70vh,520px)] overflow-hidden bg-black'
            : /** `contain`: marco mínimo estable; antes `min(20vw,160px)` + vídeo `w-auto` dejaban caja negra sin superficie decodificada visible. */
              'relative flex w-full min-h-[200px] items-center justify-center overflow-hidden bg-black sm:min-h-[240px]');

    useEffect(() => {
        setLoadFailed(false);
        isTranscodingRef.current = false;
        setIsTranscoding(false);
        setTranscodeBarPct(0);
        setRetryBuster('');
        skipTranscodeOverlayRef.current = false;
        userPausedRef.current = false;
        userUnmutedRef.current = false;
        transcodeBarActiveRef.current = false;
        if (transcodeBarRafRef.current) {
            cancelAnimationFrame(transcodeBarRafRef.current);
            transcodeBarRafRef.current = 0;
        }
        if (transcodingIntervalRef.current) {
            clearInterval(transcodingIntervalRef.current);
            transcodingIntervalRef.current = null;
        }
        if (transcodingMaxTimerRef.current) {
            clearTimeout(transcodingMaxTimerRef.current);
            transcodingMaxTimerRef.current = null;
        }
        if (decodeWatchTimerRef.current) {
            clearTimeout(decodeWatchTimerRef.current);
            decodeWatchTimerRef.current = null;
        }
        if (timeupdateTranscodeRef.current) {
            clearTimeout(timeupdateTranscodeRef.current);
            timeupdateTranscodeRef.current = null;
        }
        if (controlsTimeoutRef.current) {
            clearTimeout(controlsTimeoutRef.current);
            controlsTimeoutRef.current = null;
        }
    }, [url]);

    useEffect(() => {
        isTranscodingRef.current = isTranscoding;
    }, [isTranscoding]);

    /** Mientras "Procesando…", bust de caché al CDN cada 12s (5s recargaba el `<video>` demasiado y parpadeaba). */
    useEffect(() => {
        if (!isTranscoding) {
            if (transcodingIntervalRef.current) {
                clearInterval(transcodingIntervalRef.current);
                transcodingIntervalRef.current = null;
            }
            if (transcodingMaxTimerRef.current) {
                clearTimeout(transcodingMaxTimerRef.current);
                transcodingMaxTimerRef.current = null;
            }
            return;
        }
        transcodingIntervalRef.current = setInterval(() => {
            setRetryBuster(String(Date.now()));
        }, 12000);
        transcodingMaxTimerRef.current = setTimeout(() => {
            if (transcodingIntervalRef.current) {
                clearInterval(transcodingIntervalRef.current);
                transcodingIntervalRef.current = null;
            }
            transcodingMaxTimerRef.current = null;
            skipTranscodeOverlayRef.current = true;
            isTranscodingRef.current = false;
            setIsTranscoding(false);
        }, 3 * 60 * 1000);
        return () => {
            if (transcodingIntervalRef.current) {
                clearInterval(transcodingIntervalRef.current);
                transcodingIntervalRef.current = null;
            }
            if (transcodingMaxTimerRef.current) {
                clearTimeout(transcodingMaxTimerRef.current);
                transcodingMaxTimerRef.current = null;
            }
        };
    }, [isTranscoding]);

    /** Barra de progreso estimada (no es % real del servidor; evita sensación de bloqueo ~20s). */
    useEffect(() => {
        transcodeBarActiveRef.current = isTranscoding;
        if (!isTranscoding) {
            setTranscodeBarPct(0);
            if (transcodeBarRafRef.current) {
                cancelAnimationFrame(transcodeBarRafRef.current);
                transcodeBarRafRef.current = 0;
            }
            return;
        }
        setTranscodeBarPct(0);
        let startedMs = 0;
        const tick = (now: number) => {
            if (!transcodeBarActiveRef.current) return;
            if (!startedMs) startedMs = now;
            const elapsedSec = (now - startedMs) / 1000;
            const asymptotic = 100 * (1 - Math.exp(-elapsedSec / TRANSCODE_BAR_TAU_SEC));
            const pct = Math.min(TRANSCODE_BAR_ASYMPTOTE_MAX, asymptotic);
            setTranscodeBarPct(pct);
            if (pct < TRANSCODE_BAR_ASYMPTOTE_MAX - 0.05 && transcodeBarActiveRef.current) {
                transcodeBarRafRef.current = requestAnimationFrame(tick);
            } else {
                transcodeBarRafRef.current = 0;
            }
        };
        transcodeBarRafRef.current = requestAnimationFrame(tick);
        return () => {
            transcodeBarActiveRef.current = false;
            if (transcodeBarRafRef.current) {
                cancelAnimationFrame(transcodeBarRafRef.current);
                transcodeBarRafRef.current = 0;
            }
        };
    }, [isTranscoding]);

    useEffect(() => {
        if (!isTranscoding) {
            setShowTranscodeDismissButton(false);
            return;
        }
        setShowTranscodeDismissButton(false);
        const t = setTimeout(() => setShowTranscodeDismissButton(true), TRANSCODE_OVERLAY_DISMISS_BUTTON_MS);
        return () => clearTimeout(t);
    }, [isTranscoding]);

    /** Si el overlay no se cierra sola (dimensiones 0, códec raro), ocultar y un bust de caché para no quedar en ~99% eterno. */
    useEffect(() => {
        if (!isTranscoding) return;
        const t = setTimeout(() => {
            skipTranscodeOverlayRef.current = true;
            isTranscodingRef.current = false;
            setIsTranscoding(false);
            setRetryBuster(String(Date.now()));
            requestAnimationFrame(() => {
                videoRef.current?.play().catch(() => {});
            });
        }, TRANSCODE_OVERLAY_FORCE_DISMISS_MS);
        return () => clearTimeout(t);
    }, [isTranscoding, url]);

    const dismissTranscodeOverlayManually = useCallback(() => {
        skipTranscodeOverlayRef.current = true;
        isTranscodingRef.current = false;
        setIsTranscoding(false);
        setRetryBuster(String(Date.now()));
        requestAnimationFrame(() => {
            videoRef.current?.play().catch(() => {});
        });
    }, []);

    // UI Controls Sync
    const resetControlsTimeout = useCallback(() => {
        setShowControls(true);
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        if (isPlaying) {
            controlsTimeoutRef.current = setTimeout(() => {
                setShowControls(false);
                setShowMoreMenu(false);
            }, 2500);
        }
    }, [isPlaying]);

    useEffect(() => {
        resetControlsTimeout();
        return () => {
            if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        };
    }, [isPlaying, resetControlsTimeout]);

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        
        const onTimeUpdateUI = () => setCurrentTime(el.currentTime);
        const onLoadedMetadata = () => setDuration(el.duration);
        const onPlayUI = () => {
            if (pauseUiDebounceRef.current) {
                clearTimeout(pauseUiDebounceRef.current);
                pauseUiDebounceRef.current = null;
            }
            setIsPlaying(true);
        };
        const onPauseUI = () => {
            if (pauseUiDebounceRef.current) clearTimeout(pauseUiDebounceRef.current);
            /** Evita parpadeo del icono por pausas transitorias de autoplay/intersection. */
            pauseUiDebounceRef.current = setTimeout(() => {
                pauseUiDebounceRef.current = null;
                if (el.paused) setIsPlaying(false);
            }, 180);
        };
        const onVolumeChange = () => setIsMuted(el.muted);

        el.addEventListener('timeupdate', onTimeUpdateUI);
        el.addEventListener('loadedmetadata', onLoadedMetadata);
        el.addEventListener('play', onPlayUI);
        el.addEventListener('pause', onPauseUI);
        el.addEventListener('volumechange', onVolumeChange);

        return () => {
            el.removeEventListener('timeupdate', onTimeUpdateUI);
            el.removeEventListener('loadedmetadata', onLoadedMetadata);
            el.removeEventListener('play', onPlayUI);
            el.removeEventListener('pause', onPauseUI);
            el.removeEventListener('volumechange', onVolumeChange);
            if (pauseUiDebounceRef.current) {
                clearTimeout(pauseUiDebounceRef.current);
                pauseUiDebounceRef.current = null;
            }
        };
    }, []);

    /** Llama a play() y guarda la promesa en el elemento para que pause() pueda esperarla (Firefox). */
    const safePlay = useCallback((el: HTMLVideoElement): Promise<void> => {
        if (!userUnmutedRef.current) {
            el.muted = true;
        }
        const p = el.play();
        if (p) (el as any)._playPromise = p.finally(() => { (el as any)._playPromise = undefined; });
        return p ?? Promise.resolve();
    }, []);

    /** Pausa esperando la promesa de play() activa (necesario en Firefox para evitar AbortError). */
    const safePause = useCallback((el: HTMLVideoElement) => {
        const p = (el as any)._playPromise as Promise<void> | undefined;
        if (p) {
            p.then(() => el.pause()).catch(() => {});
        } else {
            el.pause();
        }
    }, []);

    const attemptPlayNow = useCallback((el: HTMLVideoElement) => {
        if (!visibleRef.current) return;
        if (!userUnmutedRef.current) {
            el.muted = true;
            el.defaultMuted = true;
        }
        const tryPlay = (retriesLeft: number) => {
            const p = safePlay(el);
            void p
                .then(() => setShowTapToPlay(false))
                .catch(() => {
                    if (retriesLeft > 0 && visibleRef.current) {
                        window.setTimeout(() => tryPlay(retriesLeft - 1), 140);
                    } else {
                        setShowTapToPlay(true);
                    }
                });
        };
        tryPlay(5);
    }, [safePlay]);

    const statOpts = useMemo(
        () => ({ fileId: storageFileId, url }),
        [storageFileId, url],
    );

    useEffect(() => {
        viewSentRef.current = false;
    }, [url]);

    const fireView = useCallback(() => {
        if (viewSentRef.current) return;
        viewSentRef.current = true;
        void recordUserVideoView(statOpts).then((p) => {
            if (p) onStatsUpdate?.(p);
        });
    }, [statOpts, onStatsUpdate]);

    useEffect(() => {
        const wrap = wrapRef.current;
        const el = videoRef.current;
        if (!wrap || !el) return;


        const onPlay = () => {
            // Solo contar una reproducción por sesión visible (no en cada loop del video).
            if (playCountedRef.current) return;
            playCountedRef.current = true;
            void recordUserVideoPlay(statOpts).then((p) => {
                if (p) onStatsUpdate?.(p);
            });
        };
        el.addEventListener('play', onPlay);

        const reducedMotion =
            typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (!entry) return;

                if (reducedMotion) {
                    el.pause();
                    if (canPlayCleanupRef.current) {
                        canPlayCleanupRef.current();
                        canPlayCleanupRef.current = null;
                    }
                    if (feedActiveVideo === el) setActiveVideo(null);
                    return;
                }

                const shouldAutoplay = shouldPlayEntry(entry, autoplayWantedRef.current);
                autoplayWantedRef.current = shouldAutoplay;
                if (shouldAutoplay) {
                    visibleRef.current = true;
                    if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
                    viewTimerRef.current = setTimeout(() => {
                        fireView();
                    }, 650);

                    if (canPlayCleanupRef.current) {
                        canPlayCleanupRef.current();
                        canPlayCleanupRef.current = null;
                    }
                    setActiveVideo(el);
                    if (!userPausedRef.current) {
                        canPlayCleanupRef.current = tryPlayMuted(el, userUnmutedRef.current);
                        attemptPlayNow(el);
                    }
                } else {
                    visibleRef.current = false;
                    playCountedRef.current = false; // Reset: al volver a ser visible se podrá contar de nuevo
                    setShowTapToPlay(false);
                    if (viewTimerRef.current) {
                        clearTimeout(viewTimerRef.current);
                        viewTimerRef.current = null;
                    }
                    if (canPlayCleanupRef.current) {
                        canPlayCleanupRef.current();
                        canPlayCleanupRef.current = null;
                    }
                    el.pause();
                    if (feedActiveVideo === el) setActiveVideo(null);
                }
            },
            {
                threshold: [0, 0.04, 0.08, 0.12, 0.16, 0.22, 0.3, 0.45, 0.6, 0.75, 0.9],
                root: null,
                rootMargin: '14% 0px 22% 0px',
            },
        );

        observer.observe(wrap);
        const clearDecodeWatch = () => {
            if (decodeWatchTimerRef.current) {
                clearTimeout(decodeWatchTimerRef.current);
                decodeWatchTimerRef.current = null;
            }
        };

        const clearTimeupdateHint = () => {
            if (timeupdateTranscodeRef.current) {
                clearTimeout(timeupdateTranscodeRef.current);
                timeupdateTranscodeRef.current = null;
            }
        };

        /** Solo muestra overlay; el cambio de `src` (cache bust) lo hace el intervalo 12s para no recargar en bucle. */
        const triggerTranscodingRetry = () => {
            if (skipTranscodeOverlayRef.current) return;
            if (el.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
                isTranscodingRef.current = false;
                setIsTranscoding(false);
                return;
            }
            isTranscodingRef.current = true;
            setIsTranscoding(true);
        };

        const armDecodeWatchIfNoFrame = () => {
            clearDecodeWatch();
            decodeWatchTimerRef.current = setTimeout(() => {
                decodeWatchTimerRef.current = null;
                if (!el.isConnected || !visibleRef.current) return;
                if (skipTranscodeOverlayRef.current) return;
                if (el.videoWidth > 0 && el.videoHeight > 0) {
                    // Tiene dimensiones reales: decodifica bien
                    setDecodedOk(url);
                    return;
                }
                if (el.readyState < HTMLMediaElement.HAVE_METADATA) return;
                if (el.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && el.videoWidth === 0) {
                    // Chrome/Edge: readyState alto pero sin superficie (HEVC) — SIEMPRE triggear
                    clearDecodedOk(url); // Limpiar cache para que próxima carga vuelva a detectar
                    triggerTranscodingRetry();
                    return;
                }
                clearDecodedOk(url);
                triggerTranscodingRetry();
            }, DECODE_WATCH_MS);
        };

        const clearTranscodeOverlay = () => {
            clearDecodeWatch();
            clearTimeupdateHint();
            isTranscodingRef.current = false;
            setIsTranscoding(false);
        };

        const onCanPlayOrLoaded = () => {
            if (el.videoWidth > 0 && el.videoHeight > 0) {
                // Video tiene dimensiones reales: es compatible y decodificable
                setDecodedOk(url);
                clearTranscodeOverlay();
            } else if (el.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && !el.paused) {
                // readyState alto pero sin dimensiones = HEVC audio-only o codec sin surface
                // NO limpiar overlay aquí: dejar que armDecodeWatchIfNoFrame lo detecte
                armDecodeWatchIfNoFrame();
            }
            if (!visibleRef.current) return;
            attemptPlayNow(el);
        };
        el.addEventListener('canplay', onCanPlayOrLoaded);
        el.addEventListener('loadeddata', onCanPlayOrLoaded);

        const onLoadedMetadata = () => {
            if (el.videoWidth > 0 && el.videoHeight > 0) {
                setDecodedOk(url);
                clearTranscodeOverlay();
            }
        };
        el.addEventListener('loadedmetadata', onLoadedMetadata);

        const onPlaying = () => {
            if (el.videoWidth > 0 && el.videoHeight > 0) {
                setDecodedOk(url);
                clearDecodeWatch();
                isTranscodingRef.current = false;
                setIsTranscoding(false);
                return;
            }
            // playing pero sin dimensiones = HEVC silencioso
            // Limpiar el cache de "decoded ok" para que la detección no se saltee nunca
            clearDecodedOk(url);
            // Disparar detección rápida (HEVC_FAST_DETECT_MS) en lugar del timer largo
            clearDecodeWatch();
            decodeWatchTimerRef.current = setTimeout(() => {
                decodeWatchTimerRef.current = null;
                if (!el.isConnected || !visibleRef.current) return;
                if (skipTranscodeOverlayRef.current) return;
                if (el.videoWidth > 0 && el.videoHeight > 0) {
                    setDecodedOk(url);
                    return;
                }
                // Confirmado: pantalla negra
                clearDecodedOk(url);
                triggerTranscodingRetry();
            }, HEVC_FAST_DETECT_MS);
        };
        el.addEventListener('playing', onPlaying);

        const onPauseForWatch = () => {
            clearDecodeWatch();
        };
        el.addEventListener('pause', onPauseForWatch);

        const onVideoResize = () => {
            if (el.videoWidth > 0 && el.videoHeight > 0) {
                setDecodedOk(url);
                clearDecodeWatch();
                clearTimeupdateHint();
                isTranscodingRef.current = false;
                setIsTranscoding(false);
            }
        };
        el.addEventListener('resize', onVideoResize);

        /** Reproduciendo varios s sin superficie decodificada (HEVC raro). */
        const onTimeUpdate = () => {
            if (!el.paused && el.currentTime > 0.12 && isTranscodingRef.current) {
                isTranscodingRef.current = false;
                setIsTranscoding(false);
            }
            if (hasDecodedOk(url)) return;
            if (el.paused) return;
            if (el.videoWidth > 0 && el.videoHeight > 0) return;
            if (el.currentTime < TIMEUPDATE_MIN_SEC) return;
            if (timeupdateTranscodeRef.current) return;
            timeupdateTranscodeRef.current = setTimeout(() => {
                timeupdateTranscodeRef.current = null;
                if (!el.isConnected || !visibleRef.current) return;
                if (skipTranscodeOverlayRef.current) return;
                if (hasDecodedOk(url)) return;
                if (el.paused) return;
                if (el.videoWidth > 0 && el.videoHeight > 0) return;
                if (el.currentTime < TIMEUPDATE_MIN_SEC) return;
                if (el.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
                    isTranscodingRef.current = false;
                    setIsTranscoding(false);
                    return;
                }
                triggerTranscodingRetry();
            }, 1000);
        };
        el.addEventListener('timeupdate', onTimeUpdate);

        return () => {
            clearDecodeWatch();
            clearTimeupdateHint();
            observer.disconnect();
            el.removeEventListener('play', onPlay);
            el.removeEventListener('canplay', onCanPlayOrLoaded);
            el.removeEventListener('loadeddata', onCanPlayOrLoaded);
            el.removeEventListener('loadedmetadata', onLoadedMetadata);
            el.removeEventListener('playing', onPlaying);
            el.removeEventListener('pause', onPauseForWatch);
            el.removeEventListener('resize', onVideoResize);
            el.removeEventListener('timeupdate', onTimeUpdate);
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
            if (canPlayCleanupRef.current) {
                canPlayCleanupRef.current();
                canPlayCleanupRef.current = null;
            }
            visibleRef.current = false;
            autoplayWantedRef.current = false;
            el.pause();
            if (feedActiveVideo === el) setActiveVideo(null);
        };
    }, [url, statOpts, fireView, attemptPlayNow, loadFailed]);

    if (loadFailed) {
        return (
            <div className="w-full min-w-0">
                <PostFeedMediaUnavailable />
            </div>
        );
    }

    const frameClassResolved = frameCls.includes('touch-manipulation')
        ? frameCls
        : `${frameCls} touch-manipulation`.trim();

    const defaultVideoCls = coverMode
        ? 'absolute inset-0 z-[1] h-full w-full object-cover'
        : /** Ancho completo: `w-auto` colapsaba el elemento hasta `loadedmetadata` y solo se veía el fondo negro. */
          `relative z-[1] mx-auto block h-auto w-full min-h-[120px] max-w-full object-contain ${containMaxHeightClass}`.trim();
    const videoClassName = (className || defaultVideoCls).trim();

    const formatTime = (time: number) => {
        if (isNaN(time)) return '0:00';
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        const el = videoRef.current;
        if (el) {
            const time = (Number(e.target.value) / 100) * duration;
            el.currentTime = time;
            setCurrentTime(time);
        }
    };

    const togglePlayUI = (e: React.MouseEvent) => {
        e.stopPropagation();
        const el = videoRef.current;
        if (!el) return;
        if (el.paused) {
            userPausedRef.current = false;
            void safePlay(el).catch(() => {});
        } else {
            userPausedRef.current = true;
            safePause(el);
        }
        resetControlsTimeout();
    };

    const toggleMuteUI = (e: React.MouseEvent) => {
        e.stopPropagation();
        const el = videoRef.current;
        if (!el) return;
        el.muted = !el.muted;
        if (!el.muted) {
            el.defaultMuted = false;
            userUnmutedRef.current = true;
        } else {
            userUnmutedRef.current = false;
        }
        resetControlsTimeout();
    };

    const toggleFullscreenUI = (e: React.MouseEvent) => {
        e.stopPropagation();
        const wrap = wrapRef.current;
        const video = videoRef.current as (HTMLVideoElement & {
            webkitEnterFullscreen?: () => void;
            webkitExitFullscreen?: () => void;
            webkitDisplayingFullscreen?: boolean;
        }) | null;
        if (!wrap || !video) return;

        const docAny = document as Document & {
            webkitFullscreenElement?: Element | null;
            webkitExitFullscreen?: () => Promise<void> | void;
        };
        const wrapAny = wrap as HTMLDivElement & {
            webkitRequestFullscreen?: () => Promise<void> | void;
        };

        const inFs =
            Boolean(document.fullscreenElement) ||
            Boolean(docAny.webkitFullscreenElement) ||
            Boolean(video.webkitDisplayingFullscreen);

        if (!inFs) {
            if (wrap.requestFullscreen) {
                wrap.requestFullscreen().catch(() => {
                    // iOS Safari fallback: fullscreen nativo del <video>.
                    if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
                });
            } else if (wrapAny.webkitRequestFullscreen) {
                try {
                    const r = wrapAny.webkitRequestFullscreen();
                    if (r && typeof (r as Promise<void>).catch === 'function') {
                        (r as Promise<void>).catch(() => {
                            if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
                        });
                    }
                } catch {
                    if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
                }
            } else if (video.webkitEnterFullscreen) {
                video.webkitEnterFullscreen();
            }
            setIsFullscreen(true);
        } else {
            if (document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
            } else if (docAny.webkitFullscreenElement && docAny.webkitExitFullscreen) {
                try {
                    const r = docAny.webkitExitFullscreen();
                    if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
                } catch {
                    /* noop */
                }
            } else if (video.webkitDisplayingFullscreen && video.webkitExitFullscreen) {
                try {
                    video.webkitExitFullscreen();
                } catch {
                    /* noop */
                }
            }
            setIsFullscreen(false);
        }
        resetControlsTimeout();
    };

    useEffect(() => {
        const el = videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
        if (!el) return;
        const syncFullscreenState = () => {
            const docAny = document as Document & { webkitFullscreenElement?: Element | null };
            setIsFullscreen(Boolean(document.fullscreenElement) || Boolean(docAny.webkitFullscreenElement) || Boolean(el.webkitDisplayingFullscreen));
        };
        document.addEventListener('fullscreenchange', syncFullscreenState);
        document.addEventListener('webkitfullscreenchange', syncFullscreenState as EventListener);
        el.addEventListener('webkitbeginfullscreen', syncFullscreenState as EventListener);
        el.addEventListener('webkitendfullscreen', syncFullscreenState as EventListener);
        return () => {
            document.removeEventListener('fullscreenchange', syncFullscreenState);
            document.removeEventListener('webkitfullscreenchange', syncFullscreenState as EventListener);
            el.removeEventListener('webkitbeginfullscreen', syncFullscreenState as EventListener);
            el.removeEventListener('webkitendfullscreen', syncFullscreenState as EventListener);
        };
    }, []);

    const handleCastUI = (e: React.MouseEvent | React.TouchEvent) => {
        e.stopPropagation();
        const el = videoRef.current as any;
        if (!el) return;
        setShowMoreMenu(false);

        // ── AirPlay (Safari / iOS) ── debe llamarse SINCRÓNICAMENTE en el evento de usuario
        if (el.webkitShowPlaybackTargetPicker) {
            el.webkitShowPlaybackTargetPicker();
            return;
        }

        // ── Chromecast (Chrome / Edge / Android) ── puede ser async
        if (el.remote) {
            void el.remote.prompt().catch(() => {
                alert('No se encontraron TVs o dispositivos Cast en tu red Wi-Fi, o cancelaste la conexión.');
            });
            return;
        }

        // ── Fallback: Share API (móvil sin Chromecast ni AirPlay) ──
        if (navigator.share) {
            const shareUrl = el.src || window.location.href;
            void navigator.share({ title: 'GoPocket Live', url: shareUrl }).catch(() => {});
            return;
        }

        alert('Compartir a TV no está soportado en tu navegador. Usa Chrome para Chromecast o Safari para AirPlay.');
    };

    return (
        <div 
            ref={wrapRef} 
            className={`${frameClassResolved} isolate group cursor-pointer`}
            onMouseMove={resetControlsTimeout}
            onTouchStart={() => { setShowControls(true); resetControlsTimeout(); }}
            onClick={togglePlayUI}
            onMouseLeave={() => isPlaying && setShowControls(false)}
        >
            <video
                ref={videoRef}
                src={videoSrcWithBuster(url, retryBuster)}
                poster={posterUrl || undefined}
                className={`pointer-events-none ${videoClassName}`.trim()}
                playsInline
                controls={false}
                loop
                preload="auto"
                aria-label={alt}
                onPlaying={() => setShowTapToPlay(false)}
                onError={(e) => {
                    const code = e.currentTarget.error?.code;
                    if (code === 3 || code === 4) {
                        clearDecodedOk(url);
                        if (skipTranscodeOverlayRef.current) {
                            setRetryBuster(String(Date.now()));
                            return;
                        }
                        isTranscodingRef.current = true;
                        setIsTranscoding(true);
                        setRetryBuster(String(Date.now()));
                    } else {
                        setLoadFailed(true);
                        onLoadError?.();
                    }
                }}
            />
            
            {/* Custom Overlay Controls */}
            {!isTranscoding && !loadFailed && (
                <div 
                    className={`absolute inset-0 z-20 flex flex-col justify-between transition-opacity duration-300 ${
                        showControls || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                >
                    {/* Top Bar */}
                    <div className="w-full h-24 bg-gradient-to-b from-black/70 via-black/30 to-transparent flex justify-between items-start p-3 transition-opacity">
                        {/* Logo / Branding */}
                        <div className="flex items-center gap-2 mt-0.5 ml-1 select-none pointer-events-none">
                            <div className="w-7 h-7 rounded-full bg-[#E91E63] flex items-center justify-center shadow-lg border border-[#E91E63]/50">
                                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                            </div>
                            <span className="text-white/95 font-black text-sm drop-shadow-md tracking-tight">
                                GoPocket <span className="text-[#E91E63]">Live</span>
                            </span>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 sm:gap-3 mr-10 pointer-events-auto">
                            {onCommentClick && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onCommentClick(); }}
                                className="p-2 text-white hover:text-pink-400 transition-colors bg-black/20 hover:bg-black/40 rounded-full backdrop-blur-md border border-white/10"
                                aria-label="Comentarios"
                            >
                                <MessageCircle className="w-5 h-5" />
                            </button>
                        )}
                        <button
                            onClick={handleCastUI}
                            className="p-2 text-white hover:text-pink-400 transition-colors bg-black/20 hover:bg-black/40 rounded-full backdrop-blur-md border border-white/10"
                            aria-label="Compartir a TV"
                        >
                            <Cast className="w-5 h-5" />
                        </button>
                        <div className="relative">
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowMoreMenu(!showMoreMenu); }}
                                className="p-2 text-white hover:text-pink-400 transition-colors bg-black/20 hover:bg-black/40 rounded-full backdrop-blur-md border border-white/10"
                                aria-label="Más opciones"
                            >
                                <MoreVertical className="w-5 h-5" />
                            </button>
                            {showMoreMenu && (
                                <div className="absolute right-0 top-full mt-2 w-48 bg-gray-900/95 backdrop-blur-md rounded-xl shadow-2xl border border-gray-800 py-1 z-30 overflow-hidden">
                                    {onDownloadClick && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setShowMoreMenu(false); onDownloadClick(); }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-200 hover:text-white hover:bg-gray-800 transition-colors text-left"
                                        >
                                            <Download className="w-4 h-4 text-white" />
                                            Descargar vídeo
                                        </button>
                                    )}
                                    {onShareClick && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setShowMoreMenu(false); onShareClick(); }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-200 hover:text-white hover:bg-gray-800 transition-colors text-left border-t border-gray-800"
                                        >
                                            <Share2 className="w-4 h-4 text-blue-400" />
                                            Compartir enlace
                                        </button>
                                    )}
                                    {onReportClick && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setShowMoreMenu(false); onReportClick(); }}
                                            className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-200 hover:text-white hover:bg-gray-800 transition-colors text-left ${(onDownloadClick || onShareClick) ? 'border-t border-gray-800' : ''}`}
                                        >
                                            <AlertTriangle className="w-4 h-4 text-orange-400" />
                                            Denunciar
                                        </button>
                                    )}
                                    {onBlockClick && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setShowMoreMenu(false); onBlockClick(); }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-200 hover:text-white hover:bg-gray-800 transition-colors text-left border-t border-gray-800"
                                        >
                                            <UserMinus className="w-4 h-4 text-red-400" />
                                            Bloquear usuario
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                        </div>
                    </div>

                    {/* Center Action (Big Play): clicable explícito; el `<video>` va con pointer-events-none para que el tap llegue al contenedor en móvil/WebKit. */}
                    <div className="flex flex-1 items-center justify-center pointer-events-none">
                        {!isPlaying && !showTapToPlay && (
                            <button
                                type="button"
                                className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white shadow-xl backdrop-blur-md transition-transform duration-200 scale-100 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E91E63]"
                                onClick={togglePlayUI}
                                aria-label="Reproducir"
                            >
                                <Play className="ml-1 h-8 w-8" fill="currentColor" aria-hidden />
                            </button>
                        )}
                    </div>

                    {/* Bottom Bar */}
                    <div 
                        className="w-full bg-gradient-to-t from-black/80 via-black/50 to-transparent px-4 pb-4 pt-12"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Scrubber */}
                        <div className="relative w-full h-1.5 bg-white/30 rounded-full mb-3 cursor-pointer group-hover:h-2 transition-all" onClick={(e) => e.stopPropagation()}>
                            <div 
                                className="absolute top-0 left-0 h-full bg-[#E91E63] rounded-full pointer-events-none shadow-[0_0_10px_rgba(233,30,99,0.5)]"
                                style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                            />
                            <input
                                type="range"
                                min="0"
                                max="100"
                                value={duration ? (currentTime / duration) * 100 : 0}
                                onChange={handleSeek}
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                        </div>
                        
                        {/* Controls Row */}
                        <div className="flex items-center justify-between text-white">
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={togglePlayUI} 
                                    className="hover:text-[#E91E63] transition-colors focus:outline-none"
                                    aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                                >
                                    {isPlaying ? <Pause className="w-6 h-6" fill="currentColor" /> : <Play className="w-6 h-6" fill="currentColor" />}
                                </button>
                                <button 
                                    onClick={toggleMuteUI} 
                                    className="hover:text-[#E91E63] transition-colors focus:outline-none"
                                    aria-label={isMuted ? 'Desilensar' : 'Silenciar'}
                                >
                                    {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                                </button>
                                <span className="text-xs font-medium tabular-nums opacity-90 drop-shadow-md">
                                    {formatTime(currentTime)} / {formatTime(duration)}
                                </span>
                            </div>
                            <button 
                                onClick={toggleFullscreenUI} 
                                className="hover:text-[#E91E63] transition-colors focus:outline-none"
                                aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                            >
                                {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showTapToPlay && !isTranscoding ? (
                <button
                    type="button"
                    className="absolute inset-0 z-[90] flex items-center justify-center bg-black/20 text-white text-sm font-bold touch-manipulation"
                    onClick={(ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        const el = videoRef.current;
                        if (!el) return;
                        attemptPlayNow(el);
                    }}
                    aria-label="Tocar para reproducir video"
                >
                    <div className="w-16 h-16 bg-[#E91E63]/90 backdrop-blur-md rounded-full flex items-center justify-center text-white scale-100 hover:scale-105 transition-transform duration-200 shadow-xl">
                        <Play className="w-8 h-8 ml-1" fill="currentColor" />
                    </div>
                </button>
            ) : null}

            {isTranscoding ? (
                <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-black/80 px-6 text-white shadow-inner">
                    <svg className="mb-3 h-8 w-8 shrink-0 animate-spin text-[#E91E63]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden>
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="mb-1 text-sm font-semibold tracking-wide">Procesando video…</span>
                    <p className="mb-4 max-w-xs text-center text-xs leading-snug text-white/75">
                        Preparando reproducción. Si tarda mucho, puede ser tu red o el formato del archivo; la barra es solo orientativa.
                    </p>
                    <div
                        className="relative h-2 w-full max-w-[240px] overflow-hidden rounded-full bg-white/15 shadow-inner"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(transcodeBarPct)}
                        aria-label="Progreso estimado de procesamiento del video"
                    >
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-[#E91E63] to-fuchsia-400 shadow-[0_0_14px_rgba(236,72,153,0.45)] transition-[width] duration-200 ease-out"
                            style={{ width: `${transcodeBarPct}%` }}
                        />
                    </div>
                    <span className="mt-2 tabular-nums text-[11px] font-medium text-white/55">
                        {Math.round(transcodeBarPct)}% aprox.
                    </span>
                    {showTranscodeDismissButton ? (
                        <button
                            type="button"
                            className="mt-5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 touch-manipulation"
                            onClick={(ev) => {
                                ev.preventDefault();
                                ev.stopPropagation();
                                dismissTranscodeOverlayManually();
                            }}
                        >
                            Ver sin esperar
                        </button>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
