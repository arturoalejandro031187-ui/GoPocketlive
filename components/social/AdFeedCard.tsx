'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { MessageCircle, User, Heart, MousePointer, Eye, MessageSquare, Loader2, ChevronUp, Send } from 'lucide-react';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';

interface Ad {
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
}

interface Props {
    className?: string;
    /** Número de anuncios a precachear (se rota entre ellos) */
    poolSize?: number;
    token?: string | null;
}

type AdComment = {
    id: string;
    body: string;
    created_at: string;
    user_id: string;
    profiles?: Record<string, unknown> | null;
};

const OBJ_CTA: Record<string, { label: string; icon: React.ElementType }> = {
    impressions:     { label: 'Ver más',           icon: Eye },
    clicks:          { label: 'Visitar',            icon: MousePointer },
    profile_traffic: { label: 'Ver perfil',         icon: User },
    messages:        { label: 'Enviar mensaje',     icon: MessageCircle },
    reactions:       { label: '❤️ Reaccionar',      icon: Heart },
};

export function AdFeedCard({ className = '', token = null }: Props) {
    const [ads, setAds]         = useState<Ad[]>([]);
    const [current, setCurrent] = useState(0);
    const [visible, setVisible] = useState(true);
    const timerRef              = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [showComments, setShowComments] = useState(false);
    const [comments, setComments] = useState<AdComment[]>([]);
    const [loadingComments, setLoadingComments] = useState(false);
    const [newComment, setNewComment] = useState('');
    const [commentUploading, setCommentUploading] = useState(false);

    const loadAds = useCallback(async () => {
        try {
            const headers: HeadersInit = {};
            if (token) headers['Authorization'] = `Bearer ${token}`;
            const res = await fetch('/api/ads?context=feed', { headers });
            const data = await res.json();
            setAds(data.ads ?? []);
        } catch { /* noop */ }
    }, [token]);

    useEffect(() => {
        void loadAds();
    }, [loadAds]);

    useEffect(() => {
        if (ads.length === 0) {
            setCurrent(0);
            return;
        }
        setCurrent(c => Math.min(c, ads.length - 1));
    }, [ads.length]);

    const ad = ads[current];
    const activeId = ad?.id;

    useEffect(() => {
        setShowComments(false);
        setComments([]);
        setNewComment('');
    }, [activeId]);

    // Auto-rotate
    useEffect(() => {
        if (ads.length <= 1) return;
        const freq = (ads[current]?.frequency_mins ?? 5) * 60 * 1000;
        timerRef.current = setTimeout(() => {
            setCurrent(p => (p + 1) % ads.length);
        }, freq);
        return () => { if (timerRef.current) clearTimeout(timerRef.current); };
    }, [ads, current]);

    const trackImpression = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'impression' }),
            });
        } catch { /* noop */ }
    }, []);

    const trackClick = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'click' }),
            });
        } catch { /* noop */ }
    }, []);

    useEffect(() => {
        if (!visible || !activeId) return;
        void trackImpression(activeId);
    }, [activeId, visible, trackImpression]);

    const patchAd = useCallback((id: string, patch: Partial<Ad>) => {
        setAds((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    }, []);

    const handleLike = async () => {
        if (!token || !activeId) return;
        const row = ads.find((a) => a.id === activeId);
        if (!row) return;
        const prevLiked = Boolean(row.liked_by_me);
        const prevCount = row.reaction_count ?? 0;
        patchAd(activeId, {
            liked_by_me: !prevLiked,
            reaction_count: prevCount + (prevLiked ? -1 : 1),
        });
        try {
            const res = await fetch('/api/ads/engagement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: 'reaction_toggle', campaign_id: activeId }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                patchAd(activeId, { liked_by_me: prevLiked, reaction_count: prevCount });
                return;
            }
            const d = data as { liked?: boolean; reaction_count?: number };
            patchAd(activeId, {
                liked_by_me: Boolean(d.liked),
                reaction_count: typeof d.reaction_count === 'number' ? d.reaction_count : prevCount + (d.liked ? 1 : -1),
            });
        } catch {
            patchAd(activeId, { liked_by_me: prevLiked, reaction_count: prevCount });
        }
    };

    const loadComments = async () => {
        if (!activeId || loadingComments) return;
        setLoadingComments(true);
        try {
            const res = await fetch(`/api/ads/engagement?campaign_id=${encodeURIComponent(activeId)}`);
            const data = await res.json();
            setComments((data.comments as AdComment[]) || []);
        } finally {
            setLoadingComments(false);
        }
    };

    const toggleComments = () => {
        if (!showComments && comments.length === 0 && activeId) void loadComments();
        setShowComments((p) => !p);
    };

    const submitComment = async () => {
        if (!token || !activeId || !newComment.trim() || commentUploading) return;
        setCommentUploading(true);
        try {
            const res = await fetch('/api/ads/engagement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: 'comment', campaign_id: activeId, body: newComment.trim() }),
            });
            const data = await res.json().catch(() => ({}));
            if ((data as { comment?: AdComment }).comment) {
                setComments((p) => [...p, (data as { comment: AdComment }).comment]);
                const cc = (data as { comment_count?: number }).comment_count;
                if (typeof cc === 'number') patchAd(activeId, { comment_count: cc });
                else {
                    setAds((prev) =>
                        prev.map((a) =>
                            a.id === activeId ? { ...a, comment_count: (a.comment_count ?? 0) + 1 } : a
                        )
                    );
                }
                setNewComment('');
            } else {
                alert((data as { error?: string }).error || 'No se pudo publicar el comentario');
            }
        } finally {
            setCommentUploading(false);
        }
    };

    if (!ad || !visible) return null;

    const ctaConfig = OBJ_CTA[ad.objective] ?? OBJ_CTA.impressions;
    const CtaIcon = ctaConfig.icon;
    const ctaLabel = ad.cta_text || ctaConfig.label;
    const likeCount = ad.reaction_count ?? 0;
    const commentCount = ad.comment_count ?? 0;
    const liked = Boolean(ad.liked_by_me);

    return (
        <div className={`bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm ${className}`}>
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                    {(ad.advertiser_name?.[0] ?? 'A').toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{ad.advertiser_name ?? 'Anunciante'}</p>
                    <p className="text-xs text-gray-400 font-medium">Publicidad</p>
                </div>
                <button
                    type="button"
                    onClick={() => setVisible(false)}
                    className="text-[10px] text-gray-400 hover:text-gray-600 border border-gray-200 rounded-full px-2 py-0.5 transition-colors">
                    ✕ Ocultar
                </button>
            </div>

            <div className="w-full aspect-square bg-gray-100 overflow-hidden">
                <img src={ad.content_url} alt={ad.title} className="w-full h-full object-cover" />
            </div>

            {ad.caption && (
                <p className="px-4 pt-3 pb-1 text-sm text-gray-700 leading-snug">{ad.caption}</p>
            )}

            <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h4 className="text-sm font-bold text-gray-900 truncate">{ad.title}</h4>
                    {ad.subtitle && <p className="text-xs text-gray-500 truncate">{ad.subtitle}</p>}
                </div>
                {ad.target_url ? (
                    <a
                        href={ad.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackClick(ad.id)}
                        className="flex items-center gap-1.5 bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex-shrink-0 transition-colors">
                        <CtaIcon className="w-3.5 h-3.5" />
                        {ctaLabel}
                    </a>
                ) : (
                    <span className="flex items-center gap-1.5 bg-gray-100 text-gray-600 text-xs font-bold px-4 py-2 rounded-xl flex-shrink-0">
                        <CtaIcon className="w-3.5 h-3.5" />
                        {ctaLabel}
                    </span>
                )}
            </div>

            <div className="flex items-center gap-4 px-4 py-3 border-t border-gray-50 flex-wrap relative">
                <button
                    type="button"
                    onClick={() => void handleLike()}
                    disabled={!token}
                    title={token ? undefined : 'Inicia sesión para reaccionar'}
                    className={`flex items-center gap-1.5 text-sm font-medium transition-all active:scale-95 disabled:opacity-40 ${liked ? 'text-red-500' : 'text-gray-500 hover:text-red-400'}`}
                >
                    <Heart className={`w-[18px] h-[18px] ${liked ? 'fill-red-500' : ''}`} />
                    <span>{likeCount}</span>
                </button>
                <button
                    type="button"
                    onClick={toggleComments}
                    className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-blue-500 transition-colors"
                >
                    <MessageSquare className="w-[18px] h-[18px]" />
                    <span>{commentCount}</span>
                </button>
                <div className="flex-1" />
                {showComments ? (
                    <button
                        type="button"
                        onClick={toggleComments}
                        className="p-0.5 text-gray-300 hover:text-gray-500"
                        aria-label="Cerrar comentarios"
                    >
                        <ChevronUp className="w-4 h-4" />
                    </button>
                ) : null}
            </div>

            {showComments && (
                <div className="border-t border-gray-50 px-4 pb-4 bg-gray-50/50">
                    {loadingComments && (
                        <p className="text-xs text-gray-400 py-3 text-center flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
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
                                } | null
                            );
                            const commentProfileHref = `/perfil/${encodeURIComponent(
                                String((c.profiles as { nickname?: string } | null)?.nickname?.replace(/^@+/, '') || c.user_id || '')
                            )}`;
                            const av = (c.profiles as { avatar_url?: string } | null)?.avatar_url;
                            const initial = (cName[0] || 'U').toUpperCase();
                            return (
                                <div key={c.id} className="flex items-start gap-2">
                                    <Link
                                        href={commentProfileHref}
                                        className="mt-0.5 shrink-0 block hover:opacity-90 transition-opacity"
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
                                        <Link
                                            href={commentProfileHref}
                                            className="block truncate text-[11px] font-bold text-gray-700 hover:text-pink-600"
                                        >
                                            {cName}
                                        </Link>
                                        <p className="text-xs text-gray-800 whitespace-pre-wrap break-words mt-0.5">{c.body}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {token ? (
                        <div className="flex gap-2 items-end pt-1">
                            <textarea
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                placeholder="Escribe un comentario…"
                                maxLength={500}
                                rows={2}
                                className="flex-1 text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-pink-200"
                            />
                            <button
                                type="button"
                                disabled={commentUploading || !newComment.trim()}
                                onClick={() => void submitComment()}
                                className="shrink-0 h-10 w-10 rounded-xl bg-pink-600 text-white flex items-center justify-center disabled:opacity-40 hover:bg-pink-700 transition-colors"
                                aria-label="Enviar comentario"
                            >
                                {commentUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            </button>
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400 pt-2">Inicia sesión para comentar.</p>
                    )}
                </div>
            )}
        </div>
    );
}
