'use client';

import { useState, useEffect, useCallback, useMemo, useRef, Fragment, Suspense } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
    Radio, Users, Bell, User,
    Flame, ChevronRight,
    LogIn,
    UserPlus, Loader2, RefreshCw, X
} from 'lucide-react';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import { HomeCommunitiesCarousel } from '@/components/communities/HomeCommunitiesCarousel';
import dynamic from 'next/dynamic';
import PostCard from '@/components/social/PostCard';
import { FeedWallAdCard, feedWallAdAfterPostIndex, useFeedWallAds } from '@/components/social/AdFeedCard';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';
import { PublicLiveFeedCard } from '@/components/social/PublicLiveFeedCard';
import { hasContentCreatorBadge } from '@/components/social/ProfileCreatorBadge';
import { liveEventTypeMeta } from '@/lib/social/liveEventTypeMeta';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useScrollToPostFromQuery } from '@/hooks/useScrollToPostFromQuery';
import { GlobalQuickLinks } from '@/components/common/GlobalQuickLinks';
import { writeShellCache, clearShellCache } from '@/lib/social/shellSessionCache';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { HomeGlobalSearchField } from '@/components/home/HomeGlobalSearchField';
import { ShellMainAdStrip } from '@/components/live/ShellMainAdStrip';

function HomeDeepLinkPostScroll() {
    useScrollToPostFromQuery();
    return null;
}

const CreatePostBox = dynamic(() => import('@/components/social/CreatePostBox'), { ssr: false });
const StoriesBar = dynamic(() => import('@/components/stories/StoriesBar').then(m => m.StoriesBar), { ssr: false });

// ─── Post Types ──────────────────────────────────────────
interface Post {
    id: string;
    body: string | null;
    images: string[];
    created_at: string;
    user_id: string;
    live_session_id?: string | null;
    reaction_count: number;
    comment_count: number;
    liked_by_me: boolean;
    profiles: { full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
    link_preview?: Record<string, unknown> | null;
}

type EventStatus = 'live' | 'upcoming' | 'replay';

interface EventCard {
    id: string;
    title: string;
    thumbnail: string | null;
    status: EventStatus;
    event_type: string;
    price: number | null;
    host_name: string;
    host_avatar: string | null;
    viewer_count: number;
    scheduled_at: string | null;
    started_at: string | null;
    /** Acceso del live; en el feed tipo Facebook solo se destacan los públicos */
    access_type?: string | null;
    host_id?: string;
    host_nickname?: string | null;
    host_avatar_ring_color?: string | null;
    host_creator_badge?: boolean;
    egress_hls_url?: string | null;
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

/** Una sola fila “en vivo” por anfitrión (la sesión más reciente). Evita varias tarjetas si quedaron sesiones viejas en live/active. */
function dedupeLiveEventsByHost(events: EventCard[]): EventCard[] {
    const live = events.filter((e) => e.status === 'live' && e.host_id);
    live.sort((a, b) => {
        const ta = new Date(a.started_at || a.scheduled_at || 0).getTime();
        const tb = new Date(b.started_at || b.scheduled_at || 0).getTime();
        return tb - ta;
    });
    const seen = new Set<string>();
    const out: EventCard[] = [];
    for (const e of live) {
        const hid = String(e.host_id);
        if (seen.has(hid)) continue;
        seen.add(hid);
        out.push(e);
    }
    return out;
}

export default function LiveLandingPage() {
    const { activeBusinessProfile } = useBusinessProfile();
    const [events, setEvents] = useState<EventCard[]>([]);
    const [showPromoModal, setShowPromoModal] = useState(true);
    // Auth states — restore from sessionStorage for instant render (no flash)
    const [user, setUser] = useState<any>(() => {
        try { const u = sessionStorage.getItem('gp_dash_user'); return u ? JSON.parse(u) : null; } catch { return null; }
    });
    const [profile, setProfile] = useState<any>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); return p ? JSON.parse(p) : null; } catch { return null; }
    });
    const [token, setToken] = useState<string | null>(null);
    const { loading: adminAccessLoading, gate: adminGate, showAdminBlock: isLiveAdmin } = usePlatformAdminMenuAccess(user?.id);
    const legacyAdmin = Boolean((profile as { is_admin?: boolean } | null)?.is_admin);
    const adminNavGate = adminAccessLoading && legacyAdmin ? undefined : adminGate ?? null;

    // Social Feed states
    const [posts, setPosts] = useState<Post[]>([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loadingPosts, setLoadingPosts] = useState(true);
    const [loadingMorePosts, setLoadingMorePosts] = useState(false);

    const adShuffleKey = useMemo(
        () => `${posts.slice(0, 48).map((p) => p.id).join(',')}:${posts.length}:${page}`,
        [posts, page],
    );

    const { visibleAds: feedWallAds, patchAd: patchFeedWallAd, trackImpression: trackFeedWallImpression, trackClick: trackFeedWallClick, hideAd: hideFeedWallAd } =
        useFeedWallAds(token);

    const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
    const loadMoreLockRef = useRef(false);
    const loadPostsHandlerRef = useRef<() => Promise<void>>(async () => {});
    /** Crea posts de muro para lives públicos sin fila social (evita tarjeta “vacía” sin corazón/comentarios). */
    const ensuringLivePostsRef = useRef(false);

    // Sesión + perfil (paridad con dashboard) y ensure-profile para fila en BD
    useEffect(() => {
        const refreshProfile = async (sessionUser: { id: string; email?: string | null }, accessToken: string) => {
            const userId = sessionUser.id;
            try {
                await fetchWithTimeout('/api/auth/ensure-profile', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${accessToken}` },
                });
            } catch {
                /* noop */
            }
            const { data: prof } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url, avatar_ring_color, first_name, last_name')
                .eq('id', userId)
                .maybeSingle();
            let merged: typeof prof = prof;
            try {
                const res = await fetchWithTimeout('/api/profile', {
                    headers: { authorization: `Bearer ${accessToken}` },
                    cache: 'no-store',
                });
                const j = await res.json().catch(() => ({}));
                if (res.ok && j.profile && typeof j.profile === 'object') {
                    merged = { ...(prof || {}), ...j.profile };
                }
            } catch {
                /* noop */
            }
            // Persist profile so next render is instant (shared cache con shell + localStorage)
            try { sessionStorage.setItem('gp_dash_profile', JSON.stringify(merged)); } catch { /* noop */ }
            writeShellCache(sessionUser, merged as Record<string, unknown>);
            setProfile(merged);
        };

        const initAuth = async () => {
            await supabase.auth.getUser();
            const { data } = await supabase.auth.getSession();
            if (data.session) {
                // Persist user so next render is instant
                try { sessionStorage.setItem('gp_dash_user', JSON.stringify(data.session.user)); } catch { /* noop */ }
                setUser(data.session.user);
                setToken(data.session.access_token);
                await refreshProfile(data.session.user, data.session.access_token);
            } else {
                try { sessionStorage.removeItem('gp_dash_user'); sessionStorage.removeItem('gp_dash_profile'); } catch { /* noop */ }
                clearShellCache();
                setUser(null);
                setToken(null);
                setProfile(null);
            }
        };
        void initAuth();

        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session?.user && session.access_token) {
                setUser(session.user);
                setToken(session.access_token);
                void refreshProfile(session.user, session.access_token);
            } else {
                clearShellCache();
                setUser(null);
                setToken(null);
                setProfile(null);
            }
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    // Load Events
    const loadEvents = useCallback(async () => {
        try {
            // 1. Get live sessions WITHOUT profile join (avoids FK issues)
            let query = supabase
                .from('live_sessions')
                .select(`
                    id, title, description, status, viewer_count,
                    started_at, ended_at, created_at,
                    thumbnail_url, egress_hls_url, event_type, host_id, price, access_type
                `)
                .in('status', ['active', 'live', 'ended', 'scheduled'])
                .order('created_at', { ascending: false })
                .limit(50);

            const { data, error } = await query;
            if (error) {
                console.error('Error loading live_sessions:', error);
            }

            // 2. Fetch host profiles separately
            const hostIds = [...new Set((data || []).map((s: any) => s.host_id).filter(Boolean))];
            let profileMap: Record<
                string,
                {
                    display_name: string;
                    avatar_url: string | null;
                    nickname: string | null;
                    avatar_ring_color: string | null;
                    creator_badge: boolean;
                }
            > = {};
            if (hostIds.length > 0) {
                const { data: profiles } = await supabase
                    .from('profiles')
                    .select('id, full_name, nickname, avatar_url, first_name, last_name, avatar_ring_color, content_creator_badge_at')
                    .in('id', hostIds);
                if (profiles) {
                    for (const p of profiles) {
                        profileMap[p.id] = {
                            display_name: p.nickname || p.full_name || 'Anónimo',
                            avatar_url: p.avatar_url,
                            nickname: p.nickname ?? null,
                            avatar_ring_color: p.avatar_ring_color ?? null,
                            creator_badge: hasContentCreatorBadge(p),
                        };
                    }
                }
            }

            const mapped: EventCard[] = (data || []).map((s: any) => {
                const host = profileMap[s.host_id] || {
                    display_name: 'Anónimo',
                    avatar_url: null,
                    nickname: null,
                    avatar_ring_color: null,
                    creator_badge: false,
                };
                return {
                    id: s.id,
                    title: s.title || 'Sin título',
                    thumbnail: s.thumbnail_url || null,
                    status:
                        s.status === 'live' || s.status === 'active'
                            ? ('live' as EventStatus)
                            : s.status === 'scheduled'
                              ? ('upcoming' as EventStatus)
                              : ('replay' as EventStatus),
                    event_type: s.event_type || 'venta_live',
                    price: s.price ?? null,
                    host_name: host.display_name,
                    host_avatar: host.avatar_url,
                    viewer_count: s.viewer_count || 0,
                    scheduled_at: s.created_at,
                    started_at: s.started_at,
                    access_type: s.access_type ?? null,
                    host_id: s.host_id,
                    host_nickname: host.nickname,
                    host_avatar_ring_color: host.avatar_ring_color,
                    host_creator_badge: host.creator_badge,
                    egress_hls_url: s.egress_hls_url ?? null,
                };
            });

            // Sort: live first, then upcoming, then replay
            mapped.sort((a, b) => {
                const order = { live: 0, upcoming: 1, replay: 2 };
                return order[a.status] - order[b.status];
            });

            setEvents(mapped);
        } catch (err) {
            console.error('Error loading events:', err);
        }
    }, []);

    useEffect(() => { loadEvents(); }, [loadEvents]);

    /** Muro global: todas las publicaciones (públicas + muros de perfil), más recientes primero */
    const loadPostsFunc = useCallback(
        async (p: number, tok: string | null) => {
            const headers: HeadersInit = { cache: 'no-store' };
            if (tok) (headers as Record<string, string>).authorization = `Bearer ${tok}`;
            const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
            const res = await fetchWithTimeout(`/api/social/posts?page=${p}&mode=global${aq}`, { headers });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error((data as { error?: string }).error || 'No se pudo cargar el feed global');
            return data;
        },
        [activeBusinessProfile?.id]
    );

    useEffect(() => {
        setLoadingPosts(true);
        loadMoreLockRef.current = false;
        loadPostsFunc(0, token)
            .then((data) => {
                setPosts(data?.posts || []);
                setHasMore(data?.hasMore ?? false);
                setPage(0);
            })
            .catch((e) => {
                console.warn('[home] load posts', e);
                logClientUiIssue({ eventType: 'ui_home_load_posts_error' });
                setPosts([]);
                setHasMore(false);
                setPage(0);
            })
            .finally(() => {
                setLoadingPosts(false);
            });
    }, [token, loadPostsFunc, activeBusinessProfile?.id]);

    const handleLoadMorePosts = useCallback(async () => {
        if (loadMoreLockRef.current || !hasMore) return;
        loadMoreLockRef.current = true;
        setLoadingMorePosts(true);
        const nextPage = page + 1;
        try {
            const data = await loadPostsFunc(nextPage, token);
            setPosts((prev) => [...prev, ...(data?.posts || [])]);
            setHasMore(data?.hasMore ?? false);
            setPage(nextPage);
        } finally {
            loadMoreLockRef.current = false;
            setLoadingMorePosts(false);
        }
    }, [hasMore, page, token, loadPostsFunc]);

    loadPostsHandlerRef.current = handleLoadMorePosts;

    useEffect(() => {
        const el = loadMoreSentinelRef.current;
        if (!el || !hasMore || loadingPosts) return;
        const obs = new IntersectionObserver(
            (entries) => {
                const [e] = entries;
                if (e?.isIntersecting) void loadPostsHandlerRef.current();
            },
            { root: null, rootMargin: '280px', threshold: 0 }
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [hasMore, loadingPosts]);

    const handleNewPost = (post: Post) => setPosts(p => [post, ...p]);
    const handleDeletePost = (id: string) => setPosts(p => p.filter(post => post.id !== id));

    const uniqueLiveNow = dedupeLiveEventsByHost(events);

    /** Lives públicos en curso: una tarjeta por anfitrión, encima del muro (sin duplicar si ya hay post ligado a esa sesión) */
    const liveSessionIdsWithPost = new Set(
        posts.map((p) => p.live_session_id).filter((id): id is string => Boolean(id))
    );
    const publicLivesForFeed = uniqueLiveNow.filter(
        (e) =>
            (e.access_type == null || e.access_type === 'public') && !liveSessionIdsWithPost.has(e.id)
    );

    const liveEnsureKey = publicLivesForFeed
        .map((e) => e.id)
        .sort()
        .join('|');

    useEffect(() => {
        if (!liveEnsureKey || ensuringLivePostsRef.current) return;
        const ids = liveEnsureKey.split('|').filter(Boolean);
        ensuringLivePostsRef.current = true;
        let cancelled = false;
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
                if (cancelled) return;
                const data = await loadPostsFunc(0, token);
                setPosts(data?.posts || []);
                setHasMore(data?.hasMore ?? false);
                setPage(0);
            } catch (e) {
                console.warn('[home] ensure live posts:', e);
            } finally {
                ensuringLivePostsRef.current = false;
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [liveEnsureKey, token, loadPostsFunc]);

    const liveCount = uniqueLiveNow.length;
    const nameDisplay = publicProfileHeadlineName(profile) || user?.email?.split('@')[0] || 'Usuario';
    const initChar = nameDisplay[0]?.toUpperCase() || 'U';

    return (
        <div className="min-h-screen bg-[#F0F2F5] text-gray-900">
            <Suspense fallback={null}>
                <HomeDeepLinkPostScroll />
            </Suspense>
            {/* ═══════════ HEADER (misma barra en móvil y escritorio: logo, búsqueda, acciones) ═══════════ */}
            <div className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur-md">
                <div className="mx-auto flex max-w-[1800px] flex-col gap-2 px-3 py-2 sm:px-4 md:flex-row md:flex-wrap md:items-center md:gap-3 md:py-2.5">
                    {/* Logo solo en md+: en móvil el shell ya muestra el logo (evita duplicar). */}
                    <div className="hidden shrink-0 md:flex md:items-center">
                        <GoPocketLiveLogo size="sm" />
                    </div>
                    <div className="min-w-0 md:order-2 md:mx-6 md:flex-1 md:max-w-xl">
                        <HomeGlobalSearchField className="w-full min-w-0" />
                    </div>
                    <div className="flex items-center justify-end gap-2 md:order-3 md:shrink-0">
                        {liveCount > 0 && (
                            <div className="hidden items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 sm:flex">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                                {liveCount} en vivo
                            </div>
                        )}
                        {user ? (
                            <div className="flex items-center gap-2">
                                <button type="button" className="relative rounded-lg p-2 hover:bg-gray-100">
                                    <Bell className="h-5 w-5 text-gray-400" />
                                </button>
                                <Link
                                    href={`/perfil/${user.id}`}
                                    className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full adm-gradient-br text-xs font-bold text-white shadow"
                                >
                                    {profile?.avatar_url ? (
                                        <img src={profile.avatar_url} className="h-full w-full object-cover" alt="" />
                                    ) : (
                                        initChar
                                    )}
                                </Link>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Link href="/login" className="hidden sm:flex items-center gap-1.5 rounded-full border-2 border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50 sm:px-4 sm:py-1.5 sm:text-sm">
                                    Iniciar sesión
                                </Link>
                                <Link href="/register" className="flex items-center gap-1.5 rounded-full adm-bg-solid px-3 py-1.5 text-xs font-bold text-white transition-transform hover:scale-[1.02] active:scale-95 sm:px-4 sm:py-2 sm:text-sm">
                                    <LogIn className="h-4 w-4 sm:hidden" /> REGÍSTRATE
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ═══════════ MAIN CONTENT ═══════════ */}
            <main className="max-w-[1800px] mx-auto px-4 pt-2 pb-4 md:py-6">
                {/* Publicidad shell; búsqueda en el header en todos los anchos. Accesos rápidos visibles sin la columna izquierda (viewport menor a lg). */}
                <div className="mb-3 min-w-0 space-y-2">
                    <div className="lg:hidden">
                        <GlobalQuickLinks />
                    </div>
                    <ShellMainAdStrip embedded />
                </div>

                {/* ── 3-COLUMN SOCIAL LAYOUT ── */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr_1fr] md:grid-cols-[1fr_2fr] gap-4 items-start">
                    
                    {/* LEFT SIDEBAR: PROFILE & QUICK LINKS */}
                    <aside className="hidden lg:flex flex-col gap-3 sticky top-36">
                        {user ? (
                            <>
                                <Link href={`/perfil/${user.id}`}
                                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3 hover:shadow-md transition-shadow group">
                                    <div className="w-12 h-12 rounded-full adm-gradient-br flex items-center justify-center text-white font-bold overflow-hidden ring-2 ring-white shadow">
                                        {profile?.avatar_url
                                            ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                            : initChar}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-semibold text-sm text-gray-900 group-hover:text-[color:var(--admin-p-text)] transition-colors truncate">
                                            {nameDisplay}
                                        </p>
                                        <p className="text-[11px] text-gray-400">Ver mi perfil →</p>
                                    </div>
                                </Link>

                                <GlobalQuickLinks />

                                {/* Publicidad columna izquierda (mismo criterio que redes: muro o panel) */}
                                <LiveSidebarAd
                                    fetchContext="shell"
                                    columnSlots={3}
                                    rotationOffset={0}
                                    shuffleKey={adShuffleKey}
                                    className="w-full shrink-0"
                                />

                                {isLiveAdmin && <AdminCollapsibleMenu navGate={adminNavGate} />}
                            </>
                        ) : (
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 text-center">
                                <div className="w-14 h-14 adm-bg-softer adm-text rounded-full flex items-center justify-center mx-auto mb-3">
                                    <UserPlus className="w-6 h-6" />
                                </div>
                                <h3 className="font-bold text-gray-900 text-sm mb-1">Únete a GoPocket</h3>
                                <p className="text-[11px] text-gray-500 mb-4 leading-tight">Regístrate para publicar, comentar e interactuar con la comunidad.</p>
                                <Link href="/register" className="block w-full adm-bg-solid text-white font-bold py-2.5 rounded-xl transition-colors text-xs shadow-sm">
                                    REGÍSTRATE
                                </Link>
                            </div>
                        )}
                    </aside>

                    {/* CENTER: MURO GLOBAL */}
                    <div className="flex flex-col gap-3 min-w-0 lg:min-w-0">
                    {/* ── HISTORIAS DE 24H ─────────────────────────────────────── */}
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-1">
                            <StoriesBar
                                uploaderAvatarUrl={profile?.avatar_url ?? null}
                                uploaderDisplayName={nameDisplay}
                            />
                        </div>

                        <HomeCommunitiesCarousel token={token} loggedIn={!!user} />

                        {/* Móvil: mini perfil + lives (misma columna derecha en desktop) */}
                        <div className="lg:hidden space-y-3">
                            {user ? (
                                <Link
                                    href={`/perfil/${user.id}`}
                                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3 active:scale-[0.99] transition-transform"
                                >
                                    <div className="w-11 h-11 rounded-full adm-gradient-br flex items-center justify-center text-white font-bold overflow-hidden ring-2 ring-white shadow">
                                        {profile?.avatar_url ? (
                                            <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            initChar
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-sm text-gray-900 truncate">{nameDisplay}</p>
                                        <p className="text-[11px] text-gray-400">Tu perfil y muro →</p>
                                    </div>
                                    <ChevronRight className="w-5 h-5 text-gray-300 flex-shrink-0" />
                                </Link>
                            ) : (
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
                                    <div className="w-11 h-11 bg-red-50 text-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                                        <UserPlus className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-sm text-gray-900">Únete a la comunidad</p>
                                        <p className="text-[11px] text-gray-500">Publica y reacciona en el muro global</p>
                                    </div>
                                    <Link href="/register" className="flex-shrink-0 bg-red-600 text-white text-xs font-bold px-3 py-2 rounded-xl">
                                        REGÍSTRATE
                                    </Link>
                                </div>
                            )}
                            {user && isLiveAdmin && <AdminCollapsibleMenu navGate={adminNavGate} />}
                            {liveCount > 0 && (
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3">
                                    <div className="flex items-center gap-2 mb-2 px-1">
                                        <Radio className="w-4 h-4 text-red-500 animate-pulse" />
                                        <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">En vivo</p>
                                        <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{liveCount}</span>
                                    </div>
                                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                                        {uniqueLiveNow.slice(0, 8).map((live) => (
                                                <Link
                                                    key={live.id}
                                                    href={`/evento/${live.id}`}
                                                    className="flex-shrink-0 w-[100px] flex flex-col gap-1 p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors"
                                                >
                                                    <div className="aspect-square rounded-lg bg-gray-200 overflow-hidden ring-1 ring-red-300">
                                                        {live.thumbnail ? (
                                                            <img src={live.thumbnail} alt="" className="w-full h-full object-cover" />
                                                        ) : (
                                                            <Radio className="w-5 h-5 text-red-400 m-auto mt-4" />
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] font-semibold text-gray-800 line-clamp-2 leading-tight">{live.title}</p>
                                                </Link>
                                            ))}
                                    </div>
                                </div>
                            )}
                            {/* Móvil: publicidad tipo columna (mismo inventario que escritorio) */}
                            <LiveSidebarAd
                                fetchContext="shell"
                                columnSlots={3}
                                rotationOffset={2}
                                shuffleKey={adShuffleKey}
                                className="w-full shrink-0"
                            />
                        </div>

                        {user && token && (
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4">
                                <CreatePostBox
                                    token={token}
                                    userId={user.id}
                                    displayName={nameDisplay}
                                    avatarUrl={profile?.avatar_url}
                                    avatarRingColor={profile?.avatar_ring_color}
                                    onPost={handleNewPost}
                                />
                            </div>
                        )}

                        <div className="flex items-center gap-2 bg-white rounded-2xl shadow-sm border border-gray-200 p-3 mt-1">
                            <Flame className="w-5 h-5 text-red-500" />
                            <div className="min-w-0">
                                <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wide">Muro global</h2>
                                <p className="text-[10px] text-gray-400 font-medium">Todas las publicaciones de la comunidad y los muros de perfil</p>
                            </div>
                        </div>

                        {loadingPosts ? (
                            <div className="flex items-center justify-center py-16">
                                <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                            </div>
                        ) : posts.length === 0 && publicLivesForFeed.length === 0 ? (
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                                <Users className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                                <h3 className="font-bold text-gray-600 mb-1">Aún no hay publicaciones</h3>
                                <p className="text-sm text-gray-400">Sé el primero en compartir algo con la comunidad.</p>
                            </div>
                        ) : (
                            <>
                                {publicLivesForFeed.length > 0 && (
                                    <div className="space-y-3 mb-3">
                                        {publicLivesForFeed.map((ev) => {
                                            const meta = liveEventTypeMeta(ev.event_type);
                                            return (
                                                <PublicLiveFeedCard
                                                    key={`pub-live-${ev.id}`}
                                                    sessionId={ev.id}
                                                    title={ev.title}
                                                    thumbnailUrl={ev.thumbnail ?? ev.host_avatar ?? null}
                                                    egressHlsUrl={ev.egress_hls_url ?? null}
                                                    viewerCount={ev.viewer_count}
                                                    startedAt={ev.started_at}
                                                    hostId={ev.host_id || ''}
                                                    hostName={ev.host_name}
                                                    hostNickname={ev.host_nickname ?? null}
                                                    hostAvatar={ev.host_avatar}
                                                    hostAvatarRingColor={ev.host_avatar_ring_color}
                                                    showCreatorBadge={ev.host_creator_badge}
                                                    eventTypeLabel={meta.label}
                                                    eventTypeColor={meta.color}
                                                    EventTypeIcon={meta.Icon}
                                                />
                                            );
                                        })}
                                    </div>
                                )}
                                <div className="space-y-3">
                                    {posts.map((post, postIndex) => {
                                        const feedSlotAd = feedWallAdAfterPostIndex(postIndex, feedWallAds);
                                        return (
                                            <Fragment key={post.id}>
                                                <PostCard
                                                    post={post}
                                                    currentUserId={user?.id || null}
                                                    token={token}
                                                    onDelete={handleDeletePost}
                                                    currentUserAvatar={profile?.avatar_url || null}
                                                    currentUserName={nameDisplay}
                                                    viewerAvatarRingColor={profile?.avatar_ring_color ?? null}
                                                    liveSessionActive={Boolean(
                                                        post.live_session_id &&
                                                            uniqueLiveNow.some(
                                                                (ev) =>
                                                                    ev.id === post.live_session_id && ev.status === 'live'
                                                            )
                                                    )}
                                                    liveViewerCount={
                                                        uniqueLiveNow.find((ev) => ev.id === post.live_session_id)
                                                            ?.viewer_count ?? 0
                                                    }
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
                                {hasMore && <div ref={loadMoreSentinelRef} className="h-8 w-full shrink-0" aria-hidden />}
                                {hasMore && (
                                    <button
                                        type="button"
                                        onClick={() => void handleLoadMorePosts()}
                                        disabled={loadingMorePosts}
                                        className="w-full py-4 mt-1 bg-white rounded-2xl shadow-sm border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        {loadingMorePosts ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                        {loadingMorePosts ? 'Cargando…' : 'Ver más publicaciones'}
                                    </button>
                                )}
                            </>
                        )}
                    </div>

                    {/* RIGHT SIDEBAR: LIVES */}
                    <aside className="hidden lg:flex flex-col gap-3 sticky top-36">
                        {liveCount > 0 && (
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                                <div className="flex items-center gap-2 mb-3">
                                    <Radio className="w-4 h-4 text-red-500 animate-pulse" />
                                    <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">En Vivo Ahora</p>
                                    <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{liveCount}</span>
                                </div>
                                <div className="space-y-2">
                                    {uniqueLiveNow.slice(0, 6).map(live => (
                                        <Link key={live.id} href={`/evento/${live.id}`}
                                            className="flex items-center gap-2 p-2 rounded-xl hover:bg-gray-50 transition-colors group">
                                            <div className="w-10 h-10 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0 ring-1 ring-red-400">
                                                {live.thumbnail
                                                    ? <img src={live.thumbnail} alt="" className="w-full h-full object-cover" />
                                                    : <Radio className="w-5 h-5 text-red-400 m-auto mt-2.5" />}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-semibold text-gray-800 truncate group-hover:text-red-500">{live.title}</p>
                                                <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                                    <Users className="w-2.5 h-2.5" /> {live.viewer_count.toLocaleString()}
                                                </p>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Publicidad columna derecha (muro o panel — igual que izquierda) */}
                        <LiveSidebarAd
                            fetchContext="shell"
                            columnSlots={3}
                            rotationOffset={1}
                            shuffleKey={adShuffleKey}
                            className="mt-1 w-full shrink-0"
                        />
                    </aside>

                </div>

            </main>
            {!user && showPromoModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm transition-opacity">
                    <div className="relative w-full max-w-[520px] overflow-hidden rounded-[2.5rem] bg-white p-8 shadow-2xl animate-in zoom-in-95 duration-300">
                        <button 
                            onClick={() => setShowPromoModal(false)} 
                            className="absolute right-5 top-5 rounded-full bg-gray-50 p-2.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                        >
                            <X className="h-5 w-5" />
                        </button>
                        
                        <div className="mb-6 mt-2 flex justify-center">
                            <GoPocketLiveLogo size="lg" />
                        </div>
                        
                        <h3 className="mb-5 text-center text-2xl font-black text-gray-900 sm:text-[28px] sm:leading-[1.2]">
                            Monetiza tu comunidad y <br className="hidden sm:block" /><span className="bg-gradient-to-r from-orange-500 to-pink-500 bg-clip-text text-transparent">expande tu alcance</span>
                        </h3>
                        
                        <p className="mb-8 px-2 text-center text-[15px] font-medium leading-relaxed text-gray-600">
                            Vende tus productos, genera ingresos con tus transmisiones en vivo, podcasts o radio. Comparte tu visión con el mundo, sube tus fotos y recibe regalos virtuales canjeables por dinero en efectivo.
                        </p>
                        
                        <div className="flex flex-col gap-3 sm:flex-row sm:px-4">
                            <Link href="/register" className="flex-1 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-4 py-4 text-center text-[15px] font-black text-white shadow-lg shadow-pink-500/25 transition-transform hover:scale-[1.02] active:scale-95">
                                CREAR MI CUENTA
                            </Link>
                            <Link href="/login" className="flex-1 rounded-2xl border-2 border-gray-200 px-4 py-4 text-center text-[15px] font-bold text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 active:scale-95">
                                INICIAR SESIÓN
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
