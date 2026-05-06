'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { AdCreativeMedia } from '@/components/social/AdCreativeMedia';

type Ad = {
    id: string;
    title: string;
    caption?: string;
    content_url: string;
    target_url?: string;
    cta_text?: string;
    advertiser_name?: string;
    /** Minutos entre rotaciones en inventario (API); se acota a un intervalo razonable en UI. */
    frequency_mins?: number;
};

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

function StripAdRow({
    ad,
    onDismiss,
    onImpression,
    onTrackClick,
}: {
    ad: Ad;
    onDismiss: () => void;
    onImpression: (id: string) => void;
    onTrackClick: (id: string) => void;
}) {
    useEffect(() => {
        void onImpression(ad.id);
    }, [ad.id, onImpression]);

    return (
        <div className="flex w-full min-w-0 items-stretch gap-3 rounded-2xl border border-pink-100 bg-gradient-to-r from-pink-50/90 to-white px-3 py-2 shadow-sm">
            <Megaphone className="mt-1 h-4 w-4 shrink-0 text-pink-500" aria-hidden />
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-pink-100">
                <AdCreativeMedia url={ad.content_url} alt={ad.title} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1 py-0.5">
                {ad.advertiser_name ? (
                    <p className="text-[9px] font-bold uppercase tracking-wide text-pink-600/90">{ad.advertiser_name}</p>
                ) : null}
                <p className="line-clamp-1 text-sm font-bold leading-snug text-gray-900">{ad.title}</p>
                {ad.caption ? <p className="mt-0.5 line-clamp-1 text-[11px] text-gray-600">{ad.caption}</p> : null}
            </div>
            <div className="flex shrink-0 flex-col items-end justify-between gap-1">
                <button
                    type="button"
                    onClick={onDismiss}
                    className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                    aria-label="Ocultar anuncio"
                >
                    <X className="h-4 w-4" />
                </button>
                {ad.target_url ? (
                    <a
                        href={ad.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void onTrackClick(ad.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-pink-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-pink-700"
                    >
                        {ad.cta_text?.trim() || 'Ver más'}
                        <ExternalLink className="h-3 w-3 opacity-90" />
                    </a>
                ) : (
                    <span className="text-[10px] font-semibold text-gray-400">{ad.cta_text?.trim() || 'Ver más'}</span>
                )}
            </div>
        </div>
    );
}

type ShellMainAdStripProps = {
    /**
     * Incrustado en la página (ej. muro global): sin sticky ni barra full-bleed.
     * Un anuncio a la vez, rotando.
     */
    embedded?: boolean;
    className?: string;
};

/**
 * Publicidad compacta context=shell: **un** anuncio visible, rotación automática entre campañas.
 * Con `embedded` va debajo de la búsqueda (móvil) o bajo el header (escritorio) en el muro.
 */
export function ShellMainAdStrip({ embedded = false, className = '' }: ShellMainAdStripProps) {
    const [ads, setAds] = useState<Ad[]>([]);
    const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
    const [currentIdx, setCurrentIdx] = useState(0);

    const load = useCallback(async () => {
        try {
            const res = await fetchWithTimeout('/api/ads?context=shell');
            const data = await res.json();
            const list = Array.isArray(data.ads) ? (data.ads as Ad[]) : [];
            setAds(list);
        } catch {
            logClientUiIssue({ eventType: 'ui_shell_main_ad_strip_load_error' });
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const track = useCallback(async (type: 'impression' | 'click', id: string) => {
        try {
            await fetchWithTimeout('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: id, type }),
            });
        } catch {
            logClientUiIssue({ eventType: 'ui_shell_main_ad_strip_track_error' });
        }
    }, []);

    const trackImpression = useCallback((id: string) => track('impression', id), [track]);
    const trackClick = useCallback((id: string) => track('click', id), [track]);

    const visible = useMemo(() => ads.filter((a) => !dismissed[a.id]), [ads, dismissed]);

    useEffect(() => {
        if (visible.length === 0) return;
        setCurrentIdx((i) => Math.min(i, visible.length - 1));
    }, [visible.length]);

    const active = visible.length ? visible[currentIdx % visible.length] : null;

    useEffect(() => {
        if (!active || visible.length <= 1) return;
        const fm = typeof active.frequency_mins === 'number' && active.frequency_mins > 0 ? active.frequency_mins : 0.25;
        const ms = Math.min(Math.max(fm * 60 * 1000, 6000), 120_000);
        const t = window.setTimeout(() => {
            setCurrentIdx((i) => (i + 1) % visible.length);
        }, ms);
        return () => window.clearTimeout(t);
    }, [active?.id, visible.length]);

    if (!active) return null;

    const dismissOne = (id: string) => {
        setDismissed((d) => ({ ...d, [id]: true }));
        setCurrentIdx(0);
    };

    const inner = (
        <div className="mx-auto w-full max-w-5xl min-w-0">
            <StripAdRow
                ad={active}
                onDismiss={() => dismissOne(active.id)}
                onImpression={trackImpression}
                onTrackClick={trackClick}
            />
            {visible.length > 1 ? (
                <div className="mt-1.5 flex items-center justify-center gap-1.5">
                    {visible.map((a, i) => {
                        const on = i === currentIdx % visible.length;
                        return (
                            <button
                                key={a.id}
                                type="button"
                                aria-label={`Anuncio ${i + 1} de ${visible.length}`}
                                aria-current={on ? 'true' : undefined}
                                onClick={() => setCurrentIdx(i)}
                                className={`h-1.5 rounded-full transition-all ${on ? 'w-4 bg-pink-500' : 'w-1.5 bg-gray-300 hover:bg-gray-400'}`}
                            />
                        );
                    })}
                </div>
            ) : null}
        </div>
    );

    if (embedded) {
        return <div className={`min-w-0 ${className}`.trim()}>{inner}</div>;
    }

    return (
        <div className="sticky top-0 z-20 border-b border-pink-100/60 bg-[#F0F2F5]/95 px-3 py-2 backdrop-blur-sm">
            <div className={className}>{inner}</div>
        </div>
    );
}
