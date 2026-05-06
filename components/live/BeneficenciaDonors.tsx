'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crown, Sparkles, Trophy } from 'lucide-react';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

export type GiftRow = {
    id: string;
    userId?: string;
    user: string;
    /** Ciudad / estado (perfil) para vista espectador beneficencia */
    userLocation?: string | null;
    avatar?: string | null;
    gift: string;
    emoji: string;
    price: number;
    message?: string | null;
    time: string;
};

/** Donador agregado: emoji del regalo de mayor monto (solo host / montos visibles). */
export type DonorAggregateRow = {
    userId?: string;
    user: string;
    userLocation?: string | null;
    avatar?: string | null;
    total: number;
    count: number;
    leadEmoji: string;
};

/** ~5 MXN por ícono visible: escala aproximada sin revelar monto exacto (solo host). */
const MXN_PER_VISIBLE_ICON = 5;
const MAX_VISIBLE_ICONS = 32;

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export function iconCountFromMxn(mxn: number): number {
    const p = Number(mxn) || 0;
    const raw = Math.ceil(p / MXN_PER_VISIBLE_ICON);
    return Math.max(1, Math.min(MAX_VISIBLE_ICONS, raw || 1));
}

export function DonorAmountDisplay({
    hideAmounts,
    emoji,
    amountMxn,
    /** Perfil: ciudad, estado, etc. Vista espectador beneficencia (sin montos ni rejilla de emojis). */
    location,
    className,
}: {
    hideAmounts: boolean;
    emoji: string;
    amountMxn: number;
    location?: string | null;
    className?: string;
}) {
    if (!hideAmounts) {
        return <span className={className}>${Number(amountMxn).toLocaleString('es-MX')}</span>;
    }
    const layoutClass = (className ?? '')
        .replace(/\btext-emerald-[a-z0-9]+(?:\/\d+)?\b/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    const loc = typeof location === 'string' ? location.trim() : '';
    return (
        <div
            className={`${layoutClass} text-right min-w-0 max-w-[min(220px,50vw)]`.trim()}
            aria-label="Ubicación del donador"
        >
            {loc ? (
                <p className="text-[9px] sm:text-[10px] font-semibold text-sky-200/95 leading-snug break-words">{loc}</p>
            ) : (
                <p className="text-[9px] text-white/40 italic leading-snug">Sin ubicación en perfil</p>
            )}
        </div>
    );
}

export function aggregateDonorsByTotal(gifts: GiftRow[]): DonorAggregateRow[] {
    type Acc = DonorAggregateRow & { maxGift: number };
    const m = new Map<string, Acc>();
    for (const g of gifts) {
        const uid = (g.userId || '').trim();
        const nameNorm = ((g.user || 'Anónimo').trim() || 'Anónimo').toLowerCase();
        const k = uid || nameNorm;
        const p = Number(g.price) || 0;
        const em = (g.emoji && g.emoji.trim()) ? g.emoji : '🎁';
        const prev = m.get(k);
        const loc = (g.userLocation && String(g.userLocation).trim()) || null;
        if (!prev) {
            m.set(k, {
                userId: uid || undefined,
                user: g.user || 'Anónimo',
                userLocation: loc,
                avatar: g.avatar ?? undefined,
                total: p,
                count: 1,
                leadEmoji: em,
                maxGift: p,
            });
        } else {
            prev.total += p;
            prev.count += 1;
            if (g.avatar) prev.avatar = g.avatar;
            if (p >= prev.maxGift) {
                prev.maxGift = p;
                prev.leadEmoji = em;
            }
            if (g.user && prev.user === 'Anónimo') prev.user = g.user;
            if (uid && !prev.userId) prev.userId = uid;
            if (!prev.userLocation && loc) prev.userLocation = loc;
        }
    }
    return [...m.values()]
        .map(({ maxGift: _m, ...row }) => row)
        .sort((a, b) => b.total - a.total);
}

/** Total donado en la sesión para un usuario (prioriza `userId`; si no hay fila, compara nombre mostrado). Solo para paneles del host. */
export function getDonorTotalMxn(gifts: GiftRow[], userId: string, displayName?: string | null): number {
    const ledger = aggregateDonorsByTotal(gifts);
    const uid = (userId || '').trim();
    if (uid) {
        const byId = ledger.find((d) => d.userId === uid);
        if (byId) return byId.total;
    }
    const n = (displayName || '').trim().toLowerCase();
    if (!n) return 0;
    return ledger.find((d) => (d.user || '').trim().toLowerCase() === n)?.total ?? 0;
}

export function useLiveSessionGifts(sessionId: string) {
    const [gifts, setGifts] = useState<GiftRow[]>([]);

    const refresh = useCallback(async () => {
        if (!sessionId) return;
        try {
            const res = await fetchWithTimeout(`/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
            const data = await res.json();
            if (Array.isArray(data?.gifts)) {
                setGifts(
                    data.gifts.map((g: Record<string, unknown>) => ({
                        id: String(g.id ?? ''),
                        userId: g.userId ? String(g.userId) : undefined,
                        user: String(g.user ?? 'Anónimo'),
                        userLocation:
                            typeof g.userLocation === 'string' && g.userLocation.trim()
                                ? g.userLocation.trim()
                                : null,
                        avatar: (g.avatar as string | null | undefined) ?? null,
                        gift: String(g.gift ?? ''),
                        emoji: String(g.emoji ?? '🎁'),
                        price: Number(g.price) || 0,
                        message: (g.message as string | null | undefined) ?? null,
                        time: String(g.time ?? ''),
                    }))
                );
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_beneficencia_donors_load_error' });
        }
    }, [sessionId]);

    useEffect(() => {
        void refresh();
        const poll = setInterval(() => void refresh(), 2500);
        const ch = supabaseLiveBrowser
            .channel(`benef-donors:${sessionId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'live_gift_events', filter: `session_id=eq.${sessionId}` },
                () => {
                    void refresh();
                }
            )
            .subscribe();
        return () => {
            clearInterval(poll);
            supabaseLiveBrowser.removeChannel(ch);
        };
    }, [sessionId, refresh]);

    return gifts;
}

function fmtTime(iso: string) {
    try {
        return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

const podiumOrder = [
    { rank: 2, idx: 1, h: 'h-14', scale: 0.92 },
    { rank: 1, idx: 0, h: 'h-[4.5rem]', scale: 1 },
    { rank: 3, idx: 2, h: 'h-12', scale: 0.88 },
] as const;

export function BeneficenciaTopDonorsStrip({
    sessionId,
    variant = 'overlay',
    /** Espectador: sin montos; nombre + ubicación (perfil), sin rejilla de emojis */
    hideAmounts = false,
}: {
    sessionId: string;
    /** overlay: flotante sobre vídeo; sidebar: panel lateral beneficencia */
    variant?: 'overlay' | 'sidebar';
    hideAmounts?: boolean;
}) {
    const gifts = useLiveSessionGifts(sessionId);
    const ranked = useMemo(() => aggregateDonorsByTotal(gifts), [gifts]);
    const isSidebar = variant === 'sidebar';

    return (
        <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`w-full rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-950/80 via-black/75 to-rose-950/50 backdrop-blur-xl shadow-[0_0_24px_rgba(245,158,11,0.12)] ${
                isSidebar
                    ? 'pointer-events-auto max-w-none px-3 py-3 sm:px-4'
                    : 'pointer-events-none max-w-[560px] px-3 py-2'
            }`}
        >
            <p className="text-[9px] font-black text-amber-200/90 uppercase tracking-[0.2em] mb-1.5 flex items-center justify-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                Top 3 donadores
            </p>
            <div className="flex items-end justify-center gap-2 min-h-[5.5rem]">
                {ranked.length === 0 ? (
                    <p className="text-[10px] text-white/45 font-medium py-4">Aún no hay donativos — sé el primero 💝</p>
                ) : (
                    podiumOrder.map(({ rank, idx, h, scale }) => {
                        const d = ranked[idx];
                        const isFirst = rank === 1;
                        return (
                            <motion.div
                                key={`slot-${rank}`}
                                layout
                                className="flex flex-col items-center flex-1 max-w-[33%]"
                                animate={{ scale }}
                                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                            >
                                <AnimatePresence mode="popLayout">
                                    {d ? (
                                        <motion.div
                                            key={d.user}
                                            layout
                                            initial={{ opacity: 0, y: 12 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ layout: { type: 'spring', stiffness: 400, damping: 30 } }}
                                            className={`w-full rounded-xl border flex flex-col items-center justify-end overflow-hidden ${
                                                isFirst
                                                    ? 'border-amber-400/50 bg-gradient-to-b from-amber-500/25 to-black/40 shadow-[0_0_20px_rgba(251,191,36,0.4)]'
                                                    : 'border-white/10 bg-white/5'
                                            }`}
                                        >
                                            <div className={`w-full ${h} flex flex-col items-center justify-center px-1 pt-1`}>
                                                {isFirst && (
                                                    <motion.div
                                                        animate={{ y: [0, -3, 0], rotate: [-4, 4, -4] }}
                                                        transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                                                        className="mb-0.5"
                                                    >
                                                        <Crown className="w-5 h-5 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
                                                    </motion.div>
                                                )}
                                                {!isFirst && rank === 2 && <Trophy className="w-4 h-4 text-slate-300 mb-0.5" />}
                                                {!isFirst && rank === 3 && <Trophy className="w-4 h-4 text-amber-700 mb-0.5" />}
                                                <p
                                                    className={`text-[9px] font-black text-white text-center w-full px-0.5 ${
                                                        hideAmounts ? 'line-clamp-2 break-words leading-snug' : 'truncate'
                                                    }`}
                                                >
                                                    {d.user}
                                                </p>
                                                <DonorAmountDisplay
                                                    hideAmounts={hideAmounts}
                                                    emoji={d.leadEmoji}
                                                    amountMxn={d.total}
                                                    location={d.userLocation}
                                                    className="text-[10px] font-black text-emerald-400 tabular-nums text-center justify-center w-full"
                                                />
                                            </div>
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key={`empty-${rank}`}
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            className={`w-full ${h} rounded-xl border border-dashed border-white/10 bg-black/20 flex items-center justify-center`}
                                        >
                                            <span className="text-[9px] text-white/25 font-bold">#{rank}</span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                        );
                    })
                )}
            </div>
        </motion.div>
    );
}

type LeaderboardLayout = 'full' | 'mobile';

export function BeneficenciaDonorsLeaderboard({
    sessionId,
    layout = 'full',
    hideAmounts = false,
}: {
    sessionId: string;
    layout?: LeaderboardLayout;
    hideAmounts?: boolean;
}) {
    const gifts = useLiveSessionGifts(sessionId);
    const ranked = useMemo(() => aggregateDonorsByTotal(gifts), [gifts]);
    const top3 = ranked.slice(0, 3);
    const totalRaised = useMemo(() => gifts.reduce((s, g) => s + (Number(g.price) || 0), 0), [gifts]);

    const bigPodium = [
        { place: 2, donor: top3[1], bar: 'h-24', w: 'flex-1' },
        { place: 1, donor: top3[0], bar: 'h-36', w: 'flex-1' },
        { place: 3, donor: top3[2], bar: 'h-20', w: 'flex-1' },
    ] as const;

    const rankListMax = layout === 'mobile' ? 'max-h-[min(220px,32vh)]' : 'max-h-[min(280px,40vh)]';
    const recentMax = layout === 'mobile' ? 'max-h-[min(200px,30vh)]' : 'max-h-[min(240px,35vh)]';

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h4 className="text-white text-xs font-black flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    Historial de donadores
                </h4>
                <div className="flex items-center gap-2 shrink-0">
                    {hideAmounts ? (
                        <span className="text-[10px] font-black text-rose-300/90 uppercase tracking-wide">Gracias por apoyar</span>
                    ) : (
                        <span className="text-emerald-400 text-[11px] font-black tabular-nums">${totalRaised.toLocaleString('es-MX')}</span>
                    )}
                    <span className="bg-rose-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse">LIVE</span>
                </div>
            </div>

            {top3.length === 0 ? (
                <p className="text-gray-500 text-xs text-center py-6">Aún no hay donaciones en esta transmisión.</p>
            ) : (
                <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-b from-amber-950/30 to-black/40 p-3">
                    <p className="text-[9px] font-black text-amber-200/80 uppercase tracking-widest text-center mb-3">Podio</p>
                    <div className="flex items-end justify-center gap-2 sm:gap-3">
                        {bigPodium.map(({ place, donor, bar, w }) => (
                            <motion.div
                                key={place}
                                layout
                                className={`${w} flex flex-col items-center max-w-[32%]`}
                                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                            >
                                {donor ? (
                                    <>
                                        {place === 1 && (
                                            <motion.div animate={{ y: [0, -4, 0] }} transition={{ duration: 2.2, repeat: Infinity }} className="mb-1">
                                                <Crown className="w-7 h-7 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]" />
                                            </motion.div>
                                        )}
                                        <motion.div
                                            layout
                                            className={`w-full ${bar} rounded-t-xl border flex flex-col items-center justify-end pb-2 px-1 ${
                                                place === 1
                                                    ? 'border-amber-400/60 bg-gradient-to-t from-amber-600/40 to-amber-400/10 shadow-[0_0_20px_rgba(251,191,36,0.25)]'
                                                    : place === 2
                                                      ? 'border-slate-400/40 bg-gradient-to-t from-slate-600/35 to-slate-400/10'
                                                      : 'border-amber-800/50 bg-gradient-to-t from-amber-900/40 to-amber-700/10'
                                            }`}
                                            animate={place === 1 ? { scale: [1, 1.02, 1] } : {}}
                                            transition={place === 1 ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } : {}}
                                        >
                                            <span className="text-[10px] font-black text-white/80 mb-1">#{place}</span>
                                            <p
                                                className={`text-[11px] font-bold text-white text-center w-full ${
                                                    hideAmounts ? 'line-clamp-2 break-words leading-snug' : 'truncate'
                                                }`}
                                            >
                                                {donor.user}
                                            </p>
                                            <DonorAmountDisplay
                                                hideAmounts={hideAmounts}
                                                emoji={donor.leadEmoji}
                                                amountMxn={donor.total}
                                                location={donor.userLocation}
                                                className="text-xs font-black text-emerald-400 tabular-nums"
                                            />
                                        </motion.div>
                                    </>
                                ) : (
                                    <div className={`w-full ${bar} rounded-t-xl border border-dashed border-white/15 bg-black/20 flex items-center justify-center`}>
                                        <span className="text-[10px] text-white/30">#{place}</span>
                                    </div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                </div>
            )}

            <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-2">Ranking por monto</p>
                {ranked.length === 0 ? (
                    <p className="text-gray-600 text-xs text-center py-2">—</p>
                ) : (
                    <ul className={`space-y-2 ${rankListMax} overflow-y-auto live-scroll pr-1`}>
                        {ranked.map((d, i) => (
                            <motion.li
                                key={d.user}
                                layout
                                initial={false}
                                animate={{ opacity: 1 }}
                                className="flex items-center gap-3 bg-white/5 rounded-xl px-3 py-2 border border-white/5"
                            >
                                <span
                                    className={`text-[11px] font-black w-6 shrink-0 tabular-nums ${
                                        i === 0 ? 'text-amber-400' : i === 1 ? 'text-slate-300' : i === 2 ? 'text-amber-700' : 'text-gray-500'
                                    }`}
                                >
                                    {i + 1}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <p
                                        className={`text-white text-xs font-bold ${hideAmounts ? 'line-clamp-2 break-words leading-snug' : 'truncate'}`}
                                    >
                                        {d.user}
                                    </p>
                                    {hideAmounts ? (
                                        <p className="text-[9px] text-sky-200/85 mt-0.5 line-clamp-2 break-words leading-snug">
                                            {d.userLocation?.trim() || 'Sin ubicación en perfil'}
                                        </p>
                                    ) : (
                                        <p className="text-[9px] text-gray-500">
                                            {d.count} donación{d.count !== 1 ? 'es' : ''}
                                        </p>
                                    )}
                                </div>
                                {!hideAmounts && (
                                    <DonorAmountDisplay
                                        hideAmounts={false}
                                        emoji={d.leadEmoji}
                                        amountMxn={d.total}
                                        className="text-emerald-400 text-xs font-black tabular-nums shrink-0"
                                    />
                                )}
                            </motion.li>
                        ))}
                    </ul>
                )}
            </div>

            <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-2">Actividad reciente</p>
                {gifts.length === 0 ? (
                    <p className="text-gray-600 text-xs text-center py-2">Sin movimientos aún</p>
                ) : (
                    <ul className={`space-y-2 ${recentMax} overflow-y-auto live-scroll pr-1`}>
                        {gifts.map((g) => (
                            <li key={g.id} className="bg-white/[0.04] rounded-xl p-2.5 border border-white/5">
                                {hideAmounts ? (
                                    <div className="min-w-0 space-y-1">
                                        <p className="text-white text-[11px] font-bold leading-snug break-words">{g.user}</p>
                                        <p className="text-[9px] text-sky-200/90 leading-snug break-words">
                                            {g.userLocation?.trim() || 'Sin ubicación en perfil'}
                                        </p>
                                        {g.time && (
                                            <p className="text-[9px] text-gray-600">{fmtTime(g.time)}</p>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <span className="text-lg shrink-0">{g.emoji || '🎁'}</span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-white text-[11px] font-bold truncate">{g.user}</p>
                                                <p className="text-[9px] text-gray-500 truncate">
                                                    {g.gift}
                                                    {g.time && <span className="ml-1 text-gray-600">{fmtTime(g.time)}</span>}
                                                </p>
                                            </div>
                                            <DonorAmountDisplay
                                                hideAmounts={false}
                                                emoji={g.emoji || '🎁'}
                                                amountMxn={Number(g.price)}
                                                className="text-emerald-400 text-[11px] font-black shrink-0"
                                            />
                                        </div>
                                        {g.message && (
                                            <p className="text-[9px] text-amber-200/80 mt-1.5 italic truncate">&quot;{g.message}&quot;</p>
                                        )}
                                    </>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
