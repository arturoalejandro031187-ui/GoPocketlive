'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';

interface LiveSkinWrapperProps {
    children: React.ReactNode;
    sessionId: string;
    initialSkinId?: string | null;
}

export function LiveSkinWrapper({ children, sessionId, initialSkinId }: LiveSkinWrapperProps) {
    const [activeSkinId, setActiveSkinId] = useState<string | null>(initialSkinId || null);
    const [skinConfig, setSkinConfig] = useState<any>(null);
    const [showNarutoSeal, setShowNarutoSeal] = useState(false);

    // Load skin config whenever activeSkinId changes
    useEffect(() => {
        if (activeSkinId) {
            supabaseLiveBrowser.from('live_skins_catalog').select('*').eq('id', activeSkinId).maybeSingle()
                .then(({ data }) => setSkinConfig(data));
        } else {
            setSkinConfig(null);
        }
    }, [activeSkinId]);

    // Listen for instant skin activation from StreamerToolbar (custom event)
    useEffect(() => {
        const handler = (e: Event) => {
            const skinId = (e as CustomEvent).detail?.skinId || null;
            console.log('[LiveSkinWrapper] skin-activated event received:', skinId);
            setActiveSkinId(skinId);
        };
        window.addEventListener('skin-activated', handler);
        return () => window.removeEventListener('skin-activated', handler);
    }, []);

    // Also listen for Supabase Realtime updates (fallback for viewers)
    useEffect(() => {
        if (!sessionId) return;

        const channel = supabaseLiveBrowser
            .channel(`session-skin-${sessionId}`)
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'live_sessions',
                filter: `id=eq.${sessionId}`
            }, (payload) => {
                const newSkinId = payload.new.active_skin_id;
                console.log('[LiveSkinWrapper] Realtime skin update:', newSkinId);
                setActiveSkinId(newSkinId);
            })
            .subscribe();

        return () => { channel.unsubscribe(); };
    }, [sessionId]);

    // Listen for donation events to trigger Naruto seal animation
    useEffect(() => {
        const handler = () => {
            if (skinClass !== 'skin-fire-naruto') return;
            setShowNarutoSeal(true);
            setTimeout(() => setShowNarutoSeal(false), 3000);
        };
        window.addEventListener('gift-received', handler);
        return () => window.removeEventListener('gift-received', handler);
    });

    const getSkinClass = () => {
        if (!skinConfig) return '';
        const id = skinConfig.id || '';
        const name = (skinConfig.name || '').toLowerCase();
        if (id === 'rgb-neon' || name.includes('rgb')) return 'skin-rgb-neon';
        if (id === 'cyberpunk' || name.includes('cyberpunk')) return 'skin-cyberpunk';
        if (id === 'gold' || name.includes('gold')) return 'skin-gold';
        if (id === 'ultra-instinct' || name.includes('ultra')) return 'skin-ultra-instinct';
        if (id === 'fire-naruto' || name.includes('fire') || name.includes('naruto')) return 'skin-fire-naruto';
        return '';
    };

    const skinClass = getSkinClass();

    return (
        <div className={`relative min-h-screen transition-all duration-700 ${skinClass}`}>
            {/* ═══════════════════════════════════════════════════════════
                CAPA DE EFECTOS VISUALES — Bordes prominentes alrededor de TODA la pantalla
               ═══════════════════════════════════════════════════════════ */}
            {skinConfig && (
                <div className="absolute inset-0 pointer-events-none z-[50] overflow-hidden">
                    
                    {/* ─── RGB NEON ──────────────────────────────────────── */}
                    {skinClass === 'skin-rgb-neon' && (
                        <>
                            <div className="absolute inset-0 rgb-border-frame" />
                            <div className="absolute inset-0 rgb-glow-overlay" />
                        </>
                    )}

                    {/* ─── CYBERPUNK ─────────────────────────────────────── */}
                    {skinClass === 'skin-cyberpunk' && (
                        <>
                            <div className="absolute inset-0 cyberpunk-border-frame" />
                            {/* Scan lines */}
                            <div className="absolute inset-0 cyberpunk-scanlines" />
                            {/* Glitch corners */}
                            <div className="absolute top-0 left-0 w-24 h-1 bg-gradient-to-r from-cyan-400 to-transparent cyberpunk-glitch-h" />
                            <div className="absolute top-0 left-0 w-1 h-24 bg-gradient-to-b from-cyan-400 to-transparent cyberpunk-glitch-v" />
                            <div className="absolute top-0 right-0 w-24 h-1 bg-gradient-to-l from-fuchsia-500 to-transparent cyberpunk-glitch-h" style={{ animationDelay: '0.5s' }} />
                            <div className="absolute top-0 right-0 w-1 h-24 bg-gradient-to-b from-fuchsia-500 to-transparent cyberpunk-glitch-v" style={{ animationDelay: '0.5s' }} />
                            <div className="absolute bottom-0 left-0 w-24 h-1 bg-gradient-to-r from-fuchsia-500 to-transparent cyberpunk-glitch-h" style={{ animationDelay: '1s' }} />
                            <div className="absolute bottom-0 left-0 w-1 h-24 bg-gradient-to-t from-fuchsia-500 to-transparent cyberpunk-glitch-v" style={{ animationDelay: '1s' }} />
                            <div className="absolute bottom-0 right-0 w-24 h-1 bg-gradient-to-l from-cyan-400 to-transparent cyberpunk-glitch-h" style={{ animationDelay: '1.5s' }} />
                            <div className="absolute bottom-0 right-0 w-1 h-24 bg-gradient-to-t from-cyan-400 to-transparent cyberpunk-glitch-v" style={{ animationDelay: '1.5s' }} />
                        </>
                    )}

                    {/* ─── GOLD ──────────────────────────────────────────── */}
                    {skinClass === 'skin-gold' && (
                        <>
                            <div className="absolute inset-0 gold-border-frame" />
                            <div className="absolute inset-0 gold-shimmer" />
                        </>
                    )}

                    {/* ─── ULTRA INSTINCT ────────────────────────────────── */}
                    {skinClass === 'skin-ultra-instinct' && (
                        <>
                            <div className="absolute inset-0 ultra-border-frame" />
                            <div className="absolute inset-0 ultra-aura-outer" />
                            {/* Particles */}
                            <div className="ultra-particles">
                                {Array.from({ length: 30 }).map((_, i) => (
                                    <div key={i} className="ultra-particle" style={{
                                        left: `${Math.random() * 100}%`,
                                        animationDelay: `${Math.random() * 5}s`,
                                        animationDuration: `${2 + Math.random() * 4}s`,
                                        width: `${2 + Math.random() * 4}px`,
                                        height: `${2 + Math.random() * 4}px`,
                                    }} />
                                ))}
                            </div>
                            {/* Lightning */}
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="ultra-bolt" style={{
                                    left: `${10 + Math.random() * 80}%`,
                                    top: `${Math.random() * 100}%`,
                                    animationDelay: `${Math.random() * 8}s`,
                                    transform: `rotate(${-30 + Math.random() * 60}deg)`,
                                }} />
                            ))}
                        </>
                    )}

                    {/* ─── FIRE NARUTO ──────────────────────────────────── */}
                    {skinClass === 'skin-fire-naruto' && (
                        <>
                            <div className="absolute inset-0 fire-border-frame" />
                            <div className="absolute inset-0 fire-glow-overlay" />
                            {/* Ember particles */}
                            <div className="fire-particles">
                                {Array.from({ length: 40 }).map((_, i) => (
                                    <div key={i} className="fire-ember" style={{
                                        left: `${Math.random() * 100}%`,
                                        animationDelay: `${Math.random() * 6}s`,
                                        animationDuration: `${2 + Math.random() * 4}s`,
                                        width: `${2 + Math.random() * 5}px`,
                                        height: `${2 + Math.random() * 5}px`,
                                    }} />
                                ))}
                            </div>
                            {/* Chakra swirl corners */}
                            <div className="absolute top-0 left-0 w-32 h-32 fire-chakra-corner" />
                            <div className="absolute top-0 right-0 w-32 h-32 fire-chakra-corner" style={{ animationDelay: '1s' }} />
                            <div className="absolute bottom-0 left-0 w-32 h-32 fire-chakra-corner" style={{ animationDelay: '2s' }} />
                            <div className="absolute bottom-0 right-0 w-32 h-32 fire-chakra-corner" style={{ animationDelay: '0.5s' }} />
                        </>
                    )}
                </div>
            )}

            {/* Naruto Seal Animation (on donation) */}
            {showNarutoSeal && skinClass === 'skin-fire-naruto' && (
                <div className="fixed inset-0 z-[999] pointer-events-none flex items-center justify-center naruto-seal-container">
                    <div className="naruto-seal-ring" />
                    <div className="naruto-seal-ring-inner" />
                    <div className="naruto-seal-kanji">火</div>
                </div>
            )}
            
            {/* Contenido principal */}
            <div className="relative z-0 h-full">
                {children}
            </div>

            <style jsx global>{`
                /* ════════════════════════════════════════════════════════════
                   🌈 RGB NEON — Marco arcoíris rotatorio alrededor de la pantalla
                   ════════════════════════════════════════════════════════════ */
                .skin-rgb-neon {
                    background: radial-gradient(circle at center, #0d0d12 0%, #000 100%);
                }
                .rgb-border-frame {
                    border: 4px solid transparent;
                    animation: rgb-frame-rotate 3s linear infinite;
                    border-radius: 4px;
                }
                @keyframes rgb-frame-rotate {
                    0%   { border-color: #ff00ff; box-shadow: inset 0 0 30px #ff00ff33, 0 0 30px #ff00ff33; }
                    25%  { border-color: #00ffff; box-shadow: inset 0 0 30px #00ffff33, 0 0 30px #00ffff33; }
                    50%  { border-color: #ffff00; box-shadow: inset 0 0 30px #ffff0033, 0 0 30px #ffff0033; }
                    75%  { border-color: #00ff00; box-shadow: inset 0 0 30px #00ff0033, 0 0 30px #00ff0033; }
                    100% { border-color: #ff00ff; box-shadow: inset 0 0 30px #ff00ff33, 0 0 30px #ff00ff33; }
                }
                .rgb-glow-overlay {
                    background:
                        linear-gradient(to right, rgba(255,0,255,0.05) 0%, transparent 10%, transparent 90%, rgba(0,255,255,0.05) 100%),
                        linear-gradient(to bottom, rgba(255,255,0,0.04) 0%, transparent 10%, transparent 90%, rgba(0,255,0,0.04) 100%);
                }

                /* ════════════════════════════════════════════════════════════
                   🏙️ CYBERPUNK — Bordes asimétricos cyan/magenta con glitch
                   ════════════════════════════════════════════════════════════ */
                .skin-cyberpunk {
                    background: linear-gradient(135deg, #030012 0%, #0a0020 50%, #050510 100%);
                }
                .cyberpunk-border-frame {
                    border-left: 4px solid #00f2ff;
                    border-right: 4px solid #ff00c1;
                    border-top: 3px solid #00f2ff88;
                    border-bottom: 3px solid #ff00c188;
                    box-shadow:
                        inset 4px 0 20px #00f2ff22,
                        inset -4px 0 20px #ff00c122,
                        4px 0 20px #00f2ff22,
                        -4px 0 20px #ff00c122;
                    animation: cyberpunk-border-flicker 4s ease-in-out infinite;
                }
                @keyframes cyberpunk-border-flicker {
                    0%, 100% { opacity: 1; }
                    48% { opacity: 1; }
                    49% { opacity: 0.4; }
                    50% { opacity: 1; }
                    89% { opacity: 1; }
                    90% { opacity: 0.6; }
                    91% { opacity: 1; }
                }
                .cyberpunk-scanlines {
                    background: repeating-linear-gradient(
                        0deg,
                        transparent,
                        transparent 2px,
                        rgba(0, 242, 255, 0.015) 2px,
                        rgba(0, 242, 255, 0.015) 4px
                    );
                    animation: cyberpunk-scan 8s linear infinite;
                }
                @keyframes cyberpunk-scan {
                    0% { transform: translateY(0); }
                    100% { transform: translateY(4px); }
                }
                .cyberpunk-glitch-h, .cyberpunk-glitch-v {
                    animation: cyberpunk-glitch 3s ease-in-out infinite;
                }
                @keyframes cyberpunk-glitch {
                    0%, 100% { opacity: 1; filter: blur(0px); }
                    40% { opacity: 1; }
                    42% { opacity: 0; transform: translateX(3px); }
                    44% { opacity: 1; transform: translateX(0); }
                    90% { opacity: 1; }
                    92% { opacity: 0.3; }
                    94% { opacity: 1; }
                }

                /* ════════════════════════════════════════════════════════════
                   👑 GOLD — Marco dorado elegante con brillo shimmer
                   ════════════════════════════════════════════════════════════ */
                .skin-gold {
                    background: radial-gradient(ellipse at 50% 0%, #1a1505 0%, #0c0a00 40%, #050300 100%);
                }
                .gold-border-frame {
                    border: 4px solid;
                    border-image: linear-gradient(135deg, #ffd700, #daa520, #ffd700, #b8860b, #ffd700) 1;
                    box-shadow:
                        inset 0 0 40px rgba(255, 215, 0, 0.08),
                        0 0 20px rgba(255, 215, 0, 0.15),
                        0 0 40px rgba(218, 165, 32, 0.08);
                    animation: gold-border-glow 3s ease-in-out infinite alternate;
                }
                @keyframes gold-border-glow {
                    0% { box-shadow: inset 0 0 30px rgba(255,215,0,0.06), 0 0 15px rgba(255,215,0,0.1); }
                    100% { box-shadow: inset 0 0 50px rgba(255,215,0,0.12), 0 0 30px rgba(255,215,0,0.2), 0 0 60px rgba(218,165,32,0.1); }
                }
                .gold-shimmer {
                    background: linear-gradient(110deg, transparent 40%, rgba(255,215,0,0.06) 45%, rgba(255,215,0,0.12) 50%, rgba(255,215,0,0.06) 55%, transparent 60%);
                    background-size: 300% 100%;
                    animation: gold-shimmer-move 4s ease-in-out infinite;
                }
                @keyframes gold-shimmer-move {
                    0% { background-position: 200% 0; }
                    100% { background-position: -100% 0; }
                }
                .gold-corner-tl { background: radial-gradient(circle at 0% 0%, rgba(255,215,0,0.3) 0%, transparent 70%); animation: gold-corner-pulse 3s ease-in-out infinite alternate; }
                .gold-corner-tr { background: radial-gradient(circle at 100% 0%, rgba(218,165,32,0.25) 0%, transparent 70%); animation: gold-corner-pulse 3s ease-in-out infinite alternate 1s; }
                .gold-corner-bl { background: radial-gradient(circle at 0% 100%, rgba(218,165,32,0.25) 0%, transparent 70%); animation: gold-corner-pulse 3s ease-in-out infinite alternate 2s; }
                .gold-corner-br { background: radial-gradient(circle at 100% 100%, rgba(255,215,0,0.3) 0%, transparent 70%); animation: gold-corner-pulse 3s ease-in-out infinite alternate 0.5s; }
                @keyframes gold-corner-pulse {
                    0% { opacity: 0.4; transform: scale(1); }
                    100% { opacity: 0.9; transform: scale(1.4); }
                }

                /* ════════════════════════════════════════════════════════════
                   ⚡ ULTRA INSTINCT — Aura de energía cósmica azul/púrpura
                   ════════════════════════════════════════════════════════════ */
                .skin-ultra-instinct {
                    background: radial-gradient(ellipse at 50% 0%, #0a0520 0%, #030108 40%, #000 100%);
                }
                .ultra-border-frame {
                    border: 4px solid;
                    animation: ultra-border-rotate 4s linear infinite, ultra-border-glow-anim 2s ease-in-out infinite alternate;
                }
                @keyframes ultra-border-rotate {
                    0%   { border-image: linear-gradient(0deg, #6366f1, #8b5cf6, #06b6d4, #3b82f6) 1; }
                    25%  { border-image: linear-gradient(90deg, #06b6d4, #6366f1, #8b5cf6, #3b82f6) 1; }
                    50%  { border-image: linear-gradient(180deg, #8b5cf6, #06b6d4, #3b82f6, #6366f1) 1; }
                    75%  { border-image: linear-gradient(270deg, #3b82f6, #8b5cf6, #06b6d4, #6366f1) 1; }
                    100% { border-image: linear-gradient(360deg, #6366f1, #8b5cf6, #06b6d4, #3b82f6) 1; }
                }
                @keyframes ultra-border-glow-anim {
                    0% { box-shadow: inset 0 0 30px rgba(99,102,241,0.15), 0 0 20px rgba(99,102,241,0.2); }
                    100% { box-shadow: inset 0 0 60px rgba(139,92,246,0.25), 0 0 40px rgba(139,92,246,0.3), 0 0 80px rgba(99,102,241,0.15); }
                }
                .ultra-aura-outer {
                    background:
                        radial-gradient(ellipse at 50% 0%, rgba(99,102,241,0.15) 0%, transparent 50%),
                        radial-gradient(ellipse at 0% 50%, rgba(139,92,246,0.1) 0%, transparent 40%),
                        radial-gradient(ellipse at 100% 50%, rgba(59,130,246,0.1) 0%, transparent 40%),
                        radial-gradient(ellipse at 50% 100%, rgba(139,92,246,0.12) 0%, transparent 40%);
                    animation: ultra-aura-pulse 3s ease-in-out infinite alternate;
                }
                @keyframes ultra-aura-pulse {
                    0% { opacity: 0.4; }
                    100% { opacity: 0.8; }
                }
                .ultra-particles { position: absolute; inset: 0; overflow: hidden; }
                .ultra-particle {
                    position: absolute; bottom: -10px; border-radius: 50%;
                    background: radial-gradient(circle, rgba(139,92,246,0.9) 0%, rgba(99,102,241,0.5) 50%, transparent 100%);
                    animation: ultra-float-up linear infinite;
                    box-shadow: 0 0 6px rgba(139,92,246,0.8), 0 0 12px rgba(99,102,241,0.4);
                }
                .ultra-particle:nth-child(odd) {
                    background: radial-gradient(circle, rgba(6,182,212,0.9) 0%, rgba(59,130,246,0.5) 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(6,182,212,0.8), 0 0 12px rgba(59,130,246,0.4);
                }
                .ultra-particle:nth-child(3n) {
                    background: radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(200,200,255,0.4) 50%, transparent 100%);
                    box-shadow: 0 0 8px rgba(255,255,255,0.9), 0 0 16px rgba(139,92,246,0.5);
                }
                @keyframes ultra-float-up {
                    0% { transform: translateY(0) scale(1); opacity: 0; }
                    10% { opacity: 1; }
                    90% { opacity: 0.3; }
                    100% { transform: translateY(-105vh) scale(0.3); opacity: 0; }
                }
                .ultra-bolt {
                    position: absolute; width: 2px; height: 50px;
                    background: linear-gradient(to bottom, transparent, #06b6d4, #8b5cf6, transparent);
                    animation: ultra-lightning-flash 6s ease-in-out infinite;
                    filter: blur(1px); opacity: 0;
                    box-shadow: 0 0 10px rgba(6,182,212,0.6), 0 0 20px rgba(139,92,246,0.3);
                }
                @keyframes ultra-lightning-flash {
                    0%,100% { opacity: 0; }
                    48% { opacity: 0; }
                    50% { opacity: 1; transform: scaleY(1.5); }
                    52% { opacity: 0.8; }
                    53% { opacity: 0; }
                    55% { opacity: 0.6; transform: scaleY(0.8); }
                    56% { opacity: 0; }
                }

                /* ════════════════════════════════════════════════════════════
                   🎮 BORDES GAMER — Directamente alrededor del VIDEO/STREAM
                   Cada skin aplica sus colores y animaciones al video panel
                   ════════════════════════════════════════════════════════════ */

                /* 🌈 RGB Neon — Marco arcoíris rotatorio alrededor del video */
                .skin-rgb-neon .live-video-panel {
                    border: 5px solid transparent !important;
                    animation: rgb-video-border 3s linear infinite;
                    box-shadow:
                        inset 0 0 20px rgba(255,0,255,0.15),
                        0 0 15px rgba(255,0,255,0.2),
                        0 0 30px rgba(0,255,255,0.1);
                }
                @keyframes rgb-video-border {
                    0%   { border-color: #ff00ff; box-shadow: 0 0 20px #ff00ff55, inset 0 0 15px #ff00ff22; }
                    25%  { border-color: #00ffff; box-shadow: 0 0 20px #00ffff55, inset 0 0 15px #00ffff22; }
                    50%  { border-color: #ffff00; box-shadow: 0 0 20px #ffff0055, inset 0 0 15px #ffff0022; }
                    75%  { border-color: #00ff00; box-shadow: 0 0 20px #00ff0055, inset 0 0 15px #00ff0022; }
                    100% { border-color: #ff00ff; box-shadow: 0 0 20px #ff00ff55, inset 0 0 15px #ff00ff22; }
                }

                /* 🏙️ Cyberpunk — Bordes asimétricos cyan y magenta */
                .skin-cyberpunk .live-video-panel {
                    border-left: 5px solid #00f2ff !important;
                    border-right: 5px solid #ff00c1 !important;
                    border-top: 4px solid #00f2ff99 !important;
                    border-bottom: 4px solid #ff00c199 !important;
                    box-shadow:
                        5px 0 25px #00f2ff33,
                        -5px 0 25px #ff00c133,
                        inset 3px 0 15px #00f2ff11,
                        inset -3px 0 15px #ff00c111;
                    animation: cyberpunk-video-flicker 5s ease-in-out infinite;
                }
                @keyframes cyberpunk-video-flicker {
                    0%, 100% { opacity: 1; }
                    48% { opacity: 1; }
                    49% { box-shadow: 5px 0 35px #00f2ff55, -5px 0 35px #ff00c155; }
                    50% { box-shadow: 5px 0 15px #00f2ff22, -5px 0 15px #ff00c122; }
                    51% { box-shadow: 5px 0 25px #00f2ff33, -5px 0 25px #ff00c133; }
                }

                /* 👑 Gold — Marco dorado elegante */
                .skin-gold .live-video-panel {
                    border: 5px solid #daa520 !important;
                    box-shadow:
                        0 0 20px rgba(255,215,0,0.2),
                        0 0 40px rgba(218,165,32,0.1),
                        inset 0 0 20px rgba(255,215,0,0.05);
                    animation: gold-video-glow 3s ease-in-out infinite alternate;
                }
                @keyframes gold-video-glow {
                    0% { border-color: #b8860b; box-shadow: 0 0 15px rgba(255,215,0,0.15); }
                    100% { border-color: #ffd700; box-shadow: 0 0 30px rgba(255,215,0,0.3), 0 0 60px rgba(218,165,32,0.15); }
                }

                /* ⚡ Ultra Instinct — Borde de energía cósmica */
                .skin-ultra-instinct .live-video-panel {
                    border: 5px solid transparent !important;
                    animation: ultra-video-border 4s linear infinite, ultra-video-glow 2s ease-in-out infinite alternate;
                }
                @keyframes ultra-video-border {
                    0%   { border-color: #6366f1; }
                    25%  { border-color: #8b5cf6; }
                    50%  { border-color: #06b6d4; }
                    75%  { border-color: #3b82f6; }
                    100% { border-color: #6366f1; }
                }
                @keyframes ultra-video-glow {
                    0% { box-shadow: 0 0 20px rgba(99,102,241,0.3), inset 0 0 15px rgba(99,102,241,0.1); }
                    100% { box-shadow: 0 0 35px rgba(139,92,246,0.4), 0 0 60px rgba(99,102,241,0.15), inset 0 0 25px rgba(139,92,246,0.15); }
                }

                /* ════════════════════════════════════════════════════════════
                   🔥 FIRE NARUTO — Llamas ardientes con chakra naranja
                   ════════════════════════════════════════════════════════════ */
                .skin-fire-naruto {
                    background: radial-gradient(ellipse at 50% 100%, #1a0800 0%, #0a0300 40%, #000 100%);
                }
                .fire-border-frame {
                    border: 4px solid;
                    animation: fire-border-pulse 2s ease-in-out infinite alternate;
                }
                @keyframes fire-border-pulse {
                    0%   { border-color: #ff4500; box-shadow: inset 0 0 30px rgba(255,69,0,0.15), 0 0 20px rgba(255,69,0,0.25), 0 0 60px rgba(255,140,0,0.1); }
                    50%  { border-color: #ff8c00; box-shadow: inset 0 0 40px rgba(255,140,0,0.2), 0 0 30px rgba(255,140,0,0.35), 0 0 80px rgba(255,69,0,0.15); }
                    100% { border-color: #ffa500; box-shadow: inset 0 0 35px rgba(255,165,0,0.18), 0 0 25px rgba(255,165,0,0.3), 0 0 70px rgba(255,69,0,0.12); }
                }
                .fire-glow-overlay {
                    background:
                        radial-gradient(ellipse at 50% 100%, rgba(255,69,0,0.12) 0%, transparent 50%),
                        radial-gradient(ellipse at 0% 100%, rgba(255,140,0,0.08) 0%, transparent 40%),
                        radial-gradient(ellipse at 100% 100%, rgba(255,140,0,0.08) 0%, transparent 40%),
                        radial-gradient(ellipse at 50% 0%, rgba(255,165,0,0.04) 0%, transparent 30%);
                    animation: fire-glow-breathe 3s ease-in-out infinite alternate;
                }
                @keyframes fire-glow-breathe {
                    0% { opacity: 0.5; }
                    100% { opacity: 1; }
                }
                .fire-particles { position: absolute; inset: 0; overflow: hidden; }
                .fire-ember {
                    position: absolute; bottom: -10px; border-radius: 50%;
                    background: radial-gradient(circle, rgba(255,140,0,0.95) 0%, rgba(255,69,0,0.6) 50%, transparent 100%);
                    animation: fire-float-up linear infinite;
                    box-shadow: 0 0 6px rgba(255,140,0,0.8), 0 0 14px rgba(255,69,0,0.4);
                }
                .fire-ember:nth-child(odd) {
                    background: radial-gradient(circle, rgba(255,215,0,0.9) 0%, rgba(255,165,0,0.5) 50%, transparent 100%);
                    box-shadow: 0 0 8px rgba(255,215,0,0.8), 0 0 16px rgba(255,140,0,0.4);
                }
                .fire-ember:nth-child(3n) {
                    background: radial-gradient(circle, rgba(255,50,0,0.95) 0%, rgba(200,30,0,0.4) 50%, transparent 100%);
                    box-shadow: 0 0 8px rgba(255,50,0,0.9), 0 0 20px rgba(255,69,0,0.5);
                }
                @keyframes fire-float-up {
                    0% { transform: translateY(0) scale(1) translateX(0); opacity: 0; }
                    5% { opacity: 1; }
                    50% { transform: translateY(-50vh) scale(0.7) translateX(15px); opacity: 0.7; }
                    85% { opacity: 0.2; }
                    100% { transform: translateY(-105vh) scale(0.2) translateX(-10px); opacity: 0; }
                }
                .fire-chakra-corner {
                    background: radial-gradient(circle, rgba(255,140,0,0.25) 0%, transparent 70%);
                    animation: fire-chakra-pulse 3s ease-in-out infinite alternate;
                }
                @keyframes fire-chakra-pulse {
                    0% { opacity: 0.3; transform: scale(0.8); }
                    100% { opacity: 0.8; transform: scale(1.3); }
                }

                /* 🔥 Fire Naruto — Video panel border */
                .skin-fire-naruto .live-video-panel {
                    border: 5px solid #ff4500 !important;
                    box-shadow:
                        0 0 20px rgba(255,69,0,0.3),
                        0 0 40px rgba(255,140,0,0.15),
                        inset 0 0 20px rgba(255,69,0,0.1);
                    animation: fire-video-glow 2s ease-in-out infinite alternate;
                }
                @keyframes fire-video-glow {
                    0% { border-color: #ff4500; box-shadow: 0 0 15px rgba(255,69,0,0.25), inset 0 0 10px rgba(255,69,0,0.08); }
                    100% { border-color: #ffa500; box-shadow: 0 0 35px rgba(255,165,0,0.4), 0 0 70px rgba(255,69,0,0.15), inset 0 0 25px rgba(255,140,0,0.12); }
                }

                /* 🌀 Naruto Seal — Donation Animation */
                .naruto-seal-container {
                    background: radial-gradient(circle, rgba(255,69,0,0.15) 0%, rgba(0,0,0,0.6) 60%, rgba(0,0,0,0.8) 100%);
                    animation: naruto-seal-fade 3s ease-out forwards;
                }
                @keyframes naruto-seal-fade {
                    0% { opacity: 0; }
                    10% { opacity: 1; }
                    70% { opacity: 1; }
                    100% { opacity: 0; }
                }
                .naruto-seal-ring {
                    position: absolute;
                    width: 200px; height: 200px;
                    border: 4px solid #ff8c00;
                    border-radius: 50%;
                    animation: naruto-ring-spin 2s linear infinite, naruto-ring-grow 3s ease-out forwards;
                    box-shadow: 0 0 30px rgba(255,140,0,0.5), inset 0 0 30px rgba(255,140,0,0.3);
                }
                .naruto-seal-ring::before,
                .naruto-seal-ring::after {
                    content: '';
                    position: absolute;
                    border: 2px solid rgba(255,140,0,0.6);
                    border-radius: 50%;
                }
                .naruto-seal-ring::before {
                    inset: 15px;
                    animation: naruto-ring-spin 3s linear infinite reverse;
                }
                .naruto-seal-ring::after {
                    inset: 35px;
                    animation: naruto-ring-spin 1.5s linear infinite;
                }
                @keyframes naruto-ring-spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
                @keyframes naruto-ring-grow {
                    0% { transform: scale(0) rotate(0deg); opacity: 0; }
                    20% { transform: scale(1.2) rotate(180deg); opacity: 1; }
                    40% { transform: scale(1) rotate(360deg); }
                    100% { transform: scale(1.5) rotate(720deg); opacity: 0; }
                }
                .naruto-seal-ring-inner {
                    position: absolute;
                    width: 120px; height: 120px;
                    border: 3px dashed rgba(255,165,0,0.7);
                    border-radius: 50%;
                    animation: naruto-ring-spin 2.5s linear infinite reverse, naruto-ring-grow 3s ease-out forwards;
                }
                .naruto-seal-kanji {
                    position: absolute;
                    font-size: 64px;
                    font-weight: 900;
                    color: #ffa500;
                    text-shadow: 0 0 20px rgba(255,140,0,0.8), 0 0 40px rgba(255,69,0,0.5), 0 0 80px rgba(255,69,0,0.3);
                    animation: naruto-kanji-appear 3s ease-out forwards;
                }
                @keyframes naruto-kanji-appear {
                    0% { transform: scale(0) rotate(-180deg); opacity: 0; }
                    30% { transform: scale(1.3) rotate(0deg); opacity: 1; }
                    50% { transform: scale(1) rotate(0deg); }
                    80% { opacity: 1; }
                    100% { transform: scale(2) rotate(15deg); opacity: 0; }
                }

                /* Radial gradient helper */
                .bg-gradient-radial {
                    background: radial-gradient(circle, var(--tw-gradient-from) 0%, var(--tw-gradient-to) 100%);
                }
            `}</style>
        </div>
    );
}
