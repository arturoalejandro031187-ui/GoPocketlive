'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import HLSPlayer from '@/components/HLSPlayer';
import {
    Battery, Radio, ExternalLink, X, Wifi
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AdCreativeMedia } from '@/components/social/AdCreativeMedia';

export function FeaturedPreviewPlayer() {
    const [session, setSession] = useState<any>(null);
    const [videos, setVideos] = useState<any[]>([]);
    const [ads, setAds] = useState<any[]>([]);
    const [isObsOnline, setIsObsOnline] = useState(false);
    const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
    const [activeAd, setActiveAd] = useState<any>(null);
    const [activeInterstitial, setActiveInterstitial] = useState<any>(null);
    const [interstitialCountdown, setInterstitialCountdown] = useState(0);
    const [loading, setLoading] = useState(true);

    // ─── 1. Fetch Platform Data ───────────────────────
    const fetchData = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/platform-live');
            const data = await res.json();

            if (data.session) {
                setSession(data.session);
                setIsObsOnline(data.obs_online);
            }

            setVideos(data.videos || []);
            setAds(data.ads || []);
        } catch (err) {
            console.error('Error fetching platform data:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 15000); // Check every 15s
        return () => clearInterval(interval);
    }, [fetchData]);


    // ─── 3. Video Rotation Logic (when OBS is offline) ───
    useEffect(() => {
        if (isObsOnline || videos.length === 0) return;

        const interval = setInterval(() => {
            setCurrentVideoIndex((prev) => (prev + 1) % videos.length);
        }, 60000); // Rotate videos every minute if not streaming

        return () => clearInterval(interval);
    }, [isObsOnline, videos.length]);

    // ─── 4. Ad Campaign Logic (Overlay & Interstitial) ───────────────────
    useEffect(() => {
        if (ads.length === 0) {
            setActiveAd(null);
            setActiveInterstitial(null);
            return;
        }

        const overlayAds = ads.filter(ad => ad.ad_type === 'overlay');
        const interstitialAds = ads.filter(ad => ad.ad_type === 'video' || ad.ad_type === 'product_spotlight');

        // Logic for small overlay ads (every 60s for 15s)
        const showOverlay = () => {
            if (overlayAds.length === 0) return;
            const randomAd = overlayAds[Math.floor(Math.random() * overlayAds.length)];
            setActiveAd(randomAd);
            setTimeout(() => setActiveAd(null), 15000);
        };

        // Logic for full-screen interstitials (every 3 minutes for 10s)
        const showInterstitial = () => {
            if (interstitialAds.length === 0) return;
            const randomAd = interstitialAds[Math.floor(Math.random() * interstitialAds.length)];
            setActiveInterstitial(randomAd);
            setInterstitialCountdown(10);

            const timer = setInterval(() => {
                setInterstitialCountdown(prev => {
                    if (prev <= 1) {
                        clearInterval(timer);
                        setActiveInterstitial(null);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        };

        const overlayInterval = setInterval(showOverlay, 60000);
        const interstitialInterval = setInterval(showInterstitial, 180000); // Every 3 mins

        const initialOverlay = setTimeout(showOverlay, 5000);
        const initialInterstitial = setTimeout(showInterstitial, 30000); // First one after 30s

        return () => {
            clearInterval(overlayInterval);
            clearInterval(interstitialInterval);
            clearTimeout(initialOverlay);
            clearTimeout(initialInterstitial);
        };
    }, [ads]);

    if (loading) {
        return (
            <div className="w-full aspect-video bg-gray-900 rounded-2xl animate-pulse flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-red-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    // Determine Stream Source
    // Priority: Live OBS > Video Ads (Commercials) > Offline Video Loop
    let streamUrl = 'https://live.gopocket.com.mx/hls/platform.m3u8';

    // Logic for rotating between content and commercials when offline
    const videoAds = ads.filter(ad => ad.ad_type === 'video' || ad.ad_type === 'product_spotlight');
    const allContent = [...videos, ...videoAds];

    if (isObsOnline && session?.id) {
        streamUrl = `https://livekit.gopocket.com.mx/hls/${session.id}.m3u8`;
    } else if (allContent.length > 0) {
        // Simple rotation based on the same index, or we could have separate logic
        const content = allContent[currentVideoIndex % allContent.length];
        streamUrl = content.video_url || content.content_url;
    }

    return (
        <div className="relative w-full aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl group border border-white/10 ring-1 ring-white/5">
            {/* The actual video player */}
            <HLSPlayer
                src={streamUrl}
                autoPlay={true}
                muted={true}
                className="w-full h-full object-cover"
            />

            {/* ─── FULL-SCREEN INTERSTITIAL AD ─── */}
            <AnimatePresence>
                {activeInterstitial && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.05 }}
                        className="absolute inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-8 pointer-events-auto"
                    >
                        <motion.div
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.2 }}
                            className="relative w-full max-w-4xl aspect-video rounded-3xl overflow-hidden shadow-2xl ring-1 ring-white/20"
                        >
                            {activeInterstitial.content_url && (
                                <AdCreativeMedia
                                    url={activeInterstitial.content_url}
                                    alt={activeInterstitial.title}
                                    objectFit="contain"
                                    className="h-full w-full"
                                />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                            <div className="absolute bottom-8 left-8 right-8 flex items-end justify-between">
                                <div className="flex-1 min-w-0">
                                    <div className="text-red-500 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Publicidad Premium</div>
                                    <h2 className="text-white text-3xl font-black mb-2 drop-shadow-2xl">{activeInterstitial.title}</h2>
                                    <p className="text-white/60 text-lg font-bold mb-6 line-clamp-2 max-w-xl">
                                        {activeInterstitial.subtitle || 'Aprovecha esta increíble oportunidad exclusiva en GoPocket TV.'}
                                    </p>
                                    <a
                                        href={activeInterstitial.target_url || '#'}
                                        target="_blank"
                                        className="bg-red-600 hover:bg-red-500 text-white text-sm font-black px-8 py-3 rounded-2xl flex items-center gap-2 w-fit transition-all transform hover:scale-105 active:scale-95 shadow-xl shadow-red-600/20"
                                    >
                                        {activeInterstitial.cta_text || 'ADQUIRIR AHORA'}
                                        <ExternalLink className="w-4 h-4" />
                                    </a>
                                </div>

                                <div className="flex flex-col items-end gap-4">
                                    <div className="w-16 h-16 rounded-full border-4 border-white/10 flex items-center justify-center relative">
                                        <span className="text-white text-xl font-black">{interstitialCountdown}</span>
                                        <svg className="absolute inset-0 w-full h-full -rotate-90">
                                            <circle
                                                cx="32" cy="32" r="28"
                                                fill="none" stroke="currentColor" strokeWidth="4"
                                                className="text-red-600 transition-all duration-1000"
                                                strokeDasharray="176"
                                                strokeDashoffset={176 - (176 * interstitialCountdown / 10)}
                                            />
                                        </svg>
                                    </div>
                                    <button
                                        onClick={() => setActiveInterstitial(null)}
                                        className="bg-white/10 hover:bg-white/20 text-white/40 hover:text-white text-[10px] font-black px-4 py-2 rounded-xl backdrop-blur-md transition-all border border-white/10"
                                    >
                                        OMITIR ANUNCIO
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ─── ENHANCED PRODUCTION OVERLAY (CLEANER) ─── */}
            <div className="absolute inset-0 pointer-events-none p-6 flex flex-col justify-between z-10">

                {/* Top Row: REC + STATUS */}
                <div className="flex justify-between items-start">
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                            <span className="relative flex h-2.5 w-2.5">
                                <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${isObsOnline ? 'animate-ping bg-red-400' : 'bg-gray-400'}`}></span>
                                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isObsOnline ? 'bg-red-600' : 'bg-gray-600'}`}></span>
                            </span>
                            <span className="text-white text-[10px] font-black tracking-widest uppercase">
                                {isObsOnline ? 'LIVE BROADCAST' : 'CANAL AUTOMÁTICO'}
                            </span>
                        </div>

                        {/* 4K / Network info secondary */}
                        <div className="flex items-center gap-2 px-2">
                            <Wifi className={`w-3 h-3 ${isObsOnline ? 'text-green-500' : 'text-white/40'}`} />
                            <span className="text-white/40 text-[9px] font-bold tracking-widest uppercase">4K 60FPS • SIGNAL OPTIMAL</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                            <span className="text-white text-[10px] font-bold">POWER 85%</span>
                            <Battery className="w-4 h-4 text-white rotate-90" />
                        </div>
                    </div>
                </div>

                {/* Middle: Focus Corners (Decorative) */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <svg className="w-2/3 h-2/3 opacity-20 text-white" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="0.3">
                        <path d="M 5 15 L 5 5 L 15 5" />
                        <path d="M 85 5 L 95 5 L 95 15" />
                        <path d="M 95 85 L 95 95 L 85 95" />
                        <path d="M 15 95 L 5 95 L 5 85" />
                        <circle cx="50" cy="50" r="0.5" fill="currentColor" />
                    </svg>
                </div>

                {/* ─── AD OVERLAY (Smaller & Polished) ─── */}
                {activeAd && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-[400px] pointer-events-auto animate-in fade-in zoom-in duration-500">
                        <div className="bg-black/95 backdrop-blur-3xl rounded-3xl overflow-hidden border border-white/20 shadow-2xl flex items-center p-3 gap-4">
                            <div className="w-20 h-20 bg-gray-800 shrink-0 rounded-2xl overflow-hidden animate-pulse">
                                {activeAd.content_url && (
                                    <AdCreativeMedia url={activeAd.content_url} alt={activeAd.title} className="h-full w-full object-cover" />
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-[8px] font-black text-red-500 uppercase tracking-widest mb-1">Publicidad</div>
                                <h3 className="text-white text-sm font-black truncate leading-tight mb-1">{activeAd.title}</h3>
                                <a
                                    href={activeAd.target_url || '#'}
                                    target="_blank"
                                    className="bg-white text-black text-[9px] font-black px-4 py-1.5 rounded-full inline-flex items-center gap-2 hover:bg-red-600 hover:text-white transition-all transform active:scale-95"
                                >
                                    {activeAd.cta_text || 'VER MÁS'}
                                    <ExternalLink className="w-3 h-3" />
                                </a>
                            </div>
                            <button onClick={() => setActiveAd(null)} className="p-2 self-start text-white/20 hover:text-white transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Bottom Row: TV Info + Production Status (Separated) */}
                <div className="flex items-end justify-between gap-4">
                    {/* INFO BLOCK */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center shadow-lg shadow-red-600/20">
                                <Radio className="w-5 h-5 text-white" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-white/40 text-[10px] font-black uppercase tracking-widest leading-none mb-1">Sintonizando</span>
                                <span className="text-white text-lg font-black tracking-tighter uppercase italic leading-none">GoPocket TV</span>
                            </div>
                        </div>

                        {/* Dynamic Metadata based on state */}
                        <div className="bg-black/40 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/5 max-w-fit">
                            <div className="flex items-center gap-2 mb-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                                <span className="text-red-500 text-[10px] font-black uppercase tracking-widest">
                                    {isObsOnline ? 'BROADCAST EN VIVO' : 'PROGRAMACIÓN ESPECIAL'}
                                </span>
                            </div>
                            <h2 className="text-white text-xl font-black truncate max-w-[300px] leading-tight drop-shadow-lg">
                                {isObsOnline ? (session?.title || 'Evento Principal') : (videos[currentVideoIndex]?.title || 'Descubre GoPocket')}
                            </h2>
                            <p className="text-white/40 text-[10px] font-bold uppercase tracking-tighter mt-1 italic">
                                Reproduce lo que quieras en Alta Calidad
                            </p>
                        </div>
                    </div>

                    {/* PRODUCTION DATA (Right) - Simplified without Timer */}
                    <div className="flex flex-col items-end gap-2 text-right">
                        <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full backdrop-blur-sm border border-white/10">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-white/60 text-[9px] font-black uppercase tracking-[0.1em]">Signal Verified</span>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-1 bg-red-600/10 rounded-full border border-red-600/20">
                            <span className="text-red-500 text-[9px] font-black uppercase tracking-[0.1em]">Ultra HD Enable</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
