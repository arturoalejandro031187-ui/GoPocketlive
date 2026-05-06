'use client';

import { useEffect, useRef } from 'react';
import { attachUserVideoStatsToMediaElement } from '@/lib/storage/videoStatsDom';

type Props = {
    fileId: string;
    isVideo: boolean;
    src: string;
    poster?: string | null;
};

export function WatchMediaWithStats({ fileId, isVideo, src, poster }: Props) {
    const ref = useRef<HTMLVideoElement | HTMLAudioElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        return attachUserVideoStatsToMediaElement(el, { fileId });
    }, [fileId]);

    if (isVideo) {
        return (
            <div className="relative">
                <video
                    ref={ref}
                    src={src}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full bg-black"
                    poster={poster?.trim() || undefined}
                />
                <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/35 px-2 py-1 text-xs font-black tracking-wide text-white shadow-sm sm:left-4 sm:top-4 sm:text-sm">
                    GoPocketLive
                </div>
            </div>
        );
    }

    return (
        <div className="bg-[#0d0e12] p-6">
            <audio ref={ref} src={src} controls preload="metadata" className="w-full" />
        </div>
    );
}
