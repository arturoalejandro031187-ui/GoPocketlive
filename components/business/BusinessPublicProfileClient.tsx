'use client';

import { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import {
    Loader2,
    Users,
    Radio,
    Building2,
    Calendar,
    UserPlus,
    UserCheck,
    Sparkles,
    Wallet,
    MessageCircle,
} from 'lucide-react';
import PostCard from '@/components/social/PostCard';
import { PublicLiveFeedCard } from '@/components/social/PublicLiveFeedCard';
import { liveEventTypeMeta } from '@/lib/social/liveEventTypeMeta';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { StoreTab } from '@/components/business/StoreTab';
import { MarketingTab } from '@/components/business/MarketingTab';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useScrollToPostFromQuery } from '@/hooks/useScrollToPostFromQuery';
import { ProfileSocialCoverBanner, clampCoverFocal } from '@/components/social/ProfileSocialCoverBanner';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';

function NegocioDeepLinkPostScroll() {
    useScrollToPostFromQuery();
    return null;
}

const CreatePostBox = dynamic(() => import('@/components/social/CreatePostBox'), { ssr: false });
const StoriesBar = dynamic(() => import('@/components/stories/StoriesBar').then((m) => m.StoriesBar), { ssr: false });

export type MyBusinessSubscriptionState = { active: boolean; ends_at: string | null };

export type BusinessPublicProfileRow = {
    id: string;
    name: string;
    handle: string;
    bio: string | null;
    avatar_url: string | null;
    cover_url: string | null;
    cover_focal_x?: number | null;
    cover_focal_y?: number | null;
    category: string | null;
    gopocket_seller_id: string | null;
    avatar_ring_color?: string | null;
    created_at: string;
    owner_id: string;
    subscription_enabled?: boolean;
    subscription_benefits?: string | null;
    subscription_price_daily?: number | string | null;
    subscription_price_weekly?: number | string | null;
    subscription_price_monthly?: number | string | null;
    subscription_price_six_months?: number | string | null;
    my_business_subscription?: MyBusinessSubscriptionState | null;
};

type Props = { profile: BusinessPublicProfileRow };

function priceMxn(v: number | string | null | undefined): number | null {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
}

function shellInitials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0]?.[0] || '?').toUpperCase();
}

export function BusinessPublicProfileClient({ profile }: Props) {
    const { activeBusinessProfile } = useBusinessProfile();
    const [currentUser, setCurrentUser] = useState<{ id: string } | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [coverUrl, setCoverUrl] = useState<string | null>(profile.cover_url);
    const [coverUploading, setCoverUploading] = useState(false);
    const [showFocalSlider, setShowFocalSlider] = useState(false);
    const [coverFocalX, setCoverFocalX] = useState(() => clampCoverFocal(profile.cover_focal_x));
    const [coverFocalY, setCoverFocalY] = useState(() => clampCoverFocal(profile.cover_focal_y));
    const [posts, setPosts] = useState<any[]>([]);
    const [postsLoading, setPostsLoading] = useState(true);
    const [lives, setLives] = useState<any[]>([]);
    // Follow & Stats
    const [followersCount, setFollowersCount] = useState(0);
    const [isFollowing, setIsFollowing] = useState(false);
    const [followLoading, setFollowLoading] = useState(false);
    const [interactionsCount, setInteractionsCount] = useState(0);
    const [mySub, setMySub] = useState<MyBusinessSubscriptionState | null>(() => profile.my_business_subscription ?? null);
    const [subPayLoading, setSubPayLoading] = useState<string | null>(null);

    const isOwner = Boolean(currentUser?.id && profile.owner_id && currentUser.id === profile.owner_id);
    const businessRingKey = useMemo(
        () => normalizeAvatarRingColor(profile.avatar_ring_color ?? 'pink'),
        [profile.avatar_ring_color]
    );
    const viewedName = profile.name;
    const handleSlug = String(profile.handle || '').replace(/^@+/, '');
    const negocioHref = `/negocio/${encodeURIComponent(handleSlug)}`;

    const adShuffleKey = useMemo(
        () => `${posts.slice(0, 48).map((p: { id: string }) => p.id).join(',')}:${posts.length}`,
        [posts],
    );

    useEffect(() => {
        setCoverUrl(profile.cover_url);
    }, [profile.cover_url, profile.id]);

    useEffect(() => {
        if (showFocalSlider) return;
        setCoverFocalX(clampCoverFocal(profile.cover_focal_x));
        setCoverFocalY(clampCoverFocal(profile.cover_focal_y));
    }, [profile.id, profile.cover_focal_x, profile.cover_focal_y, showFocalSlider]);

    useEffect(() => {
        setMySub(profile.my_business_subscription ?? null);
    }, [profile.id, profile.my_business_subscription]);

    useEffect(() => {
        if (!token || !profile.id) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/api/business-profiles/${encodeURIComponent(profile.id)}`, {
                    headers: { authorization: `Bearer ${token}`, cache: 'no-store' },
                });
                const j = await res.json().catch(() => ({}));
                if (cancelled || !j.profile?.my_business_subscription) return;
                setMySub(j.profile.my_business_subscription as MyBusinessSubscriptionState);
            } catch {
                /* ignore */
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [token, profile.id]);

    const planOffers = useMemo(
        () =>
            [
                { interval: 'daily' as const, label: '1 día', price: priceMxn(profile.subscription_price_daily) },
                { interval: 'weekly' as const, label: '1 semana', price: priceMxn(profile.subscription_price_weekly) },
                { interval: 'monthly' as const, label: '1 mes', price: priceMxn(profile.subscription_price_monthly) },
                { interval: 'six_months' as const, label: '6 meses', price: priceMxn(profile.subscription_price_six_months) },
            ].filter((p) => p.price != null),
        [
            profile.subscription_price_daily,
            profile.subscription_price_weekly,
            profile.subscription_price_monthly,
            profile.subscription_price_six_months,
        ]
    );

    const handleSubscribePlan = useCallback(
        async (plan_interval: (typeof planOffers)[number]['interval']) => {
            if (!token) {
                alert('Inicia sesión para suscribirte.');
                return;
            }
            setSubPayLoading(plan_interval);
            try {
                const res = await fetch(`/api/business-profiles/${encodeURIComponent(profile.id)}/subscriptions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ plan_interval }),
                });
                const j = await res.json().catch(() => ({}));
                if (!res.ok) {
                    alert(typeof j.error === 'string' ? j.error : 'No se pudo completar la suscripción.');
                    return;
                }
                const ends = j.subscription?.ends_at;
                setMySub({ active: true, ends_at: typeof ends === 'string' ? ends : null });
            } catch {
                alert('Error de red al suscribirte.');
            } finally {
                setSubPayLoading(null);
            }
        },
        [token, profile.id]
    );

    // ── Fetch follow count & status (seguidores solo de este negocio) ────
    useEffect(() => {
        if (!profile.id) return;
        const fetchFollowData = async () => {
            try {
                const headers: HeadersInit = { cache: 'no-store' };
                const { data: sess } = await supabase.auth.getSession();
                const tok = sess.session?.access_token;
                if (tok) (headers as Record<string, string>).authorization = `Bearer ${tok}`;
                const res = await fetch(`/api/business-profiles/${encodeURIComponent(profile.id)}/follow`, {
                    headers,
                });
                if (res.ok) {
                    const data = await res.json();
                    setFollowersCount(data.follower_count ?? 0);
                    setIsFollowing(data.following ?? false);
                }
            } catch {}
        };
        fetchFollowData();
    }, [profile.id, token]);

    // ── Fetch interactions count (total reactions on business posts) ──────
    useEffect(() => {
        if (!profile.id) return;
        const fetchInteractions = async () => {
            try {
                const { count } = await supabaseLive
                    .from('social_reactions')
                    .select('id', { count: 'exact', head: true })
                    .in('post_id',
                        (await supabaseLive
                            .from('social_posts')
                            .select('id')
                            .eq('business_profile_id', profile.id)
                        ).data?.map((p: any) => p.id) || []
                    );
                setInteractionsCount(count ?? 0);
            } catch {}
        };
        fetchInteractions();
    }, [profile.id]);

    // ── Toggle Follow ────────────────────────────────────────────────────
    const handleToggleFollow = useCallback(async () => {
        if (!profile.id || followLoading) return;
        let tok = token;
        if (!tok) {
            const { data: { session } } = await supabase.auth.getSession();
            tok = session?.access_token ?? null;
            if (session?.user) {
                setCurrentUser(session.user);
                setToken(tok);
            }
        }
        if (!tok) {
            window.location.href = `/login?next=${encodeURIComponent(negocioHref)}`;
            return;
        }
        setFollowLoading(true);
        try {
            const res = await fetch(`/api/business-profiles/${encodeURIComponent(profile.id)}/follow`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${tok}` },
                body: JSON.stringify({}),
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
            setIsFollowing(data.following);
            setFollowersCount((prev) => (data.following ? prev + 1 : Math.max(0, prev - 1)));
        } catch {
            alert('Error de red al seguir la empresa.');
        } finally {
            setFollowLoading(false);
        }
    }, [token, profile.id, followLoading, negocioHref]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            if (cancelled) return;
            if (sessionData.session) {
                setCurrentUser(sessionData.session.user);
                setToken(sessionData.session.access_token);
            } else {
                setCurrentUser(null);
                setToken(null);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    /** Sin esto, tras iniciar sesión en la misma pestaña `token` sigue null y «Seguir» no hace nada. */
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

    const reloadBusinessPosts = useCallback(() => {
        setPostsLoading(true);
        const headers: HeadersInit = { cache: 'no-store' };
        if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
        const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
        fetch(`/api/social/posts?businessProfileId=${encodeURIComponent(profile.id)}&page=0${aq}`, { headers })
            .then((r) => r.json())
            .then((data) => {
                if (Array.isArray(data.posts)) setPosts(data.posts);
                else setPosts([]);
            })
            .catch(() => setPosts([]))
            .finally(() => setPostsLoading(false));
    }, [profile.id, token, activeBusinessProfile?.id]);

    useEffect(() => {
        void reloadBusinessPosts();
    }, [reloadBusinessPosts]);

    useEffect(() => {
        if (!profile.owner_id) {
            setLives([]);
            return;
        }
        let cancelled = false;
        supabaseLive
            .from('live_sessions')
            .select('id, title, host_id, viewer_count, thumbnail_url, event_type, status, created_at, started_at, access_type')
            .eq('host_id', profile.owner_id)
            .order('created_at', { ascending: false })
            .limit(8)
            .then(({ data }) => {
                if (cancelled) return;
                const raw = (data || []).filter((l: { access_type?: string | null }) => {
                    const at = l.access_type;
                    return at == null || at === 'public';
                });
                raw.sort((a: { started_at?: string; created_at?: string }, b: { started_at?: string; created_at?: string }) => {
                    const ta = new Date(String(a.started_at || a.created_at || 0)).getTime();
                    const tb = new Date(String(b.started_at || b.created_at || 0)).getTime();
                    return tb - ta;
                });
                setLives(raw.slice(0, 6));
            })
            .catch(() => {
                if (!cancelled) setLives([]);
            });
        return () => {
            cancelled = true;
        };
    }, [profile.owner_id]);

    /**
     * Igual que el muro personal (`PublicProfileClient`): solo sesiones realmente en emisión
     * y públicas. Evita “fantasmas” de lives ya terminados que igual pintaban “En vivo” en la tarjeta.
     */
    const profilePublicLives = useMemo(() => {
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
    }, [lives]);
    const liveSessionIdsWithPost = useMemo(
        () => new Set(posts.map((p: { live_session_id?: string | null }) => p.live_session_id).filter(Boolean) as string[]),
        [posts]
    );
    const profilePublicLivesForCards = useMemo(
        () => profilePublicLives.filter((live: { id?: unknown }) => !liveSessionIdsWithPost.has(String(live.id))),
        [profilePublicLives, liveSessionIdsWithPost]
    );

    const handleNewPost = (post: any) => setPosts((p) => [post, ...p]);
    const handleDeletePost = (id: string) => setPosts((p) => p.filter((x) => x.id !== id));

    const handleCoverUpload = async (file: File) => {
        if (!isOwner || !token) return;
        setCoverUploading(true);
        try {
            const form = new FormData();
            form.append('files', file);
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json();
            if (!res.ok || !data.urls?.[0]) {
                alert(data.error || 'No se pudo subir la portada');
                return;
            }
            const url = data.urls[0] as string;
            const patch = await fetch(`/api/business-profiles/${profile.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ cover_url: url, cover_focal_x: 0.5, cover_focal_y: 0.5 }),
            });
            const pj = await patch.json();
            if (!patch.ok) {
                alert(pj.error || 'No se pudo guardar la portada');
                return;
            }
            setCoverUrl(url);
            setCoverFocalX(0.5);
            setCoverFocalY(0.5);
            setShowFocalSlider(false);
        } catch (e: unknown) {
            alert(e instanceof Error ? e.message : 'Error al subir portada');
        } finally {
            setCoverUploading(false);
        }
    };

    const wallAvatar = profile.avatar_url;

    return (
        <div className="min-h-screen bg-[#F0F2F5]">
            <Suspense fallback={null}>
                <NegocioDeepLinkPostScroll />
            </Suspense>
            <ProfileSocialCoverBanner
                coverUrl={coverUrl}
                coverFocalX={coverFocalX}
                coverFocalY={coverFocalY}
                showControls={Boolean(isOwner && token)}
                token={token}
                coverUploading={coverUploading}
                showFocalSlider={showFocalSlider}
                onShowFocalSlider={setShowFocalSlider}
                onFocalLive={(x, y) => {
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                }}
                onFocalCommit={async (x, y) => {
                    if (!token || !profile.id) return;
                    const res = await fetch(`/api/business-profiles/${encodeURIComponent(profile.id)}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                        body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
                    });
                    if (res.status === 401) {
                        alert(
                            'Tu sesión expiró (JWT). Cierra sesión y vuelve a entrar para guardar el encuadre de la portada.'
                        );
                        return;
                    }
                    if (!res.ok) return;
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                }}
                onFocalSliderSaved={(x, y) => {
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                }}
                onCoverFileSelected={handleCoverUpload}
                businessProfileId={isOwner ? profile.id : null}
            />

            <div className="max-w-7xl mx-auto w-full min-w-0 px-3 py-4 grid grid-cols-1 md:grid-cols-[minmax(0,0.82fr)_minmax(0,2.36fr)] lg:grid-cols-[minmax(0,0.78fr)_minmax(0,2.44fr)_minmax(0,0.78fr)] gap-3 lg:gap-4 items-start">
                <aside className="hidden lg:flex flex-col gap-3 sticky top-4 min-w-0">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex gap-3">
                        <ProfileAvatarRingFrame
                            variant="profile"
                            colorKey={businessRingKey}
                            className="h-12 w-12 flex-shrink-0 shadow"
                        >
                            {wallAvatar ? (
                                <img src={wallAvatar} alt="" className="h-full w-full object-cover" />
                            ) : (
                                <div className="flex h-full w-full items-center justify-center adm-gradient-br text-lg font-bold text-white">
                                    {shellInitials(viewedName)}
                                </div>
                            )}
                        </ProfileAvatarRingFrame>
                        <div className="min-w-0 flex-1 pt-0.5">
                            <Link href={negocioHref} className="group block">
                                <p className="font-bold text-sm text-gray-900 uppercase truncate leading-tight group-hover:text-[#E91E63] transition-colors">
                                    {viewedName}
                                </p>
                                <p className="text-[11px] text-gray-400 font-medium group-hover:underline">@{handleSlug}</p>
                                <p className="text-[10px] text-gray-400 font-medium leading-tight mb-1.5">Empresa</p>
                            </Link>
                            {profile.category ? (
                                <p className="text-xs text-gray-600 flex items-center gap-1.5">
                                    <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                    {profile.category}
                                </p>
                            ) : null}
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <div className="flex items-center justify-around text-center">
                            <div>
                                <p className="font-bold text-gray-900">{posts.length}</p>
                                <p className="text-[10px] text-gray-400 uppercase tracking-wide">Publicaciones</p>
                            </div>
                            <div className="w-px h-8 bg-gray-100" />
                            <div>
                                <p className="font-bold text-gray-900">{followersCount}</p>
                                <p className="text-[10px] text-gray-400 uppercase tracking-wide">Seguidores</p>
                            </div>
                        </div>
                        {isOwner ? (
                            <Link
                                href={`/dashboard/negocios?edit=${encodeURIComponent(profile.id)}`}
                                className="mt-3 w-full py-2 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 transition-all"
                            >
                                Editar negocio
                            </Link>
                        ) : !isOwner && currentUser ? (
                            <div className="mt-3 flex flex-col gap-2">
                                <button
                                    type="button"
                                    onClick={() => void handleToggleFollow()}
                                    disabled={followLoading}
                                    className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${
                                        isFollowing
                                            ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                            : 'bg-[#E91E63] hover:bg-[#d81756] text-white shadow-md shadow-pink-200'
                                    }`}
                                >
                                    {followLoading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : isFollowing ? (
                                        <><UserCheck className="w-4 h-4" /> Siguiendo</>
                                    ) : (
                                        <><UserPlus className="w-4 h-4" /> Seguir</>
                                    )}
                                </button>
                                <Link
                                    href={`/mensajes?scope=business&businessProfileId=${encodeURIComponent(profile.id)}&peer=${encodeURIComponent(profile.owner_id)}`}
                                    className="w-full py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 border border-teal-200 bg-white text-teal-900 hover:bg-teal-50/80 transition-colors"
                                >
                                    <MessageCircle className="w-4 h-4 shrink-0 text-teal-600" />
                                    Mensaje
                                </Link>
                            </div>
                        ) : null}
                    </div>


                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 pb-3">Sobre la empresa</p>
                        {profile.bio ? (
                            <p className="text-[13px] text-gray-700 leading-relaxed whitespace-pre-wrap mb-4">{profile.bio}</p>
                        ) : (
                            <p className="text-xs text-gray-400 mb-4">Sin descripción todavía.</p>
                        )}
                        <div className="flex items-center gap-3 pt-2 border-t border-gray-50">
                            <div className="w-7 h-7 rounded-full bg-gray-50 flex items-center justify-center flex-shrink-0">
                                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">En GoPocket Live</p>
                                <p className="text-xs font-semibold text-gray-900 truncate">
                                    {new Date(profile.created_at).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 pb-3">Tienda</p>
                        <StoreTab
                            sellerId={profile.gopocket_seller_id}
                            isOwner={isOwner}
                            businessName={profile.name}
                            dashboardEditHref={
                                isOwner ? `/dashboard/negocios?edit=${encodeURIComponent(profile.id)}` : undefined
                            }
                        />
                    </div>

                    <LiveSidebarAd
                        fetchContext="shell"
                        columnSlots={2}
                        rotationOffset={0}
                        shuffleKey={adShuffleKey}
                        className="w-full shrink-0"
                    />
                </aside>

                <main className="flex flex-col gap-3 min-w-0">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        <StoriesBar
                            hideUploader={!isOwner}
                            uploaderAvatarUrl={profile.avatar_url}
                            uploaderDisplayName={profile.name}
                            storiesBusinessContext={{
                                businessProfileId: profile.id,
                                ownerUserId: profile.owner_id,
                                businessName: profile.name,
                                businessAvatarUrl: profile.avatar_url,
                                businessAvatarRingColor: profile.avatar_ring_color ?? null,
                            }}
                        />
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-2">
                        <div className="flex items-center justify-between gap-2 px-2 py-1">
                            <p className="font-bold text-red-600 text-sm uppercase tracking-wider truncate min-w-0">
                                Muro de {viewedName}
                            </p>
                        </div>
                    </div>

                    {!isOwner ? (
                        <div className="lg:hidden -mt-1 space-y-2">
                            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                                <div className="flex items-center justify-around border-b border-gray-100 pb-3 text-center">
                                    <div>
                                        <p className="font-bold text-gray-900">{posts.length}</p>
                                        <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Publicaciones</p>
                                    </div>
                                    <div className="h-8 w-px bg-gray-100" />
                                    <div>
                                        <p className="font-bold text-gray-900">{followersCount}</p>
                                        <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Seguidores</p>
                                    </div>
                                </div>
                                <div className="mt-3 flex flex-col gap-2">
                                    {currentUser && token ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => void handleToggleFollow()}
                                                disabled={followLoading}
                                                className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${
                                                    isFollowing
                                                        ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                                        : 'bg-[#E91E63] hover:bg-[#d81756] text-white shadow-md shadow-pink-200'
                                                }`}
                                            >
                                                {followLoading ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : isFollowing ? (
                                                    <><UserCheck className="w-4 h-4" /> Siguiendo</>
                                                ) : (
                                                    <><UserPlus className="w-4 h-4" /> Seguir</>
                                                )}
                                            </button>
                                            <Link
                                                href={`/mensajes?scope=business&businessProfileId=${encodeURIComponent(profile.id)}&peer=${encodeURIComponent(profile.owner_id)}`}
                                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white py-2.5 text-sm font-semibold text-teal-900 shadow-sm hover:bg-teal-50/80 transition-colors"
                                            >
                                                <MessageCircle className="h-4 w-4 shrink-0 text-teal-600" />
                                                Mensaje a la empresa
                                            </Link>
                                        </>
                                    ) : (
                                        <Link
                                            href={`/login?next=${encodeURIComponent(negocioHref)}`}
                                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E91E63] py-2.5 text-sm font-bold text-white shadow-md shadow-pink-200 hover:bg-[#d81756] transition-colors"
                                        >
                                            Inicia sesión para seguir
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {isOwner && !profile.subscription_enabled ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/80 p-4">
                            <div className="flex items-center gap-2 mb-1.5">
                                <Sparkles className="w-4 h-4 text-gray-500 shrink-0" />
                                <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                                    Suscripciones PocketCash
                                </p>
                            </div>
                            <p className="text-[12px] text-gray-600 leading-relaxed mb-2">
                                Aún no están activas. En <strong className="text-gray-800">Dashboard → Mis empresas → Editar</strong>{' '}
                                marca «Activar suscripciones», define al menos un precio (día, semana, mes…) y un texto de
                                beneficios: entonces verás aquí los planes y tus visitantes podrán suscribirse.
                            </p>
                            <Link
                                href={`/dashboard/negocios?edit=${encodeURIComponent(profile.id)}`}
                                className="inline-flex items-center gap-2 text-xs font-bold text-pink-600 hover:underline"
                            >
                                <Wallet className="w-3.5 h-3.5" />
                                Ir a editar empresa
                            </Link>
                        </div>
                    ) : null}

                    {profile.subscription_enabled ? (
                        <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl shadow-sm border border-amber-100/80 p-4">
                            <div className="flex items-center gap-2 mb-2">
                                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                                <p className="text-xs font-bold text-amber-900 uppercase tracking-wide">Suscriptores PocketCash</p>
                            </div>
                            {profile.subscription_benefits ? (
                                <p className="text-[13px] text-gray-800 leading-relaxed whitespace-pre-wrap mb-2">
                                    {profile.subscription_benefits}
                                </p>
                            ) : (
                                <p className="text-xs text-gray-600 mb-2">Contenido y ventajas para quien apoya al negocio con PocketCash.</p>
                            )}
                            <p className="text-[11px] text-gray-500 leading-snug mb-3">
                                Pagas el precio publicado en MXN (PocketCash). La plataforma retiene comisión e IVA sobre la comisión
                                (mismo criterio que los regalos en posts); el negocio recibe el neto.
                            </p>
                            {isOwner ? (
                                <Link
                                    href={`/dashboard/negocios?edit=${encodeURIComponent(profile.id)}`}
                                    className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 underline"
                                >
                                    <Wallet className="w-3.5 h-3.5" />
                                    Configura precios y beneficios en «Mis empresas»
                                </Link>
                            ) : mySub?.active && mySub.ends_at ? (
                                <p className="text-sm font-semibold text-emerald-800">
                                    Tu suscripción está activa hasta{' '}
                                    {new Date(mySub.ends_at).toLocaleString('es-MX', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                    .
                                </p>
                            ) : !token ? (
                                <p className="text-xs text-gray-600">Inicia sesión para ver planes y suscribirte.</p>
                            ) : planOffers.length === 0 ? (
                                <p className="text-xs text-gray-600">Este negocio aún no definió precios de suscripción.</p>
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {planOffers.map((p) => (
                                        <button
                                            key={p.interval}
                                            type="button"
                                            disabled={Boolean(subPayLoading)}
                                            onClick={() => void handleSubscribePlan(p.interval)}
                                            className="flex items-center justify-between gap-2 rounded-xl bg-white border border-amber-200/80 px-3 py-2.5 text-left hover:border-amber-400 transition-colors disabled:opacity-50"
                                        >
                                            <span className="text-sm font-bold text-gray-900">{p.label}</span>
                                            <span className="text-sm font-black text-amber-700">
                                                {subPayLoading === p.interval ? (
                                                    <Loader2 className="w-4 h-4 animate-spin inline" />
                                                ) : (
                                                    `$${p.price!.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                )}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null}

                    {token && currentUser && isOwner ? (
                        <CreatePostBox
                            token={token}
                            userId={currentUser.id}
                            displayName={profile.name}
                            avatarUrl={wallAvatar}
                            avatarRingColor={businessRingKey}
                            onPost={handleNewPost}
                            profileWallOnly
                            showCreatorBadge={false}
                            businessSubscriptionEnabled={Boolean(profile.subscription_enabled)}
                            businessComposerProfile={{
                                id: profile.id,
                                name: profile.name,
                                handle: profile.handle,
                                avatar_url: profile.avatar_url,
                                avatar_ring_color: profile.avatar_ring_color ?? null,
                            }}
                        />
                    ) : null}

                    {postsLoading ? (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                        </div>
                    ) : posts.length === 0 && profilePublicLivesForCards.length === 0 ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                            <Users className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                            <h3 className="font-bold text-gray-600 mb-1">Este muro está vacío</h3>
                            <p className="text-sm text-gray-400">
                                {isOwner ? 'Publica una novedad de tu negocio.' : 'Esta empresa aún no ha publicado nada.'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {posts.map((post) => {
                                const liveRow = profilePublicLives.find(
                                    (l: { id?: unknown }) => String(l.id) === String(post.live_session_id || '')
                                ) as { viewer_count?: number } | undefined;
                                return (
                                    <PostCard
                                        key={post.id}
                                        post={post}
                                        currentUserId={currentUser?.id || null}
                                        token={token}
                                        onDelete={handleDeletePost}
                                        currentUserAvatar={profile.avatar_url ?? null}
                                        currentUserName={viewedName}
                                        viewedWallAvatarUrl={profile.avatar_url ?? null}
                                        viewerAvatarRingColor={businessRingKey}
                                        showCreatorBadgeNextToAuthor={false}
                                        liveSessionActive={Boolean(post.live_session_id && liveRow)}
                                        liveViewerCount={typeof liveRow?.viewer_count === 'number' ? liveRow.viewer_count : 0}
                                        onPinnedChange={reloadBusinessPosts}
                                    />
                                );
                            })}
                        </div>
                    )}

                    {profilePublicLivesForCards.length > 0 && (
                        <div className="space-y-3">
                            {profilePublicLivesForCards.map((live: Record<string, unknown>) => {
                                const meta = liveEventTypeMeta(String(live.event_type || ''));
                                return (
                                    <PublicLiveFeedCard
                                        key={`biz-live-${String(live.id)}`}
                                        sessionId={String(live.id)}
                                        title={String(live.title || 'En vivo')}
                                        thumbnailUrl={typeof live.thumbnail_url === 'string' ? live.thumbnail_url : null}
                                        viewerCount={typeof live.viewer_count === 'number' ? live.viewer_count : 0}
                                        startedAt={
                                            typeof live.started_at === 'string'
                                                ? live.started_at
                                                : typeof live.created_at === 'string'
                                                  ? live.created_at
                                                  : null
                                        }
                                        hostId={String(profile.owner_id)}
                                        hostName={viewedName}
                                        hostNickname={handleSlug}
                                        hostAvatar={profile.avatar_url}
                                        hostAvatarRingColor={businessRingKey}
                                        showCreatorBadge={false}
                                        businessHandle={handleSlug}
                                        eventTypeLabel={meta.label}
                                        eventTypeColor={meta.color}
                                        EventTypeIcon={meta.Icon}
                                    />
                                );
                            })}
                        </div>
                    )}
                </main>

                <aside className="hidden lg:flex flex-col gap-3 sticky top-4 min-w-0">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 min-w-0">
                        <div className="flex items-center gap-2 mb-3">
                            <Users className="w-4 h-4 text-red-500" />
                            <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">Visibilidad</p>
                        </div>
                        <p className="text-xs text-gray-500 leading-relaxed">
                            Este es el muro público de la empresa. Las publicaciones aparecen aquí y en el contexto social
                            cuando corresponda.
                        </p>
                    </div>

                    {isOwner ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                            <MarketingTab profileId={profile.id} followersCount={followersCount} interactionsCount={interactionsCount} />
                        </div>
                    ) : null}

                    {lives.length > 0 && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Radio className="w-4 h-4 text-red-500" />
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide truncate min-w-0">
                                    Lives recientes
                                </p>
                                <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                    {lives.length}
                                </span>
                            </div>
                            <div className="space-y-2">
                                {lives.slice(0, 4).map((live: any) => (
                                    <Link
                                        key={live.id}
                                        href={`/live/${live.id}`}
                                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-gray-50 transition-colors group"
                                    >
                                        <div className="w-8 h-8 rounded-full bg-gray-100 overflow-hidden flex-shrink-0 ring-1 ring-red-400">
                                            {live.thumbnail_url ? (
                                                <img src={live.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <Radio className="w-4 h-4 text-red-400 m-auto mt-1.5" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-gray-800 truncate group-hover:text-red-500">
                                                {live.title}
                                            </p>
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
