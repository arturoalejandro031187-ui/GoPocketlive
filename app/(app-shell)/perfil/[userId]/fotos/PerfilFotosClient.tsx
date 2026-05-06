'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import {
    WallFotosGallery,
    type WallFotosFeedPost,
    type WallFotosLoadResult,
} from '@/components/social/WallFotosGallery';

type Props = {
    wallUserId: string;
    /** Perfil público resuelto (servidor) para enlace «volver» y texto. */
    initialProfile: Record<string, unknown> | null;
};

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export default function PerfilFotosClient({ wallUserId, initialProfile }: Props) {
    const [token, setToken] = useState<string | null>(null);
    const [sessionUserId, setSessionUserId] = useState<string | null>(null);

    useEffect(() => {
        void supabase.auth.getSession().then(({ data }) => {
            if (data.session?.access_token) setToken(data.session.access_token);
            if (data.session?.user?.id) setSessionUserId(data.session.user.id);
        });
    }, []);

    const wall = wallUserId.trim().toLowerCase();
    const isOwner = Boolean(sessionUserId && sessionUserId.toLowerCase() === wall);

    const perfilBackHref =
        typeof initialProfile?.nickname === 'string' && initialProfile.nickname.replace(/^@+/, '').trim()
            ? `/perfil/${encodeURIComponent(initialProfile.nickname.replace(/^@+/, '').trim())}`
            : `/perfil/${encodeURIComponent(wallUserId)}`;

    const viewedName = publicProfileHeadlineName(
        initialProfile as {
            first_name?: string | null;
            last_name?: string | null;
            full_name?: string | null;
            nickname?: string | null;
        } | null
    );

    const loadPage = useCallback(
        async (p: number, tok: string | null): Promise<WallFotosLoadResult> => {
            const headers: HeadersInit = { cache: 'no-store' };
            if (tok) (headers as Record<string, string>).authorization = `Bearer ${tok}`;
            const url = `/api/social/posts?userId=${encodeURIComponent(wallUserId)}&mode=profile&has_images=1&page=${p}`;
            const res = await fetchWithTimeout(url, { headers });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[PerfilFotos]', data?.error || res.status);
                return { posts: [] as WallFotosFeedPost[], hasMore: false };
            }
            return { posts: (data?.posts || []) as WallFotosFeedPost[], hasMore: Boolean(data?.hasMore) };
        },
        [wallUserId]
    );

    const canManageMedia = useCallback(
        (post: WallFotosFeedPost) => isOwner && post.user_id.toLowerCase() === wall,
        [isOwner, wall]
    );

    return (
        <WallFotosGallery
            requireAuth={false}
            token={token}
            loadPage={loadPage}
            canManageMedia={canManageMedia}
            title="Fotos"
            description={
                isOwner ? (
                    <>
                        Imágenes y vídeos de <strong>tu</strong> muro personal. Puedes eliminar, descargar o compartir
                        cada elemento.
                    </>
                ) : (
                    <>
                        Fotos y vídeos públicos del muro de <strong>{viewedName || 'este perfil'}</strong>. Puedes ver en
                        pantalla completa, descargar o compartir el enlace.
                    </>
                )
            }
            backHref={perfilBackHref}
            backLabel="← Volver al perfil"
            emptyFeedHref={perfilBackHref}
            emptyFeedLabel="Volver al perfil"
            emptyHint={
                isOwner
                    ? 'Cuando publiques en tu muro con imágenes o vídeos, aparecerán aquí.'
                    : 'Este usuario aún no ha publicado fotos o vídeos visibles en su muro.'
            }
        />
    );
}
