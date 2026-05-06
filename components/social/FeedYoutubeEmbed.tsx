'use client';

import { useEffect, useRef, useState } from 'react';

/** Mismo origen que la app → el iframe interno de `/embed/youtube` envía Referer válido a YouTube (error 153). */
function embedBridgeSrc(id: string) {
    return `/embed/youtube/${encodeURIComponent(id)}`;
}

/**
 * YouTube en el feed: miniatura hasta entrar en vista; luego iframe silenciado (política del navegador).
 * Comportamiento cercano a Threads al hacer scroll.
 */
export function FeedYoutubeEmbed({ videoId }: { videoId: string }) {
    const id = String(videoId || '').trim();
    const wrapRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(false);

    useEffect(() => {
        setActive(false);
    }, [id]);

    useEffect(() => {
        const el = wrapRef.current;
        if (!el || typeof window === 'undefined') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setActive(true);
            return;
        }
        const obs = new IntersectionObserver(
            (entries) => {
                const e = entries[0];
                if (e?.isIntersecting && e.intersectionRatio >= 0.12) setActive(true);
            },
            { threshold: [0, 0.06, 0.12, 0.2, 0.35, 0.55], rootMargin: '14% 0px 22% 0px' },
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [id]);

    if (!id) return null;

    return (
        <div
            ref={wrapRef}
            className="mt-3 relative w-full aspect-video max-h-[min(70vh,520px)] rounded-xl overflow-hidden bg-black shadow-sm flex-shrink-0"
        >
            {!active ? (
                <img
                    src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                />
            ) : (
                <iframe
                    title="YouTube"
                    className="absolute inset-0 h-full w-full"
                    src={embedBridgeSrc(id)}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                />
            )}
        </div>
    );
}
