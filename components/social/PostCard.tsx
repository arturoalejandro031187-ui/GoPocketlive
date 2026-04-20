'use client';

import {
    useState,
    useEffect,
    useLayoutEffect,
    useRef,
    useCallback,
    useMemo,
    Fragment,
    Suspense,
    type Dispatch,
    type MouseEvent,
    type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';

const getWrappedIdx = (idx: number, len: number) => ((idx % len) + len) % len;
import { PremiumEmojiPicker } from '@/components/social/PremiumEmojiPicker';
import {
    Heart,
    MessageSquare,
    Trash2,
    ChevronDown,
    ChevronUp,
    Send,
    MoreHorizontal,
    Users,
    Image as ImageIcon,
    Smile,
    AtSign,
    Loader2,
    X,
    Edit2,
    Share2,
    Link as LinkIcon,
    Send as ForwardIcon,
    User,
    Gift,
    Reply,
    Flag,
    ShieldAlert,
    Globe,
    Lock,
    Star,
    Download,
} from 'lucide-react';
import PostGiftPanel from './PostGiftPanel';
import { PostGiftRanking, type PostGiftRankingEntry } from './PostGiftRanking';
import { ContentCreatorBadgeIcon } from '@/components/social/ProfileCreatorBadge';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMentionAutocomplete, MentionDropdown } from './MentionAutocomplete';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { extractYouTubeId } from '@/lib/utils/youtube';
import { FeedYoutubeEmbed } from '@/components/social/FeedYoutubeEmbed';
import { isTiktokPostUrl } from '@/lib/utils/tiktok';
import { FeedTiktokEmbed } from '@/components/social/FeedTiktokEmbed';
import { isFacebookVideoEmbedUrl } from '@/lib/utils/facebookVideo';
import { FacebookVideoEmbed } from '@/components/social/FacebookVideoEmbed';
import { getSessionComposerAvatarUrl } from '@/lib/social/sessionComposerAvatar';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { FeedLiveHlsEmbed, livekitSessionThumbUrl } from '@/components/social/FeedLiveHlsEmbed';
import {
    isPostVideoFile,
    isPostVideoUrl,
    POST_MEDIA_FILE_ACCEPT,
    validatePostAttachmentFile,
} from '@/lib/social/postAttachmentMedia';
import { downloadMediaUrl, filenameFromUrl } from '@/lib/social/downloadUserMedia';
import { FeedAutoplayVideo } from '@/components/social/FeedAutoplayVideo';
import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';
import ReportPostModal from '@/components/social/ReportPostModal';
import { LinkPreviewCard } from '@/components/social/LinkPreviewCard';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { 
    PREMIUM_EMOJI_REGEX, 
    resolvePremiumEmoji 
} from '@/lib/social/premiumEmojis';

function PostWallMediaUrl({
    url,
    alt,
    className,
    metrics,
    onStatsUpdate,
}: {
    url: string;
    alt: string;
    className: string;
    metrics?: { view_count: number; play_count: number } | null;
    onStatsUpdate?: (counts: { view_count: number; play_count: number }) => void;
}) {
    if (isPostVideoUrl(url)) {
        return (
            <div className="w-full min-w-0">
                <FeedAutoplayVideo url={url} alt={alt} className={className} onStatsUpdate={onStatsUpdate} />
                {metrics != null ? (
                    <p className="text-[10px] text-gray-400 mt-1 px-0.5">
                        {metrics.view_count.toLocaleString('es-MX')} vistas ·{' '}
                        {metrics.play_count.toLocaleString('es-MX')} reproducciones
                    </p>
                ) : null}
            </div>
        );
    }
    return <img src={url} alt={alt} className={className} />;
}

/** Stickers del catálogo premium (`/emojis/…`): sin recuadro gris al mostrarlos en comentarios. */
function isStickerPackImageUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== 'string') return false;
    if (url.includes('/emojis/')) return true;
    try {
        const path = new URL(url).pathname;
        return path.includes('/emojis/');
    } catch {
        return false;
    }
}

interface Post {
    id: string;
    body: string | null;
    images: string[];
    created_at: string;
    updated_at?: string;
    user_id: string;
    /** Publicación ligada a un negocio (mismo dueño que user_id). */
    business_profile_id?: string | null;
    /** Si existe, este post representa una transmisión (muro + comentarios ligados al chat). */
    live_session_id?: string | null;
    reaction_count: number;
    comment_count: number;
    liked_by_me: boolean;
    profiles: {
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
        avatar_ring_color?: string | null;
    } | null;
    communities?: { id: string; name: string; privacy?: string } | null;
    is_share?: boolean;
    share_count?: number;
    shared_post_id?: string | null;
    shared_post?: {
        id: string;
        body: string | null;
        images: string[];
        created_at: string;
        user_id: string;
        profiles: {
            full_name: string | null;
            nickname: string | null;
            avatar_url: string | null;
            avatar_ring_color?: string | null;
        } | null;
        link_preview?: LinkPreviewRecord | null;
    } | null;
    /** Enriquecido por GET /api/social/posts (service role): estado real de la sala. */
    live_session_is_live?: boolean;
    live_session_thumbnail_url?: string | null;
    live_session_viewer_count?: number | null;
    /** Quién puede ver la publicación (muro de perfil / negocio). */
    post_audience?: 'public' | 'followers' | 'subscribers' | string | null;
    /** Métricas de vídeos del almacén (URLs que coinciden con `user_video_files`). */
    video_storage_metrics?: Array<{ url: string; view_count: number; play_count: number }>;
}

function mergeVideoStorageMetrics(
    prev: Post['video_storage_metrics'],
    url: string,
    counts: { view_count: number; play_count: number },
): Post['video_storage_metrics'] {
    const key = normalizePublicVideoUrl(url);
    const list = Array.isArray(prev) ? [...prev] : [];
    const idx = list.findIndex((x) => normalizePublicVideoUrl(x.url) === key);
    const row = { url, view_count: counts.view_count, play_count: counts.play_count };
    if (idx >= 0) list[idx] = row;
    else list.push(row);
    return list;
}

function videoMetricsForUrl(post: Post, url: string | undefined): { view_count: number; play_count: number } | null {
    if (!url) return null;
    const m = post.video_storage_metrics;
    if (!Array.isArray(m)) return null;
    const key = normalizePublicVideoUrl(url);
    const hit = m.find((x) => normalizePublicVideoUrl(x.url) === key);
    return hit ? { view_count: hit.view_count, play_count: hit.play_count } : null;
}

interface Props {
    post: Post;
    currentUserId: string | null;
    token: string | null;
    onDelete?: (id: string) => void;
    currentUserAvatar?: string | null;
    currentUserName?: string;
    /**
     * En `/perfil/[id]` ajeno: avatar público del dueño del muro. Si coincide con `currentUserAvatar`,
     * se ignora el del padre (evita mostrar la foto del visitado como si fueras tú).
     */
    viewedWallAvatarUrl?: string | null;
    /** Dentro del muro del grupo no hace falta el chip “En [comunidad]”. */
    hideCommunityBadge?: boolean;
    /** Muro de perfil: muestra insignia de creador junto al autor si es el dueño del muro verificado. */
    showCreatorBadgeNextToAuthor?: boolean;
    /** Color de anillo del usuario logueado (compositor de comentarios). Si no viene, anillo gris discreto. */
    viewerAvatarRingColor?: string | null;
    /** Live aún en emisión: muestra el reproductor HLS en el muro. */
    liveSessionActive?: boolean;
    liveViewerCount?: number;
    viewerCommunityRole?: string | null;
}

type PostAudienceKind = 'public' | 'followers' | 'subscribers';

function normalizePostAudience(raw: string | null | undefined): PostAudienceKind {
    if (raw === 'followers' || raw === 'subscribers') return raw;
    return 'public';
}

function PostAudienceBadge({ audience }: { audience: string | null | undefined }) {
    const a = normalizePostAudience(audience);
    if (a === 'followers') {
        return (
            <span
                className="inline-flex items-center gap-0.5 rounded-md border border-gray-100 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-700"
                title="Solo quienes siguen al autor lo ven en su feed; no aparece en el muro global."
            >
                <Lock className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                Privado
            </span>
        );
    }
    if (a === 'subscribers') {
        return (
            <span
                className="inline-flex items-center gap-0.5 rounded-md border border-gray-100 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-700"
                title="Solo usuarios con suscripción activa y pagada al autor pueden ver esta publicación."
            >
                <Star className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                Solo suscriptores
            </span>
        );
    }
    return (
        <span
            className="inline-flex items-center gap-0.5 rounded-md border border-gray-100 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-700"
            title="Visible en perfil, muro global y feed de quienes siguen al autor."
        >
            <Globe className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
            Público
        </span>
    );
}

function timeAgo(date: string) {
    const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (s < 60) return 'ahora';
    if (s < 3600) return `${Math.floor(s / 60)} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} d`;
}

function sameUserId(a: string | null | undefined, b: string | null | undefined) {
    if (a == null || b == null) return false;
    return String(a).toLowerCase() === String(b).toLowerCase();
}

/** Comentario automático al enviar regalo / donación GoCoins: no mostrar imagen adjunta. */
function isAutoGiftCommentBody(body: unknown): boolean {
    if (typeof body !== 'string') return false;
    return /^\s*🎁\s*REGALÓ/i.test(body) || /^\s*🪙\s*DONÓ/i.test(body);
}

/** Si la API no envía ranking (caché vieja), ordenar por cantidad de envíos por persona. */
function giftRankingFromGiftsFallback(
    gifts: Array<{
        sender_id: string;
        value_unit?: string | null;
        amount_gocoins?: number | null;
        donor: { display_name: string; avatar_url?: string | null };
    }>
): PostGiftRankingEntry[] {
    const gocoinOnly = gifts.filter((g) => g.value_unit === 'gocoin');
    const m = new Map<string, { total: number; count: number; donor: { display_name: string; avatar_url?: string | null } }>();
    for (const g of gocoinOnly) {
        const amt = Math.max(0, Math.floor(Number(g.amount_gocoins ?? 0)));
        const cur = m.get(g.sender_id);
        if (!cur) m.set(g.sender_id, { total: amt, count: 1, donor: g.donor });
        else {
            cur.total += amt;
            cur.count += 1;
        }
    }
    return [...m.entries()]
        .sort((a, b) => b[1].total - a[1].total || b[1].count - a[1].count)
        .slice(0, 3)
        .map(([sender_id, v], i) => ({
            rank: i + 1,
            sender_id,
            total_coins: v.total,
            gift_count: v.count,
            value_unit: 'gocoin' as const,
            donor: v.donor,
        }));
}

const DEEP_LINK_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Abre comentarios y hace scroll al comentario cuando la URL trae `?post=&comment=`. */
function PostCardDeepLinkBridge({
    postId,
    setShowComments,
    loadComments,
    comments,
    loadingComments,
}: {
    postId: string;
    setShowComments: Dispatch<SetStateAction<boolean>>;
    loadComments: () => Promise<void>;
    comments: { id: string }[];
    loadingComments: boolean;
}) {
    const searchParams = useSearchParams();
    const postParam = searchParams.get('post')?.trim() || '';
    const commentParam = searchParams.get('comment')?.trim() || '';
    const loadRef = useRef(loadComments);
    loadRef.current = loadComments;
    const scrolledRef = useRef('');

    useEffect(() => {
        if (postParam !== postId || !DEEP_LINK_UUID_RE.test(postParam)) return;
        if (!commentParam || !DEEP_LINK_UUID_RE.test(commentParam)) return;
        setShowComments(true);
        void loadRef.current();
    }, [postParam, commentParam, postId, setShowComments]);

    useEffect(() => {
        if (postParam !== postId || !commentParam || !DEEP_LINK_UUID_RE.test(commentParam)) return;
        if (loadingComments) return;
        if (!comments.some((c) => c.id === commentParam)) return;
        const key = `${postParam}|${commentParam}`;
        if (scrolledRef.current === key) return;
        let tries = 0;
        const iv = window.setInterval(() => {
            tries += 1;
            const el = document.getElementById(`gp-comment-${commentParam}`);
            if (el) {
                window.clearInterval(iv);
                scrolledRef.current = key;
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-2', 'ring-pink-500', 'ring-offset-1', 'rounded-xl');
                window.setTimeout(() => {
                    el.classList.remove('ring-2', 'ring-pink-500', 'ring-offset-1', 'rounded-xl');
                }, 2800);
            } else if (tries > 80) {
                window.clearInterval(iv);
            }
        }, 80);
        return () => window.clearInterval(iv);
    }, [postParam, commentParam, postId, comments, loadingComments]);

    return null;
}

export default function PostCard({
    post: initialPost,
    currentUserId,
    token,
    onDelete,
    currentUserAvatar,
    currentUserName,
    viewedWallAvatarUrl = null,
    hideCommunityBadge = false,
    showCreatorBadgeNextToAuthor = false,
    viewerAvatarRingColor = null,
    liveSessionActive = false,
    liveViewerCount = 0,
    viewerCommunityRole = null,
}: Props) {
    const { activeBusinessProfile, businessProfiles } = useActiveProfile();
    const activeBusinessId = activeBusinessProfile?.id;

    const [localPost, setLocalPost] = useState(initialPost);
    useEffect(() => {
        setLocalPost((prev) => ({
            ...prev,
            live_session_is_live: initialPost.live_session_is_live,
            live_session_thumbnail_url: initialPost.live_session_thumbnail_url,
            live_session_viewer_count: initialPost.live_session_viewer_count,
        }));
    }, [
        initialPost.id,
        initialPost.live_session_is_live,
        initialPost.live_session_thumbnail_url,
        initialPost.live_session_viewer_count,
    ]);

    const [liked, setLiked] = useState(localPost.liked_by_me);
    const [likeCount, setLikeCount] = useState(localPost.reaction_count);
    const [likePending, setLikePending] = useState(false);
    const [commentLikePending, setCommentLikePending] = useState<Record<string, boolean>>({});
    const [replyingTo, setReplyingTo] = useState<{ id: string; name: string } | null>(null);

    useEffect(() => {
        setLiked(initialPost.liked_by_me);
        setLikeCount(initialPost.reaction_count);
    }, [initialPost.id, initialPost.liked_by_me, initialPost.reaction_count, activeBusinessId]);
    /** Comentarios plegados por defecto (incl. LIVE); el usuario los despliega con el ícono de comentarios o el chevron. */
    const [showComments, setShowComments] = useState(false);
    const [comments, setComments] = useState<any[]>([]);
    const [commentCount, setCommentCount] = useState(localPost.comment_count);
    const [newComment, setNewComment] = useState('');
    const [loadingComments, setLoadingComments] = useState(false);
    /** Foto adjunta (sube a R2) o sticker premium (URL pública, sin upload). */
    const [commentImage, setCommentImage] = useState<
        { kind: 'file'; file: File; preview: string } | { kind: 'sticker'; preview: string } | null
    >(null);
    const [commentUploading, setCommentUploading] = useState(false);
    const [showEmojis, setShowEmojis] = useState(false);
    const commentFileRef = useRef<HTMLInputElement>(null);
    const commentInputRef = useRef<HTMLInputElement>(null);
    const commentEmojiPopoverRef = useRef<HTMLDivElement>(null);
    
    const {
        showMenu: showMentionMenu,
        users: mentionUsers,
        loading: mentionLoading,
        focusedIndex: mentionFocusedIndex,
        handleTextChange: handleMentionChange,
        handleKeyDown: handleMentionKeyDown,
        insertMention
    } = useMentionAutocomplete(token, newComment, setNewComment, commentInputRef);

    const EMOJIS = [
        '😀', '😂', '😍', '😭', '🙏', '🔥', '❤️', '✨',
        '👍', '🎉', '😊', '🙌', '😎', '🥰', '😢', '😡',
        '🤩', '🤔', '😴', '🤗', '😘', '💪', '🙄', '😱',
        '💯', '🎶', '🌟', '💕', '👏', '🤣', '😜', '🥳',
        '💀', '🫶', '👀', '🤝', '💔', '🙊', '🫡', '🤤',
    ];

    const [imgIdx, setImgIdx] = useState(0);
    const validImages = (localPost.images || []).filter((url): url is string => typeof url === 'string' && url.trim().length > 0);
    const sharedValidImages = (localPost.shared_post?.images || []).filter(
        (url): url is string => typeof url === 'string' && url.trim().length > 0,
    );
    const [sharedImgIdx, setSharedImgIdx] = useState(0);
    const swipeStartXRef = useRef<number | null>(null);
    const sharedSwipeStartXRef = useRef<number | null>(null);
    useEffect(() => {
        if (imgIdx >= validImages.length) {
            setImgIdx(0);
        }
    }, [imgIdx, validImages.length]);
    useEffect(() => {
        if (sharedImgIdx >= sharedValidImages.length) {
            setSharedImgIdx(0);
        }
    }, [sharedImgIdx, sharedValidImages.length]);

    const handleDownloadPostMedia = useCallback(
        async (url: string, indexZeroBased: number) => {
            const trimmed = (url || '').trim();
            if (!trimmed) return;
            const base = `gopocket-post-${localPost.id}-${indexZeroBased + 1}`;
            await downloadMediaUrl(trimmed, filenameFromUrl(trimmed, base));
        },
        [localPost.id]
    );

    const handleDownloadSharedMedia = useCallback(
        async (url: string, indexZeroBased: number) => {
            const trimmed = (url || '').trim();
            if (!trimmed) return;
            const sid = localPost.shared_post?.id ? String(localPost.shared_post.id) : 'shared';
            const base = `gopocket-shared-${sid}-${indexZeroBased + 1}`;
            await downloadMediaUrl(trimmed, filenameFromUrl(trimmed, base));
        },
        [localPost.shared_post?.id]
    );

    /** Estado “en vivo” desde la API (service role); el padre solo aporta fallback (p. ej. perfil con cliente de base de datos). */
    const embedLiveSessionActive =
        typeof localPost.live_session_is_live === 'boolean'
            ? localPost.live_session_is_live
            : liveSessionActive;
    const embedLiveViewerCount =
        typeof localPost.live_session_viewer_count === 'number'
            ? localPost.live_session_viewer_count
            : liveViewerCount;
    const sessionThumbFromLive =
        typeof localPost.live_session_thumbnail_url === 'string' && localPost.live_session_thumbnail_url.trim().length > 0
            ? localPost.live_session_thumbnail_url.trim()
            : null;
    const liveWallPosterUrl =
        localPost.live_session_id != null && String(localPost.live_session_id).trim() !== ''
            ? validImages[0] ?? sessionThumbFromLive ?? livekitSessionThumbUrl(String(localPost.live_session_id))
            : validImages[0] ?? null;

    const [menuOpen, setMenuOpen] = useState(false);
    const [expandBody, setExpandBody] = useState(false);
    const MAX_COLLAPSED_CHARS = 300;
    const [showShare, setShowShare] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    /** Destino del modal: muro personal o grupo de comunidad */
    const [shareModalMode, setShareModalMode] = useState<'profile' | 'community'>('profile');
    const [shareCommunities, setShareCommunities] = useState<Array<{ id: string; name: string }>>([]);
    const [shareCommunitiesLoading, setShareCommunitiesLoading] = useState(false);
    const [selectedShareCommunityId, setSelectedShareCommunityId] = useState('');
    const [shareQuoteText, setShareQuoteText] = useState('');
    const [isSharingPost, setIsSharingPost] = useState(false);
    const [showGiftPanel, setShowGiftPanel] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportTarget, setReportTarget] = useState<{ id: string; type: 'post' | 'comment', destination?: 'gopocket' | 'community' } | null>(null);
    /** Donar GoCoins: portal a body para evitar que otras tarjetas del feed tapen el modal (stacking contexts). */
    const [giftPortalTarget, setGiftPortalTarget] = useState<Element | null>(null);
    useLayoutEffect(() => {
        setGiftPortalTarget(document.body);
    }, []);
    const [postGifts, setPostGifts] = useState<
        Array<{
            id: string;
            sender_id: string;
            gift_emoji: string;
            gift_name: string;
            animation_url?: string | null;
            value_unit?: string | null;
            amount_gocoins?: number | null;
            donor: { display_name: string; avatar_url?: string | null };
        }>
    >([]);
    const [giftRanking, setGiftRanking] = useState<PostGiftRankingEntry[]>([]);

    const loadPostGifts = useCallback(async () => {
        try {
            const res = await fetch(`/api/social/post-gifts?post_id=${localPost.id}`);
            const data = await res.json().catch(() => ({}));
            if (data?.ok && Array.isArray(data.gifts)) {
                setPostGifts(data.gifts);
                const r = Array.isArray(data.ranking) ? data.ranking : [];
                setGiftRanking(
                    r.length > 0 ? r : data.gifts.length > 0 ? giftRankingFromGiftsFallback(data.gifts) : []
                );
            }
        } catch {
            /* silencioso */
        }
    }, [localPost.id]);

    useEffect(() => {
        void loadPostGifts();
    }, [loadPostGifts]);

    useEffect(() => {
        if (!isShareModalOpen || !token) return;
        let cancelled = false;
        setShareCommunitiesLoading(true);
        void fetch('/api/communities?mine=1', {
            headers: { authorization: `Bearer ${token}` },
        })
            .then((r) => r.json())
            .then((data: { communities?: Array<{ id: string; name: string }> }) => {
                if (cancelled) return;
                const list = Array.isArray(data.communities) ? data.communities : [];
                setShareCommunities(list.map((c) => ({ id: c.id, name: c.name })));
            })
            .catch(() => {
                if (!cancelled) setShareCommunities([]);
            })
            .finally(() => {
                if (!cancelled) setShareCommunitiesLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isShareModalOpen, token]);

    const [commentMenu, setCommentMenu] = useState<{ id: string; top: number; left: number } | null>(null);
    const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
    const [editCommentDraft, setEditCommentDraft] = useState('');
    const [savingCommentId, setSavingCommentId] = useState<string | null>(null);
    const [selfCommentAvatarUrl, setSelfCommentAvatarUrl] = useState<string | null>(null);

    /**
     * Avatar del compositor: prioridad a GET /api/profile (usuario del JWT en servidor).
     * Así evitamos mostrar la foto del dueño del post/muro si el padre pasó mal la URL.
     */
    useEffect(() => {
        if (!token || !currentUserId) {
            setSelfCommentAvatarUrl(null);
            return;
        }
        let cancelled = false;
        void getSessionComposerAvatarUrl(token).then((url) => {
            if (!cancelled) setSelfCommentAvatarUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, [token, currentUserId]);

    // Edit states
    const [isEditing, setIsEditing] = useState(false);
    const [editBody, setEditBody] = useState('');
    const [editImages, setEditImages] = useState<{ id: string; url?: string; file?: File; preview?: string }[]>([]);
    const [isSaving, setIsSaving] = useState(false);
    const editFileRef = useRef<HTMLInputElement>(null);

    const displayName = localPost.profiles?.nickname || localPost.profiles?.full_name || 'Usuario';
    const initial = displayName[0]?.toUpperCase() || 'U';
    const canModeratePost = useMemo(() => {
        if (!currentUserId) return false;
        if (sameUserId(currentUserId, localPost.user_id)) return true;
        if (viewerCommunityRole === 'admin' || viewerCommunityRole === 'moderator') return true;
        const bid = localPost.business_profile_id;
        if (!bid) return false;
        const bLower = String(bid).toLowerCase();
        return businessProfiles.some((p) => String(p.id).toLowerCase() === bLower);
    }, [currentUserId, localPost.user_id, localPost.business_profile_id, businessProfiles, viewerCommunityRole]);
    const trimmedParent = (currentUserAvatar && String(currentUserAvatar).trim()) || '';
    const trimmedWall = (viewedWallAvatarUrl && String(viewedWallAvatarUrl).trim()) || '';
    const parentAvatarLeakedWall =
        Boolean(trimmedWall && trimmedParent && trimmedParent === trimmedWall);
    const safeParentAvatar = parentAvatarLeakedWall ? '' : trimmedParent;
    const commentComposerAvatar = selfCommentAvatarUrl || safeParentAvatar || null;
    const rawNickname = localPost.profiles?.nickname?.replace(/^@+/, '');
    /** Perfil personal: UUID en la URL (misma ruta que «Perfil público» en el menú) para navegación directa. */
    const isBizAuthor = Boolean((localPost.profiles as { is_business?: boolean } | null)?.is_business);
    const profilePathId = isBizAuthor ? (rawNickname || '') : (localPost.user_id || rawNickname || '');
    const authorProfileHref = isBizAuthor
        ? `/negocio/${encodeURIComponent(rawNickname || '')}`
        : `/perfil/${encodeURIComponent(profilePathId)}`;
    const authorRingColorKey = normalizeAvatarRingColor(localPost.profiles?.avatar_ring_color);
    const sharedAuthorRingColorKey = normalizeAvatarRingColor(localPost.shared_post?.profiles?.avatar_ring_color);

    const togglePostLike = async () => {
        if (!token || likePending) return;
        setLikePending(true);
        try {
            const res = await fetch('/api/social/reactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    post_id: localPost.id,
                    business_profile_id: activeBusinessId || null,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as {
                liked?: boolean;
                already_liked?: boolean;
                error?: string;
            };
            if (!res.ok) {
                if (data?.error) alert(data.error);
                return;
            }
            if (data.liked === false) {
                setLiked(false);
                setLikeCount((c) => Math.max(0, c - 1));
            } else if (data.liked) {
                setLiked(true);
                if (!data.already_liked) setLikeCount((c) => c + 1);
            }
        } finally {
            setLikePending(false);
        }
    };

    const COMMENT_REACT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const canReactToCommentId = (commentId: string) => COMMENT_REACT_UUID.test(String(commentId));

    const commentThreadMeta = useMemo(() => {
        const childrenMap = new Map<string, any[]>();
        const roots: any[] = [];
        const idSet = new Set(comments.map((x: { id: string }) => String(x.id)));
        for (const c of comments) {
            const pid = c.parent_comment_id;
            if (typeof pid === 'string' && COMMENT_REACT_UUID.test(pid) && idSet.has(pid)) {
                if (!childrenMap.has(pid)) childrenMap.set(pid, []);
                childrenMap.get(pid)!.push(c);
            } else {
                roots.push(c);
            }
        }
        const byTime = (a: { created_at: string }, b: { created_at: string }) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        roots.sort(byTime);
        for (const arr of childrenMap.values()) arr.sort(byTime);
        return { roots, childrenMap };
    }, [comments]);

    const commentsOrderedFlat = useMemo(() => {
        const { roots, childrenMap } = commentThreadMeta;
        const out: { row: any; depth: number }[] = [];
        const walk = (node: any, depth: number) => {
            out.push({ row: node, depth });
            const subs = childrenMap.get(node.id) || [];
            for (const ch of subs) walk(ch, depth + 1);
        };
        for (const r of roots) walk(r, 0);
        return out;
    }, [commentThreadMeta]);

    const commentMenuRow = useMemo(() => {
        if (!commentMenu?.id) return null;
        return commentsOrderedFlat.find(({ row }) => row.id === commentMenu.id)?.row ?? null;
    }, [commentMenu, commentsOrderedFlat]);

    const commentMenuIsOwn = Boolean(
        commentMenuRow && currentUserId && sameUserId(currentUserId, commentMenuRow.user_id) && !commentMenuRow.business_profile_id
    );
    const commentMenuCanDelete = commentMenuIsOwn || canModeratePost;

    const toggleCommentLike = async (commentId: string) => {
        if (!token || !canReactToCommentId(commentId) || commentLikePending[commentId]) return;
        setCommentLikePending((p) => ({ ...p, [commentId]: true }));
        try {
            const res = await fetch('/api/social/comment-reactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    comment_id: commentId,
                    business_profile_id: activeBusinessId || null,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as {
                liked?: boolean;
                already_liked?: boolean;
                error?: string;
            };
            if (!res.ok) {
                if (data?.error) alert(data.error);
                return;
            }
            let delta = 0;
            if (data.liked === false) delta = -1;
            else if (data.liked && !data.already_liked) delta = 1;
            setComments((prev) =>
                prev.map((row: { id: string; reaction_count?: number; liked_by_me?: boolean }) =>
                    row.id === commentId
                        ? {
                              ...row,
                              liked_by_me: Boolean(data.liked),
                              reaction_count: Math.max(0, (row.reaction_count ?? 0) + delta),
                          }
                        : row
                )
            );
        } finally {
            setCommentLikePending((p) => {
                const next = { ...p };
                delete next[commentId];
                return next;
            });
        }
    };

    const loadComments = async () => {
        if (loadingComments) return;
        setLoadingComments(true);
        try {
            const q = actingBusinessQueryParam(activeBusinessId ?? null);
            const res = await fetch(`/api/social/comments?post_id=${encodeURIComponent(localPost.id)}${q}`, {
                headers: token ? { authorization: `Bearer ${token}` } : undefined,
            });
            const data = await res.json();
            setComments(data.comments || []);
        } finally {
            setLoadingComments(false);
        }
    };

    useEffect(() => {
        if (!showComments || !localPost.live_session_id) return;
        if (comments.length > 0 || loadingComments) return;
        void loadComments();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial al abrir comentarios en live
    }, [showComments, localPost.id, localPost.live_session_id]);

    const toggleComments = () => {
        if (!showComments && comments.length === 0) loadComments();
        setShowComments(p => !p);
    };

    const submitComment = async () => {
        if (!token || (!newComment.trim() && !commentImage) || commentUploading) return;
        setCommentUploading(true);
        try {
            let imageUrl: string | null = null;

            if (commentImage?.kind === 'sticker') {
                const raw = commentImage.preview.trim();
                if (raw) {
                    imageUrl =
                        raw.startsWith('http://') || raw.startsWith('https://')
                            ? raw
                            : typeof window !== 'undefined'
                              ? new URL(raw, window.location.origin).href
                              : raw;
                }
            } else if (commentImage?.kind === 'file') {
                const formData = new FormData();
                formData.append('files', commentImage.file);
                const uploadRes = await fetch('/api/social/upload', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${token}` },
                    body: formData,
                });
                const uploadJson = await uploadRes.json().catch(() => ({}));
                if (uploadJson.urls && uploadJson.urls.length > 0) {
                    imageUrl = uploadJson.urls[0];
                } else {
                    alert(
                        (uploadJson as { error?: string }).error ||
                            'No se pudo subir la imagen del comentario.'
                    );
                    return;
                }
            }

            const res = await fetch('/api/social/comments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    post_id: localPost.id,
                    body: newComment.trim(),
                    image_url: imageUrl,
                    business_profile_id: activeBusinessId,
                    ...(replyingTo?.id ? { parent_comment_id: replyingTo.id } : {}),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (data.comment) {
                setComments((p) => [...p, data.comment]);
                setCommentCount((p) => p + 1);
                setNewComment('');
                if (commentImage?.kind === 'file' && commentImage.preview.startsWith('blob:')) {
                    URL.revokeObjectURL(commentImage.preview);
                }
                setCommentImage(null);
                setReplyingTo(null);
            } else {
                alert((data as { error?: string }).error || 'Error publicando comentario');
            }
        } finally {
            setCommentUploading(false);
        }
    };

    const deleteComment = async (commentId: string) => {
        if (!token) return;
        setCommentMenu(null);
        if (!confirm('¿Eliminar este comentario?')) return;
        const res = await fetch(`/api/social/comments?id=${encodeURIComponent(commentId)}`, {
            method: 'DELETE',
            headers: { authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert((data as { error?: string }).error || 'No se pudo eliminar el comentario');
            return;
        }
        const toRemove = new Set<string>();
        const collect = (id: string) => {
            toRemove.add(id);
            comments.forEach((x: { id: string; parent_comment_id?: string | null }) => {
                if (x.parent_comment_id === id) collect(x.id);
            });
        };
        collect(commentId);
        setComments((p) => p.filter((x: { id: string }) => !toRemove.has(x.id)));
        setCommentCount((p) => Math.max(0, p - toRemove.size));
        setCommentMenu(null);
        if (editingCommentId === commentId) {
            setEditingCommentId(null);
            setEditCommentDraft('');
        }
    };

    const saveCommentEdit = async (commentId: string) => {
        if (!token) return;
        const row = comments.find((x: { id: string }) => x.id === commentId);
        const trimmed = editCommentDraft.trim();
        if (!trimmed && !row?.image_url) {
            alert('El comentario debe tener texto o una imagen.');
            return;
        }
        setSavingCommentId(commentId);
        try {
            const res = await fetch('/api/social/comments', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ id: commentId, body: editCommentDraft }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo guardar');
                return;
            }
            const next = (data as { comment?: typeof row }).comment;
            if (next) {
                setComments((p) =>
                    p.map((x: { id: string; profiles?: unknown }) =>
                        x.id === commentId ? { ...next, profiles: x.profiles ?? next.profiles } : x
                    )
                );
            }
            setEditingCommentId(null);
            setEditCommentDraft('');
        } finally {
            setSavingCommentId(null);
        }
    };

    const handleCommentFile = (files: FileList | null) => {
        if (!files || files.length === 0) return;
        setCommentImage((prev) => {
            if (prev?.kind === 'file' && prev.preview.startsWith('blob:')) URL.revokeObjectURL(prev.preview);
            return { kind: 'file', file: files[0], preview: URL.createObjectURL(files[0]) };
        });
    };

    const handleEmojiClick = (e: MouseEvent | null, emoji: string) => {
        e?.preventDefault();
        e?.stopPropagation();
        const input = commentInputRef.current;
        if (!input) {
            setNewComment((prev) => prev + emoji);
        } else {
            const start = input.selectionStart || 0;
            const end = input.selectionEnd || 0;
            const newVal = newComment.substring(0, start) + emoji + newComment.substring(end);
            setNewComment(newVal);
            const newPos = start + emoji.length;
            setTimeout(() => {
                input.focus();
                input.setSelectionRange(newPos, newPos);
            }, 10);
        }
        setShowEmojis(false);
    };

    const handleCommentPremiumEmoji = (shortcode: string) => {
        const input = commentInputRef.current;
        const insertText = `${shortcode} `;
        if (!input) {
            setNewComment((prev) => prev + insertText);
        } else {
            const start = input.selectionStart || 0;
            const end = input.selectionEnd || 0;
            const newVal = newComment.substring(0, start) + insertText + newComment.substring(end);
            setNewComment(newVal);
            const newPos = start + insertText.length;
            setTimeout(() => {
                input.focus();
                input.setSelectionRange(newPos, newPos);
            }, 10);
        }
        setShowEmojis(false);
    };

    /** Cierra el panel de emojis al hacer clic fuera o Escape; permite elegir varios seguidos. */
    useEffect(() => {
        if (!showEmojis) return;
        const onPointerDown = (ev: PointerEvent) => {
            const root = commentEmojiPopoverRef.current;
            if (root && !root.contains(ev.target as Node)) {
                setShowEmojis(false);
            }
        };
        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') setShowEmojis(false);
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown, true);
        };
    }, [showEmojis]);

    const handleTagClick = (e: MouseEvent) => {
        e.preventDefault();
        setNewComment(prev => prev + (prev.endsWith(' ') || prev.length === 0 ? '@' : ' @'));
        setTimeout(() => commentInputRef.current?.focus(), 50);
    };

    const handleDelete = async () => {
        if (!token || !canModeratePost) return;
        if (!confirm('¿Eliminar esta publicación?')) return;
        const res = await fetch(`/api/social/posts/${localPost.id}`, {
            method: 'DELETE',
            headers: { authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert(data.error || 'No se pudo eliminar la publicación');
            return;
        }
        onDelete?.(localPost.id);
        setMenuOpen(false);
    };

    const handleReport = () => {
        setMenuOpen(false);
        if (!token) return;
        setShowReportModal(true);
    };

    const startEditing = () => {
        setMenuOpen(false);
        setEditBody(localPost.body || '');
        setEditImages((localPost.images || []).map(url => ({ id: Math.random().toString(), url })));
        setIsEditing(true);
    };

    const saveEdit = async () => {
        if (!token) return;
        const text = editBody.trim();
        if (!text && editImages.length === 0) return alert('El post no puede estar vacío');
        if (editImages.length > 15) return alert('Máximo 15 archivos permitidos');
        if (text.length > 2000) return alert('El texto es muy largo');

        setIsSaving(true);
        try {
            const finalImageUrls: string[] = [];
            for (const img of editImages) {
                if (img.url) {
                    finalImageUrls.push(img.url);
                } else if (img.file) {
                    const formData = new FormData();
                    formData.append('files', img.file);
                    formData.append('purpose', 'post');
                    const uploadRes = await fetch('/api/social/upload', {
                        method: 'POST',
                        headers: { authorization: `Bearer ${token}` },
                        body: formData
                    });
                    const d = await uploadRes.json();
                    if (d.urls?.length > 0) finalImageUrls.push(d.urls[0]);
                }
            }

            const res = await fetch(`/api/social/posts/${localPost.id}`, {
                method: 'PATCH',
                headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    body: text,
                    images: finalImageUrls,
                    expected_updated_at: localPost.updated_at || localPost.created_at
                })
            });
            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                alert(data.error || 'Error al guardar');
            } else {
                setLocalPost(prev => ({ ...prev, body: text, images: finalImageUrls, updated_at: data.updated_at }));
                setIsEditing(false);
            }
        } catch (e) {
            alert('Fallo de red al editar');
        } finally {
            setIsSaving(false);
        }
    };

    const handleEditFile = (files: FileList | null) => {
        if (!files) return;
        let firstReject: string | null = null;
        let rejectCount = 0;
        const added: { id: string; file: File; preview: string }[] = [];
        for (const f of Array.from(files)) {
            const err = validatePostAttachmentFile(f);
            if (err) {
                rejectCount += 1;
                if (!firstReject) firstReject = err;
                continue;
            }
            added.push({ id: Math.random().toString(), file: f, preview: URL.createObjectURL(f) });
        }
        if (firstReject) {
            alert(rejectCount > 1 ? `${firstReject} (${rejectCount} archivos rechazados).` : firstReject);
        }
        if (added.length === 0) return;
        if (editImages.length + added.length > 15) return alert('Máximo 15 archivos permitidos');
        setEditImages(prev => [...prev, ...added]);
    };

    const copyLink = () => {
        navigator.clipboard.writeText(`${window.location.origin}/perfil/${encodeURIComponent(profilePathId)}?post=${localPost.id}`);
        setShowShare(false);
        alert('Enlace del post copiado al portapapeles');
    };

    const shareWhatsApp = () => {
        const url = `${window.location.origin}/perfil/${encodeURIComponent(profilePathId)}?post=${localPost.id}`;
        window.open(`https://wa.me/?text=${encodeURIComponent('Mira esta publicación: ' + url)}`);
        setShowShare(false);
    };

    const openShareModal = (mode: 'profile' | 'community' = 'profile') => {
        if (!token) {
            alert('Aún no has iniciado sesión.');
            return;
        }
        setShowShare(false);
        setShareModalMode(mode);
        setSelectedShareCommunityId('');
        setIsShareModalOpen(true);
        setShareQuoteText('');
    };

    const submitShareModal = async () => {
        if (!token) return;
        const resolvedShareId =
            localPost.is_share && localPost.shared_post ? localPost.shared_post.id : localPost.id;
        const bodyText = shareQuoteText.trim() || null;

        if (shareModalMode === 'community') {
            if (!selectedShareCommunityId) {
                alert('Elige un grupo de comunidad.');
                return;
            }
        }

        setIsSharingPost(true);
        try {
            if (shareModalMode === 'community') {
                const res = await fetch('/api/social/posts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        body: bodyText,
                        images: [],
                        shared_post_id: resolvedShareId,
                        community_id: selectedShareCommunityId,
                    }),
                });
                const data = await res.json();
                if (res.ok && data.post) {
                    const cn = shareCommunities.find((c) => c.id === selectedShareCommunityId)?.name || 'la comunidad';
                    alert(`¡Publicación compartida en «${cn}»!`);
                    setIsShareModalOpen(false);
                } else {
                    alert(data.error || 'Error al compartir en la comunidad.');
                }
            } else {
                const res = await fetch('/api/social/posts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        body: bodyText,
                        images: [],
                        shared_post_id: resolvedShareId,
                        profile_wall_only: true,
                    }),
                });
                const data = await res.json();
                if (res.ok && data.post) {
                    alert('¡Publicación compartida en tu Perfil con éxito!');
                    setIsShareModalOpen(false);
                } else {
                    alert(data.error || 'Error al compartir la publicación.');
                }
            }
        } catch {
            alert('Ocurrió un error al intentar compartir.');
        } finally {
            setIsSharingPost(false);
        }
    };

    const shareNative = async () => {
         try {
             await navigator.share({
                 title: `Publicación de ${displayName}`,
                 url: `${window.location.origin}/perfil/${encodeURIComponent(profilePathId)}?post=${localPost.id}`
             });
         } catch(e) {}
         setShowShare(false);
    };

    const renderText = (text: string) => {
        if (!text) return null;
        // Dividir por menciones, URLs y stickers premium [s:pack:name]
        const parts = text.split(/(@[A-Za-z0-9_.]+|https?:\/\/[^\s]+|\[s:[a-z0-9-]+:[^\]]+\])/g);
        return parts.map((part, i) => {
            if (part.startsWith('[s:') && part.endsWith(']')) {
                const match = part.match(PREMIUM_EMOJI_REGEX);
                if (match) {
                    const cleanMatch = part.replace(/[\[\]]/g, '').split(':');
                    const packId = cleanMatch[1];
                    const reactionName = cleanMatch[2];
                    const emoji = resolvePremiumEmoji(packId, reactionName);
                    if (emoji) {
                        return (
                            <img
                                key={i}
                                src={emoji.image}
                                alt={emoji.name}
                                className="inline-block h-[1.35em] w-auto align-text-bottom mx-0.5 object-contain"
                                title={emoji.name}
                            />
                        );
                    }
                }
            }

            if (part.startsWith('@') && part.length > 1) {
                const nickname = part
                    .slice(1)
                    .replace(/^@+/, '')
                    .replace(/[.,!?;:]+$/g, '');
                if (!nickname) return <span key={i}>{part}</span>;
                return (
                    <Link
                        key={i}
                        href={`/perfil/${encodeURIComponent(nickname)}`}
                        className="text-blue-500 font-semibold hover:underline bg-blue-50 px-0.5 rounded transition-colors"
                        title={`Ver perfil de @${nickname}`}
                    >
                        {part}
                    </Link>
                );
            } else if (part.startsWith('http')) {
                return (
                    <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline break-all">
                        {part}
                    </a>
                );
            }
            return <span key={i}>{part}</span>;
        });
    };

    const renderEmbeds = (text: string) => {
        if (!text) return null;
        const urls = text.match(/https?:\/\/[^\s]+/g) || [];
        // Filtramos para evitar renderizar el mismo embed duplicado si posteó la URL dos veces
        const uniqueUrls = Array.from(new Set(urls));
        
        return uniqueUrls.map((url, i) => {
            const ytId = extractYouTubeId(url);
            if (ytId) {
                return <FeedYoutubeEmbed key={`yt-${i}`} videoId={ytId} />;
            }

            if (isTiktokPostUrl(url)) {
                return <FeedTiktokEmbed key={`tt-${i}`} url={url} />;
            }

            if (isFacebookVideoEmbedUrl(url)) {
                return <FacebookVideoEmbed key={`fb-${i}`} url={url} />;
            }

            // Direct Video (MP4, WebM)
            if (url.match(/\.(mp4|webm|ogg)(\?.*)?$/i)) {
                return (
                    <div
                        key={`vid-${i}`}
                        className="mt-3 relative w-full aspect-video max-h-[min(70vh,520px)] rounded-xl overflow-hidden bg-black shadow-sm flex-shrink-0"
                    >
                        <FeedAutoplayVideo url={url} alt="vídeo" className="absolute inset-0 h-full w-full object-cover" />
                    </div>
                );
            }

            // Direct Audio (MP3, WAV)
            if (url.match(/\.(mp3|wav|ogg)(\?.*)?$/i)) {
                return (
                    <div key={`aud-${i}`} className="mt-3 w-full shadow-sm rounded-full overflow-hidden flex-shrink-0">
                        <audio src={url} controls className="w-full h-10 outline-none" />
                    </div>
                );
            }
            
            return null;
        });
    };

    return (
        <article
            id={`gp-post-${localPost.id}`}
            className="relative z-0 overflow-visible bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
        >
            <Suspense fallback={null}>
                <PostCardDeepLinkBridge
                    postId={localPost.id}
                    setShowComments={setShowComments}
                    loadComments={loadComments}
                    comments={comments}
                    loadingComments={loadingComments}
                />
            </Suspense>
            {/* Header */}
            <div className="relative z-30 flex items-center gap-3 px-4 pt-4 pb-2">
                <Link href={`/perfil/${encodeURIComponent(profilePathId)}`} className="flex-shrink-0">
                    <ProfileAvatarRingFrame
                        variant="profile"
                        colorKey={authorRingColorKey}
                        className="h-10 w-10 text-gray-700 shadow-sm text-sm font-bold"
                    >
                        {localPost.profiles?.avatar_url
                            ? <img src={localPost.profiles.avatar_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            : initial}
                    </ProfileAvatarRingFrame>
                </Link>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-gray-900 flex items-center gap-1.5 flex-wrap min-w-0">
                        <Link href={authorProfileHref} className="hover:text-[#E91E63] transition-colors shrink-0">
                            {displayName}
                        </Link>
                        {showCreatorBadgeNextToAuthor ? <ContentCreatorBadgeIcon size="md" /> : null}
                        {!hideCommunityBadge && localPost.communities?.id && localPost.communities?.name ? (
                            <Link
                                href={`/comunidad/${localPost.communities.id}`}
                                className="inline-flex items-center gap-0.5 rounded-md border border-gray-100 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-700 hover:bg-gray-100 transition-colors max-w-[min(100%,12rem)] min-w-0"
                                title={`Ver comunidad: ${localPost.communities.name}`}
                            >
                                <Users className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                                <span className="truncate">En {localPost.communities.name}</span>
                            </Link>
                        ) : null}
                    </p>
                    {localPost.profiles?.nickname && (
                        <Link href={authorProfileHref} className="mt-0 block text-[11px] text-gray-400 font-medium hover:underline">
                            @{localPost.profiles.nickname.replace(/^@/, '')}
                        </Link>
                    )}
                    {(localPost.profiles as any)?.is_business && (
                        <p className="text-[10px] text-gray-400 font-medium leading-tight">Empresa</p>
                    )}
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-400">
                        <span>
                            {timeAgo(localPost.created_at)}
                            {localPost.updated_at && localPost.updated_at !== localPost.created_at && ' (Editado)'}
                        </span>
                        <PostAudienceBadge audience={localPost.post_audience} />
                    </div>
                </div>
                {canModeratePost ? (
                    <div className="relative">
                        <button onClick={() => setMenuOpen(p => !p)} className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400">
                            <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                            <div className="absolute right-0 top-full mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-10 py-1 w-56">
                                <button onClick={startEditing} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                                    <Edit2 className="w-3.5 h-3.5" /> Editar
                                </button>
                                <button onClick={handleDelete} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 border-t border-gray-100">
                                    <Trash2 className="w-3.5 h-3.5" /> Eliminar
                                </button>
                                {token && currentUserId && (
                                    <>
                                        {localPost.community_id && (
                                            <button
                                                onClick={() => {
                                                    setReportTarget({ id: localPost.id, type: 'post', destination: 'community' });
                                                    setShowReportModal(true);
                                                    setMenuOpen(false);
                                                }}
                                                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-amber-600 hover:bg-amber-50 border-t border-gray-100"
                                            >
                                                <ShieldAlert className="w-3.5 h-3.5" /> Denunciar al Administrador
                                            </button>
                                        )}
                                        <button
                                            onClick={() => {
                                                setReportTarget({ id: localPost.id, type: 'post', destination: 'gopocket' });
                                                setShowReportModal(true);
                                                setMenuOpen(false);
                                            }}
                                            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-orange-600 hover:bg-orange-50 ${!localPost.community_id ? 'border-t border-gray-100' : ''}`}
                                        >
                                            <Flag className="w-3.5 h-3.5" /> Denunciar con GoPocket
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                ) : token && currentUserId ? (
                    <div className="relative">
                        <button onClick={() => setMenuOpen(p => !p)} className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400">
                            <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                            <div className="absolute right-0 top-full mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-10 py-1 w-56">
                                {localPost.community_id && (
                                    <button
                                        onClick={() => {
                                            setReportTarget({ id: localPost.id, type: 'post', destination: 'community' });
                                            setShowReportModal(true);
                                            setMenuOpen(false);
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-amber-600 hover:bg-amber-50"
                                    >
                                        <ShieldAlert className="w-3.5 h-3.5" /> Denunciar al Administrador
                                    </button>
                                )}
                                <button
                                    onClick={() => {
                                        setReportTarget({ id: localPost.id, type: 'post', destination: 'gopocket' });
                                        setShowReportModal(true);
                                        setMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-orange-600 hover:bg-orange-50 ${localPost.community_id ? 'border-t border-gray-100' : ''}`}
                                >
                                    <Flag className="w-3.5 h-3.5" /> Denunciar con GoPocket
                                </button>
                            </div>
                        )}
                    </div>
                ) : null}
            </div>

            {/* Modal de Compartir */}
            {isShareModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !isSharingPost && setIsShareModalOpen(false)} />
                    <div className="relative bg-white rounded-2xl w-full max-w-lg shadow-[0_8px_32px_rgba(0,0,0,0.2)] animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                        
                        {/* Cabecera */}
                        <div className="flex items-center justify-between p-4 border-b border-gray-100">
                            <h3 className="text-lg flex-1 text-center font-bold text-gray-900 pr-8">Compartir publicación</h3>
                            <button 
                                onClick={() => setIsShareModalOpen(false)} 
                                disabled={isSharingPost}
                                className="absolute right-4 p-2 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors disabled:opacity-50"
                            >
                                <X className="w-4 h-4 text-gray-600" />
                            </button>
                        </div>

                        {/* Cuerpo (Scrollable) */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            <div className="flex rounded-xl border border-gray-200 p-1 bg-gray-50/80">
                                <button
                                    type="button"
                                    disabled={isSharingPost}
                                    onClick={() => setShareModalMode('profile')}
                                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                                        shareModalMode === 'profile'
                                            ? 'bg-white text-gray-900 shadow-sm'
                                            : 'text-gray-500 hover:text-gray-800'
                                    }`}
                                >
                                    Mi perfil
                                </button>
                                <button
                                    type="button"
                                    disabled={isSharingPost}
                                    onClick={() => setShareModalMode('community')}
                                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                                        shareModalMode === 'community'
                                            ? 'bg-white text-gray-900 shadow-sm'
                                            : 'text-gray-500 hover:text-gray-800'
                                    }`}
                                >
                                    Comunidad
                                </button>
                            </div>

                            {shareModalMode === 'community' && (
                                <div className="space-y-2">
                                    <label className="block text-[11px] font-bold uppercase tracking-wide text-gray-500">
                                        Grupo
                                    </label>
                                    {shareCommunitiesLoading ? (
                                        <p className="text-sm text-gray-400 flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" /> Cargando tus grupos…
                                        </p>
                                    ) : shareCommunities.length === 0 ? (
                                        <p className="text-sm text-gray-600 leading-snug">
                                            No perteneces a ningún grupo aún.{' '}
                                            <Link href="/dashboard/comunidades/crear" className="text-pink-600 font-semibold hover:underline">
                                                Crear comunidad
                                            </Link>
                                            {' · '}
                                            <Link href="/comunidades/crear" className="text-pink-600 font-semibold hover:underline">
                                                Ver comunidades
                                            </Link>
                                        </p>
                                    ) : (
                                        <select
                                            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-pink-100"
                                            value={selectedShareCommunityId}
                                            onChange={(e) => setSelectedShareCommunityId(e.target.value)}
                                            disabled={isSharingPost}
                                        >
                                            <option value="">Elige un grupo…</option>
                                            {shareCommunities.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>
                            )}

                            {/* Área de texto del usuario (Opcional) */}
                            <textarea
                                placeholder="Escribe algo sobre esto... (opcional)"
                                className="w-full resize-none text-base outline-none text-gray-800 placeholder:text-gray-400 min-h-[80px]"
                                value={shareQuoteText}
                                onChange={(e) => setShareQuoteText(e.target.value)}
                                disabled={isSharingPost}
                            />

                            {/* Preview Cita (Original Post) */}
                            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm flex flex-col">
                                <div className="p-3 bg-gray-50/50 border-b border-gray-100 flex items-center gap-2">
                                    <ProfileAvatarRingFrame
                                        variant="small"
                                        colorKey={normalizeAvatarRingColor(localPost.profiles?.avatar_ring_color)}
                                        className="h-6 w-6 text-gray-700 text-[10px] font-bold uppercase shadow-inner"
                                    >
                                        {initial}
                                    </ProfileAvatarRingFrame>
                                    <span className="text-sm font-bold text-gray-700 inline-flex items-center gap-1.5 flex-wrap">
                                        <span>{displayName}</span>
                                        {showCreatorBadgeNextToAuthor ? <ContentCreatorBadgeIcon /> : null}
                                    </span>
                                </div>
                                <div className="p-3 text-sm text-gray-600 line-clamp-3">
                                    {renderText(localPost.body || '')}
                                </div>
                                {validImages.length > 0 && (
                                    <div className="h-40 w-full overflow-hidden bg-gray-100 border-t border-gray-100 relative">
                                        <PostWallMediaUrl
                                            url={validImages[0]}
                                            alt="vista previa"
                                            className="w-full h-full object-cover"
                                            metrics={videoMetricsForUrl(localPost, validImages[0])}
                                            onStatsUpdate={(c) =>
                                                setLocalPost((p) => ({
                                                    ...p,
                                                    video_storage_metrics: mergeVideoStorageMetrics(
                                                        p.video_storage_metrics,
                                                        validImages[0],
                                                        c,
                                                    ),
                                                }))
                                            }
                                        />
                                        {validImages.length > 1 && (
                                            <div className="absolute right-2 bottom-2 bg-black/60 backdrop-blur text-white text-xs font-bold px-2 py-1 rounded-lg">
                                                +{validImages.length - 1} más
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer - Botón */}
                        <div className="p-4 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex justify-end">
                            <button
                                onClick={() => void submitShareModal()}
                                disabled={
                                    isSharingPost ||
                                    (shareModalMode === 'community' &&
                                        (!selectedShareCommunityId || shareCommunities.length === 0))
                                }
                                className="w-full sm:w-auto bg-[#E91E63] hover:bg-[#D81B60] active:scale-95 disabled:bg-red-300 disabled:scale-100 text-white font-bold px-8 py-2.5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                            >
                                {isSharingPost ? (
                                    <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Publicando...</>
                                ) : shareModalMode === 'community' ? (
                                    'Compartir en el grupo'
                                ) : (
                                    'Compartir en mi perfil'
                                )}
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {/* Content Area */}
            {isEditing ? (
                <div className="px-4 pb-3 space-y-3">
                    <textarea 
                        value={editBody} 
                        onChange={e => setEditBody(e.target.value)} 
                        placeholder="Edita tu publicación..."
                        className="w-full bg-gray-50 border-gray-200 border rounded-xl p-3 text-sm min-h-[100px] outline-none focus:ring-2 focus:ring-red-100 focus:border-red-400 transition-all resize-none"
                    />
                    
                    {editImages.length > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                            {editImages.map(img => (
                                <div key={img.id} className="relative bg-gray-100 rounded-lg overflow-hidden h-32 border border-gray-200">
                                    {(() => {
                                        const src = img.preview || img.url || '';
                                        const asVideo =
                                            (Boolean(img.file) && isPostVideoFile(img.file!)) ||
                                            (Boolean(src) && isPostVideoUrl(src));
                                        if (asVideo && src) {
                                            return (
                                                <video
                                                    src={src}
                                                    className="w-full h-full object-cover"
                                                    muted
                                                    playsInline
                                                    controls
                                                    preload="metadata"
                                                />
                                            );
                                        }
                                        return <img src={src} className="w-full h-full object-cover" alt="" />;
                                    })()}
                                    <button onClick={() => setEditImages(p => p.filter(i => i.id !== img.id))} className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1 hover:bg-black/80">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                    
                    <div className="flex items-center gap-3">
                        <input ref={editFileRef} type="file" accept={POST_MEDIA_FILE_ACCEPT} multiple className="hidden" onChange={e => handleEditFile(e.target.files)} />
                        <button onClick={() => editFileRef.current?.click()} disabled={editImages.length >= 15} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50">
                            <ImageIcon className="w-4 h-4" /> Foto / vídeo
                        </button>
                        <div className="flex-1" />
                        <button onClick={() => setIsEditing(false)} className="px-4 py-1.5 text-sm font-medium text-gray-500 hover:bg-gray-100 rounded-lg transition-colors">
                            Cancelar
                        </button>
                        <button onClick={saveEdit} disabled={isSaving} className="px-4 py-1.5 bg-red-500 hover:bg-red-600 text-white text-sm font-medium rounded-lg flex items-center gap-2 disabled:opacity-70 transition-colors shadow-sm">
                            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                            {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    {/* Text — colapsa textos largos con "Seguir Leyendo..." */}
                    {localPost.body && (() => {
                        const isLong = localPost.body.length > MAX_COLLAPSED_CHARS;
                        const displayBody = isLong && !expandBody
                            ? localPost.body.slice(0, MAX_COLLAPSED_CHARS).trimEnd()
                            : localPost.body;
                        return (
                            <div className="px-4 py-2 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
                                {renderText(displayBody)}
                                {isLong && !expandBody && (
                                    <span>
                                        {'… '}
                                        <button
                                            onClick={() => setExpandBody(true)}
                                            className="text-[#E91E63] font-semibold hover:underline focus:outline-none"
                                        >
                                            Seguir Leyendo
                                        </button>
                                    </span>
                                )}
                                {(!isLong || expandBody) && renderEmbeds(localPost.body)}
                                {(!isLong || expandBody) && localPost.link_preview ? (
                                    <LinkPreviewCard preview={localPost.link_preview} className="mt-3" />
                                ) : null}
                            </div>
                        );
                    })()}

                    {localPost.live_session_id && embedLiveSessionActive && !localPost.is_share ? (
                        <FeedLiveHlsEmbed
                            sessionId={localPost.live_session_id}
                            posterUrl={liveWallPosterUrl}
                            viewerCount={embedLiveViewerCount}
                            streamerName={displayName}
                            className="mt-1"
                        />
                    ) : null}


                    {/* Shared Post Render */}
                    {localPost.is_share && (
                        <div className="mx-4 mb-3 border border-gray-200 rounded-xl overflow-hidden bg-gray-50/50">
                            {localPost.shared_post ? (
                                <div className="p-0">
                                   <div className="p-3 flex items-center gap-2 border-b border-gray-100 bg-white hover:bg-gray-50 transition-colors">
                                       <Link
                                           href={
                                               (localPost.shared_post.profiles as any)?.is_business
                                                   ? `/negocio/${encodeURIComponent(localPost.shared_post.profiles?.nickname?.replace(/^@+/, '') || '')}`
                                                   : `/perfil/${encodeURIComponent(localPost.shared_post.user_id)}`
                                           }
                                           className="flex items-center gap-2 flex-1"
                                       >
                                           <ProfileAvatarRingFrame
                                               variant="small"
                                               colorKey={sharedAuthorRingColorKey}
                                               className="h-6 w-6 text-gray-700 text-[10px] font-bold uppercase"
                                           >
                                              {localPost.shared_post.profiles?.avatar_url ? <img src={localPost.shared_post.profiles.avatar_url} className="h-full w-full object-cover" alt="" /> : ((localPost.shared_post.profiles?.nickname || localPost.shared_post.profiles?.full_name || 'U')[0]?.toUpperCase())}
                                           </ProfileAvatarRingFrame>
                                           <div className="flex flex-col flex-1 min-w-0">
                                              {(localPost.shared_post.profiles as any)?.is_business ? (
                                                  <>
                                                      <span className="text-xs font-bold text-gray-800 hover:text-pink-600 transition-colors truncate">
                                                          {publicProfileHeadlineName(localPost.shared_post.profiles)}
                                                      </span>
                                                      {localPost.shared_post.profiles?.nickname?.replace(/^@+/, '').trim() ? (
                                                          <span className="text-[10px] text-gray-400 font-medium truncate">
                                                              @{localPost.shared_post.profiles.nickname.replace(/^@+/, '')}
                                                          </span>
                                                      ) : null}
                                                      <span className="text-[9px] text-gray-400 font-medium">Empresa</span>
                                                  </>
                                              ) : (
                                                  <span className="text-xs font-bold text-gray-800 hover:text-pink-600 transition-colors truncate">
                                                      {localPost.shared_post.profiles?.nickname?.replace(/^@+/, '@') ||
                                                          localPost.shared_post.profiles?.full_name}
                                                  </span>
                                              )}
                                              <span className="text-[10px] text-gray-400">{timeAgo(localPost.shared_post.created_at)}</span>
                                           </div>
                                       </Link>
                                   </div>
                                   {/* Cuerpo anidado */}
                                   {(localPost.shared_post.body) && (
                                       <div className="px-3 py-2 text-sm text-gray-700 whitespace-pre-wrap">
                                          {renderText(localPost.shared_post.body || '')}
                                          {renderEmbeds(localPost.shared_post.body || '')}
                                          {localPost.shared_post.link_preview ? (
                                              <LinkPreviewCard
                                                  preview={localPost.shared_post.link_preview}
                                                  className="mt-2"
                                              />
                                          ) : null}
                                       </div>
                                   )}
                                   {/* Imagenes anidadas */}
                                   {sharedValidImages.length > 0 && (
                                       <div
                                           className="relative w-full bg-black mt-1 overflow-hidden cursor-pointer"
                                           title={
                                               isPostVideoUrl(sharedValidImages[sharedImgIdx])
                                                   ? 'Vídeo: usa el botón descargar'
                                                   : 'Clic en la imagen para descargar'
                                           }
                                           onClick={(e) => {
                                               if ((e.target as HTMLElement).closest('button')) return;
                                               const u = sharedValidImages[sharedImgIdx];
                                               if (!u) return;
                                               if (isPostVideoUrl(u)) return;
                                               void handleDownloadSharedMedia(u, sharedImgIdx);
                                           }}
                                           onTouchStart={(e) => {
                                               swipeStartXRef.current = null;
                                               sharedSwipeStartXRef.current = e.touches[0]?.clientX ?? null;
                                           }}
                                           onTouchEnd={(e) => {
                                               const start = sharedSwipeStartXRef.current;
                                               const end = e.changedTouches[0]?.clientX ?? null;
                                               sharedSwipeStartXRef.current = null;
                                               if (start == null || end == null || sharedValidImages.length <= 1) return;
                                               const delta = end - start;
                                               if (Math.abs(delta) < 40) return;
                                               if (delta < 0) setSharedImgIdx((p) => Math.min(sharedValidImages.length - 1, p + 1));
                                               else setSharedImgIdx((p) => Math.max(0, p - 1));
                                           }}
                                       >
                                           <PostWallMediaUrl
                                               url={sharedValidImages[sharedImgIdx]}
                                               alt="contenido compartido"
                                               className={
                                                   isStickerPackImageUrl(sharedValidImages[sharedImgIdx])
                                                       ? 'w-full max-h-[263px] object-cover'
                                                       : 'w-full max-h-[350px] object-cover'
                                               }
                                               metrics={videoMetricsForUrl(localPost, sharedValidImages[sharedImgIdx])}
                                               onStatsUpdate={(c) =>
                                                   setLocalPost((p) => ({
                                                       ...p,
                                                       video_storage_metrics: mergeVideoStorageMetrics(
                                                           p.video_storage_metrics,
                                                           sharedValidImages[sharedImgIdx],
                                                           c,
                                                       ),
                                                   }))
                                               }
                                           />
                                           {isPostVideoUrl(sharedValidImages[sharedImgIdx]) ? (
                                               <button
                                                   type="button"
                                                   className="absolute top-11 right-2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 shadow-md"
                                                   title="Descargar vídeo"
                                                   aria-label="Descargar vídeo"
                                                   onClick={(e) => {
                                                       e.stopPropagation();
                                                       const u = sharedValidImages[sharedImgIdx];
                                                       if (u) void handleDownloadSharedMedia(u, sharedImgIdx);
                                                   }}
                                               >
                                                   <Download className="h-4 w-4" />
                                               </button>
                                           ) : null}
                                           {sharedValidImages.length > 1 ? (
                                               <>
                                                   <div className="absolute top-2 right-2 bg-black/60 text-white text-[11px] font-semibold px-2 py-1 rounded-full">
                                                       {sharedImgIdx + 1}/{sharedValidImages.length}
                                                   </div>
                                                   <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                                                       {sharedValidImages.map((_, i) => (
                                                           <button
                                                               key={i}
                                                               onClick={() => setSharedImgIdx(i)}
                                                               className={`w-2 h-2 rounded-full transition-all ${i === sharedImgIdx ? 'bg-white scale-110' : 'bg-white/45'}`}
                                                               aria-label={`Ir al contenido ${i + 1}`}
                                                           />
                                                       ))}
                                                   </div>
                                                   <div className="absolute top-2 left-2 bg-black/55 text-white text-[10px] px-2 py-1 rounded-full">
                                                       Desliza
                                                   </div>
                                               </>
                                           ) : null}
                                       </div>
                                   )}
                                </div>
                            ) : (
                                <div className="p-6 flex flex-col items-center justify-center text-center gap-2 bg-gray-50">
                                     <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center"><X className="w-5 h-5"/></div>
                                     <p className="text-sm font-bold text-gray-600">Este contenido ya no está disponible</p>
                                     <p className="text-xs text-gray-400">Es posible que el creador original lo haya eliminado</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Images (Sólo si NO es un Share anidado) */}
                    {!localPost.is_share && validImages.length > 0 && (
                        <div
                            className={`relative mt-1 overflow-hidden transition-all cursor-pointer ${
                                isStickerPackImageUrl(validImages[imgIdx]) 
                                    ? 'bg-transparent px-4' 
                                    : 'bg-black'
                            }`}
                            title={
                                isPostVideoUrl(validImages[imgIdx])
                                    ? 'Vídeo: usa el botón descargar'
                                    : 'Clic en la imagen para descargar'
                            }
                            onClick={(e) => {
                                if ((e.target as HTMLElement).closest('button')) return;
                                const u = validImages[imgIdx];
                                if (!u) return;
                                if (isPostVideoUrl(u)) return;
                                void handleDownloadPostMedia(u, imgIdx);
                            }}
                            onTouchStart={(e) => {
                                sharedSwipeStartXRef.current = null;
                                swipeStartXRef.current = e.touches[0]?.clientX ?? null;
                            }}
                            onTouchEnd={(e) => {
                                const start = swipeStartXRef.current;
                                const end = e.changedTouches[0]?.clientX ?? null;
                                swipeStartXRef.current = null;
                                if (start == null || end == null || validImages.length <= 1) return;
                                const delta = end - start;
                                if (Math.abs(delta) < 40) return;
                                if (delta < 0) setImgIdx((p) => Math.min(validImages.length - 1, p + 1));
                                else setImgIdx((p) => Math.max(0, p - 1));
                            }}
                        >
                            <PostWallMediaUrl
                                url={validImages[imgIdx]}
                                alt="publicación"
                                className={
                                    isStickerPackImageUrl(validImages[imgIdx])
                                        ? 'h-[54px] w-auto object-contain py-1'
                                        : 'w-full max-h-[480px] object-cover'
                                }
                                metrics={videoMetricsForUrl(localPost, validImages[imgIdx])}
                                onStatsUpdate={(c) =>
                                    setLocalPost((p) => ({
                                        ...p,
                                        video_storage_metrics: mergeVideoStorageMetrics(
                                            p.video_storage_metrics,
                                            validImages[imgIdx],
                                            c,
                                        ),
                                    }))
                                }
                            />
                            {isPostVideoUrl(validImages[imgIdx]) ? (
                                <button
                                    type="button"
                                    className="absolute top-11 right-2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 shadow-md"
                                    title="Descargar vídeo"
                                    aria-label="Descargar vídeo"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const u = validImages[imgIdx];
                                        if (u) void handleDownloadPostMedia(u, imgIdx);
                                    }}
                                >
                                    <Download className="h-4 w-4" />
                                </button>
                            ) : null}
                            {validImages.length > 1 && (
                                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                                    {validImages.map((_, i) => (
                                        <button key={i} onClick={() => setImgIdx(i)}
                                            className={`w-2 h-2 rounded-full transition-all ${i === imgIdx ? 'bg-white scale-125' : 'bg-white/50'}`}
                                        />
                                    ))}
                                </div>
                            )}
                            {validImages.length > 1 && (
                                <>
                                    <div className="absolute top-2 right-2 bg-black/60 text-white text-[11px] font-semibold px-2 py-1 rounded-full">
                                        {imgIdx + 1}/{validImages.length}
                                    </div>
                                    <div className="absolute top-2 left-2 bg-black/55 text-white text-[10px] px-2 py-1 rounded-full">
                                        Desliza
                                    </div>
                                </>
                            )}
                            {validImages.length > 1 && imgIdx > 0 && (
                                <button onClick={() => setImgIdx(p => p - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full w-8 h-8 flex items-center justify-center text-xs">‹</button>
                            )}
                            {validImages.length > 1 && imgIdx < validImages.length - 1 && (
                                <button onClick={() => setImgIdx(p => p + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full w-8 h-8 flex items-center justify-center text-xs">›</button>
                            )}
                        </div>
                    )}
                </>
            )}

            {postGifts.length > 0 && (
                <div className="px-4 py-3 border-t border-gray-50 bg-gray-50/20">
                    <p className="text-[10px] uppercase font-black text-gray-600 tracking-widest mb-3 flex items-center gap-2">
                       <Gift className="w-3 h-3" />
                       Top regalos
                    </p>
                    <PostGiftRanking entries={giftRanking} />
                </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-4 px-4 py-3 border-t border-gray-50 flex-wrap relative">
                <button
                    type="button"
                    onClick={() => void togglePostLike()}
                    disabled={!token || likePending}
                    title={
                        !token
                            ? 'Inicia sesión para reaccionar'
                            : liked
                              ? 'Quitar me gusta'
                              : 'Dar me gusta'
                    }
                    aria-pressed={liked}
                    className={`flex items-center gap-1.5 text-sm font-medium transition-all active:scale-95 disabled:opacity-60 disabled:pointer-events-none ${
                        liked ? 'text-red-500' : 'text-gray-500 hover:text-red-400'
                    }`}
                >
                    <Heart className={`w-4.5 h-4.5 ${liked ? 'fill-red-500' : ''}`} />
                    <span>{likeCount}</span>
                </button>
                <button onClick={toggleComments}
                    className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-blue-500 transition-colors">
                    <MessageSquare className="w-4.5 h-4.5" />
                    <span>{commentCount}</span>
                </button>
                <button
                    type="button"
                    onClick={() => token && setShowGiftPanel(true)}
                    disabled={!token}
                    className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                    title={token ? 'Enviar regalo al autor' : 'Inicia sesión para enviar un regalo'}
                    aria-label={token ? 'Enviar regalo' : 'Inicia sesión para enviar un regalo'}
                >
                    <Gift className="w-5 h-5 shrink-0" />
                    <span className="hidden sm:inline">Regalo</span>
                    <span className="sm:hidden text-[11px] font-medium tracking-tight">Regalo</span>
                </button>

                <div className="relative">
                    <button onClick={() => setShowShare(p => !p)}
                        className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-green-600 transition-colors">
                        <Share2 className="w-4.5 h-4.5" />
                        <span>Compartir</span>
                    </button>
                    {showShare && (
                        <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowShare(false)} />
                        <div className="absolute bottom-full mb-2 left-0 sm:left-auto bg-white rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.12)] border border-gray-100 w-[17rem] sm:w-64 p-2 z-50 animate-in zoom-in-95 duration-100 flex flex-col gap-1 text-gray-700">
                            <p className="text-[10px] uppercase font-extrabold text-gray-400 px-3 pt-1 pb-2">Compartir en</p>
                            <button onClick={shareNative} className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl hover:bg-gray-50 transition-colors group">
                                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 group-hover:bg-blue-50 transition-colors"><ForwardIcon className="w-4 h-4 text-gray-600 group-hover:text-blue-600" /></div>
                                <span className="text-sm font-semibold">Más opciones...</span>
                            </button>
                            <button onClick={copyLink} className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl hover:bg-gray-50 transition-colors group">
                                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 group-hover:bg-gray-200 transition-colors"><LinkIcon className="w-4 h-4 text-gray-600" /></div>
                                <span className="text-sm font-semibold">Copiar enlace</span>
                            </button>
                            <button onClick={shareWhatsApp} className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl hover:bg-green-50 transition-colors group">
                                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 group-hover:bg-green-500 transition-colors"><MessageSquare className="w-4 h-4 text-green-600 group-hover:text-white" /></div>
                                <span className="text-sm font-semibold text-green-600">WhatsApp</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => openShareModal('profile')}
                                className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl hover:bg-red-50 transition-colors group"
                            >
                                <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0 group-hover:bg-red-600 transition-colors">
                                    <User className="w-4 h-4 text-red-600 group-hover:text-white" />
                                </div>
                                <span className="text-sm font-semibold text-red-600">En tu Perfil</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => openShareModal('community')}
                                className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl hover:bg-violet-50 transition-colors group"
                            >
                                <div className="w-8 h-8 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0 group-hover:bg-violet-600 transition-colors">
                                    <Users className="w-4 h-4 text-violet-700 group-hover:text-white" />
                                </div>
                                <span className="text-sm font-semibold text-violet-800">En una Comunidad</span>
                            </button>
                        </div>
                        </>
                    )}
                </div>

                <div className="flex-1" />
                {showComments ? (
                    <ChevronUp
                        className="w-4 h-4 text-gray-300 cursor-pointer"
                        onClick={toggleComments}
                        aria-label="Ocultar comentarios"
                    />
                ) : (
                    <ChevronDown
                        className="w-4 h-4 text-gray-300 cursor-pointer"
                        onClick={toggleComments}
                        aria-label="Ver comentarios"
                    />
                )}
            </div>

            {/* Comments */}
            {showComments && (
                <div className="border-t border-gray-50 px-4 pb-4 bg-gray-50/50 relative z-0">
                    {typeof document !== 'undefined' &&
                        commentMenu &&
                        createPortal(
                            <>
                                <button
                                    type="button"
                                    className="fixed inset-0 z-[220] cursor-default bg-black/20"
                                    aria-label="Cerrar menú"
                                    onClick={() => setCommentMenu(null)}
                                />
                                <div
                                    role="menu"
                                    className="fixed z-[221] min-w-[11rem] overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
                                    style={{ top: commentMenu.top, left: commentMenu.left }}
                                >
                                    {commentMenuIsOwn && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-gray-700 hover:bg-gray-50 active:bg-gray-100"
                                            onClick={() => {
                                                const id = commentMenu.id;
                                                setCommentMenu(null);
                                                setEditingCommentId(id);
                                                const row = comments.find((x: { id: string }) => x.id === id);
                                                setEditCommentDraft(row?.body || '');
                                            }}
                                        >
                                            <Edit2 className="h-3.5 w-3.5 shrink-0" /> Editar
                                        </button>
                                    )}
                                    {commentMenuCanDelete ? (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="flex w-full items-center gap-2 border-t border-gray-100 px-3 py-2.5 text-left text-xs text-red-600 hover:bg-red-50 active:bg-red-100"
                                            onClick={() => void deleteComment(commentMenu.id)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5 shrink-0" /> Eliminar
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-orange-600 hover:bg-orange-50 active:bg-orange-100 font-semibold"
                                            onClick={() => {
                                                const id = commentMenu.id;
                                                setCommentMenu(null);
                                                setReportTarget({ id, type: 'comment' });
                                                setShowReportModal(true);
                                            }}
                                        >
                                            <Flag className="h-3.5 w-3.5 shrink-0" /> Denunciar comentario
                                        </button>
                                    )}
                                </div>
                            </>,
                            document.body
                        )}
                    {loadingComments && <p className="text-xs text-gray-400 py-3 text-center">Cargando...</p>}
                    <div className="space-y-3 py-3">
                        {commentsOrderedFlat.map(({ row: c, depth }, flatIdx) => {
                            const cName = publicProfileHeadlineName(c.profiles);
                            const commentProfileHref = c.profiles?.is_business
                                ? `/negocio/${encodeURIComponent(c.profiles?.nickname?.replace(/^@+/, '') || '')}`
                                : `/perfil/${encodeURIComponent(String(c.user_id || c.profiles?.nickname?.replace(/^@+/, '') || ''))}`;
                            const av = c.profiles?.avatar_url;
                            const initial = (cName[0] || c.profiles?.nickname?.[0] || 'U').toUpperCase();
                            const isOwnComment = Boolean(currentUserId && sameUserId(currentUserId, c.user_id));
                            const isEditingThis = editingCommentId === c.id;
                            const hideGiftAttach =
                                Boolean(c.image_url) && isAutoGiftCommentBody(c.body);
                            const isPackSticker =
                                !hideGiftAttach && Boolean(c.image_url && isStickerPackImageUrl(c.image_url));
                            const stickerOnlyBubble =
                                isPackSticker && !String(c.body ?? '').trim();
                            // Primer comentario raíz (tipo TikTok)
                            const isFirstRootComment = flatIdx === 0 && depth === 0;
                            return (
                                <div
                                    key={c.id}
                                    id={`gp-comment-${c.id}`}
                                    className={`flex items-start gap-2 ${depth > 0 ? 'mt-1.5 border-l-2 border-gray-200 pl-3' : ''}`}
                                    style={depth > 0 ? { marginLeft: `${Math.min(depth, 3) * 24}px` } : undefined}
                                >
                                    <Link
                                        href={commentProfileHref}
                                        className="mt-0.5 shrink-0 block hover:opacity-90 transition-opacity"
                                        aria-label={`Perfil de ${cName}`}
                                    >
                                        <ProfileAvatarRingFrame
                                            variant="small"
                                            colorKey={normalizeAvatarRingColor(c.profiles?.avatar_ring_color)}
                                            className={depth > 0 ? 'h-6 w-6' : 'h-8 w-8'}
                                        >
                                            {av ? (
                                                <img
                                                    src={av}
                                                    alt=""
                                                    className="h-full w-full object-cover"
                                                    loading="lazy"
                                                    decoding="async"
                                                />
                                            ) : (
                                                <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-gray-500">
                                                    {initial}
                                                </span>
                                            )}
                                        </ProfileAvatarRingFrame>
                                    </Link>
                                    <div className="min-w-0 flex-1 flex flex-col gap-1">
                                    <div
                                        className={`rounded-xl flex flex-col items-stretch overflow-visible px-3 py-1.5 ${
                                            stickerOnlyBubble
                                                ? 'border-0 bg-transparent shadow-none'
                                                : 'border border-gray-100 bg-white shadow-sm'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2 min-w-0">
                                            <div className="min-w-0 flex flex-col items-start">
                                                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                                    <Link
                                                        href={commentProfileHref}
                                                        className="min-w-0 truncate text-[11px] font-bold text-gray-700 hover:text-pink-600"
                                                    >
                                                        {cName}
                                                    </Link>
                                                    {isFirstRootComment && (
                                                        <>
                                                            <span className="text-[10px] text-gray-400 shrink-0" aria-hidden>
                                                                ·
                                                            </span>
                                                            <span className="text-[10px] text-blue-500 font-medium shrink-0">
                                                                Primer comentario
                                                            </span>
                                                        </>
                                                    )}
                                                    <span className="text-[10px] text-gray-400 shrink-0">
                                                        · {timeAgo(c.created_at)}
                                                    </span>
                                                </div>
                                                {c.profiles?.is_business &&
                                                c.profiles?.nickname?.replace(/^@+/, '').trim() ? (
                                                    <span className="text-[10px] text-gray-400 font-medium truncate">
                                                        @{c.profiles.nickname.replace(/^@+/, '')}
                                                    </span>
                                                ) : null}
                                                {c.profiles?.is_business ? (
                                                    <span className="text-[9px] text-gray-400 font-medium">Empresa</span>
                                                ) : null}
                                            </div>
                                            {isOwnComment && token && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                        const menuWidth = 144;
                                                        const vw =
                                                            typeof window !== 'undefined'
                                                                ? window.innerWidth
                                                                : 400;
                                                        const left = Math.max(
                                                            8,
                                                            Math.min(rect.right - menuWidth, vw - menuWidth - 8)
                                                        );
                                                        const top = rect.bottom + 4;
                                                        setCommentMenu((m) =>
                                                            m?.id === c.id ? null : { id: c.id, top, left }
                                                        );
                                                    }}
                                                    className="shrink-0 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                                                    aria-label="Opciones del comentario"
                                                    aria-expanded={commentMenu?.id === c.id}
                                                >
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </button>
                                            )}
                                        </div>
                                        {isEditingThis ? (
                                            <div className="mt-2 space-y-2 w-full">
                                                {c.image_url && !hideGiftAttach && (
                                                    <a
                                                        href={c.image_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="block"
                                                    >
                                                        <img
                                                            src={c.image_url}
                                                            alt=""
                                                            className={
                                                                isPackSticker
                                                                    ? 'max-h-[36px] w-auto object-contain'
                                                                    : 'rounded-lg object-contain bg-gray-50 border border-gray-100 max-h-24 w-auto'
                                                            }
                                                            loading="lazy"
                                                            decoding="async"
                                                        />
                                                    </a>
                                                )}
                                                <textarea
                                                    value={editCommentDraft}
                                                    onChange={(e) => setEditCommentDraft(e.target.value)}
                                                    maxLength={500}
                                                    rows={3}
                                                    className="w-full text-xs text-gray-800 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-red-100 focus:border-red-300 resize-none"
                                                />
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingCommentId(null);
                                                            setEditCommentDraft('');
                                                        }}
                                                        disabled={savingCommentId === c.id}
                                                        className="text-xs font-medium text-gray-500 px-2 py-1 rounded-lg hover:bg-gray-100"
                                                    >
                                                        Cancelar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void saveCommentEdit(c.id)}
                                                        disabled={savingCommentId === c.id}
                                                        className="text-xs font-semibold text-white bg-red-500 hover:bg-red-600 px-3 py-1 rounded-lg disabled:opacity-60"
                                                    >
                                                        {savingCommentId === c.id ? 'Guardando…' : 'Guardar'}
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                {c.parent_comment_id && (() => {
                                                    const parent = comments.find((x: any) => x.id === c.parent_comment_id);
                                                    const parentName = parent ? publicProfileHeadlineName(parent.profiles) : null;
                                                    return parentName ? (
                                                        <span className="text-[10px] text-blue-500 font-semibold">@{parentName} </span>
                                                    ) : null;
                                                })()}
                                                {c.body && (
                                                    <p className={`text-gray-600 mt-0.5 whitespace-pre-wrap break-words w-full ${depth > 0 ? 'text-[11px]' : 'text-xs'}`}>
                                                        {renderText(c.body)}
                                                    </p>
                                                )}
                                                {c.image_url && !hideGiftAttach && (
                                                    <a href={c.image_url} target="_blank" rel="noopener noreferrer">
                                                        <img
                                                            src={c.image_url}
                                                            alt="Comentario"
                                                            loading="lazy"
                                                            decoding="async"
                                                            className={
                                                                isPackSticker
                                                                    ? 'mt-2 max-h-[48px] w-auto object-contain cursor-pointer hover:opacity-90 transition-opacity'
                                                                    : 'mt-2 rounded-lg object-contain bg-gray-50 border border-gray-100 max-h-36 w-auto cursor-pointer hover:opacity-90 transition-opacity'
                                                            }
                                                        />
                                                    </a>
                                                )}
                                            </>
                                        )}
                                    </div>
                                    {canReactToCommentId(c.id) && (
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 self-start pl-3 pr-1.5 py-0.5 min-h-[28px]">
                                            {token ? (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setReplyingTo({ id: c.id, name: cName });
                                                        setTimeout(() => commentInputRef.current?.focus(), 60);
                                                    }}
                                                    className="inline-flex items-center gap-1 rounded-md py-0.5 text-[11px] font-medium text-gray-500 hover:text-gray-600 hover:bg-gray-100/80 active:scale-[0.98]"
                                                >
                                                    <Reply className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                                    Replicar
                                                </button>
                                            ) : null}
                                            <button
                                                type="button"
                                                onClick={() => void toggleCommentLike(c.id)}
                                                disabled={!token || Boolean(commentLikePending[c.id])}
                                                title={
                                                    !token
                                                        ? 'Inicia sesión para reaccionar'
                                                        : c.liked_by_me
                                                          ? 'Quitar me gusta'
                                                          : 'Dar me gusta'
                                                }
                                                aria-pressed={Boolean(c.liked_by_me)}
                                                className={`inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-1 py-0.5 text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${
                                                    c.liked_by_me
                                                        ? 'text-red-500'
                                                        : 'text-gray-400 hover:bg-rose-50 hover:text-red-400'
                                                }`}
                                            >
                                                <Heart
                                                    className={`h-3.5 w-3.5 shrink-0 ${c.liked_by_me ? 'fill-red-500' : ''}`}
                                                />
                                                <span className="tabular-nums">{c.reaction_count ?? 0}</span>
                                            </button>
                                        </div>
                                    )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {token && (
                        <div className="mt-2 flex items-start gap-2">
                            <Link
                                href={currentUserId ? `/perfil/${encodeURIComponent(currentUserId)}` : '#'}
                                className="mt-0.5 shrink-0 block hover:opacity-90 transition-opacity"
                                onClick={(e) => {
                                    if (!currentUserId) e.preventDefault();
                                }}
                            >
                                <ProfileAvatarRingFrame
                                    variant={
                                        viewerAvatarRingColor != null && String(viewerAvatarRingColor).trim() !== ''
                                            ? 'small'
                                            : 'composerPlaceholder'
                                    }
                                    colorKey={normalizeAvatarRingColor(viewerAvatarRingColor)}
                                    className="h-8 w-8"
                                >
                                    {commentComposerAvatar ? (
                                        <img
                                            src={commentComposerAvatar}
                                            alt=""
                                            className="h-full w-full object-cover"
                                            loading="lazy"
                                            decoding="async"
                                        />
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-gray-500">
                                            {(currentUserName?.[0] || 'T').toUpperCase()}
                                        </span>
                                    )}
                                </ProfileAvatarRingFrame>
                            </Link>
                            <div className="flex flex-col gap-2 relative flex-1 min-w-0">
                                {replyingTo && (
                                    <div className="flex items-center justify-between gap-2 rounded-lg border border-pink-100 bg-pink-50/90 px-2.5 py-1.5 text-[11px] text-pink-950">
                                        <span className="min-w-0 truncate">
                                            Respondiendo a <strong>{replyingTo.name}</strong>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setReplyingTo(null)}
                                            className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-pink-700 hover:bg-pink-100"
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                )}
                                {commentImage && (
                                    <div
                                        className={
                                            commentImage.kind === 'sticker'
                                                ? 'relative inline-block h-[32px] w-[32px] overflow-visible'
                                                : 'relative inline-block h-20 w-20 overflow-hidden rounded-lg border border-gray-200 bg-gray-100'
                                        }
                                    >
                                        <img
                                            src={commentImage.preview}
                                            className={
                                                commentImage.kind === 'sticker'
                                                    ? 'h-full w-full object-contain'
                                                    : 'h-full w-full object-cover'
                                            }
                                            alt=""
                                            decoding="async"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCommentImage((prev) => {
                                                    if (prev?.kind === 'file' && prev.preview.startsWith('blob:')) {
                                                        URL.revokeObjectURL(prev.preview);
                                                    }
                                                    return null;
                                                });
                                            }}
                                            className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-black/80 transition-colors"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </div>
                                )}
                                <div className="flex items-center gap-2">
                                    <div className="flex-1 flex items-center bg-gray-100 border border-transparent rounded-[20px] px-1 focus-within:bg-white focus-within:border-gray-200 focus-within:shadow-sm focus-within:ring-2 focus-within:ring-red-100 transition-all">
                                        <input ref={commentInputRef} 
                                            value={newComment} 
                                            onChange={handleMentionChange}
                                            onKeyDown={e => {
                                                handleMentionKeyDown(e);
                                                if (!e.defaultPrevented && e.key === 'Enter') submitComment();
                                            }}
                                            placeholder={replyingTo ? 'Escribe una respuesta…' : 'Escribe un comentario…'}
                                            className="flex-1 text-[13px] bg-transparent pl-3 pr-1 py-2 outline-none text-gray-700 placeholder-gray-500" />
                                        <input ref={commentFileRef} type="file" accept="image/*" className="hidden"
                                            onChange={e => handleCommentFile(e.target.files)} />
                                        <button onClick={() => commentFileRef.current?.click()} className="p-1.5 text-gray-400 hover:text-green-500 hover:bg-green-50 rounded-full transition-colors mx-0.5" title="Adjuntar foto">
                                            <ImageIcon className="w-[16px] h-[16px]" />
                                        </button>
                                        
                                        <div ref={commentEmojiPopoverRef} className="relative flex items-center justify-center">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    setShowEmojis((v) => !v);
                                                }}
                                                className="p-1.5 text-gray-400 hover:text-yellow-500 hover:bg-yellow-50 rounded-full transition-colors mx-0.5"
                                                title="Emojis"
                                                aria-expanded={showEmojis}
                                            >
                                                <Smile className="w-[16px] h-[16px]" />
                                            </button>
                                            {showEmojis && (
                                                <div className="absolute bottom-full right-0 mb-2 z-50 animate-in zoom-in-95 duration-100">
                                                    <PremiumEmojiPicker
                                                        onSelectEmoji={(em) => handleEmojiClick(null, em)}
                                                        onSelectPremiumShortcode={handleCommentPremiumEmoji}
                                                        onSelectSticker={(url) => {
                                                            setCommentImage((prev) => {
                                                                if (prev?.kind === 'file' && prev.preview.startsWith('blob:')) {
                                                                    URL.revokeObjectURL(prev.preview);
                                                                }
                                                                return { kind: 'sticker', preview: url };
                                                            });
                                                            setShowEmojis(false);
                                                        }}
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        <button onClick={handleTagClick} className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-full transition-colors mr-1" title="Etiquetar">
                                            <AtSign className="w-[16px] h-[16px]" />
                                        </button>
                                        
                                        <MentionDropdown 
                                            showMenu={showMentionMenu} 
                                            users={mentionUsers} 
                                            loading={mentionLoading} 
                                            focusedIndex={mentionFocusedIndex} 
                                            onSelect={insertMention} 
                                        />
                                    </div>
                                    {/* Send button only shows if there's content */}
                                    {(newComment.trim().length > 0 || commentImage) && (
                                        <button onClick={submitComment} disabled={commentUploading}
                                            className="p-2 bg-red-500 hover:bg-red-600 text-white rounded-full transition-colors flex-shrink-0 animate-in fade-in zoom-in duration-200">
                                            {commentUploading ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Send className="w-[18px] h-[18px] ml-[2px]" />}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {giftPortalTarget
                ? createPortal(
                      <PostGiftPanel
                          open={showGiftPanel}
                          onClose={() => setShowGiftPanel(false)}
                          postId={localPost.id}
                          recipientName={displayName}
                          token={token}
                          onSent={() => {
                              void loadPostGifts();
                              void loadComments();
                          }}
                      />,
                      giftPortalTarget
                  )
                : null}
            {giftPortalTarget && showReportModal && token && reportTarget
                ? createPortal(
                      <ReportPostModal
                          targetId={reportTarget.id}
                          targetType={reportTarget.type}
                          destination={reportTarget.destination}
                          token={token}
                          onClose={() => setShowReportModal(false)}
                      />,
                      giftPortalTarget
                  )
                : null}
        </article>
    );
}
