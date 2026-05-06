'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { ExternalLink, MessageCircle, User, Heart, MousePointer, Eye, Megaphone, X } from 'lucide-react';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { AdCreativeMedia } from '@/components/social/AdCreativeMedia';

interface Ad {
    id: string;
    title: string;
    caption?: string;
    subtitle?: string;
    content_url: string;
    target_url?: string;
    cta_text?: string;
    advertiser_name?: string;
    objective: string;
    frequency_mins: number;
}

export type LiveAdFetchContext = 'sidebar' | 'shell';

interface Props {
    className?: string;
    /** sidebar = solo panel live; shell = muro o panel (menú global / franja). */
    fetchContext?: LiveAdFetchContext;
    /**
     * Reparto entre varias zonas de anuncio en la misma vista (ej. izq / der = 2; muro móvil + dos columnas = 3).
     * 1 = muestra todos los anuncios apilados en esta zona.
     */
    columnSlots?: 1 | 2 | 3;
    /** Índice de franja 0..columnSlots-1 (antes servía como desfase de carrusel). */
    rotationOffset?: number;
    /** Cuando cambia (p. ej. al actualizar el feed de posts), se vuelve a mezclar al azar el orden de los anuncios. */
    shuffleKey?: string | number;
}

const OBJ_CTA: Record<string, { label: string; icon: React.ElementType }> = {
    impressions: { label: 'Ver más', icon: Eye },
    clicks: { label: 'Visitar', icon: MousePointer },
    profile_traffic: { label: 'Ver perfil', icon: User },
    messages: { label: 'Enviar mensaje', icon: MessageCircle },
    reactions: { label: '❤️ Me gusta', icon: Heart },
};

function shuffleAds<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

function AdCard({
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
    const ctaConfig = OBJ_CTA[ad.objective] ?? OBJ_CTA.impressions;
    const CtaIcon = ctaConfig.icon;
    const ctaLabel = ad.cta_text || ctaConfig.label;

    useEffect(() => {
        onImpression(ad.id);
    }, [ad.id, onImpression]);

    return (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
                <div className="flex items-center gap-1.5">
                    <Megaphone className="adm-icon h-3 w-3" />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Publicidad</span>
                </div>
                <button
                    type="button"
                    onClick={onDismiss}
                    className="text-gray-300 transition-colors hover:text-gray-500"
                    aria-label="Cerrar anuncio"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="relative flex min-h-[10rem] max-h-[min(55vh,18rem)] w-full shrink-0 items-center justify-center overflow-hidden bg-gray-50 sm:min-h-[11rem] sm:max-h-[min(58vh,20rem)] lg:max-h-[min(60vh,22rem)]">
                <AdCreativeMedia
                    url={ad.content_url}
                    alt={ad.title}
                    objectFit="contain"
                    className="h-full w-full max-h-full max-w-full"
                />
            </div>

            <div className="space-y-1.5 border-t border-gray-100 bg-white px-3 py-2.5">
                {ad.advertiser_name && (
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-gray-400">{ad.advertiser_name}</p>
                )}
                <p className="text-xs font-bold leading-snug text-gray-900 [overflow-wrap:anywhere] break-words">{ad.title}</p>
                {ad.caption && (
                    <p className="line-clamp-6 text-[11px] leading-relaxed text-gray-600 [overflow-wrap:anywhere] break-words">
                        {ad.caption}
                    </p>
                )}

                {ad.target_url ? (
                    <a
                        href={ad.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onTrackClick(ad.id)}
                        className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl bg-pink-600 py-2 text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-pink-700"
                    >
                        <CtaIcon className="h-3 w-3" />
                        {ctaLabel}
                        <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                    </a>
                ) : (
                    <div className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gray-100 py-2 text-[11px] font-bold text-gray-500">
                        <CtaIcon className="h-3 w-3" />
                        {ctaLabel}
                    </div>
                )}
            </div>
        </div>
    );
}

export function LiveSidebarAd({
    className = '',
    fetchContext = 'sidebar',
    columnSlots = 1,
    rotationOffset = 0,
    shuffleKey,
}: Props) {
    const [ads, setAds] = useState<Ad[]>([]);
    const [dismissed, setDismissed] = useState<Record<string, boolean>>({});

    const loadAds = useCallback(async () => {
        try {
            const ctx = fetchContext === 'shell' ? 'shell' : 'sidebar';
            const res = await fetchWithTimeout(`/api/ads?context=${ctx}`);
            const data = await res.json();
            setAds(Array.isArray(data.ads) ? data.ads : []);
        } catch {
            logClientUiIssue({ eventType: 'ui_live_sidebar_ads_load_error' });
        }
    }, [fetchContext]);

    useEffect(() => {
        void loadAds();
    }, [loadAds]);

    const adsSignature = useMemo(() => ads.map((a) => a.id).join('|'), [ads]);

    const slottedAds = useMemo(() => {
        if (ads.length === 0) return [];
        const shuffled = shuffleAds(ads);
        const slots = columnSlots >= 3 ? 3 : columnSlots >= 2 ? 2 : 1;
        if (slots <= 1) return shuffled;
        const phase = ((rotationOffset % slots) + slots) % slots;
        const picked = shuffled.filter((_, i) => i % slots === phase);
        // Pocos anuncios: evita columna vacía (repite uno según fase).
        if (picked.length === 0 && shuffled.length > 0) {
            return [shuffled[phase % shuffled.length]];
        }
        return picked;
    }, [ads, adsSignature, shuffleKey, columnSlots, rotationOffset]);

    const visibleAds = useMemo(
        () => slottedAds.filter((ad) => !dismissed[ad.id]),
        [slottedAds, dismissed],
    );

    const trackImpression = useCallback(async (adId: string) => {
        try {
            await fetchWithTimeout('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'impression' }),
            });
        } catch {
            logClientUiIssue({ eventType: 'ui_live_sidebar_ads_impression_error' });
        }
    }, []);

    const trackClick = useCallback(async (adId: string) => {
        try {
            await fetchWithTimeout('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'click' }),
            });
        } catch {
            logClientUiIssue({ eventType: 'ui_live_sidebar_ads_click_error' });
        }
    }, []);

    if (visibleAds.length === 0) return null;

    return (
        <div className={`space-y-3 ${className}`}>
            {visibleAds.map((ad) => (
                <AdCard
                    key={ad.id}
                    ad={ad}
                    onDismiss={() => setDismissed((d) => ({ ...d, [ad.id]: true }))}
                    onImpression={trackImpression}
                    onTrackClick={trackClick}
                />
            ))}
        </div>
    );
}
