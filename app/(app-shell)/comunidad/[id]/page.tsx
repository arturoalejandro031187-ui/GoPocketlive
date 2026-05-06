'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { supabase } from '@/lib/supabase/client';
import { ArrowLeft, Loader2, Users, Lock, UserPlus, MessageCircle, Shield, ChevronDown, BookOpen, Sparkles, AlertCircle } from 'lucide-react';
import { recordCommunityVisit } from '@/lib/communities/recentVisits';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useScrollToPostFromQuery } from '@/hooks/useScrollToPostFromQuery';
import { GlobalQuickLinks } from '@/components/common/GlobalQuickLinks';

function CommunityDeepLinkPostScroll() {
    useScrollToPostFromQuery();
    return null;
}

const CreatePostBox = dynamic(() => import('@/components/social/CreatePostBox'), { ssr: false });
const PostCard = dynamic(() => import('@/components/social/PostCard'), { ssr: false });
const CommunityChat = dynamic(() => import('@/components/communities/CommunityChat'), { ssr: false });
const CommunityMembers = dynamic(() => import('@/components/communities/CommunityMembers'), { ssr: false });

type CommunityRow = {
    id: string;
    name: string;
    description: string | null;
    cover_url: string | null;
    cover_focal_x?: number;
    cover_focal_y?: number;
    privacy: string;
    created_at?: string;
    welcome_message?: string | null;
    group_chat_enabled?: boolean;
    post_approval_enabled?: boolean;
};

interface FeedPost {
    id: string;
    body: string | null;
    images: string[];
    created_at: string;
    updated_at?: string;
    user_id: string;
    reaction_count: number;
    comment_count: number;
    liked_by_me: boolean;
    profiles: { full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
    communities?: { id: string; name: string; privacy?: string } | null;
}

/**
 * Comunidad tipo Facebook Group: el muro del grupo es independiente del muro /perfil.
 * Las publicaciones del grupo llevan community_id; el perfil personal solo muestra posts sin grupo.
 */
export default function ComunidadPublicPage() {
    const { activeBusinessProfile } = useBusinessProfile();
    const params = useParams();
    const router = useRouter();
    const id = typeof params.id === 'string' ? params.id : '';
    const [token, setToken] = useState<string | null>(null);
    const [user, setUser] = useState<{ id: string } | null>(null);
    const [myProfile, setMyProfile] = useState<{
        avatar_url?: string | null;
        nickname?: string | null;
        full_name?: string | null;
        first_name?: string | null;
        last_name?: string | null;
        avatar_ring_color?: string | null;
    } | null>(null);
    const [loading, setLoading] = useState(true);
    const [community, setCommunity] = useState<CommunityRow | null>(null);
    const [visibility, setVisibility] = useState<'full' | 'locked' | null>(null);
    const [membership, setMembership] = useState<{ status: string; role: string } | null>(null);
    const [joining, setJoining] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [posts, setPosts] = useState<FeedPost[]>([]);
    const [postsLoading, setPostsLoading] = useState(false);
    const [feedError, setFeedError] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [rules, setRules] = useState<{ id: string; title: string; description: string | null }[]>([]);
    const [rulesOpen, setRulesOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'feed' | 'chat' | 'members'>('feed');

    useEffect(() => {
        (async () => {
            const { data } = await supabase.auth.getSession();
            setToken(data.session?.access_token ?? null);
            setUser(data.session?.user ? { id: data.session.user.id } : null);
            if (data.session?.user) {
                const tok = data.session.access_token;
                const { data: prof } = await supabase
                    .from('profiles')
                    .select('avatar_url, nickname, full_name, first_name, last_name')
                    .eq('id', data.session.user.id)
                    .maybeSingle();
                let merged: typeof prof = prof;
                try {
                    const res = await fetch('/api/profile', {
                        headers: { authorization: `Bearer ${tok}` },
                        cache: 'no-store',
                    });
                    const j = await res.json().catch(() => ({}));
                    if (res.ok && j.profile && typeof j.profile === 'object') {
                        merged = { ...(prof || {}), ...j.profile };
                    }
                } catch {
                    /* noop */
                }
                setMyProfile(merged);
            } else {
                setMyProfile(null);
            }
        })();
    }, []);

    useEffect(() => {
        if (!id) return;
        (async () => {
            setLoading(true);
            setError(null);
            try {
                const headers: HeadersInit = {};
                const { data: s } = await supabase.auth.getSession();
                const tok = s.session?.access_token;
                if (tok) headers.authorization = `Bearer ${tok}`;
                const res = await fetch(`/api/communities/${encodeURIComponent(id)}`, { headers });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setError(data.error || 'No se pudo cargar la comunidad');
                    setCommunity(null);
                    setLoading(false);
                    return;
                }
                setCommunity(data.community);
                setVisibility(data.visibility ?? 'full');
                setMembership(data.membership ?? null);
            } catch {
                setError('Error de red');
            } finally {
                setLoading(false);
            }
        })();
    }, [id]);

    useEffect(() => {
        if (community?.id && community?.name) {
            recordCommunityVisit({
                id: community.id,
                name: community.name,
                cover_url: community.cover_url ?? null,
            });
        }
    }, [community?.id, community?.name, community?.cover_url]);

    const isApproved = membership?.status === 'approved';
    const isMuted = membership?.status === 'muted';
    const privacyNorm = (community?.privacy || '').toLowerCase();
    const canShowDetail = privacyNorm === 'public' || visibility === 'full' || isApproved;
    const canReadGroupFeed = visibility !== 'locked' || isApproved;
    const canInteractPost = isApproved && !isMuted;
    const isStaff = membership?.role === 'admin' || membership?.role === 'moderator';

    useEffect(() => {
        if (!id) return;
        const canRead = visibility !== 'locked' || membership?.status === 'approved';
        if (!canRead) {
            setRules([]);
            return;
        }
        (async () => {
            const headers: HeadersInit = {};
            const { data: s } = await supabase.auth.getSession();
            const tok = s.session?.access_token;
            if (tok) headers.authorization = `Bearer ${tok}`;
            const res = await fetch(`/api/communities/${encodeURIComponent(id)}/rules`, { headers });
            const d = await res.json().catch(() => ({}));
            if (res.ok) setRules(d.rules || []);
        })();
    }, [id, visibility, membership?.status]);

    const loadPosts = useCallback(
        async (p: number, append: boolean) => {
            if (!id || !canReadGroupFeed) return;
            setPostsLoading(true);
            setFeedError(null);
            try {
                const headers: HeadersInit = {};
                const { data: s } = await supabase.auth.getSession();
                const tok = s.session?.access_token;
                if (tok) headers.authorization = `Bearer ${tok}`;
                const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
                const res = await fetch(
                    `/api/social/posts?community_id=${encodeURIComponent(id)}&page=${p}&mode=explore${aq}`,
                    { headers }
                );
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setFeedError(data.error || 'No se pudo cargar el muro del grupo');
                    if (!append) setPosts([]);
                    setPostsLoading(false);
                    return;
                }
                const list = (data.posts || []) as FeedPost[];
                setHasMore(!!data.hasMore);
                setPage(p);
                if (append) setPosts((prev) => [...prev, ...list]);
                else setPosts(list);
            } catch {
                setFeedError('Error de red');
                if (!append) setPosts([]);
            } finally {
                setPostsLoading(false);
            }
        },
        [id, canReadGroupFeed, activeBusinessProfile?.id]
    );

    useEffect(() => {
        if (!community || !canReadGroupFeed) {
            setPosts([]);
            return;
        }
        void loadPosts(0, false);
    }, [community?.id, canReadGroupFeed, loadPosts]);

    const fx = community?.cover_focal_x ?? 0.5;
    const fy = community?.cover_focal_y ?? 0.5;

    const handleJoin = async () => {
        if (!token) {
            router.push(`/login?next=/comunidad/${encodeURIComponent(id)}`);
            return;
        }
        setJoining(true);
        try {
            const res = await fetch(`/api/communities/${encodeURIComponent(id)}/join`, {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'No se pudo procesar la solicitud');
                setJoining(false);
                return;
            }
            if (data.status === 'pending') {
                alert('Solicitud enviada. Un administrador debe aprobarte.');
            } else {
                alert(data.already ? 'Ya eres miembro de esta comunidad.' : '¡Te uniste a la comunidad!');
            }
            window.location.reload();
        } catch {
            alert('Error de red');
        } finally {
            setJoining(false);
        }
    };

    const displayName = publicProfileHeadlineName(myProfile);

    if (loading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center bg-[#F0F2F5]">
                <Loader2 className="w-8 h-8 animate-spin text-pink-600" />
            </div>
        );
    }

    if (error || !community) {
        return (
            <div className="min-h-screen bg-[#F0F2F5] flex flex-col items-center justify-center p-6">
                <p className="text-gray-700 font-medium mb-4">{error || 'Comunidad no encontrada'}</p>
                <Link href="/dashboard" className="text-pink-600 font-bold">
                    Volver al feed
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F0F2F5] pb-20">
            <Suspense fallback={null}>
                <CommunityDeepLinkPostScroll />
            </Suspense>
            <div className="relative w-full aspect-[3/1] max-h-[320px] bg-gradient-to-br from-pink-600 to-rose-700 overflow-hidden">
                {community.cover_url ? (
                    <img
                        src={community.cover_url}
                        alt=""
                        className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                        style={{ objectPosition: `${fx * 100}% ${fy * 100}%` }}
                    />
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
                <div className="absolute bottom-0 left-0 right-0 p-4 md:p-8">
                    <div className="max-w-4xl mx-auto">
                        <Link
                            href="/dashboard"
                            className="inline-flex items-center gap-2 text-white/80 text-xs font-bold mb-4 hover:text-white transition-colors uppercase tracking-wider"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Feed Social
                        </Link>
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                            <div className="flex-1">
                                <div className="flex items-center gap-2 text-white mb-2">
                                    {privacyNorm === 'private' ? (
                                        <div className="bg-white/20 backdrop-blur-md p-1.5 rounded-lg">
                                            <Lock className="w-4 h-4 text-white" />
                                        </div>
                                    ) : (
                                        <div className="bg-white/20 backdrop-blur-md p-1.5 rounded-lg">
                                            <Users className="w-4 h-4 text-white" />
                                        </div>
                                    )}
                                    <span className="text-xs font-bold uppercase tracking-widest opacity-80">
                                        Grupo {privacyNorm === 'private' ? 'Privado' : 'Público'}
                                    </span>
                                </div>
                                <h1 className="text-3xl md:text-4xl font-black text-white drop-shadow-lg tracking-tight">
                                    {community.name}
                                </h1>
                                {community.description && (canShowDetail || visibility === 'locked') && (
                                    <p className="text-white/90 text-sm mt-3 max-w-2xl drop-shadow line-clamp-2 md:line-clamp-none leading-relaxed">
                                        {community.description}
                                    </p>
                                )}
                            </div>
                            
                            {isStaff ? (
                                <Link
                                    href={`/comunidad/${id}/admin`}
                                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 text-white font-bold text-sm hover:bg-white/20 transition-all shadow-xl active:scale-95"
                                >
                                    <Shield className="w-4 h-4" />
                                    Administrar
                                </Link>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="bg-white border-b border-gray-100 sticky top-0 z-40 shadow-sm">
                <div className="max-w-2xl mx-auto px-4 flex items-center gap-8 h-14">
                    <TabNavItem label="Muro" active={activeTab === 'feed'} onClick={() => setActiveTab('feed')} />
                    {community.group_chat_enabled && (
                        <TabNavItem label="Comunidad Chat" active={activeTab === 'chat'} onClick={() => setActiveTab('chat')} />
                    )}
                    <TabNavItem label="Integrantes" active={activeTab === 'members'} onClick={() => setActiveTab('members')} />
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 mt-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* Main Content Column */}
                    <div className="lg:col-span-8 space-y-6">
                        {activeTab === 'feed' && (
                            <>
                                {visibility === 'locked' && !isApproved && (
                                    <div className="lg:hidden bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center space-y-4">
                                        <div className="bg-pink-50 w-14 h-14 rounded-full flex items-center justify-center mx-auto">
                                            <Lock className="w-7 h-7 text-pink-600" />
                                        </div>
                                        <h3 className="font-bold text-gray-900">Grupo privado</h3>
                                        <p className="text-sm text-gray-500">
                                            Solicita acceso para ver el muro y publicar. Arriba ves la portada y la descripción del grupo.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={handleJoin}
                                            disabled={joining}
                                            className="w-full max-w-xs mx-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#E91E63] text-white font-bold text-sm hover:bg-pink-700 shadow-md transition-all active:scale-95 disabled:opacity-60"
                                        >
                                            {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                            Solicitar unirme
                                        </button>
                                    </div>
                                )}
                                {isMuted ? (
                                    <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-2xl px-5 py-4 flex gap-3">
                                        <AlertCircle className="w-5 h-5 shrink-0 text-amber-500" />
                                        <div>
                                            <p className="font-bold">Has sido silenciado</p>
                                            <p className="text-xs opacity-80">Puedes leer el contenido pero no publicar ni comentar hasta que expire el castigo.</p>
                                        </div>
                                    </div>
                                ) : null}

                                {canReadGroupFeed && token && user && canInteractPost && (
                                    <CreatePostBox
                                        token={token}
                                        userId={user.id}
                                        displayName={displayName}
                                        avatarUrl={myProfile?.avatar_url}
                                        communityId={id}
                                        communityName={community.name}
                                        onPost={(post) => setPosts((p) => [post as FeedPost, ...p])}
                                    />
                                )}

                                {canReadGroupFeed && community.post_approval_enabled && !isStaff && isApproved && (
                                    <div className="px-4 py-2 bg-blue-50 border border-blue-100 rounded-xl text-[11px] text-blue-700 font-bold flex items-center gap-2">
                                        <Shield className="w-4 h-4" />
                                        Nota: Tus publicaciones requerirán aprobación manual de los administradores.
                                    </div>
                                )}

                                {canReadGroupFeed && feedError ? (
                                    <div className="bg-red-50 text-red-800 text-sm rounded-2xl px-5 py-4 border border-red-100">{feedError}</div>
                                ) : null}

                                {canReadGroupFeed && postsLoading && posts.length === 0 ? (
                                    <div className="flex justify-center py-20">
                                        <Loader2 className="w-8 h-8 animate-spin text-pink-500" />
                                    </div>
                                ) : null}

                                {canReadGroupFeed && !postsLoading && posts.length === 0 && !feedError ? (
                                    <div className="bg-white rounded-3xl border border-gray-100 p-16 text-center shadow-sm">
                                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <MessageCircle className="w-8 h-8 text-gray-200" />
                                        </div>
                                        <h3 className="font-bold text-gray-900">Muro vacío</h3>
                                        <p className="text-sm text-gray-400 mt-1">Nadie ha publicado nada en este grupo todavía.</p>
                                    </div>
                                ) : null}

                                {canReadGroupFeed && (
                                    <div className="space-y-4">
                                        {posts.map((post) => (
                                            <PostCard
                                                key={post.id}
                                                post={post}
                                                currentUserId={user?.id ?? null}
                                                token={token}
                                                hideCommunityBadge
                                                currentUserAvatar={myProfile?.avatar_url}
                                                currentUserName={displayName}
                                                viewerAvatarRingColor={myProfile?.avatar_ring_color ?? null}
                                                onDelete={(postId) => setPosts((p) => p.filter((x) => x.id !== postId))}
                                                viewerCommunityRole={membership?.role ?? null}
                                            />
                                        ))}
                                    </div>
                                )}

                                {canReadGroupFeed && hasMore && posts.length > 0 && (
                                    <button
                                        type="button"
                                        disabled={postsLoading}
                                        onClick={() => void loadPosts(page + 1, true)}
                                        className="w-full py-4 rounded-2xl border border-gray-200 bg-white text-sm font-black text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm active:scale-[0.98] disabled:opacity-50"
                                    >
                                        {postsLoading ? (
                                            <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                                        ) : (
                                            'CARGAR MÁS CONTENIDO'
                                        )}
                                    </button>
                                )}
                            </>
                        )}

                        {activeTab === 'chat' && (
                            <div className="animate-in fade-in slide-in-from-bottom-2 duration-400">
                                <CommunityChat communityId={id} token={token} userId={user?.id ?? null} />
                            </div>
                        )}

                        {activeTab === 'members' && (
                            <div className="animate-in fade-in slide-in-from-bottom-2 duration-400">
                                <CommunityMembers communityId={id} token={token} />
                            </div>
                        )}
                    </div>

                    {/* Sidebar Column */}
                    <div className="lg:col-span-4 space-y-6">
                        {/* Membership Summary / Join Box (Mobile Visible or Sidebar) */}
                        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4">
                            {visibility === 'locked' && !isApproved ? (
                                <div className="text-center py-2">
                                    <div className="bg-pink-50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3">
                                        <Lock className="w-6 h-6 text-pink-600" />
                                    </div>
                                    <h3 className="font-bold text-gray-900 text-sm mb-1">Grupo Privado</h3>
                                    <p className="text-[11px] text-gray-400 mb-4 px-2">Solicita acceso para ver el contenido.</p>
                                    <button
                                        type="button"
                                        onClick={handleJoin}
                                        disabled={joining}
                                        className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-[#E91E63] text-white font-bold text-xs hover:bg-pink-700 shadow-md transition-all active:scale-95 disabled:opacity-60"
                                    >
                                        {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                        Solicitar Unirme
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-black text-pink-600 uppercase tracking-widest">TU ESTADO</span>
                                        <p className="text-xs text-gray-700 font-black mt-0.5">
                                            {isApproved
                                                ? `${membership?.role === 'admin' ? 'Administrador' : membership?.role === 'moderator' ? 'Moderador' : 'Miembro'}`
                                                : 'Visitante'}
                                        </p>
                                    </div>
                                    {!isApproved && privacyNorm === 'public' && (
                                        <button
                                            type="button"
                                            onClick={handleJoin}
                                            disabled={joining}
                                            className="px-5 py-2 rounded-xl bg-[#E91E63] text-white font-bold text-xs hover:bg-pink-700 shadow-sm transition-all"
                                        >
                                            Unirme
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Welcome Message in Sidebar */}
                        {isApproved && community.welcome_message && (
                            <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-100 rounded-3xl p-6 shadow-sm">
                                <h4 className="text-[10px] font-black text-pink-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5" /> Bienvenida
                                </h4>
                                <p className="text-xs text-pink-900 leading-relaxed font-bold">
                                    {community.welcome_message}
                                </p>
                            </div>
                        )}

                        {/* Quick links widget injected globally */}
                        <GlobalQuickLinks />

                        {/* Rules - High Visibility Sidebar */}
                        {canReadGroupFeed && rules.length > 0 && (
                            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden sticky top-24">
                                <div className="bg-gray-50/50 px-6 py-5 border-b border-gray-50 flex items-center gap-3">
                                    <BookOpen className="w-5 h-5 text-gray-400" />
                                    <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider">Normas del grupo</h3>
                                </div>
                                <div className="p-6 space-y-4">
                                    {rules.map((r, i) => (
                                        <div key={r.id} className="flex gap-4 group">
                                            <span className="text-xs font-black text-pink-200 mt-1">{i+1}</span>
                                            <div className="space-y-1">
                                                <p className="text-sm font-bold text-gray-800 leading-snug group-hover:text-pink-600 transition-colors">{r.title}</p>
                                                {r.description && <p className="text-[11px] text-gray-400 leading-relaxed">{r.description}</p>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="bg-gray-50/50 px-6 py-4">
                                    <p className="text-[10px] text-gray-400 text-center font-medium italic">Cumplir con las normas ayuda a mantener un ambiente sano.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function TabNavItem({ label, active, onClick }: { label: string, active: boolean, onClick: () => void }) {
    return (
        <button 
            onClick={onClick}
            className={`h-full px-2 relative font-bold text-sm transition-colors ${active ? 'text-pink-600' : 'text-gray-500 hover:text-gray-900'}`}
        >
            {label}
            {active && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-pink-600 rounded-t-full animate-in fade-in slide-in-from-bottom-1" />
            )}
        </button>
    );
}
