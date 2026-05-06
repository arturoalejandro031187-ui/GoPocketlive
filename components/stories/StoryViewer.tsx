'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, Eye, Trash2, Loader2, Volume2, VolumeX } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';

interface StoryItem {
    id: string;
    mediaUrl: string;
    thumbnailUrl: string | null;
    mediaType: 'image' | 'video';
    durationSec: number | null;
    createdAt: string;
    expiresAt: string;
    viewed: boolean;
}

interface StoryViewerProps {
    stories: StoryItem[];
    userDisplayName: string;
    userAvatarUrl: string | null;
    avatarRingColor?: string | null;
    /** Usuario cuyas historias se están viendo (todas las slides son suyas) */
    authorUserId: string;
    /** Usuario logueado que mira el visor; si coincide con authorUserId puede borrar */
    viewerUserId: string | null;
    onClose: () => void;
    onStoryViewed?: (storyId: string) => void;
    /** Tras borrar en servidor (R2 + DB); el padre actualiza la lista o cierra */
    onStoryDeleted?: (storyId: string) => void;
}

const IMAGE_DURATION_MS = 5000;
const TRANSITION_MS = 300;

export function StoryViewer({
    stories,
    userDisplayName,
    userAvatarUrl,
    avatarRingColor,
    authorUserId,
    viewerUserId,
    onClose,
    onStoryViewed,
    onStoryDeleted,
}: StoryViewerProps) {
    const [currentIdx, setCurrentIdx] = useState(0);
    const [progress, setProgress] = useState(0);
    const [paused, setPaused] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [transitioning, setTransitioning] = useState(false);
    const [deleting, setDeleting] = useState(false);
    /** Autoplay con sonido está bloqueado en casi todos los navegadores → empezar en silencio y el usuario puede activar audio */
    const [videoSoundOn, setVideoSoundOn] = useState(false);

    const progressInterval = useRef<ReturnType<typeof setInterval> | null>(null);
    const startTime = useRef<number>(0);
    const elapsedAtPause = useRef<number>(0);
    /** Evita que pointerleave / pointerup reinicien el cronómetro si no hubo pausa real */
    const pausedRef = useRef(false);
    const videoRef = useRef<HTMLVideoElement>(null);

    /** Props del padre suelen ser funciones nuevas cada render → refs para no reiniciar el intervalo de progreso */
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const onStoryViewedRef = useRef(onStoryViewed);
    onStoryViewedRef.current = onStoryViewed;
    const onStoryDeletedRef = useRef(onStoryDeleted);
    onStoryDeletedRef.current = onStoryDeleted;
    const storiesRef = useRef(stories);
    storiesRef.current = stories;
    const currentIdxRef = useRef(currentIdx);
    currentIdxRef.current = currentIdx;

    const isOwner = Boolean(viewerUserId && viewerUserId === authorUserId);

    const current = stories[currentIdx];
    const totalMs = current?.mediaType === 'video'
        ? ((current.durationSec ?? 5) * 1000) + 500  // Video: duración real + 500ms margen
        : IMAGE_DURATION_MS;

    const clearTimer = () => {
        if (progressInterval.current) clearInterval(progressInterval.current);
    };

    const registerView = useCallback(async (storyId: string) => {
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session?.session?.access_token;
            if (!token) return;
            await fetch(`/api/stories/${storyId}/view`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            onStoryViewedRef.current?.(storyId);
        } catch { /* Silencioso */ }
    }, []);

    const goTo = useCallback((idx: number) => {
        const len = storiesRef.current.length;
        if (idx < 0) { onCloseRef.current(); return; }
        if (idx >= len) { onCloseRef.current(); return; }
        setTransitioning(true);
        clearTimer();
        setTimeout(() => {
            setCurrentIdx(idx);
            setProgress(0);
            setLoaded(false);
            setPaused(false);
            setVideoSoundOn(false);
            setTransitioning(false);
            elapsedAtPause.current = 0;
            pausedRef.current = false;
        }, TRANSITION_MS);
    }, []);

    const goNext = useCallback(() => goTo(currentIdxRef.current + 1), [goTo]);
    const goPrev = useCallback(() => goTo(currentIdxRef.current - 1), [goTo]);

    // Iniciar el timer de progreso
    const startProgress = useCallback(() => {
        if (!loaded || paused || transitioning) return;
        clearTimer();
        startTime.current = Date.now() - elapsedAtPause.current;

        progressInterval.current = setInterval(() => {
            const elapsed = Date.now() - startTime.current;
            const pct = Math.min((elapsed / totalMs) * 100, 100);
            setProgress(pct);
            if (elapsed >= totalMs) {
                clearTimer();
                goNext();
            }
        }, 50);
    }, [loaded, paused, transitioning, totalMs, goNext]);

    useEffect(() => {
        if (loaded && !paused && !transitioning) {
            startProgress();
        }
        return clearTimer;
    }, [startProgress, loaded, paused, transitioning]);

    const storiesIdsKey = stories.map(s => s.id).join('|');
    const skipStoriesSyncRef = useRef(true);
    useEffect(() => {
        if (stories.length === 0) {
            onCloseRef.current();
            return;
        }
        if (skipStoriesSyncRef.current) {
            skipStoriesSyncRef.current = false;
            return;
        }
        setCurrentIdx(i => Math.min(i, stories.length - 1));
        setProgress(0);
        setLoaded(false);
        setPaused(false);
        pausedRef.current = false;
        elapsedAtPause.current = 0;
        setVideoSoundOn(false);
        clearTimer();
    }, [storiesIdsKey, stories.length]);

    // Vídeo: forzar play tras cambiar slide (autoplay silenciado suele ser el único permitido)
    useEffect(() => {
        if (current?.mediaType !== 'video') return;
        const v = videoRef.current;
        if (!v) return;
        v.play().catch(() => {});
    }, [current?.id, current?.mediaType]);

    const handleDeleteCurrent = useCallback(async () => {
        const c = storiesRef.current[currentIdxRef.current];
        if (!c || !isOwner || deleting) return;
        if (!window.confirm('¿Eliminar esta historia? El archivo se borrará de almacenamiento y no se puede deshacer.')) return;
        setDeleting(true);
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session?.session?.access_token;
            if (!token) return;
            const res = await fetch(`/api/stories/${c.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                window.alert(typeof j?.error === 'string' ? j.error : 'No se pudo eliminar');
                return;
            }
            onStoryDeletedRef.current?.(c.id);
        } finally {
            setDeleting(false);
        }
    }, [isOwner, deleting]);

    // Registrar vista cuando se carga la historia (con pequeño delay)
    useEffect(() => {
        if (!loaded || !current?.id) return;
        const currentId = current.id;
        const t = setTimeout(() => registerView(currentId), 1000);
        return () => clearTimeout(t);
    }, [loaded, current?.id, registerView]);

    // Cerrar con Escape
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCloseRef.current();
            if (e.key === 'ArrowRight') goNext();
            if (e.key === 'ArrowLeft') goPrev();
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [goNext, goPrev]);

    // Manejo del tap / click en zonas del visor
    const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const third = rect.width / 3;
        if (x < third) goPrev();
        else goNext();
    };

    const handlePause = (e: React.PointerEvent) => {
        e.preventDefault();
        if (pausedRef.current) return;
        pausedRef.current = true;
        setPaused(true);
        elapsedAtPause.current = Date.now() - startTime.current;
        clearTimer();
        if (videoRef.current) videoRef.current.pause();
    };

    const handleResume = () => {
        if (!pausedRef.current) return;
        pausedRef.current = false;
        setPaused(false);
        if (videoRef.current) videoRef.current.play().catch(() => {});
        startProgress();
    };

    const timeAgo = (dateStr: string) => {
        const diff = Date.now() - new Date(dateStr).getTime();
        const h = Math.floor(diff / 3600000);
        if (h < 1) return `hace ${Math.floor(diff / 60000)}m`;
        return `hace ${h}h`;
    };

    return (
        <div className="fixed inset-0 z-[500] bg-black flex items-center justify-center">
            {/* Fondo difuso */}
            {current?.thumbnailUrl && (
                <div
                    className="absolute inset-0 bg-cover bg-center blur-2xl opacity-20 scale-110"
                    style={{ backgroundImage: `url(${current.thumbnailUrl})` }}
                />
            )}

            {/* Contenedor principal (max 430px ancho, 9:16) */}
            <div
                className="relative w-full max-w-[430px] h-full max-h-[900px] overflow-hidden bg-black select-none"
                style={{ aspectRatio: '9/16' }}
            >
                {/* ─── Barras de progreso ─────────────────────────── */}
                <div className="absolute top-0 inset-x-0 z-30 flex gap-1 px-3 pt-3">
                    {stories.map((s, i) => (
                        <div key={s.id} className="flex-1 h-[3px] rounded-full overflow-hidden bg-white/30">
                            <div
                                className="h-full bg-white rounded-full transition-none"
                                style={{ width: i < currentIdx ? '100%' : i === currentIdx ? `${progress}%` : '0%' }}
                            />
                        </div>
                    ))}
                </div>

                {/* ─── Header (avatar + nombre + tiempo) ─────────── */}
                <div className="absolute top-6 inset-x-0 z-30 flex items-center gap-3 px-3 pt-3">
                    <ProfileAvatarRingFrame
                        variant="storyViewer"
                        colorKey={normalizeAvatarRingColor(avatarRingColor)}
                        className="h-9 w-9 flex-shrink-0"
                    >
                        {userAvatarUrl ? (
                            <img src={userAvatarUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-400 to-purple-500 text-sm font-bold text-white">
                                {userDisplayName[0]}
                            </div>
                        )}
                    </ProfileAvatarRingFrame>
                    <div className="flex-1 min-w-0">
                        <p className="text-white font-bold text-sm drop-shadow truncate">{userDisplayName}</p>
                        <p className="text-white/60 text-xs">{current ? timeAgo(current.createdAt) : ''}</p>
                    </div>
                    {isOwner ? (
                        <button
                            type="button"
                            title="Eliminar historia"
                            disabled={deleting}
                            onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteCurrent();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-full bg-black/30 hover:bg-red-900/50 disabled:opacity-50 shrink-0"
                        >
                            {deleting ? (
                                <Loader2 className="w-4 h-4 text-white animate-spin" />
                            ) : (
                                <Trash2 className="w-4 h-4 text-white" />
                            )}
                        </button>
                    ) : null}
                    <button type="button" onClick={() => onCloseRef.current()} className="w-8 h-8 flex items-center justify-center rounded-full bg-black/30 shrink-0">
                        <X className="w-5 h-5 text-white" />
                    </button>
                </div>

                {/* ─── Área de media ────────────────────────────── */}
                <div
                    className={`absolute inset-0 transition-opacity duration-${TRANSITION_MS} ${transitioning ? 'opacity-0' : 'opacity-100'}`}
                    onPointerDown={handlePause}
                    onPointerUp={handleResume}
                    onPointerLeave={handleResume}
                    onClick={handleTap}
                >
                    {current?.mediaType === 'video' ? (
                        <video
                            key={current.id}
                            ref={videoRef}
                            src={current.mediaUrl}
                            poster={current.thumbnailUrl || undefined}
                            className="w-full h-full object-contain bg-black"
                            autoPlay
                            playsInline
                            muted={!videoSoundOn}
                            preload="auto"
                            onLoadedData={() => setLoaded(true)}
                            onCanPlay={() => setLoaded(true)}
                            onEnded={goNext}
                            onError={() => setLoaded(true)}
                        />
                    ) : (
                        <img
                            key={current?.id}
                            src={current?.mediaUrl}
                            alt=""
                            className="w-full h-full object-contain"
                            onLoad={() => setLoaded(true)}
                        />
                    )}

                    {/* Indicador de pausa */}
                    {paused && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-16 h-16 rounded-full bg-black/40 flex items-center justify-center">
                                <div className="w-5 h-10 border-l-4 border-r-4 border-white mr-1" />
                            </div>
                        </div>
                    )}
                </div>

                {/* ─── Flechas (misma visibilidad que en escritorio; táctil un poco más compacto) ─────────── */}
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); goPrev(); }}
                    className="absolute left-1.5 top-1/2 z-40 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 hover:bg-black/55 sm:left-2 sm:h-10 sm:w-10"
                >
                    <ChevronLeft className="h-5 w-5 text-white sm:h-6 sm:w-6" />
                </button>
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); goNext(); }}
                    className="absolute right-1.5 top-1/2 z-40 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 hover:bg-black/55 sm:right-2 sm:h-10 sm:w-10"
                >
                    <ChevronRight className="h-5 w-5 text-white sm:h-6 sm:w-6" />
                </button>

                {/* Contador de historia */}
                <div className="absolute bottom-8 inset-x-0 z-30 flex items-center justify-center gap-1">
                    <Eye className="w-3 h-3 text-white/50" />
                    <span className="text-white/50 text-xs">{currentIdx + 1} / {stories.length}</span>
                </div>

                {current?.mediaType === 'video' ? (
                    <button
                        type="button"
                        title={videoSoundOn ? 'Silenciar' : 'Activar sonido'}
                        className="absolute bottom-20 right-3 z-40 w-10 h-10 rounded-full bg-black/45 flex items-center justify-center border border-white/20 hover:bg-black/60"
                        onClick={(e) => {
                            e.stopPropagation();
                            setVideoSoundOn((v) => !v);
                            queueMicrotask(() => {
                                videoRef.current?.play().catch(() => {});
                            });
                        }}
                    >
                        {videoSoundOn ? (
                            <Volume2 className="w-5 h-5 text-white" />
                        ) : (
                            <VolumeX className="w-5 h-5 text-white" />
                        )}
                    </button>
                ) : null}
            </div>
        </div>
    );
}
