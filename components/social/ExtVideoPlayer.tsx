'use client';

import { useEffect, useRef, useState } from 'react';
import { youtubeIframeEmbedSrc } from '@/lib/utils/youtube';

/**
 * Video externo en el feed: miniatura hasta que entra en vista; luego iframe con autoplay silenciado.
 */
export function ExtVideoPlayer({ videoId }: { videoId: string }) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(false);

    useEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        if (typeof window === 'undefined') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setActive(true);
            return;
        }

        const obs = new IntersectionObserver(
            (entries) => {
                const e = entries[0];
                if (e?.isIntersecting && e.intersectionRatio >= 0.12) {
                    setActive(true);
                }
            },
            { threshold: [0, 0.06, 0.12, 0.2, 0.35, 0.55], rootMargin: '14% 0px 22% 0px' },
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, []);

    return (
        <div
            ref={wrapRef}
            className="relative mt-3 w-full aspect-video rounded-xl overflow-hidden bg-black shadow-sm flex-shrink-0"
        >
            {!active ? (
                <img
                    src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                />
            ) : (
                <iframe
                    key={videoId}
                    src={youtubeIframeEmbedSrc(videoId)}
                    title="Video"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 h-full w-full border-0"
                />
            )}
        </div>
    );
}
