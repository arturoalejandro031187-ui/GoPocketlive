'use client';

import { useEffect, useMemo, useState } from 'react';
import { facebookVideoEmbedSrc } from '@/lib/utils/facebookVideo';

type Props = {
    url: string;
};

/**
 * Facebook en el feed: esperamos la URL canónica (API) antes de montar el iframe **una sola vez**.
 * Montar primero con /share/v/… y luego sustituir por /reel/… recreaba el iframe y obligaba a dar play dos veces.
 */
export function FacebookVideoEmbed({ url }: Props) {
    /** `null` = aún resolviendo; no montar iframe hasta tener href final. */
    const [embedHref, setEmbedHref] = useState<string | null>(null);
    const [useMobilePluginHost, setUseMobilePluginHost] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(max-width: 768px)');
        const apply = () => setUseMobilePluginHost(mq.matches);
        apply();
        mq.addEventListener('change', apply);
        return () => mq.removeEventListener('change', apply);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const trimmed = url.trim();

        const finish = (href: string) => {
            if (!cancelled) setEmbedHref(href);
        };

        const run = async () => {
            const ctrl = new AbortController();
            const tid = window.setTimeout(() => ctrl.abort(), 10_000);
            try {
                const qs = new URLSearchParams({ u: trimmed });
                const r = await fetch(`/api/social/resolve-facebook-url?${qs.toString()}`, {
                    cache: 'no-store',
                    signal: ctrl.signal,
                });
                const j = (await r.json()) as { ok?: boolean; resolved?: string };
                if (cancelled) return;
                if (j?.ok && typeof j.resolved === 'string' && j.resolved.startsWith('http')) {
                    finish(j.resolved.trim());
                } else {
                    finish(trimmed);
                }
            } catch {
                if (!cancelled) finish(trimmed);
            } finally {
                window.clearTimeout(tid);
            }
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [url]);

    const iframeSrc = useMemo(() => {
        if (!embedHref) return null;
        return facebookVideoEmbedSrc(embedHref, { useMobilePluginHost: useMobilePluginHost });
    }, [embedHref, useMobilePluginHost]);

    return (
        <div className="mt-3 flex flex-col gap-1.5 flex-shrink-0">
            <div className="relative w-full aspect-video max-h-[min(70dvh,92vw)] rounded-xl overflow-hidden bg-[#18191A] shadow-sm">
                {!iframeSrc ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <div
                            className="h-9 w-9 rounded-full border-2 border-white/20 border-t-white/70 animate-spin"
                            aria-hidden
                        />
                    </div>
                ) : (
                    <iframe
                        key={embedHref}
                        src={iframeSrc}
                        title="Facebook"
                        className="absolute inset-0 h-full w-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                    />
                )}
            </div>
            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-600 hover:text-gray-900 hover:underline self-start"
            >
                Abrir en Facebook
            </a>
        </div>
    );
}
