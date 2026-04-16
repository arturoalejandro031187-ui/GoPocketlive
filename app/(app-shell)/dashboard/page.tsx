'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import Link from 'next/link';
import { Radio, Users, Loader2, RefreshCw } from 'lucide-react';
import { useIsLiveAppAdmin } from '@/lib/hooks/useIsLiveAppAdmin';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import dynamic from 'next/dynamic';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import PostCard from '@/components/social/PostCard';
import { ProfileSocialCoverBanner, clampCoverFocal } from '@/components/social/ProfileSocialCoverBanner';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { GlobalQuickLinks } from '@/components/common/GlobalQuickLinks';

const CreatePostBox = dynamic(() => import('@/components/social/CreatePostBox'), { ssr: false });
const StoriesBar = dynamic(() => import('@/components/stories/StoriesBar').then(m => m.StoriesBar), { ssr: false });

interface Post {
    id: string;
    body: string | null;
    images: string[];
    created_at: string;
    user_id: string;
    reaction_count: number;
    comment_count: number;
    liked_by_me: boolean;
    profiles: { full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
}

interface LiveCard {
    id: string;
    title: string;
    host_id: string;
    viewer_count: number;
    thumbnail_url: string | null;
    event_type: string;
}

export default function SocialFeedPage() {
    const { activeBusinessProfile } = useBusinessProfile();
    // Restore cached profile from sessionStorage for instant render (no flash)
    const [user, setUser] = useState<any>(() => {
        try { const u = sessionStorage.getItem('gp_dash_user'); return u ? JSON.parse(u) : null; } catch { return null; }
    });
    const [profile, setProfile] = useState<any>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); return p ? JSON.parse(p) : null; } catch { return null; }
    });
    const [profileLoading, setProfileLoading] = useState(true);
    const [token, setToken] = useState<string | null>(null);
    const [posts, setPosts] = useState<Post[]>([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [lives, setLives] = useState<LiveCard[]>([]);
    const [feedMode, setFeedMode] = useState<'feed' | 'explore'>('explore');
    const isLiveAdmin = useIsLiveAppAdmin(user?.id);

    useEffect(() => {
        const init = async () => {
            await supabase.auth.getUser();
            const { data } = await supabase.auth.getSession();
            if (!data.session) { window.location.href = '/login'; return; }

            // Persist user so next render is instant
            try { sessionStorage.setItem('gp_dash_user', JSON.stringify(data.session.user)); } catch { /* noop */ }
            setUser(data.session.user);
            setToken(data.session.access_token);

            const { data: prof } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url, avatar_ring_color, cover_url, cover_focal_x, cover_focal_y, first_name, last_name')
                .eq('id', data.session.user.id)
                .maybeSingle();
            let merged: typeof prof = prof;
            try {
                const res = await fetch('/api/profile', {
                    headers: { authorization: `Bearer ${data.session.access_token}` },
                    cache: 'no-store',
                });
                const j = await res.json().catch(() => ({}));
                if (res.ok && j.profile && typeof j.profile === 'object') {
                    merged = { ...(prof || {}), ...j.profile };
                }
            } catch {
                /* noop */
            }

            // Persist profile so next render is instant (no more "Usuario" flash)
            try { sessionStorage.setItem('gp_dash_profile', JSON.stringify(merged)); } catch { /* noop */ }
            setProfile(merged);
            setProfileLoading(false);
            const m = merged as { cover_url?: string | null; cover_focal_x?: unknown; cover_focal_y?: unknown } | null;
            if (m?.cover_url) setCoverUrl(String(m.cover_url));
            setCoverFocalX(clampCoverFocal(m?.cover_focal_x));
            setCoverFocalY(clampCoverFocal(m?.cover_focal_y));

            // Load live sessions
            const { data: liveSessions } = await supabaseLive
                .from('live_sessions')
                .select('id, title, host_id, viewer_count, thumbnail_url, event_type')
                .eq('status', 'live')
                .order('viewer_count', { ascending: false })
                .limit(6);
            setLives((liveSessions || []) as LiveCard[]);
        };
        init();
    }, []);

    useEffect(() => {
        const handleProfileUpdate = (e: CustomEvent) => {
            const updatedProfile = e.detail;
            setProfile((p: any) => ({ ...p, ...updatedProfile }));
            if (updatedProfile.cover_url) setCoverUrl(updatedProfile.cover_url);
            if (updatedProfile.cover_focal_x !== undefined && updatedProfile.cover_focal_x !== null) {
                setCoverFocalX(clampCoverFocal(updatedProfile.cover_focal_x));
            }
            if (updatedProfile.cover_focal_y !== undefined && updatedProfile.cover_focal_y !== null) {
                setCoverFocalY(clampCoverFocal(updatedProfile.cover_focal_y));
            }
            
            // Sync user avatar/nickname simultaneously in all old feed posts in memory!
            setPosts(currentPosts => currentPosts.map(p => {
                if (p.user_id === updatedProfile.id) {
                    return {
                        ...p,
                        profiles: {
                            ...p.profiles,
                            avatar_url: updatedProfile.avatar_url,
                            full_name: updatedProfile.full_name,
                            nickname: updatedProfile.nickname
                        }
                    };
                }
                return p;
            }));
        };

        window.addEventListener('gp_profile_updated', handleProfileUpdate as EventListener);
        return () => window.removeEventListener('gp_profile_updated', handleProfileUpdate as EventListener);
    }, []);

    const loadPosts = useCallback(
        async (p: number, mode: 'feed' | 'explore', tok: string | null) => {
            if (!tok) return;
            const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
            const res = await fetch(`/api/social/posts?page=${p}&mode=${mode}${aq}`, {
                headers: { authorization: `Bearer ${tok}` },
            });
            const data = await res.json();
            return data;
        },
        [activeBusinessProfile?.id]
    );

    useEffect(() => {
        if (!token) return;
        setLoading(true);
        loadPosts(0, feedMode, token).then(data => {
            setPosts(data?.posts || []);
            setHasMore(data?.hasMore ?? false);
            setPage(0);
            setLoading(false);
        });
    }, [token, feedMode, loadPosts, activeBusinessProfile?.id]);

    const handleLoadMore = async () => {
        if (loadingMore || !hasMore || !token) return;
        setLoadingMore(true);
        const nextPage = page + 1;
        const data = await loadPosts(nextPage, feedMode, token);
        setPosts(p => [...p, ...(data?.posts || [])]);
        setHasMore(data?.hasMore ?? false);
        setPage(nextPage);
        setLoadingMore(false);
    };

    const handleNewPost = (post: Post) => {
        setPosts(p => [post, ...p]);
    };

    const handleDeletePost = (id: string) => {
        setPosts(p => p.filter(post => post.id !== id));
    };

    // Restore cover from cache for instant render (no loading delay)
    const [coverUrl, setCoverUrl] = useState<string | null>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); if (p) { const prof = JSON.parse(p); return prof?.cover_url || null; } return null; } catch { return null; }
    });
    const [coverFocalX, setCoverFocalX] = useState<number>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); if (p) { const prof = JSON.parse(p); const v = Number(prof?.cover_focal_x); return isNaN(v) ? 0.5 : Math.min(1, Math.max(0, v)); } return 0.5; } catch { return 0.5; }
    });
    const [coverFocalY, setCoverFocalY] = useState<number>(() => {
        try { const p = sessionStorage.getItem('gp_dash_profile'); if (p) { const prof = JSON.parse(p); const v = Number(prof?.cover_focal_y); return isNaN(v) ? 0.5 : Math.min(1, Math.max(0, v)); } return 0.5; } catch { return 0.5; }
    });
    const [coverUploading, setCoverUploading] = useState(false);
    const [showFocalSlider, setShowFocalSlider] = useState(false);


    const handleCoverUpload = async (file: File) => {
        if (!token || !user) return;
        setCoverUploading(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const currentToken = sessionData?.session?.access_token || token;

            const form = new FormData();
            form.append('files', file);
            form.append('purpose', 'cover');
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${currentToken}` },
                body: form,
            });
            const data = await res.json();
            if (res.ok && data.urls?.[0]) {
                const newCoverUrl = data.urls[0] as string;
                const saveRes = await fetch('/api/social/profile-cover', {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        authorization: `Bearer ${currentToken}`,
                    },
                    body: JSON.stringify({ cover_url: newCoverUrl }),
                });
                const saveData = await saveRes.json().catch(() => ({}));
                if (!saveRes.ok) {
                    alert((saveData as { error?: string }).error || 'No se pudo guardar la portada.');
                    return;
                }
                setCoverUrl(newCoverUrl);
                setShowFocalSlider(true);
                window.dispatchEvent(new CustomEvent('gp_profile_updated', { detail: { id: user.id, cover_url: newCoverUrl } }));
            } else {
                alert(data.error || 'Error subiendo portada');
            }
        } catch (e: any) {
            alert('Error subiendo imagen: ' + e.message);
        } finally {
            setCoverUploading(false);
        }
    };

    const displayName = publicProfileHeadlineName(profile) || user?.email?.split('@')[0] || 'Usuario';
    const initial = displayName[0]?.toUpperCase() || 'U';

    return (
        <div className="min-h-screen bg-[#F0F2F5]">
            <ProfileSocialCoverBanner
                coverUrl={coverUrl}
                coverFocalX={coverFocalX}
                coverFocalY={coverFocalY}
                showControls={Boolean(token)}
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
                    const res = await fetch('/api/social/profile-cover', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${tok}` },
                        body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
                    });
                    if (res.status === 401) {
                        alert('Tu sesión expiró (JWT). Cierra sesión y vuelve a entrar para guardar el encuadre.');
                        return;
                    }
                    if (!res.ok) return;
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                    setProfile((p: any) => (p ? { ...p, cover_focal_x: x, cover_focal_y: y } : p));
                    if (user?.id) {
                        window.dispatchEvent(
                            new CustomEvent('gp_profile_updated', {
                                detail: { id: user.id, cover_focal_x: x, cover_focal_y: y },
                            })
                        );
                    }
                }}
                onFocalSliderSaved={(x, y) => {
                    setCoverFocalX(x);
                    setCoverFocalY(y);
                    setProfile((p: any) => (p ? { ...p, cover_focal_x: x, cover_focal_y: y } : p));
                    if (user?.id) {
                        window.dispatchEvent(
                            new CustomEvent('gp_profile_updated', {
                                detail: { id: user.id, cover_focal_x: x, cover_focal_y: y },
                            })
                        );
                    }
                }}
                onCoverFileSelected={handleCoverUpload}
            />

            <div className="max-w-7xl mx-auto px-3 py-4 grid grid-cols-1 lg:grid-cols-[1fr_2fr_1fr] md:grid-cols-[1fr_2fr] gap-4 items-start">

                {/* ── LEFT: Mini Profile ─────────────────────────────────── */}
                <aside className="hidden lg:flex flex-col gap-3 sticky top-4">
                    {/* Own Profile Card – skeleton while profile loads */}
                    {profileLoading && !profile ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-gray-200 animate-pulse flex-shrink-0" />
                            <div className="flex-1 space-y-2">
                                <div className="h-3 bg-gray-200 rounded animate-pulse w-3/4" />
                                <div className="h-2 bg-gray-100 rounded animate-pulse w-1/2" />
                            </div>
                        </div>
                    ) : (
                        <Link href={user ? `/perfil/${profile?.nickname?.replace(/^@+/, '') || user.id}` : '#'}
                            className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3 hover:shadow-md transition-shadow group">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-400 to-pink-600 flex items-center justify-center text-white font-bold overflow-hidden ring-2 ring-white shadow">
                                {profile?.avatar_url
                                    ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                    : initial}
                            </div>
                            <div className="min-w-0">
                                <p className="font-semibold text-sm text-gray-900 group-hover:text-red-500 transition-colors truncate">{displayName}</p>
                                <p className="text-[11px] text-gray-400">Ver mi perfil →</p>
                            </div>
                        </Link>
                    )}

                    {/* Quick links */}
                    <GlobalQuickLinks />
                    {isLiveAdmin && <AdminCollapsibleMenu />}
                </aside>

                {/* ── CENTER: Feed ──────────────────────────────────────── */}
                <main className="flex flex-col gap-3">
                 {/* ── Historias de 24h ──────────────────────────────────────── */}
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        <StoriesBar
                            uploaderAvatarUrl={profile?.avatar_url ?? null}
                            uploaderDisplayName={displayName}
                        />
                    </div>

                    {/* Mode Toggle */}
                    <div className="flex items-center gap-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-1">
                        {(['explore', 'feed'] as const).map(mode => (
                            <button key={mode} onClick={() => setFeedMode(mode)}
                                className={`flex-1 py-2 text-sm font-semibold rounded-xl transition-all ${feedMode === mode ? 'bg-red-600 text-white shadow' : 'text-gray-500 hover:bg-gray-50'}`}>
                                {mode === 'explore' ? '🌐 Explorar' : '👥 Mis Seguidos'}
                            </button>
                        ))}
                    </div>

                    {/* Live sessions carousel */}
                    {lives.length > 0 && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">En Vivo Ahora</p>
                            </div>
                            <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
                                {lives.map(live => (
                                    <Link key={live.id} href={`/live/${live.id}`}
                                        className="flex-shrink-0 flex flex-col items-center gap-1 group w-20">
                                        <div className="w-16 h-16 rounded-full bg-gray-100 overflow-hidden ring-2 ring-red-500 ring-offset-2 relative shadow">
                                            {live.thumbnail_url
                                                ? <img src={live.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                                : <div className="w-full h-full flex items-center justify-center"><Radio className="w-5 h-5 text-red-400" /></div>}
                                            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 bg-red-600 text-white text-[9px] font-bold px-1 rounded-sm leading-4">EN VIVO</span>
                                        </div>
                                        <span className="text-[10px] text-gray-600 text-center leading-tight truncate w-full">{live.title}</span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Publicación en el muro: /perfil/{uuid} */}
                    {token && user && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center justify-between gap-3">
                            <div>
                                <p className="font-semibold text-gray-800 text-sm">Publica desde tu muro de perfil</p>
                                <p className="text-xs text-gray-500">El dashboard ya no crea publicaciones para evitar mezcla de contextos.</p>
                            </div>
                            <Link
                                href={`/perfil/${profile?.nickname?.replace(/^@+/, '') || user.id}`}
                                className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors whitespace-nowrap"
                            >
                                Ir a mi muro
                            </Link>
                        </div>
                    )}

                    {/* Posts */}
                    {loading ? (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
                        </div>
                    ) : posts.length === 0 ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                            <Users className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                            <h3 className="font-bold text-gray-600 mb-1">
                                {feedMode === 'feed' ? 'Tu feed está vacío' : 'Aún no hay publicaciones'}
                            </h3>
                            <p className="text-sm text-gray-400 mb-4">
                                {feedMode === 'feed'
                                    ? 'Sigue a otros creadores para ver su contenido aquí.'
                                    : 'Sé el primero en publicar algo.'}
                            </p>
                            {feedMode === 'feed' && (
                                <button onClick={() => setFeedMode('explore')}
                                    className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors">
                                    <RefreshCw className="w-4 h-4" /> Explorar contenido
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="space-y-3">
                                {posts.map(post => (
                                    <PostCard
                                        key={post.id}
                                        post={post}
                                        currentUserId={user?.id || null}
                                        token={token}
                                        onDelete={handleDeletePost}
                                        currentUserAvatar={profile?.avatar_url || null}
                                        currentUserName={displayName}
                                        viewerAvatarRingColor={profile?.avatar_ring_color ?? null}
                                    />
                                ))}
                            </div>
                            {hasMore && (
                                <button onClick={handleLoadMore} disabled={loadingMore}
                                    className="w-full py-3 bg-white rounded-2xl shadow-sm border border-gray-100 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                                    {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                    Ver más publicaciones
                                </button>
                            )}
                        </>
                    )}
                </main>

                {/* ── RIGHT: Lives + Suggestions ─────────────────────────── */}
                <aside className="hidden lg:flex flex-col gap-3 sticky top-4">
                    {/* Live count badge */}
                    {lives.length > 0 && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Radio className="w-4 h-4 text-red-500" />
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">Lives Activos</p>
                                <span className="ml-auto bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{lives.length}</span>
                            </div>
                            <div className="space-y-2">
                                {lives.slice(0, 4).map(live => (
                                    <Link key={live.id} href={`/live/${live.id}`}
                                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-gray-50 transition-colors group">
                                        <div className="w-8 h-8 rounded-full bg-gray-100 overflow-hidden flex-shrink-0 ring-1 ring-red-400">
                                            {live.thumbnail_url
                                                ? <img src={live.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                                : <Radio className="w-4 h-4 text-red-400 m-auto mt-1.5" />}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-gray-800 truncate group-hover:text-red-500">{live.title}</p>
                                            <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                                <Users className="w-2.5 h-2.5" /> {live.viewer_count}
                                            </p>
                                        </div>
                                    </Link>
                                ))}
                                {lives.length > 4 && (
                                    <Link href="/dashboard/lives" className="text-xs text-red-500 hover:underline px-2">Ver todos →</Link>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Go Live CTA */}
                    <div className="bg-gradient-to-br from-red-600 to-pink-600 rounded-2xl p-5 text-white shadow-lg">
                        <Radio className="w-6 h-6 mb-2 opacity-80" />
                        <h3 className="font-bold text-sm mb-1">¿Listo para transmitir?</h3>
                        <p className="text-[11px] opacity-80 mb-3 leading-tight">Inicia tu live y conecta con tu audiencia en tiempo real.</p>
                        <Link href="/dashboard/panel"
                            className="block text-center bg-white/20 hover:bg-white/30 font-bold text-xs py-2 rounded-xl transition-colors border border-white/20">
                            Ir al Panel de Transmisión
                        </Link>
                    </div>
                </aside>
            </div>
        </div>
    );
}
