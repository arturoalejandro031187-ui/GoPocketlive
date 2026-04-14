'use client';

import { useEffect, useRef } from 'react';

/** Solo un vídeo del feed activo a la vez (estilo Facebook / X). */
let feedActiveVideo: HTMLVideoElement | null = null;

function setActiveVideo(el: HTMLVideoElement | null) {
    if (feedActiveVideo && feedActiveVideo !== el) {
        feedActiveVideo.pause();
    }
    feedActiveVideo = el;
}

/**
 * Vídeo en muro / feed: autoplay silenciado cuando entra bastante en el viewport;
 * pausa al salir. `muted` + `playsInline` cumplen políticas típicas de autoplay.
 */
export function FeedAutoplayVideo({ url, alt, className }: { url: string; alt: string; className: string }) {
    const ref = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        const reducedMotion =
            typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (!entry) return;

                if (reducedMotion) {
                    el.pause();
                    if (feedActiveVideo === el) setActiveVideo(null);
                    return;
                }

                if (entry.isIntersecting && entry.intersectionRatio >= 0.32) {
                    el.muted = true;
                    setActiveVideo(el);
                    void el.play().catch(() => {});
                } else {
                    el.pause();
                    if (feedActiveVideo === el) setActiveVideo(null);
                }
            },
            {
                threshold: [0, 0.25, 0.5, 0.75, 1],
                rootMargin: '0px 0px -8% 0px',
            },
        );

        observer.observe(el);
        return () => {
            observer.disconnect();
            el.pause();
            if (feedActiveVideo === el) setActiveVideo(null);
        };
    }, [url]);

    return (
        <video
            ref={ref}
            src={url}
            className={className}
            muted
            playsInline
            controls
            preload="auto"
            aria-label={alt}
        />
    );
}
