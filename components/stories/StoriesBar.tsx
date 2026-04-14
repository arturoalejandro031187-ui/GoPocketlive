'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { StoryFeedCard } from './StoryFeedCard';
import { normalizeAvatarRingColor, type AvatarRingColorKey } from '@/lib/social/profileRingColor';
import { StoryUploader } from './StoryUploader';
import dynamic from 'next/dynamic';

const StoryViewer = dynamic(() => import('./StoryViewer').then(m => m.StoryViewer), { ssr: false });

interface StoryUser {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    avatarRingColor: AvatarRingColorKey;
    hasActive: boolean;
    allViewed: boolean;
    stories: StoryItem[];
}

interface StoryItem {
    id: string;
    mediaUrl: string;
    thumbnailUrl: string | null;
    mediaType: 'image' | 'video';
    durationSec: number | null;
    createdAt: string;
    expiresAt: string;
    viewed: boolean;
}

/** Historia más reciente en API viene primero; vista previa para el “cuadrito” del anillo */
function ringPreviewFromStories(stories: StoryItem[]): { url: string | null; showVideoBadge: boolean } {
    if (!stories.length) return { url: null, showVideoBadge: false };
    const s = stories[0];
    if (s.mediaType === 'video') {
        return {
            url: s.thumbnailUrl || null,
            showVideoBadge: Boolean(s.thumbnailUrl),
        };
    }
    return { url: s.mediaUrl, showVideoBadge: false };
}

export type StoriesBusinessContext = {
    businessProfileId: string;
    ownerUserId: string;
    businessName: string;
    businessAvatarUrl: string | null;
    /** Clave de anillo (mismo esquema que `profiles.avatar_ring_color`). */
    businessAvatarRingColor?: string | null;
};

export function StoriesBar({
    profileUserId,
    /** En página de perfil ajeno u otros casos sin botón crear */
    hideUploader = false,
    /** Avatar/nombre para «Crea tu momento» (p. ej. perfil propio sincronizado con la cabecera del perfil) */
    uploaderAvatarUrl: uploaderAvatarUrlProp,
    uploaderDisplayName: uploaderDisplayNameProp,
    /** Por defecto «Crea tu momento» va al inicio del carril (izquierda). */
    uploaderFirst = true,
    /** Muro de empresa: historias del negocio (GET con business_profile_id). */
    storiesBusinessContext = null,
}: {
    profileUserId?: string;
    hideUploader?: boolean;
    uploaderAvatarUrl?: string | null;
    uploaderDisplayName?: string;
    uploaderFirst?: boolean;
    storiesBusinessContext?: StoriesBusinessContext | null;
} = {}) {
    const [users, setUsers] = useState<StoryUser[]>([]);
    const [myProfile, setMyProfile] = useState<{
        id: string;
        avatar_url: string | null;
        nickname: string | null;
        full_name: string | null;
        avatar_ring_color?: string | null;
    } | null>(null);
    const [viewerUserId, setViewerUserId] = useState<string | null>(null);
    const [viewingUserId, setViewingUserId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const loadStories = useCallback(async () => {
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session?.session?.access_token;
            const { data: userData } = await supabase.auth.getUser();
            const currentUserId = userData?.user?.id;

            setViewerUserId(currentUserId ?? null);

            const loadMyProfile = async () => {
                if (currentUserId) {
                    const { data: profile } = await supabase
                        .from('profiles')
                        .select('id, nickname, full_name, avatar_url, avatar_ring_color')
                        .eq('id', currentUserId)
                        .maybeSingle();
                    let merged: typeof profile = profile;
                    if (token) {
                        try {
                            const res = await fetch('/api/profile', {
                                headers: { authorization: `Bearer ${token}` },
                                cache: 'no-store',
                            });
                            const j = await res.json().catch(() => ({}));
                            if (res.ok && j.profile && typeof j.profile === 'object') {
                                merged = { ...(profile || {}), ...j.profile };
                            }
                        } catch {
                            /* noop */
                        }
                    }
                    setMyProfile(merged);
                } else {
                    setMyProfile(null);
                }
            };

            if (storiesBusinessContext) {
                await loadMyProfile();
                const url = `/api/stories?business_profile_id=${encodeURIComponent(storiesBusinessContext.businessProfileId)}`;
                const res = await fetch(url, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                    cache: 'no-store',
                });
                if (!res.ok) {
                    setUsers([]);
                    return;
                }
                const json = await res.json();
                const raw = json.stories || [];
                const storyItems: StoryItem[] = raw.map((s: any) => ({
                    id: s.id,
                    mediaUrl: s.media_url,
                    thumbnailUrl: s.thumbnail_url || null,
                    mediaType: s.media_type,
                    durationSec: s.duration_sec || null,
                    createdAt: s.created_at,
                    expiresAt: s.expires_at,
                    viewed: Boolean(s.viewed),
                }));
                const allViewed = storyItems.length === 0 || storyItems.every((s) => s.viewed);
                const u: StoryUser = {
                    userId: storiesBusinessContext.ownerUserId,
                    displayName: storiesBusinessContext.businessName,
                    avatarUrl: storiesBusinessContext.businessAvatarUrl,
                    avatarRingColor: normalizeAvatarRingColor(
                        storiesBusinessContext.businessAvatarRingColor ?? 'pink'
                    ),
                    hasActive: storyItems.length > 0,
                    allViewed,
                    stories: storyItems,
                };
                setUsers(storyItems.length > 0 ? [u] : []);
                return;
            }

            const fetchStoryFeed = async () => {
                if (!token) {
                    setUsers([]);
                    return;
                }
                try {
                    const url = profileUserId
                        ? `/api/stories?user_id=${profileUserId}`
                        : '/api/stories?only_following=true';
                    const res = await fetch(url, {
                        headers: { Authorization: `Bearer ${token}` },
                        cache: 'no-store',
                    });
                    if (!res.ok) {
                        setUsers([]);
                        return;
                    }
                    const json = await res.json();
                    const stories = json.stories || [];

                    const userMap = new Map<string, StoryUser>();
                    for (const s of stories) {
                        const uid = s.user_id;
                        const profile = s.profiles as {
                            nickname?: string | null;
                            full_name?: string | null;
                            avatar_url?: string | null;
                            avatar_ring_color?: string | null;
                        } | null | undefined;
                        if (!userMap.has(uid)) {
                            userMap.set(uid, {
                                userId: uid,
                                displayName: profile?.nickname || profile?.full_name || 'Usuario',
                                avatarUrl: profile?.avatar_url || null,
                                avatarRingColor: normalizeAvatarRingColor(profile?.avatar_ring_color),
                                hasActive: true,
                                allViewed: true,
                                stories: [],
                            });
                        }
                        const u = userMap.get(uid)!;
                        u.stories.push({
                            id: s.id,
                            mediaUrl: s.media_url,
                            thumbnailUrl: s.thumbnail_url || null,
                            mediaType: s.media_type,
                            durationSec: s.duration_sec || null,
                            createdAt: s.created_at,
                            expiresAt: s.expires_at,
                            viewed: s.viewed,
                        });
                        if (!s.viewed) u.allViewed = false;
                    }

                    const sorted = [...userMap.values()].sort((a, b) => {
                        if (a.userId === currentUserId) return -1;
                        if (b.userId === currentUserId) return 1;
                        if (!a.allViewed && b.allViewed) return -1;
                        if (a.allViewed && !b.allViewed) return 1;
                        return 0;
                    });

                    setUsers(sorted);
                } catch (e) {
                    console.warn('[StoriesBar] fetchStoryFeed', e);
                    setUsers([]);
                }
            };

            await Promise.allSettled([loadMyProfile(), fetchStoryFeed()]);
        } catch (e) {
            console.warn('[StoriesBar] loadStories', e);
            setUsers([]);
        } finally {
            setLoading(false);
        }
    }, [profileUserId, storiesBusinessContext]);

    useEffect(() => {
        void loadStories();
    }, [loadStories]);

    // Perfil: el uploader vive fuera (sidebar); recargar lista al publicar
    useEffect(() => {
        const onRefresh = () => void loadStories();
        window.addEventListener('gp_stories_refresh', onRefresh);
        return () => window.removeEventListener('gp_stories_refresh', onRefresh);
    }, [loadStories]);

    // Suscripción Realtime — solo a stories activas (no expiradas)
    useEffect(() => {
        const channel = supabase
            .channel('stories-realtime')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'stories' },
                () => void loadStories()
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'stories' },
                () => void loadStories()
            )
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [loadStories]);

    const handleCloseViewer = useCallback(() => setViewingUserId(null), []);

    const handleStoryViewed = useCallback((storyId: string) => {
        // Marcar como vista localmente sin refetch
        setUsers(prev => prev.map(u =>
            u.userId === viewingUserId
                ? {
                    ...u,
                    stories: u.stories.map(s => s.id === storyId ? { ...s, viewed: true } : s),
                    allViewed: u.stories.every(s => s.id === storyId ? true : s.viewed),
                }
                : u
        ));
    }, [viewingUserId]);

    const handleStoryDeleted = useCallback((storyId: string) => {
        setUsers(prev => {
            const next = prev
                .map(u => {
                    if (u.userId !== viewingUserId) return u;
                    const stories = u.stories.filter(s => s.id !== storyId);
                    return {
                        ...u,
                        stories,
                        allViewed: stories.length === 0 || stories.every(s => s.viewed),
                        hasActive: stories.length > 0,
                    };
                })
                .filter(u => u.stories.length > 0);
            const stillViewing = viewingUserId
                ? next.some(u => u.userId === viewingUserId)
                : false;
            if (viewingUserId && !stillViewing) {
                queueMicrotask(() => setViewingUserId(null));
            }
            return next;
        });
        window.dispatchEvent(new CustomEvent('gp_stories_refresh'));
    }, [viewingUserId]);

    const viewingUser = viewingUserId ? users.find(u => u.userId === viewingUserId) : null;

    /** Tarjetas publicadas: feed = todos con historias (incl. tú); perfil = solo ese usuario */
    const storyCardUsers = [...users].sort((a, b) => {
        const vid = viewerUserId;
        if (vid) {
            if (a.userId === vid) return -1;
            if (b.userId === vid) return 1;
        }
        if (!a.allViewed && b.allViewed) return -1;
        if (a.allViewed && !b.allViewed) return 1;
        return 0;
    });

    if (loading) {
        return (
            <div className="flex items-stretch gap-2 sm:gap-3 px-3 py-3 overflow-x-auto no-scrollbar">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div
                        key={i}
                        className="flex-shrink-0 w-[100px] sm:w-[108px] aspect-[9/14] rounded-xl bg-gray-200 animate-pulse"
                    />
                ))}
            </div>
        );
    }

    const firstStoryUser = storyCardUsers[0];
    const firstPv = firstStoryUser ? ringPreviewFromStories(firstStoryUser.stories) : null;

    const uploaderAvatar =
        uploaderAvatarUrlProp !== undefined ? uploaderAvatarUrlProp : myProfile?.avatar_url ?? null;
    const uploaderName =
        uploaderDisplayNameProp ?? (myProfile?.nickname || myProfile?.full_name || 'Tú');

    const uploaderEl = !hideUploader ? (
        <StoryUploader
            variant="card"
            onUploaded={loadStories}
            userAvatarUrl={uploaderAvatar}
            userDisplayName={uploaderName}
            businessProfileId={storiesBusinessContext?.businessProfileId}
        />
    ) : null;

    return (
        <>
            <div className="flex items-stretch gap-2 sm:gap-3 px-3 py-3 overflow-x-auto no-scrollbar border-b border-gray-100 bg-white">
                {hideUploader ? (
                    storyCardUsers.map((u) => {
                        const pv = ringPreviewFromStories(u.stories);
                        const cover = pv.url || u.avatarUrl || null;
                        return (
                            <StoryFeedCard
                                key={u.userId}
                                coverUrl={cover}
                                avatarUrl={u.avatarUrl}
                                avatarRingColor={u.avatarRingColor}
                                displayName={u.displayName}
                                allViewed={u.allViewed}
                                showVideoPlay={pv.showVideoBadge}
                                onClick={() => setViewingUserId(u.userId)}
                            />
                        );
                    })
                ) : uploaderFirst ? (
                    <>
                        {uploaderEl}
                        {storyCardUsers.map((u) => {
                            const pv = ringPreviewFromStories(u.stories);
                            const cover = pv.url || u.avatarUrl || null;
                            return (
                                <StoryFeedCard
                                    key={u.userId}
                                    coverUrl={cover}
                                    avatarUrl={u.avatarUrl}
                                    avatarRingColor={u.avatarRingColor}
                                    displayName={u.displayName}
                                    allViewed={u.allViewed}
                                    showVideoPlay={pv.showVideoBadge}
                                    onClick={() => setViewingUserId(u.userId)}
                                />
                            );
                        })}
                    </>
                ) : (
                    <>
                        {firstStoryUser && firstPv ? (
                            <StoryFeedCard
                                key={firstStoryUser.userId}
                                coverUrl={firstPv.url || firstStoryUser.avatarUrl || null}
                                avatarUrl={firstStoryUser.avatarUrl}
                                avatarRingColor={firstStoryUser.avatarRingColor}
                                displayName={firstStoryUser.displayName}
                                allViewed={firstStoryUser.allViewed}
                                showVideoPlay={firstPv.showVideoBadge}
                                onClick={() => setViewingUserId(firstStoryUser.userId)}
                            />
                        ) : null}
                        {uploaderEl}
                        {storyCardUsers.slice(1).map((u) => {
                            const pv = ringPreviewFromStories(u.stories);
                            const cover = pv.url || u.avatarUrl || null;
                            return (
                                <StoryFeedCard
                                    key={u.userId}
                                    coverUrl={cover}
                                    avatarUrl={u.avatarUrl}
                                    avatarRingColor={u.avatarRingColor}
                                    displayName={u.displayName}
                                    allViewed={u.allViewed}
                                    showVideoPlay={pv.showVideoBadge}
                                    onClick={() => setViewingUserId(u.userId)}
                                />
                            );
                        })}
                    </>
                )}

                {storyCardUsers.length === 0 && (
                    <p className="self-center text-xs text-gray-400 pl-1 max-w-[200px]">
                        {storiesBusinessContext
                            ? 'Este negocio no tiene historias activas.'
                            : profileUserId
                              ? profileUserId === viewerUserId
                                  ? 'No tienes historias activas.'
                                  : 'Este usuario no tiene historias activas.'
                              : 'Sigue a alguien para ver sus historias aquí'}
                    </p>
                )}
            </div>

            {/* Visor */}
            {viewingUser && (
                <StoryViewer
                    stories={viewingUser.stories}
                    userDisplayName={viewingUser.displayName}
                    userAvatarUrl={viewingUser.avatarUrl}
                    avatarRingColor={viewingUser.avatarRingColor}
                    authorUserId={viewingUser.userId}
                    viewerUserId={viewerUserId}
                    onClose={handleCloseViewer}
                    onStoryViewed={handleStoryViewed}
                    onStoryDeleted={handleStoryDeleted}
                />
            )}
        </>
    );
}
