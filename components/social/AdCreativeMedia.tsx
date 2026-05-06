'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { absolutizePublicMediaUrl, isLikelyVideoCreativeUrl } from '@/lib/ads/adCreativeDisplay';

type Props = {
    url: string;
    alt: string;
    className?: string;
    /**
     * `cover` rellena el marco y recorta (miniaturas).
     * `contain` muestra imagen/vídeo completo dentro del marco (muro, sidebar anuncio).
     */
    objectFit?: 'cover' | 'contain';
};

function stripObjectFitClasses(cls: string): string {
    return cls.replace(/\bobject-(cover|contain)\b/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Muestra imagen o vídeo según la URL; si `<img>` falla (p. ej. MP4 sin extensión en la ruta), reintenta con `<video>`.
 */
export function AdCreativeMedia({ url, alt, className = 'h-full w-full', objectFit = 'cover' }: Props) {
    const abs = useMemo(() => absolutizePublicMediaUrl(url), [url]);
    const objectCls = objectFit === 'contain' ? 'object-contain' : 'object-cover';
    const mediaClass = [stripObjectFitClasses(className), objectCls].filter(Boolean).join(' ');
    const startAsVideo = isLikelyVideoCreativeUrl(abs);
    const [useVideo, setUseVideo] = useState(startAsVideo);
    const [broken, setBroken] = useState(false);
    const videoRef = useRef<HTMLVideoElement | null>(null);

    useEffect(() => {
        setUseVideo(startAsVideo);
        setBroken(false);
    }, [abs, startAsVideo]);

    useEffect(() => {
        if (!useVideo || broken || !abs) return;
        const v = videoRef.current;
        if (v) {
            void v.play().catch(() => {
                /* Firefox a veces exige play() explícito aun con muted+autoplay */
            });
        }
        // Firefox puede no disparar error en algunos MP4 no compatibles.
        const t = window.setTimeout(() => {
            const el = videoRef.current;
            if (!el) return;
            if (el.readyState < 1 || (el.readyState >= 1 && el.videoWidth < 2 && el.videoHeight < 2)) {
                setBroken(true);
            }
        }, 8000);
        return () => window.clearTimeout(t);
    }, [useVideo, broken, abs]);

    if (broken || !abs) {
        return (
            <div
                className={`flex items-center justify-center bg-gradient-to-br from-pink-100 via-white to-purple-100 ${mediaClass}`}
                role="img"
                aria-label={alt || 'Publicidad'}
            >
                <Megaphone className="h-[28%] w-[28%] min-h-[2.25rem] min-w-[2.25rem] text-pink-300" aria-hidden />
            </div>
        );
    }

    if (useVideo) {
        return (
            <video
                ref={videoRef}
                src={abs}
                className={mediaClass}
                muted
                playsInline
                loop
                autoPlay
                preload="auto"
                aria-label={alt}
                onLoadedMetadata={() => setBroken(false)}
                onLoadedData={() => {
                    const el = videoRef.current;
                    if (el) void el.play().catch(() => {});
                }}
                onError={() => setBroken(true)}
            />
        );
    }

    return (
        <img
            src={abs}
            alt={alt}
            className={mediaClass}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth < 2 && el.naturalHeight < 2) {
                    setUseVideo(true);
                }
            }}
            onError={() => setUseVideo(true)}
        />
    );
}
