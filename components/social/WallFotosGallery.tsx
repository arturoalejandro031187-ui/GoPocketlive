'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Download, Images, Loader2, Share2, Trash2 } from 'lucide-react';
import { SimpleFotosViewer } from '@/components/social/SimpleFotosViewer';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import { isPostVideoPosterUrl, isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { downloadMediaUrl, filenameFromUrl } from '@/lib/social/downloadUserMedia';
import { buildPublicPostShareUrl, profilePathSegmentForSharePost } from '@/lib/social/buildPublicPostShareUrl';

export type WallFotosFeedPost = Record<string, unknown> & {
    id: string;
    user_id: string;
    created_at: string;
    body?: string | null;
    updated_at?: string | null;
    images: string[];
    reaction_count?: number;
    liked_by_me?: boolean;
    comment_count?: number;
    business_profile_id?: string | null;
    profiles?: {
        full_name?: string | null;
        nickname?: string | null;
        avatar_url?: string | null;
        is_business?: boolean;
    } | null;
};

type GalleryCell = {
    key: string;
    post: WallFotosFeedPost;
    imageIndex: number;
    url: string;
};

export function postsToWallFotosGalleryCells(posts: WallFotosFeedPost[]): GalleryCell[] {
    const out: GalleryCell[] = [];
    for (const post of posts) {
        const imgs = Array.isArray(post.images) ? post.images : [];
        imgs.forEach((raw, imageIndex) => {
            const u = typeof raw === 'string' ? raw.trim() : '';
            if (!u || isPostVideoPosterUrl(u)) return;
            out.push({
                key: `${post.id}-${imageIndex}`,
                post,
                imageIndex,
                url: u,
            });
        });
    }
    return out;
}

function profileHref(post: WallFotosFeedPost): string {
    const nick = post.profiles?.nickname?.replace(/^@+/, '').trim();
    if (nick) return `/perfil/${encodeURIComponent(nick)}`;
    return `/perfil/${post.user_id}`;
}

function GridThumb({ url }: { url: string }) {
    if (isPostVideoUrl(url)) {
        return (
            <video
                src={url}
                muted
                playsInline
                preload="metadata"
                className="pointer-events-none h-full w-full object-cover"
                aria-hidden
            />
        );
    }
    return <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />;
}

export type WallFotosLoadResult = { posts: WallFotosFeedPost[]; hasMore: boolean };

export type WallFotosGalleryProps = {
    /** Si es true, sin sesión se redirige a /login. */
    requireAuth: boolean;
    /** Token de sesión o null (p. ej. visitante sin cuenta en galería pública). */
    token: string | null;
    loadPage: (page: number, tok: string | null) => Promise<WallFotosLoadResult>;
    /** Puede eliminar medios de este post (papelera en cada celda). */
    canManageMedia: (post: WallFotosFeedPost) => boolean;
    title: string;
    description: React.ReactNode;
    backHref: string;
    backLabel: string;
    emptyFeedHref: string;
    emptyFeedLabel: string;
    emptyHint: React.ReactNode;
};

export function WallFotosGallery({
    requireAuth,
    token,
    loadPage,
    canManageMedia,
    title,
    description,
    backHref,
    backLabel,
    emptyFeedHref,
    emptyFeedLabel,
    emptyHint,
}: WallFotosGalleryProps) {
    const [posts, setPosts] = useState<WallFotosFeedPost[]>([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [viewer, setViewer] = useState<{ post: WallFotosFeedPost; imageIndex: number } | null>(null);
    const [deletingKey, setDeletingKey] = useState<string | null>(null);

    const galleryCells = useMemo(() => postsToWallFotosGalleryCells(posts), [posts]);

    useEffect(() => {
        if (requireAuth && !token) return;
        setLoading(true);
        loadPage(0, token)
            .then(({ posts: rows, hasMore: more }) => {
                setPosts(rows);
                setHasMore(more);
                setPage(0);
            })
            .finally(() => setLoading(false));
    }, [requireAuth, token, loadPage]);

    const handleLoadMore = async () => {
        if (loadingMore || !hasMore) return;
        if (requireAuth && !token) return;
        setLoadingMore(true);
        const next = page + 1;
        const { posts: moreRows, hasMore: more } = await loadPage(next, token);
        setPosts((prev) => [...prev, ...moreRows]);
        setHasMore(more);
        setPage(next);
        setLoadingMore(false);
    };

    const handleGalleryDownload = useCallback(async (post: WallFotosFeedPost, thumbUrl: string) => {
        const u = thumbUrl.trim();
        if (!u) return;
        const base = `galeria-${post.id}`;
        await downloadMediaUrl(u, filenameFromUrl(u, base));
    }, []);

    const sharePostToGopocketLive = useCallback((post: WallFotosFeedPost, imageIndex: number) => {
        const url = buildPublicPostShareUrl(profilePathSegmentForSharePost(post), post.id, imageIndex);
        if (typeof navigator !== 'undefined' && navigator.share) {
            void navigator
                .share({
                    title: 'GoPocket Live',
                    text: 'Mira esta publicación en GoPocket Live',
                    url,
                })
                .catch(() => {});
        } else {
            void navigator.clipboard.writeText(url);
            alert('Enlace copiado al portapapeles');
        }
    }, []);

    const performDeleteImage = useCallback(
        async (postId: string, imageIndex: number, cellKey: string | null) => {
            if (!token) return;
            if (
                !confirm(
                    '¿Eliminar esta foto del muro? Se borrará del almacenamiento (R2) y de la publicación.'
                )
            ) {
                return;
            }
            if (cellKey) setDeletingKey(cellKey);
            try {
                const post = posts.find((p) => p.id === postId);
                if (!post) return;

                const bodyStr = typeof post.body === 'string' ? post.body : '';
                const bodyText = bodyStr.trim();
                const newImages = post.images.filter((_, i) => i !== imageIndex);

                if (newImages.length === 0 && !bodyText) {
                    const res = await fetch(`/api/social/posts/${encodeURIComponent(postId)}`, {
                        method: 'DELETE',
                        headers: { authorization: `Bearer ${token}` },
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                        alert((data as { error?: string }).error || 'No se pudo eliminar');
                        return;
                    }
                    setPosts((prev) => prev.filter((p) => p.id !== postId));
                    setViewer((v) => (v && v.post.id === postId ? null : v));
                    return;
                }

                const res = await fetch(`/api/social/posts/${encodeURIComponent(postId)}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ body: bodyStr, images: newImages }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    alert((data as { error?: string }).error || 'No se pudo actualizar la publicación');
                    return;
                }
                const updatedAt = (data as { updated_at?: string }).updated_at;
                setPosts((prev) =>
                    prev.map((p) =>
                        p.id === postId
                            ? {
                                  ...p,
                                  images: newImages,
                                  ...(updatedAt ? { updated_at: updatedAt } : {}),
                              }
                            : p
                    )
                );
                setViewer((v) => {
                    if (!v || v.post.id !== postId) return v;
                    const openUrl = v.post.images[v.imageIndex];
                    const idx = newImages.findIndex((u) => u === openUrl);
                    if (idx < 0) return null;
                    return {
                        post: { ...v.post, images: newImages, ...(updatedAt ? { updated_at: updatedAt } : {}) },
                        imageIndex: idx,
                    };
                });
            } finally {
                if (cellKey) setDeletingKey(null);
            }
        },
        [token, posts]
    );

    useEffect(() => {
        if (!viewer) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setViewer(null);
        };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener('keydown', onKey);
        };
    }, [viewer]);

    const viewerOpen = Boolean(viewer && (token || !requireAuth));

    return (
        <div className="min-h-screen bg-[#F0F2F5] pb-10">
            <div className="mx-auto max-w-5xl px-4 pt-6">
                <header className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="rounded-2xl border border-gray-100 bg-white p-2.5 shadow-sm">
                            <Images className="h-7 w-7 text-cyan-600" aria-hidden />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold tracking-tight text-gray-900">{title}</h1>
                            <p className="max-w-xl text-sm text-gray-500">{description}</p>
                        </div>
                    </div>
                    <Link href={backHref} className="shrink-0 text-sm font-semibold text-red-600 hover:text-red-700">
                        {backLabel}
                    </Link>
                </header>

                {loading ? (
                    <div className="flex justify-center py-24">
                        <Loader2 className="h-9 w-9 animate-spin text-cyan-600" aria-label="Cargando" />
                    </div>
                ) : galleryCells.length === 0 ? (
                    <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center shadow-sm">
                        <Images className="mx-auto mb-3 h-14 w-14 text-gray-200" aria-hidden />
                        <p className="font-semibold text-gray-700">Aún no hay fotos aquí</p>
                        <p className="mt-1 text-sm text-gray-500">{emptyHint}</p>
                        <Link
                            href={emptyFeedHref}
                            className="mt-5 inline-block text-sm font-bold text-red-600 hover:underline"
                        >
                            {emptyFeedLabel}
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 md:grid-cols-4">
                            {galleryCells.map((cell) => {
                                const author = publicProfileHeadlineName(cell.post.profiles) || 'Usuario';
                                const showTrash = canManageMedia(cell.post) && Boolean(token);
                                return (
                                    <div
                                        key={cell.key}
                                        className="group relative aspect-square overflow-hidden rounded-xl bg-gray-200 text-left shadow-sm ring-1 ring-black/5 focus-within:ring-2 focus-within:ring-cyan-500"
                                    >
                                        <button
                                            type="button"
                                            className="absolute inset-0 z-0 block h-full w-full cursor-pointer border-0 p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400"
                                            title="Ver foto"
                                            aria-label="Ver foto"
                                            onClick={() =>
                                                setViewer({ post: cell.post, imageIndex: cell.imageIndex })
                                            }
                                        >
                                            <GridThumb url={cell.url} />
                                        </button>
                                        {showTrash ? (
                                            <button
                                                type="button"
                                                className="absolute left-2 top-2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-rose-200 shadow-md ring-1 ring-white/20 hover:bg-black/70 disabled:opacity-40"
                                                title="Eliminar foto"
                                                aria-label="Eliminar foto"
                                                disabled={deletingKey !== null}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    void performDeleteImage(
                                                        cell.post.id,
                                                        cell.imageIndex,
                                                        cell.key
                                                    );
                                                }}
                                            >
                                                {deletingKey === cell.key ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="h-4 w-4" />
                                                )}
                                            </button>
                                        ) : null}
                                        {!isPostVideoUrl(cell.url) ? (
                                            <button
                                                type="button"
                                                className="absolute right-2 top-12 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-[#E91E63]/90 text-white shadow-md ring-1 ring-white/20 hover:bg-[#D81B60]"
                                                title="Compartir en GoPocket Live"
                                                aria-label="Compartir enlace al post"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    sharePostToGopocketLive(cell.post, cell.imageIndex);
                                                }}
                                            >
                                                <Share2 className="h-4 w-4" />
                                            </button>
                                        ) : null}
                                        <button
                                            type="button"
                                            className="absolute right-2 top-2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white shadow-md ring-1 ring-white/20 hover:bg-black/70"
                                            title="Descargar"
                                            aria-label="Descargar imagen"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                void handleGalleryDownload(cell.post, cell.url);
                                            }}
                                        >
                                            <Download className="h-4 w-4" />
                                        </button>
                                        <div className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-90 transition-opacity sm:opacity-0 sm:group-hover:opacity-100" />
                                        <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center gap-2 p-2">
                                            {cell.post.profiles?.avatar_url ? (
                                                <img
                                                    src={cell.post.profiles.avatar_url}
                                                    alt=""
                                                    className="pointer-events-none h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-white/90"
                                                />
                                            ) : (
                                                <span className="h-7 w-7 shrink-0 rounded-full bg-white/30" />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <p className="pointer-events-none truncate text-[11px] font-bold text-white drop-shadow-sm">
                                                    {author}
                                                </p>
                                                <Link
                                                    href={profileHref(cell.post)}
                                                    className="relative z-30 text-[10px] text-white/90 hover:underline"
                                                >
                                                    Ver perfil
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {hasMore && (
                            <button
                                type="button"
                                onClick={handleLoadMore}
                                disabled={loadingMore}
                                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-white py-3 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-60"
                            >
                                {loadingMore ? (
                                    <Loader2 className="h-4 w-4 animate-spin text-cyan-600" />
                                ) : null}
                                Cargar más
                            </button>
                        )}
                    </>
                )}
            </div>

            {viewerOpen &&
                viewer &&
                createPortal(
                    <div
                        className="fixed inset-0 z-[80] flex bg-black"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Foto"
                        onClick={() => setViewer(null)}
                    >
                        <div className="h-full w-full min-h-0" onClick={(e) => e.stopPropagation()}>
                            <SimpleFotosViewer
                                key={`${viewer.post.id}-${viewer.imageIndex}`}
                                images={viewer.post.images}
                                initialIndex={viewer.imageIndex}
                                postId={viewer.post.id}
                                sharePostUrl={buildPublicPostShareUrl(
                                    profilePathSegmentForSharePost(viewer.post),
                                    viewer.post.id
                                )}
                                onClose={() => setViewer(null)}
                                showDelete={canManageMedia(viewer.post) && Boolean(token)}
                                deleteBusy={deletingKey !== null}
                                onDeleteCurrent={(sourceIndex) =>
                                    void performDeleteImage(viewer.post.id, sourceIndex, 'viewer')
                                }
                            />
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
