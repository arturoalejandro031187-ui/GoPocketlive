'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { MessageCircle, User, Heart, MousePointer, Eye, MessageSquare, Loader2, ChevronUp, Send } from 'lucide-react';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { AdCreativeMedia } from '@/components/social/AdCreativeMedia';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
/** Cada cuántas publicaciones del muro se inserta **un** anuncio (después de la N-ésima). Valor ~15–20. */
export const FEED_WALL_AD_INTERVAL_POSTS = 18;

const FEED_PROMO_TYPE_LABEL: Record<string, string> = {
    channel: 'Canal',
    social_post: 'Publicación',
    channel_video: 'Video',
    business: 'Negocio',
};

export interface FeedWallAd {
    id: string;
    title: string;
    subtitle?: string;
    caption?: string;
    content_url: string;
    target_url?: string;
    cta_text?: string;
    advertiser_name?: string;
    advertiser_id?: string;
    objective: string;
    frequency_mins: number;
    reaction_count?: number;
    comment_count?: number;
    liked_by_me?: boolean;
    promotion_subject?: string | null;
    promotion_ref?: string | null;
}

/**
 * Muro global: **un anuncio cada N publicaciones** (tras la N-ésima, 2N-ésima, …).
 * Rotación de campañas por `slot` cuando hay varias activas.
 */
export function feedWallAdAfterPostIndex(postIndex: number, ads: FeedWallAd[]): FeedWallAd | null {
    if (!ads.length) return null;
    const n = FEED_WALL_AD_INTERVAL_POSTS;
    if (n < 1) return null;
    if ((postIndex + 1) % n !== 0) return null;
    const slot = Math.floor((postIndex + 1) / n) - 1;
    return ads[slot % ads.length] ?? null;
}

type AdComment = {
    id: string;
    body: string;
    created_at: string;
    user_id: string;
    profiles?: Record<string, unknown> | null;
};

const OBJ_CTA: Record<string, { label: string; icon: React.ElementType }> = {
    impressions: { label: 'Ver más', icon: Eye },
    clicks: { label: 'Visitar', icon: MousePointer },
    profile_traffic: { label: 'Ver perfil', icon: User },
    messages: { label: 'Enviar mensaje', icon: MessageCircle },
    reactions: { label: '❤️ Reaccionar', icon: Heart },
};

export function FeedWallAdCard({
    ad,
    token,
    onHide,
    patchAd,
    trackImpression,
    trackClick,
}: {
    ad: FeedWallAd;
    token: string | null;
    onHide: () => void;
    patchAd: (id: string, patch: Partial<FeedWallAd>) => void;
    trackImpression: (id: string) => void;
    trackClick: (id: string) => void;
}) {
    const [showComments, setShowComments] = useState(false);
    const [comments, setComments] = useState<AdComment[]>([]);
    const [loadingComments, setLoadingComments] = useState(false);
    const [newComment, setNewComment] = useState('');
    const [commentUploading, setCommentUploading] = useState(false);

    useEffect(() => {
        void trackImpression(ad.id);
    }, [ad.id, trackImpression]);

    useEffect(() => {
        setShowComments(false);
        setComments([]);
        setNewComment('');
    }, [ad.id]);

    const handleLike = async () => {
        if (!token) return;
        const prevLiked = Boolean(ad.liked_by_me);
        const prevCount = ad.reaction_count ?? 0;
        patchAd(ad.id, {
            liked_by_me: !prevLiked,
            reaction_count: prevCount + (prevLiked ? -1 : 1),
        });
        try {
            const res = await fetch('/api/ads/engagement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: 'reaction_toggle', campaign_id: ad.id }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                patchAd(ad.id, { liked_by_me: prevLiked, reaction_count: prevCount });
                return;
            }
            const d = data as { liked?: boolean; reaction_count?: number };
            patchAd(ad.id, {
                liked_by_me: Boolean(d.liked),
                reaction_count: typeof d.reaction_count === 'number' ? d.reaction_count : prevCount + (d.liked ? 1 : -1),
            });
        } catch {
            patchAd(ad.id, { liked_by_me: prevLiked, reaction_count: prevCount });
        }
    };

    const loadComments = async () => {
        if (loadingComments) return;
        setLoadingComments(true);
        try {
            const res = await fetch(`/api/ads/engagement?campaign_id=${encodeURIComponent(ad.id)}`);
            const data = await res.json();
            setComments((data.comments as AdComment[]) || []);
        } finally {
            setLoadingComments(false);
        }
    };

    const toggleComments = () => {
        if (!showComments && comments.length === 0) void loadComments();
        setShowComments((p) => !p);
    };

    const submitComment = async () => {
        if (!token || !newComment.trim() || commentUploading) return;
        setCommentUploading(true);
        try {
            const res = await fetch('/api/ads/engagement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: 'comment', campaign_id: ad.id, body: newComment.trim() }),
            });
            const data = await res.json().catch(() => ({}));
            if ((data as { comment?: AdComment }).comment) {
                setComments((p) => [...p, (data as { comment: AdComment }).comment]);
                const cc = (data as { comment_count?: number }).comment_count;
                if (typeof cc === 'number') patchAd(ad.id, { comment_count: cc });
                else patchAd(ad.id, { comment_count: (ad.comment_count ?? 0) + 1 });
                setNewComment('');
            } else {
                alert((data as { error?: string }).error || 'No se pudo publicar el comentario');
            }
        } finally {
            setCommentUploading(false);
        }
    };

    const ctaConfig = OBJ_CTA[ad.objective] ?? OBJ_CTA.impressions;
    const CtaIcon = ctaConfig.icon;
    const ctaLabel = ad.cta_text || ctaConfig.label;
    const likeCount = ad.reaction_count ?? 0;
    const commentCount = ad.comment_count ?? 0;
    const liked = Boolean(ad.liked_by_me);

    return (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-purple-600 text-sm font-bold text-white">
                    {(ad.advertiser_name?.[0] ?? 'A').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-gray-900">{ad.advertiser_name ?? 'Anunciante'}</p>
                    <p className="text-xs font-medium text-gray-400">
                        Publicidad
                        {ad.promotion_subject && ad.promotion_subject !== 'creative' ? (
                            <span className="ml-1.5 rounded-md bg-pink-50 px-1.5 py-0.5 text-[9px] font-bold text-pink-600">
                                {FEED_PROMO_TYPE_LABEL[ad.promotion_subject] ?? ad.promotion_subject}
                            </span>
                        ) : null}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onHide}
                    className="rounded-full border border-gray-200 px-2 py-0.5 text-[10px] text-gray-400 transition-colors hover:text-gray-600"
                >
                    ✕ Ocultar
                </button>
            </div>

            {/* overflow-hidden: imagen/vídeo no puede “bajar” sobre el pie de texto (contain + flex a veces desbordaba). */}
            <div className="relative flex min-h-[11rem] max-h-[min(70vh,22rem)] w-full shrink-0 items-center justify-center overflow-hidden bg-gray-50 sm:min-h-[13rem] sm:max-h-[min(72vh,26rem)]">
                <AdCreativeMedia
                    url={ad.content_url}
                    alt={ad.title}
                    objectFit="contain"
                    className="h-full w-full max-h-full max-w-full"
                />
            </div>

            {ad.caption ? (
                <p className="border-t border-gray-100 bg-white px-4 py-3 text-sm leading-relaxed text-gray-800 [overflow-wrap:anywhere] whitespace-pre-wrap break-words">
                    {ad.caption}
                </p>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="text-sm font-bold leading-snug text-gray-900 [overflow-wrap:anywhere] break-words">{ad.title}</h4>
                    {ad.subtitle ? (
                        <p className="text-xs leading-relaxed text-gray-600 [overflow-wrap:anywhere] break-words">{ad.subtitle}</p>
                    ) : null}
                </div>
                {ad.target_url ? (
                    <a
                        href={ad.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackClick(ad.id)}
                        className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 self-stretch rounded-xl bg-pink-600 px-4 py-2.5 text-center text-xs font-bold text-white transition-colors hover:bg-pink-700 sm:w-auto sm:self-center"
                    >
                        <CtaIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words">{ctaLabel}</span>
                    </a>
                ) : (
                    <span className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 self-stretch rounded-xl bg-gray-100 px-4 py-2.5 text-center text-xs font-bold text-gray-600 sm:w-auto sm:self-center">
                        <CtaIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words">{ctaLabel}</span>
                    </span>
                )}
            </div>

            <div className="relative flex flex-wrap items-center gap-4 border-t border-gray-50 px-4 py-3">
                <button
                    type="button"
                    onClick={() => void handleLike()}
                    disabled={!token}
                    title={token ? undefined : 'Inicia sesión para reaccionar'}
                    className={`flex items-center gap-1.5 text-sm font-medium transition-all active:scale-95 disabled:opacity-40 ${liked ? 'text-red-500' : 'text-gray-500 hover:text-red-400'}`}
                >
                    <Heart className={`h-[18px] w-[18px] ${liked ? 'fill-red-500' : ''}`} />
                    <span>{likeCount}</span>
                </button>
                <button
                    type="button"
                    onClick={toggleComments}
                    className="flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-blue-500"
                >
                    <MessageSquare className="h-[18px] w-[18px]" />
                    <span>{commentCount}</span>
                </button>
                <div className="flex-1" />
                {showComments ? (
                    <button type="button" onClick={toggleComments} className="p-0.5 text-gray-300 hover:text-gray-500" aria-label="Cerrar comentarios">
                        <ChevronUp className="h-4 w-4" />
                    </button>
                ) : null}
            </div>

            {showComments && (
                <div className="border-t border-gray-50 bg-gray-50/50 px-4 pb-4">
                    {loadingComments && (
                        <p className="flex items-center justify-center gap-2 py-3 text-center text-xs text-gray-400">
                            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                        </p>
                    )}
                    <div className="space-y-3 py-3">
                        {comments.map((c) => {
                            const cName = publicProfileHeadlineName(
                                c.profiles as {
                                    first_name?: string | null;
                                    last_name?: string | null;
                                    full_name?: string | null;
                                    nickname?: string | null;
                                } | null,
                            );
                            const commentProfileHref = `/perfil/${encodeURIComponent(
                                String((c.profiles as { nickname?: string } | null)?.nickname?.replace(/^@+/, '') || c.user_id || ''),
                            )}`;
                            const av = (c.profiles as { avatar_url?: string } | null)?.avatar_url;
                            const initial = (cName[0] || 'U').toUpperCase();
                            return (
                                <div key={c.id} className="flex items-start gap-2">
                                    <Link
                                        href={commentProfileHref}
                                        className="mt-0.5 block shrink-0 transition-opacity hover:opacity-90"
                                        aria-label={`Perfil de ${cName}`}
                                    >
                                        <ProfileAvatarRingFrame
                                            variant="small"
                                            colorKey={normalizeAvatarRingColor((c.profiles as { avatar_ring_color?: string } | null)?.avatar_ring_color)}
                                            className="h-8 w-8"
                                        >
                                            {av ? (
                                                <img src={av} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                                            ) : (
                                                <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-gray-500">
                                                    {initial}
                                                </span>
                                            )}
                                        </ProfileAvatarRingFrame>
                                    </Link>
                                    <div className="min-w-0 flex-1 rounded-xl border border-gray-100 bg-white px-3 py-1.5 shadow-sm">
                                        <Link href={commentProfileHref} className="block truncate text-[11px] font-bold text-gray-700 hover:text-pink-600">
                                            {cName}
                                        </Link>
                                        <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-gray-800">{c.body}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {token ? (
                        <div className="flex items-end gap-2 pt-1">
                            <textarea
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                placeholder="Escribe un comentario…"
                                maxLength={500}
                                rows={2}
                                className="flex-1 resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-pink-200"
                            />
                            <button
                                type="button"
                                disabled={commentUploading || !newComment.trim()}
                                onClick={() => void submitComment()}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-600 text-white transition-colors hover:bg-pink-700 disabled:opacity-40"
                                aria-label="Enviar comentario"
                            >
                                {commentUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            </button>
                        </div>
                    ) : (
                        <p className="pt-2 text-xs text-gray-400">Inicia sesión para comentar.</p>
                    )}
                </div>
            )}
        </div>
    );
}

/** Carga anuncios `context=feed` y estado para intercalarlos en el muro (no apilados al inicio). */
export function useFeedWallAds(token: string | null) {
    const [ads, setAds] = useState<FeedWallAd[]>([]);
    const [hidden, setHidden] = useState<Record<string, boolean>>({});

    const loadAds = useCallback(async () => {
        try {
            const headers: HeadersInit = {};
            if (token) headers.Authorization = `Bearer ${token}`;
            const res = await fetch('/api/ads?context=feed', { headers });
            const data = await res.json();
            setAds(data.ads ?? []);
        } catch {
            /* noop */
        }
    }, [token]);

    useEffect(() => {
        void loadAds();
    }, [loadAds]);

    const patchAd = useCallback((id: string, patch: Partial<FeedWallAd>) => {
        setAds((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    }, []);

    const trackImpression = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'impression' }),
            });
        } catch {
            /* noop */
        }
    }, []);

    const trackClick = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'click' }),
            });
        } catch {
            /* noop */
        }
    }, []);

    const hideAd = useCallback((id: string) => {
        setHidden((h) => ({ ...h, [id]: true }));
    }, []);

    const visibleAds = useMemo(() => ads.filter((a) => !hidden[a.id]), [ads, hidden]);

    return { visibleAds, patchAd, trackImpression, trackClick, hideAd };
}
