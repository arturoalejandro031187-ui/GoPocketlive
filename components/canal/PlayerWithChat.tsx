'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import {
    Clock,
    Database,
    Gift,
    Heart,
    MessageSquare,
    Send,
    Share2,
    Loader2,
    ThumbsDown,
    MoreVertical,
    Smile,
    Eye,
    Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmojiPicker } from '@/components/EmojiPicker';
import { recordUserVideoPlay, recordUserVideoView } from '@/lib/storage/videoStatsClient';

function formatBytes(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) {
        v /= 1024;
        i++;
    }
    const dec = i >= 4 && v < 100 ? 1 : i >= 3 ? 2 : 1;
    return `${v < 10 && i > 0 ? v.toFixed(dec) : Math.round(v)} ${u[i]}`;
}

function timeAgo(dateStr: string): string {
    const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'Hace un momento';
    if (diff < 3600) return `Hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `Hace ${Math.floor(diff / 3600)} h`;
    if (diff < 604800) return `Hace ${Math.floor(diff / 86400)} días`;
    return new Date(dateStr).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

export interface PlayerWithChatSelected {
    id: string;
    title: string | null;
    public_url: string;
    bytes: number;
    content_type: string | null;
    created_at: string;
    description?: string | null;
    thumbnail_url?: string | null;
    like_count?: number | null;
    view_count?: number | null;
    play_count?: number | null;
}

export type VideoBarReaction = 'smile' | 'dislike' | 'heart';

export interface PlayerWithChatProps {
    selected: PlayerWithChatSelected;
    /** Contadores y reacción del usuario en la barra del video */
    videoReactions: {
        smile_count: number;
        dislike_count: number;
        heart_count: number;
        my_reaction: VideoBarReaction | null;
    };
    videoReactionBusy: boolean;
    setVideoReaction: (r: VideoBarReaction) => void;
    token: string | null;
    shareSelected: () => void;
    /** Abre el panel de donación GoCoins (canal o post vinculado). */
    onOpenGiftPanel: () => void;
    /** Si es false, oculta Regalar (p. ej. eres el dueño del vídeo). Por defecto true. */
    showRegalar?: boolean;
    currentUserProfile?: CurrentUserProfile | null;
    channelBranding?: {
        name: string;
        avatar_url: string | null;
        owner_id: string;
    };
    /** Tras registrar vista/reproducción (almacén) */
    onVideoStatsUpdate?: (fileId: string, counts: { view_count: number; play_count: number }) => void;
}

interface Comment {
    id: string;
    body: string;
    created_at: string;
    user_id: string;
    profiles?: {
        full_name?: string | null;
        nickname?: string | null;
        avatar_url?: string | null;
        avatar_ring_color?: string | null;
    } | null;
    smile_count?: number;
    dislike_count?: number;
    heart_count?: number;
    my_reaction?: 'smile' | 'dislike' | 'heart' | null;
}

export interface CurrentUserProfile {
    id: string;
    nickname?: string | null;
    full_name?: string | null;
    avatar_url?: string | null;
}

/** Reproductor con diseño profesional estilo YouTube (Módulo de comentarios refinado). */
export function PlayerWithChat({
    selected,
    videoReactions,
    videoReactionBusy,
    setVideoReaction,
    token,
    shareSelected,
    onOpenGiftPanel,
    showRegalar = true,
    currentUserProfile,
    channelBranding,
    onVideoStatsUpdate,
}: PlayerWithChatProps) {
    const [comments, setComments] = useState<Comment[]>([]);
    const [loadingComments, setLoadingComments] = useState(false);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [reactingCommentId, setReactingCommentId] = useState<string | null>(null);
    const [inputFocused, setInputFocused] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const viewSentRef = useRef(false);
    const [displayStats, setDisplayStats] = useState({
        v: selected.view_count ?? 0,
        p: selected.play_count ?? 0,
    });

    useEffect(() => {
        viewSentRef.current = false;
        setDisplayStats({ v: selected.view_count ?? 0, p: selected.play_count ?? 0 });
    }, [selected.id, selected.view_count, selected.play_count]);

    const applyVideoStats = useCallback(
        (c: { view_count: number; play_count: number }) => {
            setDisplayStats({ v: c.view_count, p: c.play_count });
            onVideoStatsUpdate?.(selected.id, c);
        },
        [selected.id, onVideoStatsUpdate],
    );

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        const onPlay = () => {
            void recordUserVideoPlay({ fileId: selected.id }).then((p) => {
                if (p) applyVideoStats(p);
            });
        };
        el.addEventListener('play', onPlay);
        const obs = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (!entry?.isIntersecting || entry.intersectionRatio < 0.32) {
                    if (viewTimerRef.current) {
                        clearTimeout(viewTimerRef.current);
                        viewTimerRef.current = null;
                    }
                    return;
                }
                if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
                viewTimerRef.current = setTimeout(() => {
                    if (viewSentRef.current) return;
                    viewSentRef.current = true;
                    void recordUserVideoView({ fileId: selected.id }).then((p) => {
                        if (p) applyVideoStats(p);
                    });
                }, 1000);
            },
            { threshold: [0, 0.25, 0.5, 1], rootMargin: '0px 0px -10% 0px' },
        );
        obs.observe(el);
        return () => {
            el.removeEventListener('play', onPlay);
            obs.disconnect();
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
        };
    }, [selected.id, applyVideoStats]);

    const loadComments = useCallback(async () => {
        if (!selected.id) return;
        setLoadingComments(true);
        try {
            const res = await fetch(`/api/storage/video/${selected.id}/comments`);
            const data = await res.json();
            if (res.ok) setComments(data.comments || []);
        } catch (e) {
            console.error('Error cargando comentarios:', e);
        } finally {
            setLoadingComments(false);
        }
    }, [selected.id]);

    useEffect(() => {
        void loadComments();
    }, [loadComments]);

    // ── Realtime Subscription ────────────────────────────────────────
    useEffect(() => {
        if (!selected.id) return;

        const channel = supabaseLiveBrowser
            .channel(`video_comments:${selected.id}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'user_video_file_comments',
                    filter: `file_id=eq.${selected.id}`,
                },
                async (payload) => {
                    const newComment = payload.new as any;
                    
                    // Evitar duplicados si somos los que enviamos (ya se añadió en sendComment)
                    setComments((prev) => {
                        if (prev.some(c => c.id === newComment.id)) return prev;
                        
                        // Si no está, lo añadimos (sin perfil temporalmente o fetch profile)
                        // Para "The Architect" style, intentamos fetch rápido del perfil
                        void (async () => {
                            const pRes = await fetch(`/api/profile?userId=${newComment.user_id}`);
                            const pData = await pRes.json().catch(() => ({}));
                            const profile = pData.profile || null;
                            
                            setComments(current => current.map(c => 
                                c.id === newComment.id ? { ...c, profiles: profile } : c
                            ));
                        })();

                        return [...prev, { ...newComment, profiles: null }];
                    });
                }
            )
            .subscribe();

        return () => {
            void supabaseLiveBrowser.removeChannel(channel);
        };
    }, [selected.id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [comments]);

    async function sendComment() {
        const text = draft.trim();
        if (!text || !token || sending) return;
        setSending(true);
        try {
            const res = await fetch(`/api/storage/video/${selected.id}/comments`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ text }),
            });
            const data = await res.json();
            if (res.ok && data.comment) {
                setComments((prev) => [...prev, data.comment]);
                setDraft('');
                setInputFocused(false);
            } else {
                toast.error(data.error || 'Error al comentar');
            }
        } catch (e) {
            toast.error('Error de conexión');
        } finally {
            setSending(false);
        }
    }

    async function reactToComment(commentId: string, reaction: 'smile' | 'dislike' | 'heart') {
        if (!token) {
            toast.error('Inicia sesión para reaccionar.');
            return;
        }
        setReactingCommentId(commentId);
        try {
            const res = await fetch(`/api/storage/video/${selected.id}/comments/${commentId}/reaction`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ reaction }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast.error(data.error || 'No se pudo reaccionar');
                return;
            }
            setComments((prev) =>
                prev.map((c) =>
                    c.id === commentId
                        ? {
                              ...c,
                              smile_count: Number(data.smile_count) || 0,
                              dislike_count: Number(data.dislike_count) || 0,
                              heart_count: Number(data.heart_count) || 0,
                              my_reaction: (data.my_reaction as Comment['my_reaction']) ?? null,
                          }
                        : c,
                ),
            );
        } finally {
            setReactingCommentId(null);
        }
    }

    function replicarComment(displayName: string) {
        const label = displayName.replace(/^@+/, '').trim();
        const mention = `@${label} `;
        setDraft((prev) => (prev.startsWith(mention) ? prev : `${mention}${prev}`));
        setInputFocused(true);
    }

    return (
        <div className="relative mb-12 w-full min-w-0 max-w-full font-sans">
            {/*
              Grid: en móvil el orden visual es vídeo → comentarios → ficha (antes el chat quedaba bajo toda la ficha).
              En lg: columna 1 = vídeo + ficha; columna 2 = comentarios (sticky, con scroll propio si hace falta).
            */}
            <div className="grid w-full min-w-0 grid-cols-1 gap-8">
                {/* 1. REPRODUCTOR */}
                <div className="min-w-0">
                    <div className="relative rounded-xl overflow-hidden bg-black shadow-lg">
                        <div className="relative w-full aspect-video">
                            <video
                                ref={videoRef}
                                key={selected.id}
                                src={selected.public_url}
                                controls
                                className="w-full h-full object-contain"
                                poster={selected.thumbnail_url || undefined}
                            />
                        </div>
                    </div>
                </div>

                {/* 2. COMENTARIOS (mismo orden DOM que en móvil: justo bajo el vídeo) */}
                <section
                    className="min-w-0 w-full rounded-xl border border-gray-200 bg-white p-4 shadow-sm lg:sticky lg:top-6 lg:z-10 lg:p-5"
                    aria-label="Comentarios del vídeo"
                >
                
                {/* Header: Totales (Estilo YouTube) */}
                <div className="flex items-center gap-6 mb-6 px-1">
                    <h4 className="text-lg font-bold text-gray-900">{comments.length} comentarios</h4>
                    <button className="flex items-center gap-2 text-sm font-bold text-gray-900 uppercase tracking-tight">
                        <Database className="w-4 h-4" /> Ordenar por
                    </button>
                </div>

                {/* Input de comentarios (YouTube Style - Underline focused) */}
                <div className="flex gap-4 mb-8 px-1">
                    <div className="w-10 h-10 rounded-full bg-gray-100 shrink-0 overflow-hidden border border-gray-100 shadow-sm flex items-center justify-center">
                        {currentUserProfile?.id === channelBranding?.owner_id && channelBranding?.avatar_url ? (
                            <img src={channelBranding.avatar_url} className="w-full h-full object-cover" alt="" title={channelBranding.name} />
                        ) : currentUserProfile?.avatar_url ? (
                            <img src={currentUserProfile.avatar_url} className="w-full h-full object-cover" alt="" />
                        ) : (
                            <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-400 font-bold text-xs">
                                {currentUserProfile?.nickname?.[0] || currentUserProfile?.full_name?.[0] || '?'}
                            </div>
                        )}
                    </div>
                    <div className="flex-1">
                        {inputFocused && currentUserProfile && (
                            <p className="text-[10px] font-bold text-gray-400 mb-1 animate-in fade-in duration-300">
                                Comentando como <span className="text-gray-900">
                                    {currentUserProfile.id === channelBranding?.owner_id 
                                        ? channelBranding.name 
                                        : `@${currentUserProfile.nickname || currentUserProfile.full_name}`}
                                </span>
                            </p>
                        )}
                        <input
                            type="text"
                            value={draft}
                            onFocus={() => setInputFocused(true)}
                            disabled={!token || sending}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void sendComment();
                                }
                            }}
                            placeholder="Añade un comentario..."
                            className="w-full bg-transparent border-b border-gray-300 py-1 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:border-black transition-all duration-300 disabled:opacity-50"
                        />
                        {(inputFocused || draft.trim()) && (
                            <div className="mt-3 flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-300">
                                <EmojiPicker 
                                    onEmojiSelect={(emoji) => setDraft(prev => prev + emoji)}
                                    className="relative"
                                />
                                
                                <div className="flex gap-3">
                                    <button 
                                        onClick={() => { setDraft(''); setInputFocused(false); }}
                                        className="h-10 px-4 rounded-full text-sm font-bold text-gray-600 hover:bg-gray-100 transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        onClick={() => void sendComment()}
                                        disabled={!draft.trim() || sending}
                                        className="h-10 px-5 rounded-full bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 transition-colors shadow-sm"
                                    >
                                        Comentar
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Lista de comentarios (Limpia, Sin burbujas) */}
                <div className="grow space-y-6">
                    {loadingComments ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-4 text-gray-300">
                            <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                    ) : comments.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-gray-400">
                            <MessageSquare className="h-12 w-12 opacity-60" aria-hidden />
                            <p className="text-sm font-medium text-gray-500">Aún no hay comentarios</p>
                        </div>
                    ) : (
                        comments.map((c) => {
                            const name = c.profiles?.nickname || c.profiles?.full_name || 'Usuario';
                            return (
                                <div key={c.id} className="flex gap-4 group">
                                    {/* Avatar circular */}
                                    <div className="w-10 h-10 rounded-full shrink-0 bg-gray-100 overflow-hidden shadow-sm flex items-center justify-center border border-gray-50">
                                        {c.user_id === channelBranding?.owner_id && channelBranding?.avatar_url ? (
                                            <img src={channelBranding.avatar_url} className="w-full h-full object-cover" alt="" title={channelBranding.name} />
                                        ) : c.profiles?.avatar_url ? (
                                            <img src={c.profiles.avatar_url} className="w-full h-full object-cover" alt="" />
                                        ) : (
                                            <span className="font-bold text-xs text-gray-300">{name[0]}</span>
                                        )}
                                    </div>

                                    {/* Contenido (Text-only, High contrast) */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[13px] font-bold text-gray-900 tracking-tight">
                                                {c.user_id === channelBranding?.owner_id 
                                                    ? channelBranding.name 
                                                    : `@${name}`}
                                            </span>
                                            <span className="text-[11px] text-gray-500 font-medium">{timeAgo(c.created_at)}</span>
                                        </div>
                                        <p className="text-sm text-gray-900 leading-normal break-words mb-2">
                                            {c.body}
                                        </p>
                                        
                                        {/* Acciones de comentario (YouTube Style Icons) */}
                                        <div className="inline-flex items-center rounded-full bg-gray-50 border border-gray-200 overflow-hidden">
                                            <button
                                                type="button"
                                                onClick={() => void reactToComment(c.id, 'smile')}
                                                disabled={reactingCommentId === c.id}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border-r border-gray-200 transition-colors ${
                                                    c.my_reaction === 'smile' ? 'text-blue-600' : 'text-slate-700 hover:text-slate-900'
                                                }`}
                                                title="Me gusta"
                                            >
                                                <Smile className="w-4 h-4" />
                                                <span>{c.smile_count || 0}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void reactToComment(c.id, 'dislike')}
                                                disabled={reactingCommentId === c.id}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border-r border-gray-200 transition-colors ${
                                                    c.my_reaction === 'dislike' ? 'text-slate-900' : 'text-slate-700 hover:text-slate-900'
                                                }`}
                                                title="No me gusta"
                                            >
                                                <ThumbsDown className="w-4 h-4" />
                                                <span>{c.dislike_count || 0}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void reactToComment(c.id, 'heart')}
                                                disabled={reactingCommentId === c.id}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold transition-colors ${
                                                    c.my_reaction === 'heart' ? 'text-pink-600' : 'text-pink-500 hover:text-pink-600'
                                                }`}
                                                title="Me encanta"
                                            >
                                                <Heart className="w-4 h-4" />
                                                <span>{c.heart_count || 0}</span>
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-4 text-gray-500">
                                            <button
                                                type="button"
                                                onClick={() => replicarComment(name)}
                                                className="text-[11px] font-bold hover:text-black transition-colors"
                                            >
                                                Replicar
                                            </button>
                                            <button className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                                                <MoreVertical className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                    <div ref={messagesEndRef} />
                </div>
                </section>

                {/* 3. FICHA: título, acciones y descripción (en móvil va después de comentarios; en desktop columna 1 fila 2) */}
                <div className="min-w-0 space-y-4 pt-2">
                    <h1 className="text-xl font-bold leading-tight text-gray-900 md:text-2xl">
                        {selected.title || 'Sin título'}
                    </h1>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-100 border border-gray-200">
                                {channelBranding?.avatar_url ? (
                                    <img src={channelBranding.avatar_url} alt="" className="h-full w-full object-cover" />
                                ) : (
                                    <div className="h-full w-full flex items-center justify-center text-gray-400">
                                        <User className="w-5 h-5" />
                                    </div>
                                )}
                            </div>
                            <div>
                                <p className="text-sm font-bold leading-none text-gray-900">
                                    {channelBranding?.name || 'Canal'}
                                </p>
                                <p className="mt-1 text-[11px] font-medium text-gray-500">Video Channel</p>
                            </div>
                            {showRegalar && (
                                <button
                                    type="button"
                                    onClick={onOpenGiftPanel}
                                    disabled={!token}
                                    className="ml-2 h-9 rounded-full bg-black px-4 text-xs font-bold text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
                                >
                                    Donar
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="flex items-center overflow-hidden rounded-full bg-gray-100">
                                <button
                                    type="button"
                                    onClick={() => setVideoReaction('smile')}
                                    disabled={videoReactionBusy}
                                    className={`flex h-10 items-center gap-2 border-r border-gray-300 px-5 transition-colors ${
                                        videoReactions.my_reaction === 'smile'
                                            ? 'text-blue-700'
                                            : 'text-gray-700 hover:text-gray-900'
                                    }`}
                                    title="Me gusta"
                                >
                                    {videoReactionBusy ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Smile className="h-5 w-5" />
                                    )}
                                    <span className="text-[13px] font-bold">{videoReactions.smile_count || 0}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setVideoReaction('dislike')}
                                    disabled={videoReactionBusy}
                                    className={`flex h-10 items-center gap-2 border-r border-gray-300 px-5 transition-colors ${
                                        videoReactions.my_reaction === 'dislike'
                                            ? 'text-slate-900'
                                            : 'text-gray-700 hover:text-gray-900'
                                    }`}
                                    title="No me gusta"
                                >
                                    <ThumbsDown className="h-5 w-5" />
                                    <span className="text-[13px] font-bold">{videoReactions.dislike_count || 0}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setVideoReaction('heart')}
                                    disabled={videoReactionBusy}
                                    className={`flex h-10 items-center gap-2 px-5 transition-colors ${
                                        videoReactions.my_reaction === 'heart'
                                            ? 'text-pink-600'
                                            : 'text-pink-600 hover:text-pink-700'
                                    }`}
                                    title="Me encanta"
                                >
                                    <Heart className="h-5 w-5" />
                                    <span className="text-[13px] font-bold">{videoReactions.heart_count || 0}</span>
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={shareSelected}
                                className="flex h-10 items-center gap-2 rounded-full bg-gray-100 px-4 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-200"
                            >
                                <Share2 className="h-4 w-4" />
                                Compartir
                            </button>
                        </div>
                    </div>

                    <div className="rounded-xl bg-gray-100 p-4 transition-colors hover:bg-gray-200/60">
                        <div className="mb-2 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-black text-gray-800">
                            <span>{timeAgo(selected.created_at)}</span>
                            <span>{formatBytes(selected.bytes)}</span>
                            <span className="inline-flex items-center gap-1 text-gray-700" title="Vistas (sesión)">
                                <Eye className="w-3.5 h-3.5 opacity-80" aria-hidden />
                                {displayStats.v.toLocaleString('es-MX')} vistas
                            </span>
                            <span className="inline-flex items-center gap-1 text-gray-700" title="Inicios de reproducción">
                                <Play className="w-3.5 h-3.5 opacity-80" aria-hidden />
                                {displayStats.p.toLocaleString('es-MX')} reproducciones
                            </span>
                            <span className="font-medium opacity-50">#gopocket</span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm font-normal leading-relaxed text-gray-900">
                            {selected.description || 'Sin descripción disponible.'}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
