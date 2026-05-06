'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { actingBusinessQueryParam } from '@/lib/social/socialReactionViewer';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import {
    WallFotosGallery,
    type WallFotosFeedPost,
    type WallFotosLoadResult,
} from '@/components/social/WallFotosGallery';

export default function FotosPage() {
    const { activeBusinessProfile } = useBusinessProfile();
    const [token, setToken] = useState<string | null>(null);
    const [userId, setUserId] = useState<string | null>(null);

    useEffect(() => {
        const run = async () => {
            await supabase.auth.getUser();
            const { data } = await supabase.auth.getSession();
            if (!data.session) {
                window.location.href = '/login';
                return;
            }
            setToken(data.session.access_token);
            setUserId(data.session.user.id);
        };
        run();
    }, []);

    const loadPage = useCallback(
        async (p: number, tok: string | null): Promise<WallFotosLoadResult> => {
            if (!tok) return { posts: [] as WallFotosFeedPost[], hasMore: false };
            const aq = actingBusinessQueryParam(activeBusinessProfile?.id);
            const bid = activeBusinessProfile?.id?.trim();
            let url: string;
            if (bid && /^[0-9a-f-]{36}$/i.test(bid)) {
                url = `/api/social/posts?page=${p}&businessProfileId=${encodeURIComponent(bid.toLowerCase())}&has_images=1${aq}`;
            } else if (userId) {
                url = `/api/social/posts?page=${p}&userId=${encodeURIComponent(userId)}&mode=profile&has_images=1${aq}`;
            } else {
                return { posts: [] as WallFotosFeedPost[], hasMore: false };
            }
            const res = await fetch(url, {
                headers: { authorization: `Bearer ${tok}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Fotos]', data?.error || res.status);
                return { posts: [] as WallFotosFeedPost[], hasMore: false };
            }
            return { posts: (data?.posts || []) as WallFotosFeedPost[], hasMore: Boolean(data?.hasMore) };
        },
        [activeBusinessProfile?.id, userId]
    );

    const canManageMedia = useCallback(
        (post: WallFotosFeedPost) => {
            const bid = activeBusinessProfile?.id ? String(activeBusinessProfile.id).toLowerCase() : '';
            const postBid = String(post.business_profile_id || '').toLowerCase();
            return Boolean(
                userId &&
                    (post.user_id === userId || (Boolean(bid) && postBid !== '' && postBid === bid))
            );
        },
        [userId, activeBusinessProfile?.id]
    );

    if (!token) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#F0F2F5]">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent" />
            </div>
        );
    }

    return (
        <WallFotosGallery
            requireAuth
            token={token}
            loadPage={loadPage}
            canManageMedia={canManageMedia}
            title="Fotos"
            description={
                activeBusinessProfile ? (
                    <>
                        Galería del muro de <strong>{activeBusinessProfile.name}</strong>: solo imágenes y vídeos de
                        las publicaciones de esta empresa. Toca para pantalla completa; descarga, comparte o elimina con
                        los iconos (si eres quien gestiona la cuenta).
                    </>
                ) : (
                    <>
                        Solo se listan las imágenes y vídeos de <strong>tus</strong> publicaciones personales del muro.
                        Toca para pantalla completa; descarga, comparte el enlace a GoPocket Live o elimina con los
                        iconos.
                    </>
                )
            }
            backHref="/dashboard"
            backLabel="← Volver al feed"
            emptyFeedHref="/dashboard"
            emptyFeedLabel="Ir al feed social"
            emptyHint={
                activeBusinessProfile
                    ? 'Cuando publiques en el muro de esta empresa con imágenes o vídeos, aparecerán en esta galería.'
                    : 'Cuando publiques en tu muro con imágenes o vídeos, aparecerán en esta galería.'
            }
        />
    );
}
