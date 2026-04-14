'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Radio, ExternalLink, Eye, Play } from 'lucide-react';

/** Miniatura por sala (misma convención que GET /api para sessions). */
export function livekitSessionThumbUrl(sessionId: string): string {
    return `https://livekit.gopocket.com.mx/thumbs/${sessionId}.jpg`;
}

interface FeedLiveHlsEmbedProps {
    sessionId: string;
    posterUrl: string | null;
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
    const [gone, setGone] = useState(false);
    const src = posterUrl || livekitSessionThumbUrl(sessionId);
    if (gone) {
        return (
            <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-red-950 to-gray-900" />
        );
    }
    return (
        <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => setGone(true)}
        />
    );
}

/**
 * Live en el muro: miniatura + enlace (sin HLS en el feed).
 */
export function FeedLiveHlsEmbed({
    sessionId,
    posterUrl,
    viewerCount = 0,
    streamerName,
    className = '',
}: FeedLiveHlsEmbedProps) {
    return (
        <div className={`relative aspect-video bg-black overflow-hidden ${className}`}>
            <FallbackStill sessionId={sessionId} posterUrl={posterUrl} />
            <div className="absolute inset-0 bg-black/45" />
            <div className="relative z-10 flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
                <Link
                    href={`/live/${sessionId}`}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 shadow-2xl shadow-red-900/60 transition hover:bg-red-500 hover:scale-105 active:scale-95"
                    aria-label="Entrar al live"
                >
                    <Play className="h-7 w-7 fill-white text-white ml-1" />
                </Link>
                {streamerName ? (
                    <p className="text-sm font-semibold text-white/90 drop-shadow">
                        {streamerName} está en vivo
                    </p>
                ) : null}
                <Link
                    href={`/live/${sessionId}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-lg transition hover:bg-red-500"
                >
                    Ver transmisión
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </Link>
            </div>
            <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white shadow-lg">
                <Radio className="h-3.5 w-3.5" aria-hidden />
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

