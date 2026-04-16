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
            
            {/* Gradientes sutiles para legibilidad sin oscurecer toda la imagen */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
            
            {/* Play Button Central - Más elegante y traslúcido */}
            <div className="absolute inset-0 flex items-center justify-center">
                <Link
                    href={`/live/${sessionId}`}
                    className="group flex h-14 w-14 items-center justify-center rounded-full bg-red-600/90 text-white shadow-2xl backdrop-blur-sm transition-all hover:bg-red-600 hover:scale-110 active:scale-95"
                    aria-label="Entrar al live"
                >
                    <Play className="h-6 w-6 fill-white ml-1 transition-transform group-hover:scale-110" />
                </Link>
            </div>

            {/* Información y botón en la parte inferior para no tapar el centro */}
            <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 pb-4 pt-10 px-4 text-center bg-gradient-to-t from-black/90 to-transparent">
                {streamerName ? (
                    <p className="text-xs font-bold text-white/80 uppercase tracking-widest drop-shadow-md">
                        {streamerName}
                    </p>
                ) : null}
                <Link
                    href={`/live/${sessionId}`}
                    className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md px-4 py-1.5 text-xs font-black text-white border border-white/20 transition-all hover:scale-105"
                >
                    VER TRANSMISIÓN
                    <ExternalLink className="h-3 w-3 opacity-80" />
                </Link>
            </div>

            {/* Badges superiores */}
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

