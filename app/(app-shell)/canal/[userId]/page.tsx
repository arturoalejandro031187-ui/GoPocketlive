'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import {
    Loader2,
    Film,
    Volume2,
    Database,
    Play,
    Clock,
    Heart,
    Search,
    User,
    Link2,
    ExternalLink,
    Gift,
    Share2,
    MessageCircle,
    Sparkles,
    Lock,
    CheckCircle,
    Crown,
    X,
    UserPlus,
    UserCheck,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { clampCoverFocal } from '@/components/social/ProfileSocialCoverBanner';
import { setActingCreatorChannel } from '@/lib/social/creatorChannelActingStorage';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { PlayerWithChat } from '@/components/canal/PlayerWithChat';
import { LiveChat } from '@/components/canal/LiveChat';
import PostGiftPanel from '@/components/social/PostGiftPanel';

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

interface VideoFileRow {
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
    visibility?: string | null;
}

interface OwnerPublic {
    id: string;
    nickname: string;
    full_name: string;
    avatar_url: string | null;
    canal_name: string | null;
    canal_avatar_url: string | null;
    canal_cover_url: string | null;
    canal_cover_focal_x: number;
    canal_cover_focal_y: number;
    // Suscripción
    subscription_mode?: string | null;
    canal_subscription_price_daily?: number | null;
    canal_subscription_price_weekly?: number | null;
    canal_subscription_price_monthly?: number | null;
    canal_subscription_price_six_months?: number | null;
    canal_subscription_benefits?: string | null;
}

function isAudioMedia(ct: string | null, url: string): boolean {
    const c = (ct || '').toLowerCase();
    if (c.startsWith('audio/')) return true;
    if (/\.(mp3|m4a|aac|wav|flac|opus|ogg)(\?|#|$)/i.test(url) && !/\.ogv(\?|#|$)/i.test(url)) return true;
    return false;
}

export default function CanalPublicPage() {
    const params = useParams<{ userId: string }>();
    const userId = typeof params?.userId === 'string' ? params.userId : '';
    const { activeBusinessProfile, switchProfile } = useBusinessProfile();

    const [token, setToken] = useState<string | null>(null);
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [owner, setOwner] = useState<OwnerPublic | null>(null);
    const [files, setFiles] = useState<VideoFileRow[]>([]);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [videoReactions, setVideoReactions] = useState<{
        smile_count: number;
        dislike_count: number;
        heart_count: number;
        my_reaction: 'smile' | 'dislike' | 'heart' | null;
    }>({ smile_count: 0, dislike_count: 0, heart_count: 0, my_reaction: null });
    const [videoReactionBusy, setVideoReactionBusy] = useState(false);
    const [giftPanelOpen, setGiftPanelOpen] = useState(false);
    /** Regalo abierto desde la barra bajo la portada (usa el primer archivo del canal). */
    const [giftFromBar, setGiftFromBar] = useState(false);
    const [giftPostId, setGiftPostId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    type FilterTab = 'todos' | 'videos' | 'audios' | 'recientes' | 'pesados';
    const [activeFilter, setActiveFilter] = useState<FilterTab>('todos');

    // ── Suscripción al Canal ───────────────────────────────────
    const [isSubscriber, setIsSubscriber] = useState(false);
    const [subExpiresAt, setSubExpiresAt] = useState<string | null>(null);
    const [subscribing, setSubscribing] = useState(false);
    const [subModalOpen, setSubModalOpen] = useState(false);
    const [subSelectedPeriod, setSubSelectedPeriod] = useState<'daily'|'weekly'|'monthly'|'six_months'>('monthly');
    /** UUID de fila creator_channels (API pública); usado para chat/suscripción por canal. */
    const [resolvedChannelId, setResolvedChannelId] = useState<string | null>(null);
    const [resolvedChannelSlug, setResolvedChannelSlug] = useState<string | null>(null);

    /** Seguidores solo de este canal (`channel_follows`); no mezcla con perfil ni empresa. */
    const [channelFollowers, setChannelFollowers] = useState(0);
    const [channelFollowing, setChannelFollowing] = useState(false);
    const [channelFollowBusy, setChannelFollowBusy] = useState(false);

    const channelTitle = useMemo(() => {
        if (!owner) return '';
        // Priorizar nombre de marca/canal
        if (owner.canal_name?.trim()) return owner.canal_name.trim();

        const nick = owner.nickname?.replace(/^@+/, '').trim();
        if (nick) return `@${nick}`;
        return owner.full_name?.trim() || 'Canal';
    }, [owner]);

    const isOwnerViewer = useMemo(
        () =>
            Boolean(
                viewerId &&
                    (owner ? viewerId === owner.id : viewerId.toLowerCase() === userId.toLowerCase()),
            ),
        [viewerId, owner, userId],
    );

    const firstGiftableFileId = useMemo(() => {
        const v = files.find((f) => !isAudioMedia(f.content_type, f.public_url));
        return v?.id ?? files[0]?.id ?? null;
    }, [files]);

    const selected = useMemo(() => files.find((f) => f.id === selectedId) ?? null, [files, selectedId]);

    const effectiveGiftFileId = useMemo(() => {
        if (giftFromBar && firstGiftableFileId) return firstGiftableFileId;
        return selected?.id ?? null;
    }, [giftFromBar, firstGiftableFileId, selected?.id]);
    const selectedIsAudio = selected ? isAudioMedia(selected.content_type, selected.public_url) : false;

    const loadChannel = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        setErr(null);
        try {
            const headers: HeadersInit = {};
            if (token) headers.Authorization = `Bearer ${token}`;
            const res = await fetch(`/api/storage/video/public/${encodeURIComponent(userId)}`, {
                headers,
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(typeof j.error === 'string' ? j.error : 'No se pudo cargar el canal');
                setOwner(null);
                setFiles([]);
                setResolvedChannelId(null);
                setResolvedChannelSlug(null);
                return;
            }
            const ch = j.channel as { id?: string; slug?: string } | undefined;
            setResolvedChannelId(typeof ch?.id === 'string' ? ch.id : null);
            setResolvedChannelSlug(typeof ch?.slug === 'string' ? ch.slug : null);

            const o = j.owner as OwnerPublic;
            setOwner({
                id: o.id,
                nickname: o.nickname || '',
                full_name: o.full_name || '',
                avatar_url: o.avatar_url,
                canal_name: o.canal_name,
                canal_avatar_url: o.canal_avatar_url,
                canal_cover_url: o.canal_cover_url,
                canal_cover_focal_x: clampCoverFocal(o.canal_cover_focal_x),
                canal_cover_focal_y: clampCoverFocal(o.canal_cover_focal_y),
                subscription_mode: o.subscription_mode,
                canal_subscription_price_daily: o.canal_subscription_price_daily,
                canal_subscription_price_weekly: o.canal_subscription_price_weekly,
                canal_subscription_price_monthly: o.canal_subscription_price_monthly,
                canal_subscription_price_six_months: o.canal_subscription_price_six_months,
                canal_subscription_benefits: o.canal_subscription_benefits,
            });
            setFiles(Array.isArray(j.files) ? j.files : []);
            // Estado de suscripción del viewer (viene del API)
            setIsSubscriber(Boolean(j.viewer_is_subscriber));
            setSubExpiresAt(typeof j.subscription_expires_at === 'string' ? j.subscription_expires_at : null);
        } catch (e: unknown) {
            setErr(e instanceof Error ? e.message : 'Error de red');
            setOwner(null);
            setFiles([]);
            setResolvedChannelId(null);
            setResolvedChannelSlug(null);
        } finally {
            setLoading(false);
        }
    }, [userId, token]);

    const refreshChannelFollowStats = useCallback(async () => {
        if (!resolvedChannelId) {
            setChannelFollowers(0);
            setChannelFollowing(false);
            return;
        }
        try {
            const headers: HeadersInit = { cache: 'no-store' };
            const { data: sess } = await supabase.auth.getSession();
            const tok = sess.session?.access_token ?? null;
            if (tok) (headers as Record<string, string>).Authorization = `Bearer ${tok}`;
            const res = await fetch(`/api/canal/${encodeURIComponent(resolvedChannelId)}/follow`, {
                headers,
                credentials: 'include',
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setChannelFollowers(0);
                setChannelFollowing(false);
                return;
            }
            setChannelFollowing(Boolean(j.following));
            setChannelFollowers(typeof j.follower_count === 'number' ? j.follower_count : 0);
        } catch {
            setChannelFollowers(0);
            setChannelFollowing(false);
        }
    }, [resolvedChannelId]);

    const toggleChannelFollow = useCallback(async () => {
        if (!resolvedChannelId || channelFollowBusy || isOwnerViewer) return;
        const { data: sess } = await supabase.auth.getSession();
        let tok = sess.session?.access_token ?? null;
        if (sess.session?.user) {
            setToken(tok);
            setViewerId(sess.session.user.id);
        }
        if (!tok) {
            const nextPath =
                typeof window !== 'undefined'
                    ? `${window.location.pathname}${window.location.search || ''}`
                    : `/canal/${userId}`;
            window.location.href = `/login?next=${encodeURIComponent(nextPath)}`;
            return;
        }
        setChannelFollowBusy(true);
        try {
            const method = channelFollowing ? 'DELETE' : 'POST';
            const res = await fetch(`/api/canal/${encodeURIComponent(resolvedChannelId)}/follow`, {
                method,
                headers: {
                    Authorization: `Bearer ${tok}`,
                    ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
                },
                body: method === 'POST' ? '{}' : undefined,
                credentials: 'include',
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast.error(typeof j.error === 'string' ? j.error : 'No se pudo actualizar el seguimiento del canal.');
                return;
            }
            await refreshChannelFollowStats();
        } catch {
            toast.error('Error de red al seguir el canal.');
        } finally {
            setChannelFollowBusy(false);
        }
    }, [
        resolvedChannelId,
        channelFollowing,
        channelFollowBusy,
        isOwnerViewer,
        userId,
        refreshChannelFollowStats,
    ]);

    useEffect(() => {
        void loadChannel();
    }, [loadChannel]);

    useEffect(() => {
        void refreshChannelFollowStats();
    }, [refreshChannelFollowStats, token]);

    /** Dueño viendo su canal: identidad para comentarios en el muro como «canal». */
    useEffect(() => {
        if (!isOwnerViewer || !resolvedChannelId || !owner?.id) return;
        if (activeBusinessProfile) switchProfile(null);
        setActingCreatorChannel({
            id: resolvedChannelId,
            owner_id: owner.id,
            display_name: owner.canal_name?.trim() || channelTitle,
            avatar_url: owner.canal_avatar_url,
            slug: resolvedChannelSlug,
        });
    }, [
        isOwnerViewer,
        resolvedChannelId,
        resolvedChannelSlug,
        owner,
        channelTitle,
        activeBusinessProfile,
        switchProfile,
    ]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setToken(data.session?.access_token ?? null);
            setViewerId(data.session?.user?.id ?? null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setToken(session?.access_token ?? null);
            setViewerId(session?.user?.id ?? null);
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!selected?.id) return;
        let cancelled = false;
        void (async () => {
            const h: HeadersInit = {};
            if (token) h.Authorization = `Bearer ${token}`;
            const r = await fetch(`/api/storage/video/${selected.id}/reaction`, { headers: h });
            const j = await r.json().catch(() => ({}));
            if (cancelled || !r.ok) return;
            setVideoReactions({
                smile_count: typeof j.smile_count === 'number' ? j.smile_count : Number(selected.like_count) || 0,
                dislike_count: typeof j.dislike_count === 'number' ? j.dislike_count : 0,
                heart_count: typeof j.heart_count === 'number' ? j.heart_count : 0,
                my_reaction:
                    j.my_reaction === 'smile' || j.my_reaction === 'dislike' || j.my_reaction === 'heart'
                        ? j.my_reaction
                        : null,
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [selected?.id, selected?.like_count, token]);

    useEffect(() => {
        if (selectedId) return;
        const firstVideo = files.find((f) => !isAudioMedia(f.content_type, f.public_url));
        if (firstVideo) setSelectedId(firstVideo.id);
    }, [files, selectedId]);

    useEffect(() => {
        if (!effectiveGiftFileId) {
            setGiftPostId(null);
            return;
        }
        let cancelled = false;
        void fetch(`/api/storage/video/${effectiveGiftFileId}/gift-post-public`)
            .then((r) => r.json())
            .then((j: { post_id?: string }) => {
                if (!cancelled) setGiftPostId(typeof j.post_id === 'string' ? j.post_id : null);
            })
            .catch(() => {
                if (!cancelled) setGiftPostId(null);
            });
        return () => {
            cancelled = true;
        };
    }, [effectiveGiftFileId]);

    useEffect(() => {
        if (giftFromBar) return;
        setGiftPanelOpen(false);
    }, [selected?.id, giftFromBar]);

    const openPlayer = (id: string) => {
        setSelectedId(id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    async function setVideoReaction(reaction: 'smile' | 'dislike' | 'heart') {
        if (!token) {
            toast.error('Inicia sesión para reaccionar a este contenido.');
            return;
        }
        if (!selected) return;
        setVideoReactionBusy(true);
        try {
            const r = await fetch(`/api/storage/video/${selected.id}/reaction`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ reaction }),
            });
            const j = await r.json().catch(() => ({}));
            if (r.ok) {
                const smile = typeof j.smile_count === 'number' ? j.smile_count : 0;
                setVideoReactions({
                    smile_count: smile,
                    dislike_count: typeof j.dislike_count === 'number' ? j.dislike_count : 0,
                    heart_count: typeof j.heart_count === 'number' ? j.heart_count : 0,
                    my_reaction:
                        j.my_reaction === 'smile' || j.my_reaction === 'dislike' || j.my_reaction === 'heart'
                            ? j.my_reaction
                            : null,
                });
                setFiles((prev) =>
                    prev.map((x) => (x.id === selected.id ? { ...x, like_count: smile } : x)),
                );
            }
        } finally {
            setVideoReactionBusy(false);
        }
    }

    function shareSelected() {
        if (!selected || !owner) return;
        // Usar el segmento actual de la URL (UUID de canal o de perfil / slug), no owner.id,
        // para no forzar el canal "por defecto" cuando estás en otro canal.
        const canalUrl =
            typeof window !== 'undefined' ? `${window.location.origin}/canal/${encodeURIComponent(userId)}` : '';
        /** Página con Open Graph (Facebook/WhatsApp); nunca el MP4 crudo en R2. */
        const watchUrl =
            typeof window !== 'undefined'
                ? `${window.location.origin}/v/${encodeURIComponent(selected.id)}`
                : '';
        const text = `${channelTitle}: ${String(selected.description || selected.title || 'Contenido en GoPocket').trim()}`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            void navigator
                .share({ title: selected.title || 'GoPocket Live', text, url: watchUrl })
                .catch(() => void navigator.clipboard.writeText(watchUrl || canalUrl));
        } else {
            void navigator.clipboard.writeText(watchUrl || canalUrl);
            toast.message('Enlace copiado al portapapeles');
        }
    }

    function copyCanalLink() {
        if (!userId || typeof window === 'undefined') return;
        const u = `${window.location.origin}/canal/${encodeURIComponent(userId)}`;
        void navigator.clipboard.writeText(u).then(() => toast.success('Enlace del canal copiado'));
    }

    function openGiftPanel() {
        if (!token) {
            toast.error('Inicia sesión para enviar un regalo GoCoins.');
            return;
        }
        if (isOwnerViewer) return;
        setGiftFromBar(false);
        setGiftPanelOpen(true);
    }

    function openGiftPanelFromBar() {
        if (!token) {
            toast.error('Inicia sesión para enviar un regalo GoCoins.');
            return;
        }
        if (isOwnerViewer) return;
        if (!firstGiftableFileId) {
            toast.error('Este canal aún no tiene contenido para asociar la donación.');
            return;
        }
        setGiftFromBar(true);
        setGiftPanelOpen(true);
    }

    function shareCanalWide() {
        if (!userId || typeof window === 'undefined') return;
        const url = `${window.location.origin}/canal/${encodeURIComponent(userId)}`;
        const text = `Canal de ${channelTitle} en GoPocket Live`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            void navigator
                .share({ title: channelTitle || 'Canal', text, url })
                .catch(() => void navigator.clipboard.writeText(url).then(() => toast.success('Enlace copiado')));
        } else {
            void navigator.clipboard.writeText(url).then(() => toast.success('Enlace del canal copiado'));
        }
    }
    const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
    const videos = files.filter((f) => !isAudioMedia(f.content_type, f.public_url));
    const audios = files.filter((f) => isAudioMedia(f.content_type, f.public_url));

    const filteredFiles = (() => {
        let list = [...files];
        if (activeFilter === 'videos') list = list.filter((f) => !isAudioMedia(f.content_type, f.public_url));
        else if (activeFilter === 'audios') list = list.filter((f) => isAudioMedia(f.content_type, f.public_url));
        else if (activeFilter === 'recientes')
            list = list
                .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                .slice(0, 20);
        else if (activeFilter === 'pesados') list = list.sort((a, b) => b.bytes - a.bytes);
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter(
                (f) =>
                    (f.title || '').toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q),
            );
        }
        return list;
    })();
    const filteredVideos = filteredFiles.filter((f) => !isAudioMedia(f.content_type, f.public_url));
    const filteredAudios = filteredFiles.filter((f) => isAudioMedia(f.content_type, f.public_url));

    const giftRecipientLabel = channelTitle.replace(/^@+/, '').trim() || 'Creador';

    /** UUID del dueño: API o, si falla la carga del perfil, el de la URL. */
    const ownerIdForActions = owner?.id ?? userId;

    if (!userId) {
        return (
            <div className="p-8 text-center text-gray-600 text-sm">Falta el identificador del canal.</div>
        );
    }

    return (
        <div className="min-h-full">
            <div className="relative w-full">
            <div className="relative w-full h-[220px] md:h-[280px] overflow-hidden bg-gradient-to-br from-[#1a0a2e] via-[#12141a] to-black">
                {owner?.canal_cover_url ? (
                    <img
                        src={owner.canal_cover_url}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                        style={{
                            objectPosition: `${(owner.canal_cover_focal_x * 100).toFixed(2)}% ${(owner.canal_cover_focal_y * 100).toFixed(2)}%`,
                            objectFit: 'cover',
                            willChange: 'object-position',
                        }}
                    />
                ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_#E91E6330,_transparent_60%),_radial-gradient(ellipse_at_bottom_right,_#7c3aed30,_transparent_60%)]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d0e12] via-black/40 to-black/10" />

                <div className="absolute bottom-0 left-0 right-0 px-5 md:px-10 pb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                    <div className="flex items-end gap-4 min-w-0">
                        {owner?.canal_avatar_url || owner?.avatar_url ? (
                            <img
                                src={owner.canal_avatar_url || owner.avatar_url!}
                                alt=""
                                className="w-16 h-16 md:w-20 md:h-20 rounded-2xl border-2 border-white/20 object-cover shrink-0 shadow-lg bg-gray-900"
                            />
                        ) : (
                            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                                <User className="w-8 h-8 text-white/40" />
                            </div>
                        )}
                        <div className="min-w-0">
                            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight drop-shadow-lg truncate">
                                {owner ? channelTitle : '…'}
                            </h1>
                            <div className="flex items-center gap-3 mt-1.5 flex-wrap text-[11px] text-white/50 font-medium">
                                <span className="flex items-center gap-1">
                                    <Film className="w-3.5 h-3.5" /> {videos.length} videos
                                </span>
                                {audios.length > 0 && (
                                    <span className="flex items-center gap-1">
                                        <Volume2 className="w-3.5 h-3.5" /> {audios.length} audios
                                    </span>
                                )}
                                {files.length > 0 && (
                                    <span className="flex items-center gap-1">
                                        <Database className="w-3.5 h-3.5" /> {formatBytes(totalBytes)}
                                    </span>
                                )}
                                {resolvedChannelId && !loading && (
                                    <span
                                        className="flex items-center gap-1"
                                        title="Cuenta solo seguidores de este canal en GoPocket (no mezcla con tu perfil personal ni con empresas)."
                                    >
                                        <Users className="w-3.5 h-3.5" />
                                        {channelFollowers}{' '}
                                        {channelFollowers === 1 ? 'seguidor del canal' : 'seguidores del canal'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {!isOwnerViewer && resolvedChannelId && owner && (
                            <button
                                type="button"
                                onClick={() => void toggleChannelFollow()}
                                disabled={channelFollowBusy}
                                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold backdrop-blur-sm transition-colors disabled:opacity-60 ${
                                    channelFollowing
                                        ? 'bg-white/15 border-white/30 text-white hover:bg-white/20'
                                        : 'bg-[#E91E63] hover:bg-pink-700 border-transparent text-white shadow-lg shadow-pink-900/30'
                                }`}
                            >
                                {channelFollowBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : channelFollowing ? (
                                    <>
                                        <UserCheck className="w-3.5 h-3.5" />
                                        Siguiendo
                                    </>
                                ) : (
                                    <>
                                        <UserPlus className="w-3.5 h-3.5" />
                                        Seguir canal
                                    </>
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => copyCanalLink()}
                            className="inline-flex items-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition-colors"
                        >
                            <Link2 className="w-3.5 h-3.5" />
                            Copiar enlace
                        </button>
                        {owner && (
                            <Link
                                href={`/perfil/${owner.id}`}
                                className="inline-flex items-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition-colors"
                            >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Ver perfil
                            </Link>
                        )}
                        {isOwnerViewer ? (
                            <Link
                                href={
                                    resolvedChannelId
                                        ? `/dashboard/canal-videos?channel=${encodeURIComponent(resolvedChannelId)}`
                                        : '/dashboard/canal-videos'
                                }
                                className="inline-flex items-center gap-2 rounded-xl bg-[#E91E63] hover:bg-pink-700 border border-transparent px-3.5 py-2 text-xs font-bold text-white transition-colors shadow-lg shadow-pink-900/30"
                            >
                                Gestionar mi canal
                            </Link>
                        ) : (() => {
                            const mode = owner?.subscription_mode || 'none';
                            const canalModes = ['canal_only', 'unified', 'separate'];
                            const canalActive = canalModes.includes(mode);
                            const prices = {
                                daily: owner?.canal_subscription_price_daily,
                                weekly: owner?.canal_subscription_price_weekly,
                                monthly: owner?.canal_subscription_price_monthly,
                                six_months: owner?.canal_subscription_price_six_months,
                            };
                            const hasPrice = Object.values(prices).some(p => p != null && Number(p) > 0);
                            // en unified, el precio viene de las columnas del perfil (no canal) — mostrar botón igual
                            const showSubBtn = canalActive && hasPrice && !isOwnerViewer;
                            if (!showSubBtn) return null;
                            if (isSubscriber) return (
                                <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-600/80 border border-emerald-400/40 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm">
                                    <CheckCircle className="w-3.5 h-3.5" /> Suscrito
                                    {subExpiresAt && <span className="text-emerald-200/70 font-normal">· vence {new Date(subExpiresAt).toLocaleDateString('es-MX', {day:'numeric',month:'short'})}</span>}
                                </div>
                            );
                            return (
                                <button
                                    type="button"
                                    onClick={() => setSubModalOpen(true)}
                                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#E91E63] to-purple-600 hover:from-pink-600 hover:to-purple-700 border border-transparent px-3.5 py-2 text-xs font-bold text-white transition-all shadow-lg shadow-pink-900/30"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    Suscribirse al canal
                                </button>
                            );
                        })()}
                    </div>
                </div>
            </div>

            {/* Barra de acciones: franja continua bajo la portada (mismo ancho que el contenido) */}
            {!loading && (
                <div
                    className="w-full bg-[#F0F2F5] border-t border-gray-200/90"
                    role="region"
                    aria-label="Acciones del canal"
                >
                    <div className="max-w-6xl mx-auto px-4 md:px-8 py-3 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-start gap-2 sm:gap-2.5">
                        {!isOwnerViewer && resolvedChannelId && owner && (
                            <button
                                type="button"
                                onClick={() => void toggleChannelFollow()}
                                disabled={channelFollowBusy}
                                className={`inline-flex flex-1 sm:flex-initial min-w-0 sm:min-w-[10rem] items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-bold transition-all disabled:opacity-50 shadow-sm ${
                                    channelFollowing
                                        ? 'border border-gray-300 bg-gray-100 text-gray-800 hover:bg-gray-50'
                                        : 'bg-[#E91E63] text-white hover:bg-pink-700 border border-transparent'
                                }`}
                            >
                                {channelFollowBusy ? (
                                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                                ) : channelFollowing ? (
                                    <>
                                        <UserCheck className="w-4 h-4 shrink-0" />
                                        Siguiendo al canal
                                    </>
                                ) : (
                                    <>
                                        <UserPlus className="w-4 h-4 shrink-0" />
                                        Seguir este canal
                                    </>
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => openGiftPanelFromBar()}
                            disabled={isOwnerViewer || !firstGiftableFileId}
                            title={
                                isOwnerViewer
                                    ? 'No puedes mandarte regalos a ti mismo'
                                    : !firstGiftableFileId
                                      ? 'El canal no tiene contenido aún'
                                      : 'Donar GoCoins al creador del canal'
                            }
                            aria-label={
                                isOwnerViewer
                                    ? 'No puedes mandarte regalos a ti mismo'
                                    : 'Regalar GoCoins al creador del canal'
                            }
                            className="inline-flex flex-1 sm:flex-initial min-w-0 sm:min-w-[10rem] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:brightness-105 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:from-gray-400 disabled:to-gray-500 disabled:hover:brightness-100 shadow-sm"
                        >
                            <Gift className="w-4 h-4 shrink-0 opacity-95" />
                            Regalar GoCoins
                        </button>
                        <button
                            type="button"
                            onClick={() => shareCanalWide()}
                            className="inline-flex flex-1 sm:flex-initial min-w-0 sm:min-w-[10rem] items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-gray-800 hover:bg-gray-50 hover:border-gray-400 transition-colors shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                        >
                            <Share2 className="w-4 h-4 shrink-0 text-[#E91E63]" />
                            Compartir canal
                        </button>
                        {isOwnerViewer ? (
                            <button
                                type="button"
                                disabled
                                title="No puedes mandarte mensaje a ti mismo"
                                aria-label="No puedes mandarte mensaje a ti mismo"
                                className="inline-flex flex-1 sm:flex-initial min-w-0 sm:min-w-[10rem] items-center justify-center gap-2 rounded-lg border border-teal-200/80 bg-white/80 px-3.5 py-2 text-[13px] font-semibold text-teal-900/60 opacity-50 cursor-not-allowed shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                            >
                                <MessageCircle className="w-4 h-4 shrink-0 text-teal-500/70" />
                                Mensaje
                            </button>
                        ) : (
                            <Link
                                href={
                                    token
                                        ? resolvedChannelId
                                            ? `/mensajes?scope=channel&channelId=${encodeURIComponent(resolvedChannelId)}&peer=${encodeURIComponent(ownerIdForActions)}`
                                            : `/mensajes?peer=${encodeURIComponent(ownerIdForActions)}`
                                        : resolvedChannelId
                                            ? `/login?redirectTo=${encodeURIComponent(`/mensajes?scope=channel&channelId=${encodeURIComponent(resolvedChannelId)}&peer=${encodeURIComponent(ownerIdForActions)}`)}`
                                            : `/login?redirectTo=${encodeURIComponent(`/mensajes?peer=${ownerIdForActions}`)}`
                                }
                                className="inline-flex flex-1 sm:flex-initial min-w-0 sm:min-w-[10rem] items-center justify-center gap-2 rounded-lg border border-teal-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-teal-900 hover:bg-teal-50/80 transition-colors shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                            >
                                <MessageCircle className="w-4 h-4 shrink-0 text-teal-600" />
                                Mensaje
                            </Link>
                        )}
                    </div>
                    {isOwnerViewer && (
                        <p className="text-[11px] sm:text-xs text-gray-500 leading-snug">
                            No puedes mandarte regalos a ti mismo ni mandarte mensaje a ti mismo.
                        </p>
                    )}
                    </div>
                </div>
            )}
            </div>

            <div className="max-w-6xl mx-auto px-4 md:px-8 py-8 space-y-10">
                {err && (
                    <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-100 text-sm">
                        {err}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-32 text-gray-500">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span className="text-sm">Cargando canal…</span>
                    </div>
                ) : !owner ? null : files.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                        <Film className="w-12 h-12 text-gray-400" />
                        <p className="text-gray-600 text-sm">Este canal aún no tiene contenido público.</p>
                    </div>
                ) : (
                    <>
                        <div className="space-y-3">
                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar en este canal…"
                                    className="w-full bg-white border border-gray-200 rounded-2xl pl-11 pr-10 py-3 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:outline-none focus:border-[#E91E63] focus:ring-2 focus:ring-[#E91E63]/20 transition-colors"
                                />
                            </div>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                {(
                                    [
                                        { id: 'todos', label: 'Todos' },
                                        { id: 'videos', label: 'Videos' },
                                        { id: 'audios', label: 'Audios' },
                                        { id: 'recientes', label: 'Recientes' },
                                        { id: 'pesados', label: 'Pesados' },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveFilter(tab.id)}
                                        className={`px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-wider border transition-all duration-300 ${
                                            activeFilter === tab.id
                                                ? 'bg-[#E91E63] border-[#E91E63] text-white shadow-[0_8px_15px_-3px_rgba(233,30,99,0.3)] scale-105'
                                                : 'bg-white border-gray-300 text-gray-800 shadow-sm hover:bg-gray-50 hover:border-gray-400'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* ── Layout principal: video + chat ── */}
                        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] gap-6">
                            {/* Columna izquierda: reproductor + comentarios */}
                            <div className="min-w-0">
                                {selected && !selectedIsAudio && (
                                    <PlayerWithChat
                                        selected={selected}
                                        videoReactions={videoReactions}
                                        videoReactionBusy={videoReactionBusy}
                                        setVideoReaction={(r) => void setVideoReaction(r)}
                                        token={token}
                                        shareSelected={shareSelected}
                                        onOpenGiftPanel={openGiftPanel}
                                        showRegalar={!isOwnerViewer}
                                        channelBranding={{
                                            name: owner.canal_name || channelTitle,
                                            avatar_url: owner.canal_avatar_url,
                                            owner_id: owner.id,
                                        }}
                                        onVideoStatsUpdate={(fileId, c) => {
                                            setFiles((prev) =>
                                                prev.map((f) =>
                                                    f.id === fileId
                                                        ? { ...f, view_count: c.view_count, play_count: c.play_count }
                                                        : f,
                                                ),
                                            );
                                        }}
                                    />
                                )}
                            </div>

                            {/* Columna derecha: Chat en Vivo del Canal (persiste al cambiar video) */}
                            <div className="lg:sticky lg:top-6 lg:self-start">
                                <LiveChat
                                    channelOwnerId={owner.id}
                                    creatorChannelId={resolvedChannelId}
                                    token={token}
                                    viewerId={viewerId}
                                    channelBranding={{
                                        name: owner.canal_name || channelTitle,
                                        avatar_url: owner.canal_avatar_url,
                                        owner_id: owner.id,
                                    }}
                                />
                            </div>
                        </div>

                        {selected && selectedIsAudio && (
                            <div className="rounded-2xl border border-white/10 bg-[#12141a] p-6 space-y-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={videoReactionBusy}
                                        onClick={() => void setVideoReaction('smile')}
                                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                                            videoReactions.my_reaction === 'smile'
                                                ? 'bg-pink-600/30 text-pink-200 ring-1 ring-pink-500/40'
                                                : 'bg-white/10 text-white/85 hover:bg-white/15'
                                        }`}
                                    >
                                        {videoReactionBusy ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Heart
                                                className={`w-4 h-4 ${videoReactions.my_reaction === 'smile' ? 'fill-current' : ''}`}
                                            />
                                        )}
                                        {videoReactions.smile_count}
                                    </button>
                                </div>
                                {selected.description ? (
                                    <p className="text-sm text-white/70 whitespace-pre-wrap">{selected.description}</p>
                                ) : null}
                                <audio
                                    key={selected.id}
                                    controls
                                    className="w-full max-w-xl"
                                    src={selected.public_url}
                                    preload="metadata"
                                />
                            </div>
                        )}

                        {filteredFiles.length === 0 && (
                            <div className="text-center py-16 text-gray-600">
                                <Film className="w-10 h-10 mx-auto mb-3 text-gray-400" />
                                <p className="text-sm">No hay resultados para «{search}»</p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        setActiveFilter('todos');
                                    }}
                                    className="mt-3 text-xs text-[#E91E63] hover:underline"
                                >
                                    Limpiar filtros
                                </button>
                            </div>
                        )}

                        {filteredVideos.length > 0 && (
                            <section className="mt-8">
                                <h2 className="text-[11px] font-black uppercase tracking-[0.18em] text-gray-700 mb-5 flex items-center gap-3">
                                    <span className="w-8 h-px bg-gray-300" />
                                    Videos ({filteredVideos.length})
                                    <span className="flex-1 h-px bg-gray-200" />
                                </h2>
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                                    {filteredVideos.map((f) => {
                                        const isLocked = f.visibility === 'subscribers' && !isSubscriber && !isOwnerViewer;
                                        if (isLocked) {
                                            const mode = owner?.subscription_mode || 'none';
                                            const canalModes = ['canal_only', 'unified', 'separate'];
                                            const bestPrice = (
                                                owner?.canal_subscription_price_monthly ??
                                                owner?.canal_subscription_price_weekly ??
                                                owner?.canal_subscription_price_daily ??
                                                owner?.canal_subscription_price_six_months
                                            );
                                            return (
                                                <div
                                                    key={f.id}
                                                    className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#0d0e12]/80 text-left"
                                                >
                                                    {/* Thumbnail borrosa */}
                                                    <div className="relative w-full aspect-video bg-black/60 overflow-hidden">
                                                        {f.thumbnail_url ? (
                                                            <img src={f.thumbnail_url} alt="" className="w-full h-full object-contain blur-sm opacity-30" />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center bg-white/[0.02]">
                                                                <Film className="w-8 h-8 text-white/5" />
                                                            </div>
                                                        )}
                                                        {/* Candado overlay */}
                                                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50">
                                                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#E91E63] to-purple-600 flex items-center justify-center shadow-lg">
                                                                <Lock className="w-5 h-5 text-white" />
                                                            </div>
                                                            <span className="text-[10px] font-black text-white/80 uppercase tracking-widest">Solo suscriptores</span>
                                                        </div>
                                                    </div>
                                                    <div className="p-3 space-y-2">
                                                        <p className="text-[13px] font-bold text-white/40 line-clamp-1">{f.title || 'Contenido exclusivo'}</p>
                                                        {canalModes.includes(mode) && bestPrice != null ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => token ? setSubModalOpen(true) : toast.error('Inicia sesión para suscribirte')}
                                                                className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E91E63] to-purple-600 hover:from-pink-600 hover:to-purple-700 px-3 py-2 text-[11px] font-black text-white transition-all shadow-md"
                                                            >
                                                                <Sparkles className="w-3 h-3" />
                                                                Suscríbete desde ${Number(bestPrice).toLocaleString('es-MX')}/mes
                                                            </button>
                                                        ) : (
                                                            <p className="text-[10px] text-white/30 text-center">Contenido exclusivo para suscriptores</p>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        }
                                        return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => openPlayer(f.id)}
                                            className={`group relative rounded-2xl overflow-hidden border text-left transition-all duration-500 hover:-translate-y-1.5 ${
                                                selectedId === f.id
                                                    ? 'border-[#E91E63] shadow-[0_0_40px_-10px_rgba(233,30,99,0.3)] bg-[#1a0a14]'
                                                    : 'bg-[#0d0e12]/60 border-white/5 hover:border-white/20 hover:bg-[#12141a]'
                                            }`}
                                        >
                                            <div className="relative w-full aspect-video bg-black/40 overflow-hidden">
                                                {f.thumbnail_url ? (
                                                    <img
                                                        src={f.thumbnail_url}
                                                        alt=""
                                                        className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-110"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center bg-white/[0.02]">
                                                        <Film className="w-8 h-8 text-white/5" />
                                                    </div>
                                                )}
                                                <div className="absolute inset-0 bg-[#E91E63]/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
                                                    <div className="w-10 h-10 rounded-full bg-[#E91E63] text-white flex items-center justify-center shadow-2xl scale-75 group-hover:scale-100 transition-transform">
                                                        <Play className="w-5 h-5 fill-current ml-0.5" />
                                                    </div>
                                                </div>
                                                {f.visibility === 'subscribers' && (isSubscriber || isOwnerViewer) && (
                                                    <div className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E91E63] to-purple-600 text-[9px] font-black text-white">
                                                        <Crown className="w-2.5 h-2.5" /> SUSCRIPTORES
                                                    </div>
                                                )}
                                                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-black text-white/80 backdrop-blur-md border border-white/10">
                                                    {formatBytes(f.bytes)}
                                                </div>
                                            </div>
                                            <div className="p-4">
                                                <h4
                                                    className={`text-[13px] font-bold leading-tight line-clamp-2 mb-2 transition-colors duration-300 ${
                                                        selectedId === f.id
                                                            ? 'text-[#E91E63]'
                                                            : 'text-white/80 group-hover:text-white'
                                                    }`}
                                                >
                                                    {f.title || 'Sin título'}
                                                </h4>
                                                <div className="flex items-center gap-3 text-[10px] font-bold text-white/20 group-hover:text-white/40 transition-colors">
                                                    <span>{timeAgo(f.created_at)}</span>
                                                    {typeof f.like_count === 'number' && f.like_count > 0 && (
                                                        <div className="flex items-center gap-1 text-pink-500/60">
                                                            <Heart className="w-3 h-3 fill-current" /> {f.like_count}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {filteredAudios.length > 0 && (
                            <section>
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-gray-700 mb-4">
                                    Audios · {filteredAudios.length}
                                </h2>
                                <div className="space-y-2">
                                    {filteredAudios.map((f) => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => openPlayer(f.id)}
                                            className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl border text-left transition-all ${
                                                selectedId === f.id
                                                    ? 'bg-[#1a0a14] border-[#E91E63]/50'
                                                    : 'bg-[#12141a] border-white/8 hover:border-white/20'
                                            }`}
                                        >
                                            <div className="w-11 h-11 shrink-0 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                                                <Volume2 className="w-5 h-5 text-emerald-400" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold text-white truncate">
                                                    {f.title || 'Sin título'}
                                                </p>
                                                <p className="text-[10px] text-white/35 mt-0.5 flex items-center gap-2">
                                                    <Clock className="w-3 h-3" /> {timeAgo(f.created_at)} ·{' '}
                                                    {formatBytes(f.bytes)}
                                                </p>
                                            </div>
                                            <Play className="w-4 h-4 text-white/30 shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>

            {token && effectiveGiftFileId && !isOwnerViewer ? (
                <PostGiftPanel
                    key={`${effectiveGiftFileId}-${giftPostId || 'canal'}`}
                    open={giftPanelOpen}
                    onClose={() => {
                        setGiftPanelOpen(false);
                        setGiftFromBar(false);
                    }}
                    postId={giftPostId}
                    videoFileId={effectiveGiftFileId}
                    recipientName={giftRecipientLabel}
                    token={token}
                />
            ) : null}

            {/* ── Modal de Suscripción al Canal ── */}
            {subModalOpen && owner && (() => {
                const periods = ([
                    { id: 'daily' as const,      label: '1 Día',    sublabel: 'acceso 24 h',  price: owner.canal_subscription_price_daily },
                    { id: 'weekly' as const,     label: '1 Semana', sublabel: '7 días',       price: owner.canal_subscription_price_weekly },
                    { id: 'monthly' as const,    label: '1 Mes',    sublabel: '30 días',      price: owner.canal_subscription_price_monthly },
                    { id: 'six_months' as const, label: '6 Meses',  sublabel: 'mejor precio', price: owner.canal_subscription_price_six_months },
                ]).filter(p => p.price != null && Number(p.price) > 0);

                const activePlan = periods.find(p => p.id === subSelectedPeriod) ?? periods[0];
                const activePrice = activePlan ? Number(activePlan.price) : 0;

                return (
                    <div
                        className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-sm"
                        onClick={(e) => { if (e.target === e.currentTarget) setSubModalOpen(false); }}
                    >
                        <div className="w-full sm:max-w-md bg-[#0f1117] sm:rounded-3xl rounded-t-3xl shadow-2xl border border-white/8 flex flex-col max-h-[92vh] overflow-hidden">

                            {/* Header */}
                            <div className="relative flex items-center gap-4 px-6 py-5 border-b border-white/8 shrink-0">
                                <div className="relative shrink-0">
                                    {owner.canal_avatar_url || owner.avatar_url ? (
                                        <img
                                            src={owner.canal_avatar_url || owner.avatar_url!}
                                            alt=""
                                            className="w-14 h-14 rounded-2xl object-cover ring-2 ring-[#E91E63]/40"
                                        />
                                    ) : (
                                        <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
                                            <User className="w-7 h-7 text-white/40" />
                                        </div>
                                    )}
                                    <div className="absolute -bottom-1.5 -right-1.5 w-5 h-5 rounded-full bg-gradient-to-br from-[#E91E63] to-purple-600 flex items-center justify-center shadow-lg">
                                        <Crown className="w-2.5 h-2.5 text-white" />
                                    </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-black text-white text-base leading-tight truncate">{owner.canal_name || channelTitle}</p>
                                    <p className="text-white/50 text-[12px] mt-0.5">Suscripción al canal</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSubModalOpen(false)}
                                    className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-all shrink-0"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Scrollable body */}
                            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-5">

                                {/* Selector de período */}
                                <div>
                                    <p className="text-[10px] font-black text-white/35 uppercase tracking-[0.15em] mb-3">Elige tu plan</p>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        {periods.map(({ id, label, sublabel, price }) => {
                                            const isActive = subSelectedPeriod === id;
                                            return (
                                                <button
                                                    key={id}
                                                    type="button"
                                                    onClick={() => setSubSelectedPeriod(id)}
                                                    className={`relative rounded-2xl p-4 text-left transition-all duration-200 ${
                                                        isActive
                                                            ? 'bg-gradient-to-br from-[#E91E63]/25 to-purple-700/20 border-2 border-[#E91E63] shadow-[0_0_20px_-4px_rgba(233,30,99,0.4)]'
                                                            : 'bg-white/5 border-2 border-white/8 hover:border-white/20 hover:bg-white/8'
                                                    }`}
                                                >
                                                    {id === 'six_months' && (
                                                        <span className="absolute top-2 right-2 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 uppercase tracking-wider">Ahorra</span>
                                                    )}
                                                    <p className={`text-[11px] font-bold mb-1 ${isActive ? 'text-[#E91E63]' : 'text-white/50'}`}>{label}</p>
                                                    <p className="text-xl font-black text-white leading-none">
                                                        ${Number(price).toLocaleString('es-MX')}
                                                        <span className="text-[11px] font-normal text-white/35 ml-1">MXN</span>
                                                    </p>
                                                    <p className="text-[10px] text-white/30 mt-1">{sublabel}</p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Resumen del plan activo */}
                                {activePlan && (
                                    <div className="rounded-2xl bg-white/5 border border-white/8 p-4 flex items-center justify-between">
                                        <div>
                                            <p className="text-[11px] text-white/40">Plan seleccionado</p>
                                            <p className="text-sm font-black text-white mt-0.5">{activePlan.label}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[11px] text-white/40">Total</p>
                                            <p className="text-lg font-black text-[#E91E63]">${activePrice.toLocaleString('es-MX')} <span className="text-xs font-normal text-white/30">MXN</span></p>
                                        </div>
                                    </div>
                                )}

                                {/* Beneficios */}
                                {owner.canal_subscription_benefits && (
                                    <div>
                                        <p className="text-[10px] font-black text-white/35 uppercase tracking-[0.15em] mb-2.5">Qué incluye</p>
                                        <div className="rounded-2xl bg-white/5 border border-white/8 px-4 py-3.5">
                                            <p className="text-[13px] text-white/70 whitespace-pre-line leading-relaxed">{owner.canal_subscription_benefits}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Siempre incluye */}
                                <div className="rounded-2xl bg-gradient-to-br from-[#E91E63]/8 to-purple-700/8 border border-white/8 px-4 py-3.5 space-y-2">
                                    {[
                                        'Acceso a contenido exclusivo para suscriptores',
                                        'Apoya directamente al creador',
                                        'Cancela cuando quieras',
                                    ].map(b => (
                                        <div key={b} className="flex items-start gap-2.5">
                                            <CheckCircle className="w-3.5 h-3.5 text-[#E91E63] shrink-0 mt-0.5" />
                                            <p className="text-[12px] text-white/60 leading-snug">{b}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Footer fijo */}
                            <div className="px-6 py-4 border-t border-white/8 bg-[#0f1117] shrink-0 space-y-3">
                                {!token ? (
                                    <Link
                                        href={`/login?redirectTo=${encodeURIComponent(`/canal/${userId}`)}`}
                                        className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#E91E63] to-purple-600 hover:brightness-110 px-5 py-4 text-sm font-black text-white transition-all shadow-lg shadow-pink-900/30"
                                    >
                                        <Sparkles className="w-4 h-4" />
                                        Inicia sesión para suscribirte
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={subscribing}
                                        onClick={async () => {
                                            if (!token) return;
                                            setSubscribing(true);
                                            try {
                                                const res = await fetch(
                                                    `/api/canal/${encodeURIComponent(resolvedChannelId || owner.id)}/subscribe`,
                                                    {
                                                    method: 'POST',
                                                    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                                                    body: JSON.stringify({ period: subSelectedPeriod }),
                                                });
                                                const d = await res.json().catch(() => ({}));
                                                if (!res.ok) {
                                                    if (d.code === 'INSUFFICIENT_FUNDS') {
                                                        toast.error(
                                                            `Saldo insuficiente. Tienes $${Number(d.balance ?? 0).toLocaleString('es-MX')} MXN. Recarga para continuar.`,
                                                            { action: { label: 'Recargar', onClick: () => window.location.href = '/monedero' }, duration: 8000 }
                                                        );
                                                    } else {
                                                        toast.error(d.error || 'No se pudo procesar la suscripción');
                                                    }
                                                    return;
                                                }
                                                setIsSubscriber(true);
                                                setSubExpiresAt(d.expires_at || null);
                                                setSubModalOpen(false);
                                                toast.success(`¡Ahora eres suscriptor del canal! 🎉 Saldo restante: $${Number(d.pocket_balance ?? 0).toLocaleString('es-MX')} MXN`);
                                                void loadChannel();
                                            } finally {
                                                setSubscribing(false);
                                            }
                                        }}
                                        className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#E91E63] to-purple-600 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-4 text-sm font-black text-white transition-all shadow-lg shadow-pink-900/30"
                                    >
                                        {subscribing
                                            ? <><Loader2 className="w-4 h-4 animate-spin" /> Procesando pago...</>
                                            : <><Sparkles className="w-4 h-4" /> Suscribirse por ${activePrice.toLocaleString('es-MX')} MXN</>
                                        }
                                    </button>
                                )}
                                <p className="text-center text-[11px] text-white/25 leading-snug">
                                    El cobro se descuenta de tu saldo PocketCash. Sin renovación automática.
                                </p>
                            </div>

                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
