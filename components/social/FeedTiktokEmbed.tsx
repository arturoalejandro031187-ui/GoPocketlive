'use client';

import { useEffect, useMemo, useState } from 'react';
import { extractTiktokVideoIdFromUrl, tiktokEmbedIframeSrc } from '@/lib/utils/tiktok';

/** TikTok incrustado en el feed social: resuelve ID vía API cuando la URL es corta o ambigua. */
export function FeedTiktokEmbed({ url }: { url: string }) {
    const trimmed = String(url || '').trim();
    const directId = useMemo(() => extractTiktokVideoIdFromUrl(trimmed), [trimmed]);
    const [videoId, setVideoId] = useState<string | null>(directId);

    useEffect(() => {
        if (directId) {
            setVideoId(directId);
            return;
        }
        let cancelled = false;
        const run = async () => {
            try {
                const qs = new URLSearchParams({ u: trimmed });
                const r = await fetch(`/api/social/resolve-tiktok-embed?${qs.toString()}`, { cache: 'no-store' });
                const j = (await r.json()) as { ok?: boolean; videoId?: string };
                if (!cancelled && j?.ok && typeof j.videoId === 'string' && j.videoId) {
                    setVideoId(j.videoId);
                }
            } catch {
                if (!cancelled) setVideoId(null);
            }
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [trimmed, directId]);

    if (!videoId) {
        return (
            <div className="mt-3 relative w-full aspect-[9/16] max-h-[min(70vh,92vw)] rounded-xl overflow-hidden bg-black/90 flex items-center justify-center">
                <div
                    className="h-9 w-9 rounded-full border-2 border-white/20 border-t-white/70 animate-spin"
                    aria-hidden
                />
            </div>
        );
    }

    return (
        <div className="mt-3 relative w-full aspect-[9/16] max-h-[min(70vh,92vw)] rounded-xl overflow-hidden bg-black shadow-sm flex-shrink-0">
            <iframe
                title="TikTok"
                className="absolute inset-0 h-full w-full"
                src={tiktokEmbedIframeSrc(videoId)}
                allow="encrypted-media; autoplay; clipboard-write; web-share"
                loading="lazy"
            />
        </div>
    );
}
