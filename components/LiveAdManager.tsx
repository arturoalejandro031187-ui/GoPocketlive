'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { X, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import { AdCreativeMedia } from '@/components/social/AdCreativeMedia';

// ═══════════════════════════════════════════════════════════════════════════════
// LiveAdManager — Ad Display System for GoPocket Live
// Types: overlay (bottom banner), video (pre-roll), product_spotlight
// Fetches from /api/ads, rotates ads based on frequency, tracks impressions
// ═══════════════════════════════════════════════════════════════════════════════

interface AdCampaign {
    id: string;
    type: 'overlay' | 'video' | 'product_spotlight';
    title: string;
    subtitle?: string;
    content_url: string; // Image URL (from R2)
    target_url?: string;
    cta_text?: string;
    duration_secs: number;
    frequency_mins: number;
    advertiser_name?: string;
    priority: number;
}

export function LiveAdManager({ sessionId }: { sessionId: string }) {
    const [ads, setAds] = useState<AdCampaign[]>([]);
    const [currentAd, setCurrentAd] = useState<AdCampaign | null>(null);
    const [adFree, setAdFree] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [impressionsSent, setImpressionsSent] = useState<Set<string>>(new Set());
    const adTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const rotationRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const adIndexRef = useRef(0);

    // ── Fetch ads from API ───────────────────────────────────────────────────
    useEffect(() => {
        const fetchAds = async () => {
            try {
                const res = await fetch(`/api/ads?session_id=${sessionId}&type=overlay`);
                const data = await res.json();
                if (data.ad_free) { setAdFree(true); return; }
                if (data.ads?.length) setAds(data.ads);
            } catch { }
        };
        fetchAds();
    }, [sessionId]);

    // ── Ad rotation — show ads on schedule ───────────────────────────────────
    useEffect(() => {
        if (adFree || ads.length === 0) return;

        // Show first ad after 30 seconds
        const initialDelay = setTimeout(() => {
            showNextAd();
        }, 30_000);

        return () => clearTimeout(initialDelay);
    }, [ads, adFree]);

    const showNextAd = useCallback(() => {
        if (ads.length === 0) return;
        const ad = ads[adIndexRef.current % ads.length];
        adIndexRef.current++;
        setCurrentAd(ad);
        setDismissed(false);
        setCountdown(ad.duration_secs || 10);

        // Track impression
        if (!impressionsSent.has(ad.id)) {
            fetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaign_id: ad.id, session_id: sessionId, type: 'impression' }),
            }).catch(() => { });
            setImpressionsSent(prev => new Set(prev).add(ad.id));
        }

        // Auto-dismiss countdown
        if (adTimerRef.current) clearInterval(adTimerRef.current);
        let secs = ad.duration_secs || 10;
        adTimerRef.current = setInterval(() => {
            secs--;
            setCountdown(secs);
            if (secs <= 0) {
                if (adTimerRef.current) clearInterval(adTimerRef.current);
                setCurrentAd(null);
                // Schedule next ad
                const nextDelay = (ad.frequency_mins || 5) * 60_000;
                rotationRef.current = setTimeout(() => showNextAd(), nextDelay) as any;
            }
        }, 1000);
    }, [ads, sessionId, impressionsSent]);

    const handleClick = (ad: AdCampaign) => {
        if (!ad.target_url) return;
        // Track click
        fetch('/api/ads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ campaign_id: ad.id, session_id: sessionId, type: 'click' }),
        }).catch(() => { });
        window.open(ad.target_url, '_blank');
    };

    const handleDismiss = () => {
        setDismissed(true);
        setCurrentAd(null);
        if (adTimerRef.current) clearInterval(adTimerRef.current);
        // Schedule next ad in 3 minutes after dismiss
        rotationRef.current = setTimeout(() => showNextAd(), 180_000) as any;
    };

    // Cleanup
    useEffect(() => {
        return () => {
            if (adTimerRef.current) clearInterval(adTimerRef.current);
            if (rotationRef.current) clearTimeout(rotationRef.current as any);
        };
    }, []);

    // ── Nothing to show ──────────────────────────────────────────────────────
    if (adFree || !currentAd || dismissed) return null;

    // ── Overlay Ad (bottom banner) ───────────────────────────────────────────
    return (
        <div className="absolute bottom-16 left-2 right-2 z-30 animate-[slideUp_0.3s_ease-out]">
            <div className="relative bg-gradient-to-r from-gray-900/95 to-gray-800/95 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
                {/* Progress bar */}
                <div className="absolute top-0 left-0 h-0.5 bg-red-500/30 w-full">
                    <div className="h-full bg-red-500 transition-all duration-1000 ease-linear"
                        style={{ width: `${(countdown / (currentAd.duration_secs || 10)) * 100}%` }} />
                </div>

                <div className="flex items-center gap-3 p-2.5">
                    {/* Ad Image */}
                    <div className="flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-gray-700 cursor-pointer"
                        onClick={() => handleClick(currentAd)}>
                        <AdCreativeMedia
                            url={currentAd.content_url}
                            alt={currentAd.title}
                            className="h-full w-full object-cover hover:scale-105 transition-transform"
                        />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[8px] text-gray-500 font-bold uppercase tracking-wider">Anuncio</span>
                            {currentAd.advertiser_name && (
                                <span className="text-[8px] text-gray-600">· {currentAd.advertiser_name}</span>
                            )}
                        </div>
                        <h4 className="text-white text-xs font-bold truncate">{currentAd.title}</h4>
                        {currentAd.subtitle && (
                            <p className="text-gray-400 text-[10px] truncate">{currentAd.subtitle}</p>
                        )}
                    </div>

                    {/* CTA */}
                    {currentAd.target_url && (
                        <button onClick={() => handleClick(currentAd)}
                            className="flex-shrink-0 bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1">
                            {currentAd.cta_text || 'Ver más'} <ExternalLink className="w-3 h-3" />
                        </button>
                    )}

                    {/* Dismiss */}
                    <button onClick={handleDismiss} className="flex-shrink-0 text-gray-600 hover:text-white transition-colors p-1">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            <style>{`
                @keyframes slideUp {
                    from { opacity:0; transform:translateY(20px); }
                    to   { opacity:1; transform:translateY(0); }
                }
            `}</style>
        </div>
    );
}
