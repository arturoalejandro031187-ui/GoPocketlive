'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { ExternalLink, MessageCircle, User, Heart, MousePointer, Eye, Megaphone, X } from 'lucide-react';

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

interface Props {
    className?: string;
}

const OBJ_CTA: Record<string, { label: string; icon: React.ElementType }> = {
    impressions:     { label: 'Ver más',       icon: Eye },
    clicks:          { label: 'Visitar',        icon: MousePointer },
    profile_traffic: { label: 'Ver perfil',     icon: User },
    messages:        { label: 'Enviar mensaje', icon: MessageCircle },
    reactions:       { label: '❤️ Me gusta',    icon: Heart },
};

export function LiveSidebarAd({ className = '' }: Props) {
    const [ads, setAds]         = useState<Ad[]>([]);
    const [current, setCurrent] = useState(0);
    const [dismissed, setDismissed] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const loadAds = useCallback(async () => {
        try {
            const res = await fetch('/api/ads?context=sidebar');
            const data = await res.json();
            setAds(Array.isArray(data.ads) ? data.ads : []);
        } catch { }
    }, []);

    useEffect(() => { loadAds(); }, [loadAds]);

    useEffect(() => {
        if (ads.length === 0) {
            setCurrent(0);
            return;
        }
        setCurrent(c => Math.min(c, ads.length - 1));
    }, [ads.length]);

    // Auto-rotate
    useEffect(() => {
        if (ads.length <= 1) return;
        const freq = (ads[current]?.frequency_mins ?? 5) * 60 * 1000;
        timerRef.current = setTimeout(() => {
            setDismissed(false);
            setCurrent(p => (p + 1) % ads.length);
        }, freq);
        return () => { if (timerRef.current) clearTimeout(timerRef.current); };
    }, [ads, current]);

    const trackImpression = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'impression' }),
            });
        } catch { }
    }, []);

    const trackClick = useCallback(async (adId: string) => {
        try {
            await fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: adId, type: 'click' }),
            });
        } catch { }
    }, []);

    const activeAdId = ads[current]?.id;
    useEffect(() => {
        if (!activeAdId || dismissed) return;
        void trackImpression(activeAdId);
    }, [activeAdId, dismissed, trackImpression]);

    const ad = ads[current];

    if (!ad || dismissed) return null;

    const ctaConfig = OBJ_CTA[ad.objective] ?? OBJ_CTA.impressions;
    const CtaIcon = ctaConfig.icon;
    const ctaLabel = ad.cta_text || ctaConfig.label;

    return (
        <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden ${className}`}>
            {/* Header — "Publicidad" label + dismiss */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
                <div className="flex items-center gap-1.5">
                    <Megaphone className="w-3 h-3 text-pink-500" />
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Publicidad</span>
                </div>
                <button
                    onClick={() => setDismissed(true)}
                    className="text-gray-300 hover:text-gray-500 transition-colors"
                    aria-label="Cerrar anuncio"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>

            {/* Imagen — proporción cuadrada igual que los posts del feed */}
            <div className="w-full aspect-square overflow-hidden bg-gray-100">
                <img
                    src={ad.content_url}
                    alt={ad.title}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
            </div>

            {/* Info + CTA */}
            <div className="px-3 py-2.5 space-y-1.5">
                {ad.advertiser_name && (
                    <p className="text-[9px] text-gray-400 font-semibold uppercase tracking-wide">{ad.advertiser_name}</p>
                )}
                <p className="text-xs font-bold text-gray-900 leading-snug">{ad.title}</p>
                {ad.caption && (
                    <p className="text-[11px] text-gray-500 line-clamp-2 leading-snug">{ad.caption}</p>
                )}

                {ad.target_url ? (
                    <a
                        href={ad.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackClick(ad.id)}
                        className="mt-1 w-full flex items-center justify-center gap-1.5 bg-pink-600 hover:bg-pink-700 text-white text-[11px] font-bold py-2 rounded-xl transition-colors shadow-sm"
                    >
                        <CtaIcon className="w-3 h-3" />
                        {ctaLabel}
                        <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                    </a>
                ) : (
                    <div className="mt-1 w-full flex items-center justify-center gap-1.5 bg-gray-100 text-gray-500 text-[11px] font-bold py-2 rounded-xl">
                        <CtaIcon className="w-3 h-3" />
                        {ctaLabel}
                    </div>
                )}
            </div>

            {/* Dots — si hay más de 1 anuncio */}
            {ads.length > 1 && (
                <div className="flex items-center justify-center gap-1 pb-2.5">
                    {ads.map((_, idx) => (
                        <button
                            key={idx}
                            onClick={() => { setCurrent(idx); setDismissed(false); }}
                            className={`h-1.5 rounded-full transition-all ${idx === current ? 'w-4 bg-pink-500' : 'w-1.5 bg-gray-200'}`}
                            aria-label={`Anuncio ${idx + 1}`}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
