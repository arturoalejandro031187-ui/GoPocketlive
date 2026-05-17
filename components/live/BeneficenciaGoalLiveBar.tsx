'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

export type BeneficenciaGoalLiveBarVariant = 'default' | 'overlay';

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export function BeneficenciaGoalLiveBar({
    sessionId,
    variant = 'default',
    /** Espectador: barra de avance sin montos en pesos */
    hideAmounts = false,
}: {
    sessionId: string;
    variant?: BeneficenciaGoalLiveBarVariant;
    hideAmounts?: boolean;
}) {
    const [goalMxn, setGoalMxn] = useState<number>(5000);
    const [raisedMxn, setRaisedMxn] = useState<number>(0);
    const [flash, setFlash] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const [{ data: sessionData }, giftsRes] = await Promise.all([
                    supabaseLiveBrowser
                        .from('live_sessions')
                        .select('beneficencia_goal_mxn')
                        .eq('id', sessionId)
                        .maybeSingle(),
                    fetchWithTimeout(`/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' })
                        .then((r) => r.json())
                        .catch(() => null),
                ]);
                if (cancelled) return;
                const g = sessionData?.beneficencia_goal_mxn;
                const parsedGoal = g != null && g !== '' ? Number(g) : NaN;
                setGoalMxn(Number.isFinite(parsedGoal) && parsedGoal > 0 ? parsedGoal : 5000);
                const gifts = Array.isArray(giftsRes?.gifts) ? giftsRes.gifts : [];
                const total = gifts.reduce((acc: number, item: { price?: number }) => acc + Number(item?.price || 0), 0);
                setRaisedMxn(Number.isFinite(total) ? total : 0);
            } catch {
                logClientUiIssue({ eventType: 'ui_beneficencia_goal_load_error' });
            }
        };
        void load();
        const pollRaised = window.setInterval(() => void load(), 2500);

        const giftsCh = supabaseLiveBrowser
            .channel(`benef_goal_gifts:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'live_gift_events', filter: `session_id=eq.${sessionId}` },
                () => {
                    void load();
                    setFlash(true);
                    window.setTimeout(() => setFlash(false), 900);
                }
            )
            .subscribe();

        const sessCh = supabaseLiveBrowser
            .channel(`benef_goal_session:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
                (payload) => {
                    const n = payload.new as Record<string, unknown>;
                    const g = Number(n?.beneficencia_goal_mxn ?? NaN);
                    if (Number.isFinite(g) && g > 0) setGoalMxn(g);
                }
            )
            .subscribe();

        return () => {
            cancelled = true;
            window.clearInterval(pollRaised);
            supabaseLiveBrowser.removeChannel(giftsCh);
            supabaseLiveBrowser.removeChannel(sessCh);
        };
    }, [sessionId]);

    const safeGoal = goalMxn > 0 ? goalMxn : 5000;
    const pct = Math.min(100, (raisedMxn / safeGoal) * 100);
    const isOverlay = variant === 'overlay';

    /** Borde animado contenido (sin conic rotatorio ni blur que “escape” del card). */
    const borderGradient =
        'linear-gradient(118deg, rgba(251,113,133,0.42), rgba(192,132,252,0.32), rgba(45,212,191,0.34), rgba(251,113,133,0.42))';

    const pad = isOverlay ? 'px-3.5 py-3 sm:px-4 sm:py-3.5' : 'px-3 py-2';
    const mb = isOverlay ? 'mb-2' : 'mb-1.5';

    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={
                isOverlay
                    ? {
                          opacity: 1,
                          y: 0,
                          scale: flash ? [1, 1.018, 1] : 1,
                      }
                    : { opacity: 1, y: 0 }
            }
            transition={
                isOverlay
                    ? {
                          scale: flash ? { duration: 0.42 } : { duration: 0.2 },
                          opacity: { duration: 0.35 },
                          y: { type: 'spring', stiffness: 260, damping: 24 },
                      }
                    : { type: 'spring', stiffness: 120, damping: 20 }
            }
            className="pointer-events-none w-full max-w-[560px] mx-auto relative rounded-2xl overflow-hidden shadow-xl shadow-black/35 ring-1 ring-white/10"
        >
            <motion.div
                aria-hidden
                className="absolute inset-0 rounded-2xl"
                style={{
                    background: borderGradient,
                    backgroundSize: '240% 240%',
                }}
                animate={{
                    backgroundPosition: flash
                        ? ['38% 42%', '62% 58%', '38% 42%']
                        : ['0% 48%', '100% 52%', '0% 48%'],
                }}
                transition={{
                    duration: flash ? 1.1 : 14,
                    repeat: Infinity,
                    ease: 'easeInOut',
                }}
            />
            <motion.div
                className="absolute inset-[2px] rounded-[14px] bg-gradient-to-br from-red-950/98 via-red-900/96 to-zinc-950/98 backdrop-blur-xl z-[1] border border-white/10"
                animate={
                    flash
                        ? { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.25), 0 0 28px rgba(255,40,40,0.35)' }
                        : { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08), 0 0 20px rgba(0,0,0,0.45)' }
                }
                transition={{ duration: 0.35 }}
            />
            <div className={`relative z-[2] ${pad}`}>
                <div className={`flex items-center justify-between gap-3 ${mb}`}>
                    <p
                        className={`font-black tracking-widest uppercase text-white flex items-center gap-1.5 drop-shadow-[0_0_12px_rgba(255,255,255,0.15)] ${
                            isOverlay ? 'text-[11px] sm:text-xs' : 'text-[10px]'
                        }`}
                    >
                        <motion.span
                            animate={isOverlay ? { scale: [1, 1.06, 1] } : {}}
                            transition={isOverlay ? { duration: 2.8, repeat: Infinity, ease: 'easeInOut' } : {}}
                            className="inline-flex"
                        >
                            <Heart
                                className={`shrink-0 fill-white text-white ${isOverlay ? 'w-4 h-4' : 'w-3.5 h-3.5'} ${flash ? 'animate-pulse' : ''}`}
                            />
                        </motion.span>
                        Meta benéfica en vivo
                    </p>
                    <p
                        className={`font-black text-white ${hideAmounts ? '' : 'tabular-nums'} ${isOverlay ? 'text-[11px] sm:text-xs' : 'text-[10px]'}`}
                    >
                        {hideAmounts ? (
                            <span className="text-white/95">{Math.round(pct)}% hacia la meta</span>
                        ) : (
                            <>
                                <span className="text-red-200">${raisedMxn.toLocaleString('es-MX')}</span>
                                <span className="text-white/50 mx-0.5">/</span>
                                <span className="text-white/80">${safeGoal.toLocaleString('es-MX')}</span>
                            </>
                        )}
                    </p>
                </div>
                <div
                    className={`relative w-full rounded-full overflow-hidden ${isOverlay ? 'h-3' : 'h-2.5'} border border-white/15 bg-black/55`}
                >
                    <motion.div
                        className="absolute inset-y-0 left-0 rounded-full overflow-hidden"
                        animate={{ width: `${pct}%` }}
                        transition={{ type: 'spring', stiffness: isOverlay ? 90 : 120, damping: isOverlay ? 18 : 20 }}
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-rose-900 via-rose-500 to-amber-50/95" />
                        <motion.div
                            className="absolute inset-0 opacity-[0.55]"
                            style={{
                                background:
                                    'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 48%, transparent 100%)',
                                backgroundSize: '160% 100%',
                            }}
                            animate={{ backgroundPosition: ['0% 0%', '100% 0%'] }}
                            transition={{ duration: isOverlay ? 4.2 : 5, repeat: Infinity, ease: 'linear' }}
                        />
                    </motion.div>
                    <motion.div
                        className="absolute inset-y-0 -left-1 w-16 sm:w-20 bg-gradient-to-r from-transparent via-white/35 to-transparent blur-md mix-blend-screen opacity-80"
                        animate={{ x: ['-20%', '520%'] }}
                        transition={{ duration: isOverlay ? 3.4 : 3.8, repeat: Infinity, ease: 'linear' }}
                    />
                    {isOverlay && (
                        <motion.div
                            className="pointer-events-none absolute inset-0 rounded-full"
                            style={{ boxShadow: 'inset 0 0 10px rgba(255,255,255,0.12)' }}
                            animate={{ opacity: [0.35, 0.62, 0.35] }}
                            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                        />
                    )}
                </div>
            </div>
        </motion.div>
    );
}
