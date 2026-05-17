'use client';

import { useState, useEffect, useRef, useCallback, useMemo, Suspense, Fragment } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import Link from 'next/link';
import { Radio, Users, Loader2, MapPin, Briefcase, ExternalLink, Calendar, User, Heart, Mail, BadgeCheck, Sparkles, Wallet, Images, Play } from 'lucide-react';
import { ContentCreatorBadgeIcon, hasContentCreatorBadge } from '@/components/social/ProfileCreatorBadge';
import dynamic from 'next/dynamic';
import PostCard from '@/components/social/PostCard';
import { FeedWallAdCard, feedWallAdAfterPostIndex, useFeedWallAds } from '@/components/social/AdFeedCard';
import { PublicLiveFeedCard } from '@/components/social/PublicLiveFeedCard';
import { ProfileSocialCoverBanner, clampCoverFocal } from '@/components/social/ProfileSocialCoverBanner';
import { isTrivialPublicDisplayName, publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { liveEventTypeMeta } from '@/lib/social/liveEventTypeMeta';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { ProfileCommunitiesCard } from '@/components/communities/ProfileCommunitiesCard';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useScrollToPostFromQuery } from '@/hooks/useScrollToPostFromQuery';
import { getActiveUserProfileSubscription } from '@/lib/business/businessSubscription';
import { GlobalQuickLinks } from '@/components/common/GlobalQuickLinks';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';
import { DEFAULT_AVATAR_IMAGE } from '@/lib/social/defaultProfileImages';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { getPostVideoPosterUrl, isPostVideoPosterUrl, isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { compressImageInBrowser } from '@/lib/social/compressImageInBrowser';

function ProfileDeepLinkPostScroll() {
    useScrollToPostFromQuery();
    return null;
}

const CreatePostBox = dynamic(() => import('@/components/social/CreatePostBox'), { ssr: false });
const StoriesBar = dynamic(() => import('@/components/stories/StoriesBar').then(m => m.StoriesBar), { ssr: false });

const PROFILE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeProfileRouteId(s: string) {
    return decodeURIComponent(s || '').trim().toLowerCase();
}

function looksLikeProfileUuid(s: string) {
    return PROFILE_UUID_RE.test(normalizeProfileRouteId(s));
}

function normBusinessHandle(h: string) {
    return String(h || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
}

/** Igual que `BusinessProfileContext`: `localStorage` + legado en `sessionStorage` (sync entre pestañas). */
function readStoredBusinessHandle(): string | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw =
            localStorage.getItem('gp_active_business_snapshot') ??
            sessionStorage.getItem('gp_active_business_snapshot');
        if (!raw) return null;
        const j = JSON.parse(raw) as { handle?: unknown };
        const h = typeof j.handle === 'string' ? normBusinessHandle(j.handle) : '';
        return h || null;
    } catch {
        return null;
    }
}

function postTimeMs(post: { pinned_to_profile_at?: string | null; created_at?: string | null }) {
    const t = String(post.pinned_to_profile_at || post.created_at || '').trim();
    const ms = t ? new Date(t).getTime() : 0;
    return Number.isFinite(ms) ? ms : 0;
}

function sortProfilePostsPinnedFirst(posts: any[]) {
    const arr = [...(posts || [])];
    arr.sort((a, b) => {
        const ap = Boolean(a?.is_pinned_to_profile);
        const bp = Boolean(b?.is_pinned_to_profile);
        if (ap !== bp) return ap ? -1 : 1;
        return postTimeMs(b) - postTimeMs(a);
    });
    return arr;
}

const PROFILE_PHOTO_GRID_PREVIEW = 9;

function stripVideoPosterSidecarForThumb(urls: string[]): string[] {
    if (urls.length < 2) return urls;
    const first = urls[0] || '';
    if (!isPostVideoUrl(first)) return urls;
    return urls.filter((u, i) => !(i > 0 && isPostVideoPosterUrl(u)));
}

/**
 * Miniatura de video para la grilla del perfil.
 * Si hay posterUrl: muestra directamente como <img> (sin cargar video).
 * Si no hay poster: carga el video con preload="metadata" y salta a 0.5s
 * en onLoadedMetadata para mostrar el primer frame real.
 * Esto funciona en Chrome, Firefox y Safari independientemente de si la CDN
 * soporta byte-range seeks.
 */
function VideoGridThumb({ src, posterUrl, className }: { src: string; posterUrl?: string; className?: string }) {
    const ref = useRef<HTMLVideoElement>(null);

    if (posterUrl) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={posterUrl} alt="" className={className} />;
    }

    return (
        <video
            ref={ref}
            src={src}
            muted
            playsInline
            preload="metadata"
            className={className}
            aria-hidden
            onLoadedMetadata={() => {
                const el = ref.current;
                if (el) el.currentTime = 0.5;
            }}
        />
    );
}

function profileWallPostThumbMeta(images: string[] | null | undefined): { thumbUrl: string; isVideo: boolean; posterUrl?: string } | null {
    const full = (images || []).map((x) => String(x || '').trim()).filter(Boolean);
    if (!full.length) return null;
    const first = full[0];
    if (isPostVideoUrl(first)) {
        const poster = getPostVideoPosterUrl(full, first);
        return { thumbUrl: first, isVideo: true, posterUrl: poster || undefined };
    }
    const stripped = stripVideoPosterSidecarForThumb(full);
    const vis = stripped[0];
    if (!vis || isPostVideoPosterUrl(vis)) return null;
    if (isPostVideoUrl(vis)) {
        const poster = getPostVideoPosterUrl(full, vis);
        return { thumbUrl: vis, isVideo: true, posterUrl: poster || undefined };
    }
    return { thumbUrl: vis, isVideo: false };
}

function mapPostsToPhotoGridItems(posts: any[]): Array<{ postId: string; thumbUrl: string; isVideo: boolean; posterUrl?: string }> {
    const out: Array<{ postId: string; thumbUrl: string; isVideo: boolean; posterUrl?: string }> = [];
    for (const p of posts || []) {
        if (!p?.id) continue;
        const meta = profileWallPostThumbMeta(p.images);
        if (!meta) continue;
        out.push({ postId: String(p.id), ...meta });
    }
    return out;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

type PublicProfileClientProps = {
    /** Fila `profiles` ya resuelta en el servidor (UUID canónico). */
    initialProfile?: Record<string, unknown> | null;
};

/**
 * Perfil público. La ruta ya llega normalizada a `/perfil/{uuid}` (redirección en page.tsx del servidor).
 */
export default function PublicProfileClient({ initialProfile = null }: PublicProfileClientProps) {
    const params = useParams();
    const router = useRouter();
    const { activeBusinessProfile } = useBusinessProfile();
    const profileId = (params?.userId as string) || '';
    const decodedProfileId = normalizeProfileRouteId(profileId);

    const serverMatchesUrl = Boolean(
        initialProfile &&
            String((initialProfile as { id?: string }).id).toLowerCase() === decodedProfileId
    );

    const [currentUser, setCurrentUser] = useState<any>(null);
    const [currentProfile, setCurrentProfile] = useState<any>(null);
    const [token, setToken] = useState<string | null>(null);

    const { visibleAds: feedWallAds, patchAd: patchFeedWallAd, trackImpression: trackFeedWallImpression, trackClick: trackFeedWallClick, hideAd: hideFeedWallAd } =
        useFeedWallAds(token);

    const [profile, setProfile] = useState<any | null>(() => (serverMatchesUrl ? initialProfile : null));
    const [resolvedUuid, setResolvedUuid] = useState<string | null>(() =>
        serverMatchesUrl ? String((initialProfile as { id: string }).id) : null
    );

    const [posts, setPosts] = useState<any[]>([]);
    const [postsLoading, setPostsLoading] = useState(false);
    const [photoGridItems, setPhotoGridItems] = useState<
        Array<{ postId: string; thumbUrl: string; isVideo: boolean }>
    >([]);
    const [photoGridLoading, setPhotoGridLoading] = useState(false);
    const [lives, setLives] = useState<any[]>([]);
    const [loading, setLoading] = useState(() => !serverMatchesUrl);

    const [followData, setFollowData] = useState({ followers: 0, following: 0, am_i_following: false });
    const [followLoading, setFollowLoading] = useState(false);
    const [followersPreview, setFollowersPreview] = useState<
        Array<{ id: string; full_name: string | null; nickname: string | null; avatar_url: string | null }> | null
    >(null);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [subLoading, setSubLoading] = useState(false);
    const [showSubPlans, setShowSubPlans] = useState(false);
    const [subData, setSubData] = useState<{
        enabled: boolean;
        benefits: string;
        price_daily: number | null;
        price_weekly: number | null;
        price_monthly: number | null;
        price_six_months: number | null;
    } | null>(null);

    const [coverUrl, setCoverUrl] = useState<string | null>(() =>
        serverMatchesUrl && (initialProfile as { cover_url?: string })?.cover_url
            ? String((initialProfile as { cover_url?: string }).cover_url)
            : null
    );
    const [coverFocalX, setCoverFocalX] = useState(() =>
        serverMatchesUrl ? clampCoverFocal((initialProfile as { cover_focal_x?: unknown })?.cover_focal_x) : 0.5
    );
    const [coverFocalY, setCoverFocalY] = useState(() =>
        serverMatchesUrl ? clampCoverFocal((initialProfile as { cover_focal_y?: unknown })?.cover_focal_y) : 0.5
    );
    const [coverUploading, setCoverUploading] = useState(false);
    const [showFocalSlider, setShowFocalSlider] = useState(false);
    /** Evita que un `init()` tardío restablezca el encuadre desde BD mientras el usuario edita. */
    const showFocalSliderRef = useRef(false);
    showFocalSliderRef.current = showFocalSlider;

    const postsLoadGen = useRef(0);
    const photoGridLoadGen = useRef(0);
    const ensuringProfileLiveRef = useRef(false);

    const adShuffleKey = useMemo(
        () => `${posts.slice(0, 48).map((p: { id: string }) => p.id).join(',')}:${posts.length}`,
        [posts],
    );

    /** Modo empresa: nunca mostrar el muro personal (misma UX que “usar como página”). */
    useEffect(() => {
        if (!activeBusinessProfile?.handle) return;
        const h = normBusinessHandle(activeBusinessProfile.handle);
        if (!h) return;
        if (!currentUser?.id || !resolvedUuid) return;
        if (String(resolvedUuid).toLowerCase() !== String(currentUser.id).toLowerCase()) return;
        router.replace(`/negocio/${encodeURIComponent(h)}`);
    }, [activeBusinessProfile, currentUser?.id, resolvedUuid, router]);

    useEffect(() => {
        if (!profileId) return;
        const routeNorm = normalizeProfileRouteId(profileId);
        const seededForRun = Boolean(
            initialProfile &&
                String((initialProfile as { id?: string }).id).toLowerCase() === routeNorm
        );
        if (!seededForRun) {
            setLoading(true);
            setProfile(null);
            setResolvedUuid(null);
            setCoverUrl(null);
            setCoverFocalX(0.5);
            setCoverFocalY(0.5);
        }
        setPosts([]);
        setPostsLoading(true);
        setPhotoGridItems([]);
        const gen = ++postsLoadGen.current;
        const init = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            if (sessionData.session) {
                setCurrentUser(sessionData.session.user);
                setToken(sessionData.session.access_token);
                try {
                    await fetchWithTimeout('/api/auth/ensure-profile', {
                        method: 'POST',
                        headers: { authorization: `Bearer ${sessionData.session.access_token}` },
                    });
                } catch {
                    /* noop */
                }
                const { data: myProf } = await supabase
                    .from('profiles')
                    .select('id, full_name, nickname, avatar_url, avatar_ring_color, cover_url, cover_focal_x, cover_focal_y, first_name, last_name')
                    .eq('id', sessionData.session.user.id)
                    .maybeSingle();
                setCurrentProfile(myProf);
            }

            const fetchOpts: RequestInit = { cache: 'no-store' };

            const seeded =
                initialProfile &&
                String((initialProfile as { id?: string }).id).toLowerCase() === routeNorm;
            let prof = seeded ? { ...(initialProfile as object) } : null;

            if (!prof) {
                const profRes = await fetchWithTimeout(
                    `/api/social/resolve-profile?slug=${encodeURIComponent(routeNorm)}`,
                    fetchOpts
                );
                const profJson = await profRes.json().catch(() => ({}));
                prof = profJson.profile ?? null;
            }

            const sessionNorm = sessionData.session?.user?.id
                ? sessionData.session.user.id.toLowerCase()
                : '';

            // UUID en URL pero sin fila pública: misma sesión → /api/profile (admin) crea/recupera perfil
            if (!prof && sessionData.session?.access_token && routeNorm === sessionNorm) {
                try {
                    const ownRes = await fetchWithTimeout('/api/profile', {
                        ...fetchOpts,
                        headers: { authorization: `Bearer ${sessionData.session.access_token}` },
                    });
                    const ownJson = await ownRes.json().catch(() => ({}));
                    const p = ownJson?.profile;
                    if (p?.id && String(p.id).toLowerCase() === sessionNorm) prof = p;
                } catch {
                    /* noop */
                }
            }

            if (
                sessionData.session?.access_token &&
                prof?.id &&
                String(prof.id).toLowerCase() === sessionNorm
            ) {
                try {
                    const ownRes = await fetchWithTimeout('/api/profile', {
                        ...fetchOpts,
                        headers: { authorization: `Bearer ${sessionData.session.access_token}` },
                    });
                    const ownJson = await ownRes.json().catch(() => ({}));
                    if (ownRes.ok && ownJson?.profile) {
                        for (const [k, v] of Object.entries(ownJson.profile)) {
                            if (k === 'cover_focal_x' || k === 'cover_focal_y') {
                                const n = Number(v);
                                if (Number.isFinite(n)) (prof as any)[k] = n;
                                continue;
                            }
                            if (k === 'full_name' || k === 'first_name' || k === 'last_name') {
                                if (isTrivialPublicDisplayName(v)) continue;
                                if (v !== null && v !== undefined && String(v).trim() !== '') {
                                    (prof as any)[k] = v;
                                }
                                continue;
                            }
                            if (v !== null && v !== undefined && v !== '') {
                                (prof as any)[k] = v;
                            }
                        }
                    }
                } catch {
                    // noop
                }
            }

            const isOwnPersonalWall = Boolean(
                sessionNorm && prof?.id && String(prof.id).toLowerCase() === sessionNorm
            );
            const bizHandleEarly =
                readStoredBusinessHandle() ||
                (activeBusinessProfile?.handle ? normBusinessHandle(activeBusinessProfile.handle) : '');
            if (isOwnPersonalWall && bizHandleEarly) {
                if (gen !== postsLoadGen.current) return;
                router.replace(`/negocio/${encodeURIComponent(bizHandleEarly)}`);
                return;
            }

            if (gen !== postsLoadGen.current) return;

            setProfile(prof);
            if (prof?.cover_url) setCoverUrl(prof.cover_url);
            if (!showFocalSliderRef.current) {
                setCoverFocalX(clampCoverFocal(prof?.cover_focal_x));
                setCoverFocalY(clampCoverFocal(prof?.cover_focal_y));
            }

            const actualId = prof?.id || profileId;
            setResolvedUuid(prof?.id ?? null);

            setLoading(false);

            fetchWithTimeout(`/api/social/posts?userId=${encodeURIComponent(actualId)}&mode=profile`, {
                ...fetchOpts,
                headers: sessionData.session
                    ? { authorization: `Bearer ${sessionData.session.access_token}` }
                    : {},
            })
                .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) }))
                .then(({ ok, status, data }) => {
                    if (gen !== postsLoadGen.current) return;
                    if (ok && Array.isArray(data.posts)) {
                        setPosts(sortProfilePostsPinnedFirst(data.posts));
                    } else {
                        console.warn('[perfil] No se pudieron cargar posts:', data?.error || status);
                    }
                })
                .finally(() => {
                    if (gen === postsLoadGen.current) setPostsLoading(false);
                });

            if (prof?.id) {
                // Cargar datos de suscripción desde la API (admin client, sin RLS)
                const subHeaders: Record<string, string> = {};
                if (sessionData.session?.access_token) {
                    subHeaders['Authorization'] = `Bearer ${sessionData.session.access_token}`;
                }

                fetchWithTimeout(`/api/profile/${encodeURIComponent(prof.id)}/subscription-data?t=${Date.now()}`, {
                    headers: subHeaders
                })
                    .then(r => r.ok ? r.json() : null)
                    .then(subRow => {
                        if (gen !== postsLoadGen.current) return;
                        if (subRow?.subscription_enabled) {
                            setSubData({
                                enabled: true,
                                benefits: subRow.subscription_benefits || '',
                                price_daily: subRow.subscription_price_daily ?? null,
                                price_weekly: subRow.subscription_price_weekly ?? null,
                                price_monthly: subRow.subscription_price_monthly ?? null,
                                price_six_months: subRow.subscription_price_six_months ?? null,
                            });

                            // El servidor ya nos dice si el usuario actual está suscrito
                            if (subRow.is_viewer_subscribed) {
                                setIsSubscribed(true);
                            }
                        }
                    })
                    .catch(() => {});

                supabaseLive
                    .from('live_sessions')
                    .select('id, title, host_id, viewer_count, thumbnail_url, event_type, status, created_at, started_at, access_type')
                    .eq('host_id', prof.id)
                    .order('created_at', { ascending: false })
                    .limit(6)
                    .then(({ data: liveSessions }) => {
                        if (gen === postsLoadGen.current) setLives(liveSessions || []);
                    })
                    .catch(() => {
                        if (gen === postsLoadGen.current) setLives([]);
                    });
            } else {
                if (gen === postsLoadGen.current) setLives([]);
            }
        };
        void init();
    }, [
        profileId,
        (initialProfile as { id?: string } | null)?.id,
        activeBusinessProfile?.id,
        activeBusinessProfile?.handle,
        router,
    ]);

    /** Sesión: `init()` solo corre al cambiar ruta; sin esto el token queda desfasado tras login en la misma pestaña. */
    useEffect(() => {
        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session?.user && session.access_token) {
                setCurrentUser(session.user);
                setToken(session.access_token);
            } else {
                setCurrentUser(null);
                setToken(null);
            }
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!resolvedUuid) {
            setFollowersPreview(null);
            return;
        }
        const viewerId = currentUser?.id;
        const q = new URLSearchParams({ target_id: resolvedUuid, include_preview: 'followers', preview_limit: '18' });
        if (viewerId) q.set('viewer_id', viewerId);
        setFollowersPreview(null);
        const headers: HeadersInit = { cache: 'no-store' };
        if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
        fetchWithTimeout(`/api/social/follows?${q.toString()}`, { headers })
            .then((r) => r.json())
            .then((data) => {
                setFollowData({
                    followers: data.followers ?? 0,
                    following: data.following ?? 0,
                    am_i_following: !!data.am_i_following,
                });
                setFollowersPreview(Array.isArray(data.followers_preview) ? data.followers_preview : []);
            })
            .catch(() => {
                logClientUiIssue({ eventType: 'ui_public_profile_follow_summary_error' });
                setFollowersPreview([]);
            });
    }, [resolvedUuid, currentUser?.id, token]);

    /** Sincroniza portada / encuadre con Feed Social u otras pestañas (`gp_profile_updated`). */
    useEffect(() => {
        const onProfileSync = (e: Event) => {
            const d = (e as CustomEvent<Record<string, unknown>>).detail;
            if (!d?.id || !currentUser?.id) return;
            if (String(d.id).toLowerCase() !== String(currentUser.id).toLowerCase()) return;
            const viewingOwn =
                String(resolvedUuid || '').toLowerCase() === String(currentUser.id).toLowerCase();
            if (!viewingOwn) return;
            if (typeof d.cover_url === 'string' && d.cover_url.trim()) setCoverUrl(d.cover_url.trim());
            if (d.cover_focal_x !== undefined && d.cover_focal_x !== null) {
                setCoverFocalX(clampCoverFocal(d.cover_focal_x));
            }
            if (d.cover_focal_y !== undefined && d.cover_focal_y !== null) {
                setCoverFocalY(clampCoverFocal(d.cover_focal_y));
            }
            setProfile((p: any) => {
                if (!p?.id) return p;
                const next = { ...p };
                if (typeof d.cover_url === 'string' && d.cover_url.trim()) next.cover_url = d.cover_url.trim();
                if (d.cover_focal_x !== undefined && d.cover_focal_x !== null) {
                    next.cover_focal_x = clampCoverFocal(d.cover_focal_x);
                }
                if (d.cover_focal_y !== undefined && d.cover_focal_y !== null) {
                    next.cover_focal_y = clampCoverFocal(d.cover_focal_y);
                }
                return next;
            });
        };
        window.addEventListener('gp_profile_updated', onProfileSync);
        return () => window.removeEventListener('gp_profile_updated', onProfileSync);
    }, [currentUser?.id, resolvedUuid]);

    const handleFollow = async () => {
        if (!resolvedUuid) return;
        let authToken = token;
        let user = currentUser;
        if (!authToken) {
            const { data: { session } } = await supabase.auth.getSession();
            authToken = session?.access_token ?? null;
            user = session?.user ?? null;
            if (authToken && user) {
                setToken(authToken);
                setCurrentUser(user);
            }
        }
        if (!authToken) {
            const nextPath =
                typeof window !== 'undefined'
                    ? `${window.location.pathname}${window.location.search || ''}`
                    : `/perfil/${resolvedUuid}`;
            window.location.href = `/login?next=${encodeURIComponent(nextPath)}`;
            return;
        }
        setFollowLoading(true);
        try {
            const res = await fetchWithTimeout('/api/social/follows', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ target_id: resolvedUuid }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(typeof data.error === 'string' ? data.error : 'No se pudo actualizar el seguimiento.');
                return;
            }
            if (typeof data.following !== 'boolean') {
                alert('Respuesta inválida del servidor.');
                return;
            }
            setFollowData((p) => ({
                ...p,
                am_i_following: data.following,
                followers: Math.max(0, p.followers + (data.following ? 1 : -1)),
            }));
            const q = new URLSearchParams({ target_id: resolvedUuid, include_preview: 'followers', preview_limit: '18' });
            if (user?.id) q.set('viewer_id', user.id);
            try {
                const r2 = await fetchWithTimeout(`/api/social/follows?${q.toString()}`, {
                    headers: { authorization: `Bearer ${authToken}` },
                });
                const j2 = await r2.json();
                if (r2.ok) {
                    setFollowData({
                        followers: j2.followers ?? 0,
                        following: j2.following ?? 0,
                        am_i_following: !!j2.am_i_following,
                    });
                    setFollowersPreview(Array.isArray(j2.followers_preview) ? j2.followers_preview : []);
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_public_profile_follow_refresh_error' });
            }
        } catch (e: unknown) {
            alert(e instanceof Error ? e.message : 'Error de red');
        } finally {
            setFollowLoading(false);
        }
    };

    const handleNewPost = (post: any) => {
        setPosts((p) => sortProfilePostsPinnedFirst([post, ...p]));
        const meta = profileWallPostThumbMeta(post?.images);
        if (!meta || !post?.id) return;
        const pid = String(post.id);
        setPhotoGridItems((items) => {
            if (items.some((x) => x.postId === pid)) return items;
            return [{ postId: pid, ...meta }, ...items];
        });
    };
    const handleDeletePost = (id: string) => {
        setPosts((p) => p.filter((post) => post.id !== id));
        setPhotoGridItems((items) => items.filter((x) => x.postId !== id));
    };

    const reloadProfilePosts = useCallback(async () => {
        const uid = resolvedUuid || (typeof profile?.id === 'string' ? profile.id : '');
        if (!uid) return;
        const headers: HeadersInit = { cache: 'no-store' };
        if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
        const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
        setPostsLoading(true);
        try {
            const r = await fetchWithTimeout(
                `/api/social/posts?userId=${encodeURIComponent(uid)}&mode=profile${aq}`,
                { headers }
            );
            const data = await r.json().catch(() => ({}));
            if (r.ok && Array.isArray(data.posts)) setPosts(sortProfilePostsPinnedFirst(data.posts));
        } catch {
            logClientUiIssue({ eventType: 'ui_public_profile_posts_reload_error' });
            /* ignore */
        } finally {
            setPostsLoading(false);
        }
        try {
            const r2 = await fetchWithTimeout(
                `/api/social/posts?userId=${encodeURIComponent(uid)}&mode=profile&has_images=1&page=0${aq}`,
                { headers }
            );
            const d2 = await r2.json().catch(() => ({}));
            if (r2.ok && Array.isArray(d2.posts)) {
                setPhotoGridItems(mapPostsToPhotoGridItems(d2.posts));
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_public_profile_photo_grid_reload_error' });
        }
    }, [resolvedUuid, profile?.id, token, activeBusinessProfile?.id]);

    useEffect(() => {
        if (!resolvedUuid) {
            setPhotoGridItems([]);
            return;
        }
        const gen = ++photoGridLoadGen.current;
        setPhotoGridLoading(true);
        const headers: HeadersInit = { cache: 'no-store' };
        if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
        const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
        void fetchWithTimeout(
            `/api/social/posts?userId=${encodeURIComponent(resolvedUuid)}&mode=profile&has_images=1&page=0${aq}`,
            { headers }
        )
            .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
            .then(({ ok, data }) => {
                if (gen !== photoGridLoadGen.current) return;
                if (ok && Array.isArray(data.posts)) {
                    setPhotoGridItems(mapPostsToPhotoGridItems(data.posts));
                } else {
                    setPhotoGridItems([]);
                }
            })
            .catch(() => {
                if (gen === photoGridLoadGen.current) {
                    logClientUiIssue({ eventType: 'ui_public_profile_photo_grid_load_error' });
                    setPhotoGridItems([]);
                }
            })
            .finally(() => {
                if (gen === photoGridLoadGen.current) setPhotoGridLoading(false);
            });
    }, [resolvedUuid, token, activeBusinessProfile?.id]);

    const handleCoverUpload = async (file: File) => {
        if (!token || !currentUser) return;
        if (profile?.id && currentUser.id !== profile.id) return;
        setCoverUploading(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const currentToken = sessionData?.session?.access_token || token;

            const compressed = await compressImageInBrowser(file, 3.5, 3000);
            const form = new FormData();
            form.append('files', compressed);
            form.append('purpose', 'cover');
            const res = await fetchWithTimeout('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${currentToken}` },
                body: form,
            });
            const data = await res.json();
            if (res.ok && data.urls?.[0]) {
                const newUrl = data.urls[0];
                const saveRes = await fetchWithTimeout('/api/social/profile-cover', {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        authorization: `Bearer ${currentToken}`,
                    },
                    body: JSON.stringify({ cover_url: newUrl }),
                });
                const saveData = await saveRes.json().catch(() => ({}));
                if (!saveRes.ok) {
                    alert(saveData.error || 'No se pudo guardar la portada.');
                    return;
                }
                setCoverUrl(newUrl);
                setShowFocalSlider(true);
                window.dispatchEvent(new CustomEvent('gp_profile_updated', { detail: { id: currentUser.id, cover_url: newUrl } }));
            } else {
                alert(data.error || 'Error subiendo portada');
            }
        } catch (e: any) {
            logClientUiIssue({ eventType: 'ui_public_profile_cover_upload_error' });
            alert('Error: ' + e.message);
        } finally {
            setCoverUploading(false);
        }
    };

    const routeUuid = decodedProfileId;
    const profileUuid = String(profile?.id || '').toLowerCase();
    const sessionUuid = String(currentUser?.id || '').toLowerCase();
    const isOwnProfile = Boolean(
        currentUser &&
            profile?.id &&
            sessionUuid === profileUuid &&
            sessionUuid === routeUuid &&
            profileUuid === routeUuid
    );
    const viewedName = publicProfileHeadlineName(profile);
    /** En tu muro: mismo nombre/foto que en la tarjeta del perfil (profile del servidor) + encima de eso la sesión (subida reciente, etc.). */
    const mergedSelfProfile =
        isOwnProfile && profile ? { ...profile, ...(currentProfile || {}) } : currentProfile;
    const myName = publicProfileHeadlineName(mergedSelfProfile);
    const isViewedCreator = hasContentCreatorBadge(profile);
    const myIsCreatorWall = Boolean(isOwnProfile && isViewedCreator);

    /** Foto del perfil que se está visitando (tarjeta lateral, cabecera del muro). */
    const wallSubjectAvatarUrl = isOwnProfile
        ? currentProfile?.avatar_url || profile?.avatar_url || null
        : profile?.avatar_url || null;

    /**
     * Foto del usuario con sesión al escribir comentarios en posts ajenos.
     * En tu propio muro coincide con la tuya (merge sesión + servidor); en muros ajenos NUNCA usar profile del visitado.
     */
    const viewerComposerAvatarUrl = isOwnProfile
        ? currentProfile?.avatar_url || profile?.avatar_url || null
        : currentProfile?.avatar_url || null;
    const wallAvatarResolved = wallSubjectAvatarUrl || DEFAULT_AVATAR_IMAGE;
    const composerAvatarResolved = viewerComposerAvatarUrl || DEFAULT_AVATAR_IMAGE;

    /** Solo la sesión pública más reciente (evita varias tarjetas si quedaron sesiones viejas en vivo). */
    const profilePublicLives = (() => {
        const raw = lives.filter((l: { status?: string; access_type?: string | null }) => {
            const st = String(l.status || '').toLowerCase();
            if (st !== 'live' && st !== 'active') return false;
            const at = l.access_type;
            return at == null || at === 'public';
        });
        raw.sort((a: { started_at?: string; created_at?: string }, b: { started_at?: string; created_at?: string }) => {
            const ta = new Date(String(a.started_at || a.created_at || 0)).getTime();
            const tb = new Date(String(b.started_at || b.created_at || 0)).getTime();
            return tb - ta;
        });
        return raw.slice(0, 1);
    })();

    const liveSessionIdsWithPost = new Set(
        posts.map((p: { live_session_id?: string | null }) => p.live_session_id).filter(Boolean) as string[]
    );
    const profilePublicLivesForCards = profilePublicLives.filter(
        (live: { id?: unknown }) => !liveSessionIdsWithPost.has(String(live.id))
    );

    const profileLiveEnsureKey = profilePublicLivesForCards
        .map((live: { id?: unknown }) => String(live.id))
        .sort()
        .join('|');

    useEffect(() => {
        if (!resolvedUuid || !profileLiveEnsureKey || ensuringProfileLiveRef.current) return;
        const ids = profileLiveEnsureKey.split('|').filter(Boolean);
        ensuringProfileLiveRef.current = true;
        void (async () => {
            try {
                await Promise.all(
                    ids.map((id) =>
                        fetchWithTimeout('/api/social/live-posts/ensure', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ session_id: id }),
                        })
                    )
                );
                const headers: HeadersInit = { cache: 'no-store' };
                if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
                const actingQ2 = actingBusinessQueryParam(activeBusinessProfile?.id);
                const r = await fetchWithTimeout(
                    `/api/social/posts?userId=${encodeURIComponent(resolvedUuid)}&mode=profile${actingQ2}`,
                    { headers }
                );
                const data = await r.json().catch(() => ({}));
                if (Array.isArray(data.posts)) setPosts(sortProfilePostsPinnedFirst(data.posts));
                try {
                    const rPh = await fetchWithTimeout(
                        `/api/social/posts?userId=${encodeURIComponent(resolvedUuid)}&mode=profile&has_images=1&page=0${actingQ2}`,
                        { headers }
                    );
                    const dPh = await rPh.json().catch(() => ({}));
                    if (rPh.ok && Array.isArray(dPh.posts)) {
                        setPhotoGridItems(mapPostsToPhotoGridItems(dPh.posts));
                    }
                } catch {
                    /* noop */
                }
            } catch (e) {
                console.warn('[perfil] ensure live posts:', e);
            } finally {
                ensuringProfileLiveRef.current = false;
            }
        })();
    }, [profileLiveEnsureKey, resolvedUuid, token, activeBusinessProfile?.id]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-[#F0F2F5]">
                <Loader2 className="w-10 h-10 animate-spin text-red-500" />
            </div>
        );
    }

    if (!profile) {
        const isProbablyOwn =
            looksLikeProfileUuid(profileId) &&
            Boolean(currentUser?.id) &&
            normalizeProfileRouteId(profileId) === currentUser.id.toLowerCase();
        const slugLabel = normalizeProfileRouteId(profileId);
        return (
            <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 bg-[#F0F2F5] text-center">
                <div className="max-w-md rounded-2xl bg-white shadow-sm border border-gray-100 p-8 space-y-3">
                    <h1 className="text-xl font-semibold text-gray-900">No encontramos este perfil</h1>
                    <p className="text-gray-600 text-sm">
                        {isProbablyOwn
                            ? 'Tu cuenta está activa, pero aún no hay datos públicos de perfil. Prueba recargar o ir al panel para completar tu perfil.'
                            : looksLikeProfileUuid(profileId)
                              ? 'El enlace puede ser incorrecto o el usuario aún no tiene perfil público.'
                              : `No hay un perfil público asociado a «${slugLabel}». Comprueba el enlace o busca por otro nombre o @usuario.`}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="rounded-lg bg-red-500 hover:bg-red-600 text-white px-4 py-2 text-sm font-medium"
                        >
                            Recargar
                        </button>
                        <Link
                            href="/dashboard"
                            className="rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 px-4 py-2 text-sm font-medium"
                        >
                            Ir al panel
                        </Link>
                        {!currentUser && (
                            <Link
                                href="/login"
                                className="rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 px-4 py-2 text-sm font-medium"
                            >
                                Iniciar sesión
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const rawNick = profile?.nickname?.replace(/^@+/, '');
    const perfilCanonicalHref = rawNick ? `/perfil/${encodeURIComponent(rawNick)}` : (profile?.id ? `/perfil/${profile.id}` : '#');

    /** Galería del muro: solo en la columna lateral del perfil (lg+). */
    const profilePhotosCard =
        resolvedUuid ? (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-gray-100">
                    <div className="flex items-center gap-2 min-w-0">
                        <Images className="w-4 h-4 text-red-600 shrink-0" aria-hidden />
                        <h2 className="font-bold text-gray-900 text-xs uppercase tracking-wide">Fotos</h2>
                    </div>
                    <Link
                        href={isOwnProfile ? '/dashboard/fotos' : `/perfil/${encodeURIComponent(resolvedUuid)}/fotos`}
                        className="text-[11px] font-semibold text-red-600 hover:text-red-700 shrink-0"
                    >
                        Ver fotos
                    </Link>
                </div>
                {photoGridLoading && photoGridItems.length === 0 ? (
                    <div className="grid grid-cols-3 gap-px bg-gray-200 p-px">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="aspect-square bg-gray-100 animate-pulse" />
                        ))}
                    </div>
                ) : photoGridItems.length === 0 ? (
                    <p className="text-xs text-gray-500 px-3 py-6 text-center leading-snug">
                        Aún no hay fotos ni vídeos con miniatura en este muro.
                    </p>
                ) : (
                    <div className="grid grid-cols-3 gap-px bg-gray-200">
                        {photoGridItems.slice(0, PROFILE_PHOTO_GRID_PREVIEW).map((cell) => (
                            <Link
                                key={cell.postId}
                                href={`/perfil/${encodeURIComponent(resolvedUuid)}/p/${cell.postId}`}
                                className="relative aspect-square bg-gray-100 block overflow-hidden group"
                            >
                                {cell.isVideo ? (
                                    <VideoGridThumb
                                        src={cell.thumbUrl}
                                        posterUrl={cell.posterUrl}
                                        className="pointer-events-none h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                    />
                                ) : (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                        src={cell.thumbUrl}
                                        alt=""
                                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                    />
                                )}
                                {cell.isVideo ? (
                                    <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                        <span className="rounded-full bg-black/50 p-1.5 shadow-md">
                                            <Play className="w-4 h-4 text-white fill-white" aria-hidden />
                                        </span>
                                    </span>
                                ) : null}
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        ) : null;

    return (
        <div className="min-h-screen bg-[#F0F2F5]">
            <Suspense fallback={null}>
                <ProfileDeepLinkPostScroll />
            </Suspense>
            <ProfileSocialCoverBanner
                coverUrl={coverUrl}
                coverFocalX={coverFocalX}
                coverFocalY={coverFocalY}
                showControls={Boolean(isOwnProfile && token)}
                token={token}
                coverUploading={coverUploading}
                showFocalSlider={showFocalSlider}
                onShowFocalSlider={setShowFocalSlider}
                onFocalLive={(x, y) => {
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                }}
                onFocalCommit={async (x, y) => {
                    const { data: s } = await supabase.auth.getSession();
                    const tok = s.session?.access_token || token;
                    if (!tok) return;
                    const res = await fetchWithTimeout('/api/social/profile-cover', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${tok}` },
                        body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
                    });
                    if (res.status === 401) {
                        alert(
                            'Tu sesión expiró (JWT). Cierra sesión y vuelve a entrar para guardar el encuadre.'
                        );
                        return;
                    }
                    if (!res.ok) return;
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                    setProfile((p: any) => (p ? { ...p, cover_focal_x: x, cover_focal_y: y } : p));
                    window.dispatchEvent(
                        new CustomEvent('gp_profile_updated', {
                            detail: { id: currentUser?.id, cover_focal_x: x, cover_focal_y: y },
                        })
                    );
                }}
                onFocalSliderSaved={(x, y) => {
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                    setProfile((p: any) => (p ? { ...p, cover_focal_x: x, cover_focal_y: y } : p));
                    window.dispatchEvent(
                        new CustomEvent('gp_profile_updated', {
                            detail: { id: currentUser?.id, cover_focal_x: x, cover_focal_y: y },
                        })
                    );
                }}
                onCoverFileSelected={handleCoverUpload}
            />

            {/* minmax(0,fr) + min-w-0: evita que al cargar contenido ancho (posts, grid seguidores) el grid
                recalcule mínimos intrínsecos y “devuelva” ancho a las laterales (layout shift). */}
            <div className="max-w-7xl mx-auto w-full min-w-0 px-3 py-4 grid grid-cols-1 md:grid-cols-[minmax(0,0.82fr)_minmax(0,2.36fr)] lg:grid-cols-[minmax(0,0.78fr)_minmax(0,2.44fr)_minmax(0,0.78fr)] gap-3 lg:gap-4 items-start">
                <aside className="hidden lg:flex flex-col gap-3 sticky top-4 min-w-0">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex gap-3">
                        <ProfileAvatarRingFrame
                            variant="profile"
                            colorKey={normalizeAvatarRingColor(
                                (profile as { avatar_ring_color?: string | null })?.avatar_ring_color
                            )}
                            className="h-12 w-12 flex-shrink-0 shadow"
                        >
                            <img src={wallAvatarResolved} alt="" className="h-full w-full object-cover" />
                        </ProfileAvatarRingFrame>
                        <div className="min-w-0 flex-1 pt-0.5">
                            <Link href={perfilCanonicalHref} className="group block">
                                <div className="flex items-center gap-1 min-w-0">
                                    <p className="font-bold text-sm text-gray-900 uppercase truncate leading-tight group-hover:text-[#E91E63] transition-colors">
                                        {viewedName}
                                    </p>
                                    {Boolean((profile as { verified_profile?: boolean })?.verified_profile) && (
                                        <span className="inline-flex shrink-0" title="Perfil verificado">
                                            <BadgeCheck className="w-4 h-4 text-sky-600" aria-label="Perfil verificado" />
                                        </span>
                                    )}
                                    {isViewedCreator ? <ContentCreatorBadgeIcon size="md" /> : null}
                                </div>
                                {profile?.nickname && (
                                    <p className="text-[11px] text-gray-400 font-medium mb-1.5 group-hover:underline">
                                        @{profile.nickname.replace(/^@/, '')}
                                    </p>
                                )}
                            </Link>

                            <div className="flex flex-col gap-1 mt-1">
                                {(profile?.address_state || profile?.address_city) && (
                                    <p className="text-xs text-gray-600 flex items-center gap-1.5">
                                        <MapPin className="w-3.5 h-3.5 text-gray-400" /> {[profile.address_city, profile.address_state].filter(Boolean).join(', ')}
                                    </p>
                                )}
                                {profile?.show_location_publicly && profile?.google_maps_url && (
                                    <a
                                        href={profile.google_maps_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 mt-0.5"
                                    >
                                        <ExternalLink className="w-3.5 h-3.5" /> Ver en Mapa
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <div className="flex items-center justify-around text-center">
                            <div>
                                <p className="font-bold text-gray-900">{followData.followers}</p>
                                <p className="text-[10px] text-gray-400 uppercase tracking-wide">Seguidores</p>
                            </div>
                            <div className="w-px h-8 bg-gray-100" />
                            <div>
                                <p className="font-bold text-gray-900">{followData.following}</p>
                                <p className="text-[10px] text-gray-400 uppercase tracking-wide">Siguiendo</p>
                            </div>
                        </div>
                        {!isOwnProfile && (
                            <button
                                type="button"
                                onClick={() => void handleFollow()}
                                disabled={followLoading}
                                className={`mt-3 w-full py-2 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all ${followData.am_i_following ? 'bg-gray-100 hover:bg-gray-200 text-gray-700' : 'bg-red-600 hover:bg-red-700 text-white'}`}
                            >
                                {followLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                                {followData.am_i_following ? 'Siguiendo' : 'Seguir'}
                            </button>
                        )}
                        {isOwnProfile && (
                            <Link
                                href="/dashboard/perfil"
                                className="mt-3 w-full py-2 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 transition-all"
                            >
                                Editar Perfil
                            </Link>
                        )}
                    </div>

                    {profilePhotosCard}

                    {/* ── Vista previa para el DUEÑO: muestra que suscripción está activa ── */}
                    {isOwnProfile && subData?.enabled && (
                        <div className="overflow-hidden rounded-2xl shadow-sm border border-pink-200 bg-gradient-to-r from-pink-50 to-purple-50">
                            <div className="px-4 py-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-full bg-pink-500 flex items-center justify-center flex-shrink-0">
                                        <Sparkles className="w-3.5 h-3.5 text-white" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-extrabold text-pink-700 leading-tight">Suscripciones activas ✓</p>
                                        <p className="text-[10px] text-gray-500 truncate">Los visitantes ven el botón de suscripción</p>
                                    </div>
                                </div>
                                <Link href="/dashboard/perfil" className="flex-shrink-0 text-[10px] font-bold text-pink-600 hover:text-pink-800 underline whitespace-nowrap">
                                    Editar
                                </Link>
                            </div>
                        </div>
                    )}

                        {/* Panel de Suscripción Premium (Publico) */}
                        {!isOwnProfile && subData?.enabled && (
                            <div className="mb-4 overflow-hidden rounded-2xl border border-red-100 shadow-xl bg-white transition-all hover:shadow-2xl">
                                {/* Header Estilo YouTube Red */}
                                <div className="bg-gradient-to-br from-[#cc0000] via-[#f00] to-[#900] p-5 relative overflow-hidden">
                                    {/* Decoración de fondo */}
                                    <div className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent opacity-50" />
                                    
                                    <div className="relative z-10">
                                        <div className="flex items-center gap-3 mb-4">
                                            <div className="w-12 h-12 rounded-full border-2 border-white/40 overflow-hidden shadow-lg flex-shrink-0 bg-white/10 backdrop-blur-sm p-0.5">
                                                <img src={wallAvatarResolved} alt="" className="w-full h-full rounded-full object-cover" />
                                            </div>
                                            <div>
                                                <p className="text-[11px] text-red-100 font-extrabold uppercase tracking-widest drop-shadow-sm">Suscripción Exclusiva</p>
                                                <h3 className="text-xl font-black text-white leading-tight drop-shadow-md">Únete para ver contenido</h3>
                                            </div>
                                        </div>

                                        {subData.benefits && (
                                            <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 shadow-inner">
                                                <p className="text-[13px] text-white/95 leading-relaxed font-semibold italic">
                                                    "{subData.benefits}"
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                    
                                    <Heart className="absolute -bottom-2 -right-2 text-white/10 w-24 h-24 rotate-12" />
                                </div>

                                {/* Body del panel */}
                                <div className="px-4 py-6">
                                    {isSubscribed ? (
                                        <div className="relative group overflow-hidden rounded-2xl bg-gradient-to-r from-red-600 to-red-800 p-0.5 shadow-lg">
                                            <div className="bg-white rounded-[15px] px-5 py-8 text-center">
                                                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-red-100">
                                                    <BadgeCheck className="w-10 h-10 text-red-600" />
                                                </div>
                                                <h4 className="text-2xl font-black text-gray-900 mb-1 tracking-tight">¡Suscripción Activa!</h4>
                                                <p className="text-sm text-gray-500 font-bold mb-6 italic">Disfruta de todo el contenido exclusivo de {viewedName}.</p>
                                                <div className="inline-flex items-center gap-2 px-6 py-2 bg-red-600 text-white rounded-full text-[13px] font-black uppercase tracking-wider shadow-md hover:bg-red-700 transition-colors">
                                                    <Sparkles className="w-4 h-4" /> Ya eres Miembro
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-1 mb-2">Planes de Suscripción</p>
                                            
                                            {([
                                                { label: 'Acceso por 1 Día', price: subData.price_daily, interval: 'daily', popular: false },
                                                { label: 'Acceso Semanal', price: subData.price_weekly, interval: 'weekly', popular: false },
                                                { label: 'Suscripción Mensual', price: subData.price_monthly, interval: 'monthly', popular: true },
                                                { label: 'Pase de 6 Meses', price: subData.price_six_months, interval: 'six_months', popular: false },
                                            ].filter(p => p.price != null)).map((plan) => (
                                                <button
                                                    key={plan.interval}
                                                    disabled={subLoading}
                                                    onClick={async () => {
                                                        if (!token || !resolvedUuid) { window.location.href = '/login'; return; }
                                                        
                                                        const ok = window.confirm(`CONFIRMACIÓN DE PAGO:\n\n¿Deseas suscribirte por ${plan.label}?\n\nSe descontarán $${plan.price} MXN de tu saldo PocketCash inmediatamente.`);
                                                        if (!ok) return;

                                                        setSubLoading(true);
                                                        try {
                                                            const res = await fetchWithTimeout(`/api/profile/${resolvedUuid}/subscriptions`, {
                                                                method: 'POST',
                                                                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                                                                body: JSON.stringify({ plan_interval: plan.interval }),
                                                        });
                                                        const data = await res.json().catch(() => ({}));
                                                        if (res.ok) { 
                                                            setIsSubscribed(true); 
                                                            alert('¡Suscripción procesada con éxito! Bienvenido al contenido exclusivo.');
                                                        }
                                                        else alert(data.error || 'No se pudo completar el pago. Verifica tu saldo en PocketCash.');
                                                    } catch (e: any) {
                                                        logClientUiIssue({ eventType: 'ui_public_profile_subscribe_error' });
                                                        alert(e?.message || 'Error en la conexión');
                                                    }
                                                    finally { setSubLoading(false); }
                                                }}
                                                className={`w-full relative group flex items-center justify-between px-5 py-4 rounded-xl border-2 transition-all duration-300 disabled:opacity-50 ${
                                                    plan.popular
                                                        ? 'border-red-600 bg-red-50/20 hover:bg-red-50 ring-2 ring-red-500/10'
                                                        : 'border-gray-100 bg-white hover:border-red-200 hover:shadow-md'
                                                }`}
                                            >
                                                <div className="flex flex-col items-start">
                                                    <span className={`text-[14px] font-black uppercase tracking-tight ${plan.popular ? 'text-red-600' : 'text-gray-900'}`}>
                                                        {plan.label}
                                                    </span>
                                                    {plan.popular && (
                                                        <span className="text-[10px] font-bold text-red-400 leading-none">RECOMENDADO</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className={`text-xl font-black ${plan.popular ? 'text-red-600' : 'text-gray-900'}`}>
                                                        ${plan.price}
                                                        <span className="ml-1 text-[11px] font-bold text-gray-400 italic">MXN</span>
                                                    </span>
                                                </div>
                                                {plan.popular && (
                                                    <div className="absolute -top-3 -right-1 bg-red-600 text-white text-[9px] font-black px-2 py-0.5 rounded shadow-lg">
                                                        MÁS POPULAR
                                                    </div>
                                                )}
                                            </button>
                                        ))}

                                        {/* Seguridad PocketCash */}
                                        <div className="mt-8 flex items-center justify-center gap-6">
                                            <div className="flex flex-col items-center gap-1">
                                                <div className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100">
                                                    <Wallet className="w-4 h-4 text-red-500" />
                                                </div>
                                                <span className="text-[9px] text-gray-400 font-bold uppercase tracking-tight text-center">Pago Seguro<br/>PocketCash</span>
                                            </div>
                                            <div className="flex flex-col items-center gap-1">
                                                <div className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100">
                                                    <BadgeCheck className="w-4 h-4 text-red-500" />
                                                </div>
                                                <span className="text-[9px] text-gray-400 font-bold uppercase tracking-tight text-center">Acceso<br/>VIP</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 pb-3">Sobre mí</p>

                        {profile?.bio ? (
                            <p className="text-[13px] text-gray-700 leading-relaxed whitespace-pre-wrap mb-4 pb-4 border-b border-gray-50">{profile.bio}</p>
                        ) : (
                            <p className="text-xs text-gray-400 mb-4 pb-4 border-b border-gray-50">Sin presentación todavía.</p>
                        )}

                        <div className="space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-7 h-7 rounded-full bg-gray-50 flex items-center justify-center flex-shrink-0">
                                    <Briefcase className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Trabajo</p>
                                    <p className="text-xs font-semibold text-gray-900 truncate">{profile?.current_job || 'No especificado'}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="w-7 h-7 rounded-full bg-gray-50 flex items-center justify-center flex-shrink-0">
                                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Nacimiento</p>
                                    <p className="text-xs font-semibold text-gray-900 truncate">
                                        {profile?.birth_date
                                            ? new Date(profile.birth_date).toLocaleDateString('es-MX', {
                                                  year: 'numeric',
                                                  month: 'long',
                                                  day: 'numeric',
                                                  timeZone: 'UTC',
                                              })
                                            : 'No especificado'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="w-7 h-7 rounded-full bg-gray-50 flex items-center justify-center flex-shrink-0">
                                    <User className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Género</p>
                                    <p className="text-xs font-semibold text-gray-900 truncate">{profile?.gender || 'No especificado'}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="w-7 h-7 rounded-full bg-gray-50 flex items-center justify-center flex-shrink-0">
                                    <Heart className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Estado Civil</p>
                                    <p className="text-xs font-semibold text-gray-900 truncate">{profile?.marital_status || 'No especificado'}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 pb-3">Redes Sociales</p>
                        <div className="space-y-1">
                            {profile?.social_tiktok && (
                                <a
                                    href={profile.social_tiktok.startsWith('http') ? profile.social_tiktok : `https://${profile.social_tiktok}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-colors group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center font-bold text-xs shadow-sm">🎵</div>
                                    <span className="text-sm font-semibold text-gray-700 group-hover:text-black">TikTok</span>
                                </a>
                            )}
                            {profile?.social_instagram && (
                                <a
                                    href={profile.social_instagram.startsWith('http') ? profile.social_instagram : `https://${profile.social_instagram}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-colors group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-500 text-white flex items-center justify-center font-bold text-xs shadow-sm">📷</div>
                                    <span className="text-sm font-semibold text-gray-700 group-hover:text-pink-600">Instagram</span>
                                </a>
                            )}
                            {profile?.social_facebook && (
                                <a
                                    href={profile.social_facebook.startsWith('http') ? profile.social_facebook : `https://${profile.social_facebook}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-colors group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[14px] shadow-sm">f</div>
                                    <span className="text-sm font-semibold text-gray-700 group-hover:text-blue-600">Facebook</span>
                                </a>
                            )}
                            {profile?.social_threads && (
                                <a
                                    href={profile.social_threads.startsWith('http') ? profile.social_threads : `https://${profile.social_threads}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-colors group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-neutral-900 text-white flex items-center justify-center font-bold text-xs shadow-sm">T</div>
                                    <span className="text-sm font-semibold text-gray-700 group-hover:text-neutral-900">Threads</span>
                                </a>
                            )}
                            {profile?.social_x && (
                                <a
                                    href={profile.social_x.startsWith('http') ? profile.social_x : `https://${profile.social_x}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-colors group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center font-bold text-xs shadow-sm">X</div>
                                    <span className="text-sm font-semibold text-gray-700 group-hover:text-black">X</span>
                                </a>
                            )}
                            {!profile?.social_tiktok &&
                                !profile?.social_instagram &&
                                !profile?.social_facebook &&
                                !profile?.social_threads &&
                                !profile?.social_x && <p className="text-xs text-gray-400 px-2 py-1">Sin redes configuradas.</p>}
                        </div>
                    </div>


                    {isOwnProfile && (
                        <GlobalQuickLinks />
                    )}

                    <LiveSidebarAd fetchContext="shell" rotationOffset={0} className="w-full shrink-0" />
                </aside>

                {isOwnProfile && (
                    <div className="lg:hidden">
                        <ProfileCommunitiesCard />
                    </div>
                )}

                <main className="flex flex-col gap-3 min-w-0">
                    {/* ── Historias de 24h del perfil ───────────────────────────── */}
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        {resolvedUuid ? (
                            <StoriesBar
                                profileUserId={resolvedUuid}
                                hideUploader={!isOwnProfile || !token}
                                uploaderAvatarUrl={isOwnProfile && token ? wallAvatarResolved : undefined}
                                uploaderDisplayName={isOwnProfile && token ? myName : undefined}
                                uploaderFirst={Boolean(isOwnProfile && token)}
                            />
                        ) : (
                            <div className="flex items-center gap-3 px-4 py-4">
                                <div className="h-16 w-24 rounded-xl bg-gray-100 animate-pulse shrink-0" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-3 bg-gray-100 rounded animate-pulse w-3/4" />
                                    <div className="h-3 bg-gray-100 rounded animate-pulse w-1/2" />
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-2">
                        <div className="flex items-center justify-between gap-2 px-2 py-1">
                            <p className="font-bold text-red-600 text-sm uppercase tracking-wider truncate flex items-center gap-1.5 min-w-0">
                                <span className="truncate">Muro de {viewedName}</span>
                                {isViewedCreator ? <ContentCreatorBadgeIcon size="md" /> : null}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                                {!isOwnProfile && token && resolvedUuid && (
                                    <Link
                                        href={`/mensajes?peer=${resolvedUuid}`}
                                        className="px-2.5 py-1.5 rounded-xl bg-pink-50 text-pink-700 border border-pink-100 flex items-center gap-1.5 text-xs font-semibold"
                                        title="Mensaje privado"
                                    >
                                        <Mail className="w-4 h-4 shrink-0" />
                                        Mensaje
                                    </Link>
                                )}
                                <button
                                    type="button"
                                    onClick={isOwnProfile ? undefined : () => void handleFollow()}
                                    disabled={followLoading || isOwnProfile}
                                    title={isOwnProfile ? 'No puedes seguir tu propio perfil' : undefined}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                                        isOwnProfile
                                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                            : followData.am_i_following
                                              ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                              : 'bg-red-600 hover:bg-red-700 text-white'
                                    }`}
                                >
                                    {isOwnProfile
                                        ? 'Tu perfil'
                                        : followLoading
                                          ? 'Cargando...'
                                          : followData.am_i_following
                                            ? 'Siguiendo'
                                            : 'Seguir'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Solo en tu muro: publicar siempre va a tu user_id (API); evita confusión en perfiles ajenos */}
                    {token && currentUser && isOwnProfile && (
                        <CreatePostBox
                            token={token}
                            userId={currentUser.id}
                            displayName={myName}
                            avatarUrl={composerAvatarResolved}
                            avatarRingColor={(profile as { avatar_ring_color?: string | null })?.avatar_ring_color}
                            onPost={handleNewPost}
                            profileWallOnly
                            showCreatorBadge={myIsCreatorWall}
                            personalSubscriptionEnabled={Boolean((profile as any)?.subscription_enabled)}
                        />
                    )}

                    {resolvedUuid && profile && profilePublicLivesForCards.length > 0 && (
                        <div className="space-y-3">
                            {profilePublicLivesForCards.map((live: Record<string, unknown>) => {
                                const meta = liveEventTypeMeta(String(live.event_type || ''));
                                return (
                                    <PublicLiveFeedCard
                                        key={`profile-live-${String(live.id)}`}
                                        sessionId={String(live.id)}
                                        title={String(live.title || 'En vivo')}
                                        thumbnailUrl={
                                            typeof live.thumbnail_url === 'string' ? live.thumbnail_url : null
                                        }
                                        viewerCount={typeof live.viewer_count === 'number' ? live.viewer_count : 0}
                                        startedAt={
                                            typeof live.started_at === 'string'
                                                ? live.started_at
                                                : typeof live.created_at === 'string'
                                                  ? live.created_at
                                                  : null
                                        }
                                        hostId={resolvedUuid}
                                        hostName={viewedName || 'Usuario'}
                                        hostNickname={
                                            typeof (profile as { nickname?: string | null }).nickname === 'string'
                                                ? (profile as { nickname: string }).nickname
                                                : null
                                        }
                                        hostAvatar={
                                            typeof (profile as { avatar_url?: string | null }).avatar_url === 'string'
                                                ? (profile as { avatar_url: string }).avatar_url
                                                : null
                                        }
                                        hostAvatarRingColor={
                                            (profile as { avatar_ring_color?: string | null }).avatar_ring_color ?? null
                                        }
                                        showCreatorBadge={isViewedCreator}
                                        eventTypeLabel={meta.label}
                                        eventTypeColor={meta.color}
                                        EventTypeIcon={meta.Icon}
                                    />
                                );
                            })}
                        </div>
                    )}

                    {postsLoading ? (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                        </div>
                    ) : posts.length === 0 && profilePublicLivesForCards.length === 0 ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                            <Users className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                            <h3 className="font-bold text-gray-600 mb-1">Este muro está vacío</h3>
                            <p className="text-sm text-gray-400">
                                {isOwnProfile ? 'Sé el primero en compartir algo.' : 'Este creador aún no ha publicado nada.'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {posts.map((post, postIndex) => {
                                const liveRow = profilePublicLives.find(
                                    (l: { id?: unknown }) => String(l.id) === String(post.live_session_id || '')
                                ) as { viewer_count?: number } | undefined;
                                const feedSlotAd = feedWallAdAfterPostIndex(postIndex, feedWallAds);
                                return (
                                    <Fragment key={post.id}>
                                        <PostCard
                                            post={post}
                                            currentUserId={currentUser?.id || null}
                                            token={token}
                                            onDelete={handleDeletePost}
                                            currentUserAvatar={composerAvatarResolved}
                                            currentUserName={myName}
                                            viewedWallAvatarUrl={!isOwnProfile ? profile?.avatar_url ?? null : null}
                                            viewerAvatarRingColor={
                                                isOwnProfile
                                                    ? (currentProfile?.avatar_ring_color ?? profile?.avatar_ring_color ?? null)
                                                    : (currentProfile?.avatar_ring_color ?? null)
                                            }
                                            showCreatorBadgeNextToAuthor={
                                                isViewedCreator &&
                                                resolvedUuid &&
                                                String(post.user_id || '').toLowerCase() === resolvedUuid.toLowerCase()
                                            }
                                            liveSessionActive={Boolean(post.live_session_id && liveRow)}
                                            liveViewerCount={
                                                typeof liveRow?.viewer_count === 'number' ? liveRow.viewer_count : 0
                                            }
                                            onPinnedChange={reloadProfilePosts}
                                        />
                                        {feedSlotAd ? (
                                            <FeedWallAdCard
                                                key={`feed-ad-after-${post.id}`}
                                                ad={feedSlotAd}
                                                token={token}
                                                onHide={() => hideFeedWallAd(feedSlotAd.id)}
                                                patchAd={patchFeedWallAd}
                                                trackImpression={trackFeedWallImpression}
                                                trackClick={trackFeedWallClick}
                                            />
                                        ) : null}
                                    </Fragment>
                                );
                            })}
                        </div>
                    )}
                </main>

                <aside className="hidden lg:flex flex-col gap-3 sticky top-4 min-w-0">
                    {resolvedUuid && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 min-w-0">
                            <div className="flex items-center gap-2 mb-3">
                                <Users className="w-4 h-4 text-red-500" />
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">Seguidores</p>
                                <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    {followData.followers}
                                </span>
                            </div>
                            {followersPreview === null ? (
                                <div className="flex justify-center py-6">
                                    <Loader2 className="w-6 h-6 animate-spin text-red-400" />
                                </div>
                            ) : followersPreview.length === 0 ? (
                                <p className="text-xs text-gray-400 text-center py-4">
                                    {isOwnProfile ? 'Aún nadie te sigue.' : 'Este perfil aún no tiene seguidores.'}
                                </p>
                            ) : (
                                <div className="grid grid-cols-2 gap-2 min-w-0">
                                    {followersPreview.map((f) => {
                                        const label = publicProfileHeadlineName(f);
                                        return (
                                            <Link
                                                key={f.id}
                                                href={`/perfil/${f.id}`}
                                                className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-gray-50 transition-colors group text-center min-w-0"
                                            >
                                                <div className="w-14 h-14 rounded-full bg-gray-100 overflow-hidden flex-shrink-0 ring-2 ring-gray-100 group-hover:ring-red-200 transition-all">
                                                    {f.avatar_url ? (
                                                        <img src={f.avatar_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <User className="w-6 h-6 text-gray-300 m-auto mt-3.5" />
                                                    )}
                                                </div>
                                                <p className="text-[10px] font-semibold text-gray-800 leading-tight line-clamp-2 group-hover:text-red-600 w-full">
                                                    {label}
                                                </p>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                            {followersPreview && followersPreview.length > 0 && followData.followers > followersPreview.length && (
                                <p className="text-[10px] text-center text-gray-400 mt-2">
                                    +{followData.followers - followersPreview.length} más
                                </p>
                            )}
                        </div>
                    )}

                    {lives.length > 0 && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Radio className="w-4 h-4 text-red-500" />
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide flex items-center gap-1.5 min-w-0">
                                    <span className="truncate">Lives de {viewedName}</span>
                                    {isViewedCreator ? <ContentCreatorBadgeIcon /> : null}
                                </p>
                                <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{lives.length}</span>
                            </div>
                            <div className="space-y-2">
                                {lives.slice(0, 4).map((live) => (
                                    <Link key={live.id} href={`/live/${live.id}`} className="flex items-center gap-2 p-2 rounded-xl hover:bg-gray-50 transition-colors group">
                                        <div className="w-8 h-8 rounded-full bg-gray-100 overflow-hidden flex-shrink-0 ring-1 ring-red-400">
                                            {live.thumbnail_url ? (
                                                <img src={live.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <Radio className="w-4 h-4 text-red-400 m-auto mt-1.5" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-gray-800 truncate group-hover:text-red-500">{live.title}</p>
                                            <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                                <Users className="w-2.5 h-2.5" /> {live.viewer_count}
                                            </p>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}

                    <LiveSidebarAd
                        fetchContext="shell"
                        columnSlots={2}
                        rotationOffset={1}
                        shuffleKey={adShuffleKey}
                        className="w-full shrink-0"
                    />
                </aside>
            </div>
        </div>
    );
}
