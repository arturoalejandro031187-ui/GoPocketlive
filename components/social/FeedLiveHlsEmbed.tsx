'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Eye } from 'lucide-react';

/** Miniatura por sala (misma convención que GET /api para sessions). */
export function livekitSessionThumbUrl(sessionId: string): string {
    return `https://livekit.gopocket.com.mx/thumbs/${sessionId}.jpg`;
}

interface FeedLiveHlsEmbedProps {
    sessionId: string;
    posterUrl: string | null;
    /** URL HLS del egress (R2/CDN). Si no viene, el componente lo obtiene automáticamente. */
    egressHlsUrl?: string | null;
    viewerCount?: number;
    streamerName?: string;
    className?: string;
}

function FallbackStill({
    sessionId,
    posterUrl,
}: {
    sessionId: string;
    posterUrl: string | null;
}) {
    const candidates = useMemo(
        () =>
            [
                posterUrl || '',
                livekitSessionThumbUrl(sessionId),
                `/api/og/evento?id=${encodeURIComponent(sessionId)}`,
            ].filter(Boolean),
        [posterUrl, sessionId],
    );
    const [idx, setIdx] = useState(0);
    const src = candidates[idx] || '';

    useEffect(() => {
        setIdx(0);
    }, [sessionId, posterUrl]);

    if (!src) {
        return (
            <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-red-950 to-gray-900" />
        );
    }
    return (
        <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => {
                setIdx((prev) => {
                    const next = prev + 1;
                    return next < candidates.length ? next : prev;
                });
            }}
        />
    );
}

/**
 * Video HLS muted en el feed.
 * Safari iOS usa la implementación nativa (.canPlayType); otros usan hls.js cargado dinámicamente.
 */
function LivePreviewVideo({
    hlsSrc,
    onPlaying,
    onFail,
}: {
    hlsSrc: string;
    onPlaying: () => void;
    onFail: () => void;
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null);

    useEffect(() => {
        const video = videoRef.current;
        if (!video || !hlsSrc) return;

        let destroyed = false;

        const tryPlay = () => {
            if (destroyed) return;
            void video.play().catch(() => {
                /* En iOS muted+playsInline debe funcionar; silenciamos el error de autoplay policy */
            });
        };

        const onPlayingEvt = () => { if (!destroyed) onPlaying(); };

        // Safari / iOS: soporta HLS nativo
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = hlsSrc;
            video.addEventListener('playing', onPlayingEvt);
            video.addEventListener('loadedmetadata', tryPlay);
            video.addEventListener('error', onFail);
            video.load();
            return () => {
                destroyed = true;
                video.removeEventListener('playing', onPlayingEvt);
                video.removeEventListener('loadedmetadata', tryPlay);
                video.removeEventListener('error', onFail);
                video.src = '';
            };
        }

        // Chrome / Firefox / otros: hls.js dinámico
        let hlsInstance: any = null;
        import('hls.js').then((mod) => {
            if (destroyed) return;
            const Hls = mod.default;
            if (!Hls.isSupported()) { onFail(); return; }

            hlsInstance = new Hls({
                lowLatencyMode: true,
                liveDurationInfinity: true,
                maxBufferLength: 10,
            });
            hlsInstance.loadSource(hlsSrc);
            hlsInstance.attachMedia(video);
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => { if (!destroyed) tryPlay(); });
            video.addEventListener('playing', onPlayingEvt);
            hlsInstance.on(Hls.Events.ERROR, (_: any, data: any) => {
                if (!destroyed && data.fatal) onFail();
            });
        }).catch(() => { if (!destroyed) onFail(); });

        return () => {
            destroyed = true;
            video.removeEventListener('playing', onPlayingEvt);
            if (hlsInstance) { hlsInstance.destroy(); hlsInstance = null; }
            video.src = '';
        };
    }, [hlsSrc, onFail, onPlaying]);

    return (
        <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            loop
            preload="metadata"
            className="absolute inset-0 h-full w-full object-cover"
        />
    );
}

/** Obtiene el egress_hls_url de la sesión vía /api/viewers (no bloqueante). */
function useEgressHlsUrl(sessionId: string, override: string | null | undefined) {
    const [url, setUrl] = useState<string | null>(override ?? null);

    useEffect(() => {
        if (override) { setUrl(override); return; }
        let cancelled = false;
        fetch(`/api/viewers?session_id=${encodeURIComponent(sessionId)}`)
            .then((r) => r.json())
            .then((d) => {
                if (!cancelled && d?.egress_hls_url) setUrl(d.egress_hls_url);
            })
            .catch(() => { /* silencioso */ });
        return () => { cancelled = true; };
    }, [sessionId, override]);

    return url;
}

export function FeedLiveHlsEmbed({
    sessionId,
    posterUrl,
    egressHlsUrl,
    viewerCount = 0,
    streamerName,
    className = '',
}: FeedLiveHlsEmbedProps) {
    const [previewFailed, setPreviewFailed] = useState(false);
    const [previewPlaying, setPreviewPlaying] = useState(false);

    const resolvedHlsUrl = useEgressHlsUrl(sessionId, egressHlsUrl ?? null);

    return (
        <div className={`relative aspect-video bg-black overflow-hidden ${className}`}>
            <FallbackStill sessionId={sessionId} posterUrl={posterUrl} />

            {/* Video muted preview — se muestra encima del poster cuando arranca */}
            {!previewFailed && resolvedHlsUrl ? (
                <div
                    className={`absolute inset-0 transition-opacity duration-500 ${
                        previewPlaying ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    <LivePreviewVideo
                        hlsSrc={resolvedHlsUrl}
                        onPlaying={() => setPreviewPlaying(true)}
                        onFail={() => setPreviewFailed(true)}
                    />
                </div>
            ) : null}

            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 pointer-events-none" />

            <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 pb-4 pt-10 px-4 text-center bg-gradient-to-t from-black/90 to-transparent">
                {streamerName ? (
                    <p className="text-xs font-bold text-white/80 uppercase tracking-widest drop-shadow-md">
                        {streamerName}
                    </p>
                ) : null}
                <Link
                    href={`/live/tiktok/${sessionId}`}
                    className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md px-4 py-1.5 text-xs font-black text-white border border-white/25 transition-all hover:scale-105"
                >
                    VER LIVE
                </Link>
            </div>

            <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[9px] font-black uppercase tracking-wider text-white shadow-lg shadow-red-900/40">
                <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                </span>
                En vivo
            </div>
            {viewerCount > 0 ? (
                <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1 rounded-lg bg-black/55 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                    <Eye className="h-3.5 w-3.5" aria-hidden />
                    {viewerCount.toLocaleString()}
                </div>
            ) : null}
        </div>
    );
}
