'use client';

import { useState, useEffect, useCallback, useRef, Fragment, Suspense } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
    Radio, Users, Search, Bell, User,
    Flame, Star, ChevronRight,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2,
    Briefcase, Music, BookOpen, Menu, X, LogIn,
    UserPlus, Loader2, RefreshCw,
} from 'lucide-react';
import { useIsLiveAppAdmin } from '@/lib/hooks/useIsLiveAppAdmin';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import { HomeCommunitiesCarousel } from '@/components/communities/HomeCommunitiesCarousel';
import dynamic from 'next/dynamic';
import PostCard from '@/components/social/PostCard';
import { AdFeedCard } from '@/components/social/AdFeedCard';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';
import { PublicLiveFeedCard } from '@/components/social/PublicLiveFeedCard';
import { hasContentCreatorBadge } from '@/components/social/ProfileCreatorBadge';
import { liveEventTypeMeta } from '@/lib/social/liveEventTypeMeta';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useScrollToPostFromQuery } from '@/hooks/useScrollToPostFromQuery';
import { GlobalQuickLinks } from '@/components/common/GlobalQuickLinks';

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

// ─── Event Type Config ────────────────────────────────
const EVENT_TYPES = [
    { id: 'all', label: 'Todo', icon: Flame, color: '#E91E63' },
    { id: 'venta_live', label: 'Ventas', icon: Tv, color: '#f44336' },
    { id: 'masterclass', label: 'Masterclass', icon: GraduationCap, color: '#9c27b0' },
    { id: 'servicio', label: 'Servicios', icon: Briefcase, color: '#2196f3' },
    { id: 'podcast', label: 'Podcast', icon: Mic, color: '#ff9800' },
    { id: 'concierto', label: 'Conciertos', icon: Music, color: '#e91e63' },
    { id: 'rifa', label: 'Rifas', icon: Ticket, color: '#4caf50' },
    { id: 'beneficencia', label: 'Beneficencia', icon: Heart, color: '#00bcd4' },
    { id: 'streamer', label: 'Streamers', icon: Gamepad2, color: '#673ab7' },
    { id: 'despacho', label: '21 Black', icon: Briefcase, color: '#607d8b' },
    { id: 'curso', label: 'Cursos', icon: BookOpen, color: '#ff5722' },
] as const;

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
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [mobileMenu, setMobileMenu] = useState(false);

    // Auth states — restore from sessionStorage for instant render (no flash)
    const [user, setUser] = useState<any>(() => {
        try { const u = sessionStorage.getItem('gp_dash_user'); return u ? JSON.parse(u) : null; } catch { return null; }
    });
    const [profile, setProfile] = useState<any>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); return p ? JSON.parse(p) : null; } catch { return null; }
    });
    const [token, setToken] = useState<string | null>(null);
    const isLiveAdmin = useIsLiveAppAdmin(user?.id);

    // Social Feed states
    const [posts, setPosts] = useState<Post[]>([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loadingPosts, setLoadingPosts] = useState(true);
    const [loadingMorePosts, setLoadingMorePosts] = useState(false);

    const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
    const loadMoreLockRef = useRef(false);
    const loadPostsHandlerRef = useRef<() => Promise<void>>(async () => {});
    /** Crea posts de muro para lives públicos sin fila social (evita tarjeta “vacía” sin corazón/comentarios). */
    const ensuringLivePostsRef = useRef(false);

    // Sesión + perfil (paridad con dashboard) y ensure-profile para fila en BD
    useEffect(() => {
        const refreshProfile = async (userId: string, accessToken: string) => {
            try {
                await fetch('/api/auth/ensure-profile', {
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
                const res = await fetch('/api/profile', {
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
            // Persist profile so next render is instant (shared cache with /dashboard)
            try { sessionStorage.setItem('gp_dash_profile', JSON.stringify(merged)); } catch { /* noop */ }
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
                await refreshProfile(data.session.user.id, data.session.access_token);
            } else {
                try { sessionStorage.removeItem('gp_dash_user'); sessionStorage.removeItem('gp_dash_profile'); } catch { /* noop */ }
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
                void refreshProfile(session.user.id, session.access_token);
            } else {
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
                    thumbnail_url, event_type, host_id, price, access_type
                `)
                .in('status', ['active', 'live', 'ended', 'scheduled'])
                .order('created_at', { ascending: false })
                .limit(50);

            // Filter by event type at DB level
            if (filter !== 'all') {
                query = query.eq('event_type', filter);
            }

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
    }, [filter]);

    useEffect(() => { loadEvents(); }, [loadEvents]);

    /** Muro global: todas las publicaciones (públicas + muros de perfil), más recientes primero */
    const loadPostsFunc = useCallback(
        async (p: number, tok: string | null) => {
            const headers: HeadersInit = { cache: 'no-store' };
            if (tok) (headers as Record<string, string>).authorization = `Bearer ${tok}`;
            const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
            const res = await fetch(`/api/social/posts?page=${p}&mode=global${aq}`, { headers });
            return await res.json();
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

    const filtered = events.filter(e => {
        if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    const uniqueLiveNow = dedupeLiveEventsByHost(filtered);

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
                        fetch('/api/social/live-posts/ensure', {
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
            {/* ═══════════ HEADER ═══════════ */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200">
                <div className="max-w-[1800px] mx-auto flex items-center justify-between px-4 py-2.5">
                    {/* Logo */}
                    <div className="flex items-center gap-3">
                        <button onClick={() => setMobileMenu(!mobileMenu)} className="lg:hidden p-2 hover:bg-gray-100 rounded-lg">
                            {mobileMenu ? <X className="w-5 h-5 text-gray-700" /> : <Menu className="w-5 h-5 text-gray-700" />}
                        </button>
                        <GoPocketLiveLogo size="sm" />
                    </div>

                    {/* Search */}
                    <div className="hidden sm:flex flex-1 max-w-xl mx-6">
                        <div className="relative w-full">
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar eventos, vendedores, cursos..."
                                className="w-full bg-gray-100 border border-gray-300 rounded-full pl-4 pr-10 py-2 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                            />
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                        {liveCount > 0 && (
                            <div className="hidden sm:flex items-center gap-1.5 bg-red-50 text-red-600 text-xs font-bold px-3 py-1.5 rounded-full">
                                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                {liveCount} en vivo
                            </div>
                        )}
                        {user ? (
                            <div className="flex items-center gap-2">
                                <button className="p-2 hover:bg-gray-100 rounded-lg relative">
                                    <Bell className="w-5 h-5 text-gray-400" />
                                </button>
                                <Link href={`/perfil/${user.id}`} className="w-8 h-8 rounded-full bg-gradient-to-br from-red-500 to-pink-600 flex items-center justify-center text-xs font-bold text-white overflow-hidden shadow">
                                    {profile?.avatar_url ? <img src={profile.avatar_url} className="w-full h-full object-cover"/> : initChar}
                                </Link>
                            </div>
                        ) : (
                            <Link href="/login" className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-4 py-2 rounded-full transition-colors">
                                <LogIn className="w-4 h-4" /> Entrar
                            </Link>
                        )}
                    </div>
                </div>

                {/* Category Pills */}
                <div className="max-w-[1800px] mx-auto px-4 pb-2 overflow-x-auto scrollbar-hide bg-white">
                    <div className="flex items-center gap-2 min-w-max">
                        {EVENT_TYPES.map(type => {
                            const Icon = type.icon;
                            const active = filter === type.id;
                            return (
                                <button
                                    key={type.id}
                                    onClick={() => setFilter(type.id)}
                                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${active
                                        ? 'bg-gray-900 text-white'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                        }`}
                                >
                                    <Icon className="w-3.5 h-3.5" />
                                    {type.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* ═══════════ MAIN CONTENT ═══════════ */}
            <main className="max-w-[1800px] mx-auto px-4 py-6">

                {/* ── 3-COLUMN SOCIAL LAYOUT ── */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr_1fr] md:grid-cols-[1fr_2fr] gap-4 items-start">
                    
                    {/* LEFT SIDEBAR: PROFILE & QUICK LINKS */}
                    <aside className="hidden lg:flex flex-col gap-3 sticky top-36">
                        {user ? (
                            <>
                                <Link href={`/perfil/${user.id}`}
                                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3 hover:shadow-md transition-shadow group">
                                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-400 to-pink-600 flex items-center justify-center text-white font-bold overflow-hidden ring-2 ring-white shadow">
                                        {profile?.avatar_url
                                            ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                            : initChar}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-semibold text-sm text-gray-900 group-hover:text-red-500 transition-colors truncate">
                                            {nameDisplay}
                                        </p>
                                        <p className="text-[11px] text-gray-400">Ver mi perfil →</p>
                                    </div>
                                </Link>

                                <GlobalQuickLinks />
                                {isLiveAdmin && <AdminCollapsibleMenu />}
                            </>
                        ) : (
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 text-center">
                                <div className="w-14 h-14 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-3">
                                    <UserPlus className="w-6 h-6" />
                                </div>
                                <h3 className="font-bold text-gray-900 text-sm mb-1">Únete a GoPocket</h3>
                                <p className="text-[11px] text-gray-500 mb-4 leading-tight">Crea tu cuenta para publicar, comentar e interactuar con la comunidad.</p>
                                <Link href="/login" className="block w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl transition-colors text-xs shadow-sm">
                                    Iniciar Sesión / Registro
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
                                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-red-400 to-pink-600 flex items-center justify-center text-white font-bold overflow-hidden ring-2 ring-white shadow">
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
                                    <Link
                                        href="/login"
                                        className="flex-shrink-0 bg-red-600 text-white text-xs font-bold px-3 py-2 rounded-xl"
                                    >
                                        Entrar
                                    </Link>
                                </div>
                            )}
                            {user && isLiveAdmin && <AdminCollapsibleMenu />}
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
                                                    thumbnailUrl={ev.thumbnail}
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
                                    {posts.map((post, idx) => (
                                        <Fragment key={post.id}>
                                            {/* Inyectar anuncio cada 5 posts */}
                                            {idx > 0 && idx % 5 === 0 && (
                                                <AdFeedCard key={`ad-${idx}`} className="my-1" token={token} />
                                            )}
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
                                        </Fragment>
                                    ))}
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

                        <div className="bg-gradient-to-br from-red-600 to-pink-600 rounded-2xl p-5 text-white shadow-lg relative overflow-hidden group">
                            <div className="absolute inset-0 bg-white/10 group-hover:bg-transparent transition-colors z-0" />
                            <Radio className="w-6 h-6 mb-2 opacity-80 relative z-10 group-hover:scale-110 transition-transform" />
                            <h3 className="font-bold text-sm mb-1 relative z-10">¿Listo para transmitir?</h3>
                            <p className="text-[11px] opacity-90 mb-4 leading-tight relative z-10 font-medium">
                                Inicia tu live y conecta con tu audiencia en tiempo real.
                            </p>
                            <Link
                                href="/dashboard/panel"
                                className="block text-center bg-white/20 hover:bg-white text-white hover:text-red-600 font-bold text-xs py-2 rounded-xl transition-all shadow border border-white/30 relative z-10"
                            >
                                Ir al panel de transmisión
                            </Link>
                        </div>

                        {/* Publicidad en columna derecha (debajo de “¿Listo para transmitir?”) */}
                        <LiveSidebarAd className="mt-1 w-full shrink-0" />
                    </aside>

                </div>

            </main>

            {/* ═══════════ MOBILE MENU ═══════════ */}
            {mobileMenu && (
                <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenu(false)}>
                    <nav className="w-72 h-full flex flex-col bg-white border-r border-gray-200 shadow-xl" onClick={e => e.stopPropagation()}>
                        <div className="px-5 py-5 border-b border-gray-100 mb-2 flex-shrink-0">
                            <GoPocketLiveLogo size="sm" />
                        </div>
                        <div className="flex-1 overflow-y-auto px-3 space-y-1 pb-6 scrollbar-discrete">
                            <Link href="/" className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-gray-100 text-sm font-semibold text-gray-800 transition-colors">
                                <Flame className="w-5 h-5 text-red-500" /> Inicio
                            </Link>
                            <Link href="/live" className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-gray-100 text-sm font-semibold text-gray-800 transition-colors">
                                <Radio className="w-5 h-5 text-red-400" /> En Vivo
                            </Link>
                            <Link href="/dashboard" className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-gray-100 text-sm font-semibold text-gray-800 transition-colors">
                                <Star className="w-5 h-5 text-amber-400" /> Mi Panel
                            </Link>
                            <div className="border-t border-gray-100 my-3" />
                            <p className="px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Categorías</p>
                            {EVENT_TYPES.slice(1).map(type => {
                                const Icon = type.icon;
                                return (
                                    <button key={type.id} onClick={() => { setFilter(type.id); setMobileMenu(false); }}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 text-sm w-full text-left transition-colors group">
                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-50 group-hover:bg-white shadow-sm border border-transparent group-hover:border-gray-200 transition-all">
                                            <Icon className="w-4 h-4" style={{ color: type.color }} />
                                        </div>
                                        <span className="font-medium text-gray-700">{type.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </nav>
                </div>
            )}
        </div>
    );
}
