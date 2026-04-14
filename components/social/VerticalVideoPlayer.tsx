'use client';

import { useEffect, useRef, useState } from 'react';
import { tiktokEmbedIframeSrc } from '@/lib/utils/tiktok';

type ResolveJson = {
    ok?: boolean;
    videoId?: string;
    thumbnailUrl?: string | null;
    error?: string;
};

/**
 * Formato vertical en el feed: resuelve ID vía API; miniatura y luego iframe con autoplay.
 */
export function VerticalVideoPlayer({ url }: { url: string }) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const [videoId, setVideoId] = useState<string | null>(null);
    const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
    const [resolveError, setResolveError] = useState<string | null>(null);
    const [active, setActive] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const run = async () => {
            try {
                const qs = new URLSearchParams({ u: url });
                const r = await fetch(`/api/social/resolve-tiktok-embed?${qs.toString()}`, { cache: 'no-store' });
                const j = (await r.json()) as ResolveJson;
                if (cancelled) return;
                if (j?.ok && typeof j.videoId === 'string' && /^\d{8,}$/.test(j.videoId)) {
                    setVideoId(j.videoId);
                    setThumbnailUrl(typeof j.thumbnailUrl === 'string' ? j.thumbnailUrl : null);
                    setResolveError(null);
                } else {
                    setResolveError(j?.error || 'unresolved');
                }
            } catch {
                if (!cancelled) setResolveError('network');
            }
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [url]);

    useEffect(() => {
        const el = wrapRef.current;
        if (!el || !videoId) return;
        if (typeof window === 'undefined') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setActive(true);
            return;
        }

        const obs = new IntersectionObserver(
            (entries) => {
                const e = entries[0];
                if (e?.isIntersecting && e.intersectionRatio >= 0.28) {
                    setActive(true);
                }
            },
            { threshold: [0, 0.15, 0.28, 0.45, 0.7], rootMargin: '0px 0px 14% 0px' },
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [videoId]);

    if (resolveError && !videoId) {
        return (
            <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                <p className="font-medium text-gray-800">No se pudo cargar el vídeo de TikTok.</p>
                <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-pink-600 underline">
                    Abrir en TikTok
                </a>
            </div>
        );
    }

    if (!videoId) {
        return (
            <div
                className="relative mt-3 flex aspect-[9/16] w-full max-w-[min(420px,100%)] items-center justify-center self-center rounded-xl bg-black/90 shadow-sm flex-shrink-0"
                aria-hidden
            >
                <div className="h-9 w-9 rounded-full border-2 border-white/20 border-t-white/70 animate-spin" />
            </div>
        );
    }

    const iframeSrc = tiktokEmbedIframeSrc(videoId);

    return (
        <div className="mt-3 flex flex-col gap-1.5 flex-shrink-0">
            <div
                ref={wrapRef}
                className="relative mx-auto aspect-[9/16] w-full max-w-[min(420px,100%)] max-h-[min(78dvh,640px)] overflow-hidden rounded-xl bg-black shadow-sm"
            >
                {!active ? (
                    thumbnailUrl ? (
                        <img
                            src={thumbnailUrl}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                        />
                    ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-black to-pink-950" />
                    )
                ) : (
                    <iframe
                        key={iframeSrc}
                        src={iframeSrc}
                        title="Video"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        allowFullScreen
                        className="absolute inset-0 h-full w-full border-0"
                    />
                )}
            </div>
            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-600 hover:text-gray-900 hover:underline self-start"
            >
                Abrir en TikTok
            </a>
        </div>
    );
}
