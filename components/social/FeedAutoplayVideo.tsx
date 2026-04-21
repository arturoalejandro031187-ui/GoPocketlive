'use client';

import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { recordUserVideoPlay, recordUserVideoView } from '@/lib/storage/videoStatsClient';
import { PostFeedMediaUnavailable } from '@/components/social/PostFeedMediaUnavailable';

/** Solo un vídeo del feed activo a la vez (estilo Facebook / X). */
let feedActiveVideo: HTMLVideoElement | null = null;

function setActiveVideo(el: HTMLVideoElement | null) {
    if (feedActiveVideo && feedActiveVideo !== el) {
        feedActiveVideo.pause();
    }
    feedActiveVideo = el;
}

type FeedAutoplayVideoProps = {
    url: string;
    alt: string;
    className: string;
    storageFileId?: string | null;
    onStatsUpdate?: (counts: { view_count: number; play_count: number }) => void;
    /** Cuando el recurso no existe o el navegador no puede reproducirlo (p. ej. 404). */
    onLoadError?: () => void;
};

export function FeedAutoplayVideo({
    url,
    alt,
    className,
    storageFileId = null,
    onStatsUpdate,
    onLoadError,
}: FeedAutoplayVideoProps) {
    const ref = useRef<HTMLVideoElement>(null);
    const viewSentRef = useRef(false);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);

    useEffect(() => {
        setLoadFailed(false);
    }, [url]);

    const statOpts = useMemo(
        () => ({ fileId: storageFileId, url }),
        [storageFileId, url],
    );

    useEffect(() => {
        viewSentRef.current = false;
    }, [url]);

    const fireView = useCallback(() => {
        if (viewSentRef.current) return;
        viewSentRef.current = true;
        void recordUserVideoView(statOpts).then((p) => {
            if (p) onStatsUpdate?.(p);
        });
    }, [statOpts, onStatsUpdate]);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        const onPlay = () => {
            void recordUserVideoPlay(statOpts).then((p) => {
                if (p) onStatsUpdate?.(p);
            });
        };
        el.addEventListener('play', onPlay);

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
                    if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
                    viewTimerRef.current = setTimeout(() => {
                        fireView();
                    }, 900);

                    el.muted = true;
                    setActiveVideo(el);
                    void el.play().catch(() => {});
                } else {
                    if (viewTimerRef.current) {
                        clearTimeout(viewTimerRef.current);
                        viewTimerRef.current = null;
                    }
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
            el.removeEventListener('play', onPlay);
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
            el.pause();
            if (feedActiveVideo === el) setActiveVideo(null);
        };
    }, [url, statOpts, fireView]);

    if (loadFailed) {
        return (
            <div className="w-full min-w-0">
                <PostFeedMediaUnavailable />
            </div>
        );
    }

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
            onError={() => {
                setLoadFailed(true);
                onLoadError?.();
            }}
        />
    );
}
