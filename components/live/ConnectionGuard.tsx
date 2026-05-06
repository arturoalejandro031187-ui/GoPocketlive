'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { WifiOff, RefreshCw, Clock, AlertTriangle, Wifi, Shield, ArrowLeft } from 'lucide-react';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

// ═══════════════════════════════════════════════════════════════════════════════
// ConnectionGuardOverlay — Standalone auto-reconnection overlay
// Renders as a fixed overlay on top of the page when connection is lost.
// Does NOT wrap or modify children — completely independent.
// ═══════════════════════════════════════════════════════════════════════════════

type ConnectionState =
    | 'connected'
    | 'reconnecting'    // Auto-retrying (0-30 retries, ~90s)
    | 'host_offline'    // Host went offline (PPV)
    | 'disconnected'    // All retries failed
    | 'ended';          // Live ended

const MAX_AUTO_RETRIES = 30;
const RETRY_INTERVAL_MS = 3000;
const HOST_OFFLINE_TIMEOUT_MS = 90_000;
/** En Windows/Chrome el evento `offline` a veces dispara sin pérdida real de red; esperar antes de tapar el live. */
const OFFLINE_DEBOUNCE_MS = 4000;

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

interface Props {
    sessionId: string;
    sessionStatus?: string | null;
    isPPV?: boolean;
    ticketPrice?: number;
    hostName?: string;
}

export function ConnectionGuardOverlay({
    sessionId,
    sessionStatus,
    isPPV = false,
    ticketPrice = 0,
    hostName = 'El host',
}: Props) {
    const [connState, setConnState] = useState<ConnectionState>('connected');
    const [retryCount, setRetryCount] = useState(0);
    const [isOnline, setIsOnline] = useState(true);
    const [showRefundNotice, setShowRefundNotice] = useState(false);
    const [refundCountdown, setRefundCountdown] = useState(300);
    const [manualRetrying, setManualRetrying] = useState(false);
    const [justReconnected, setJustReconnected] = useState(false);

    const retryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const hostLastSeen = useRef(Date.now());
    const connStateRef = useRef<ConnectionState>(connState);
    const offlineDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        connStateRef.current = connState;
    }, [connState]);

    // ── Auto-reconnect loop ──────────────────────────────────────────────────
    const startAutoReconnect = useCallback(() => {
        if (retryTimerRef.current) clearInterval(retryTimerRef.current);
        let count = 0;

        retryTimerRef.current = setInterval(async () => {
            count++;
            setRetryCount(count);

            if (count >= MAX_AUTO_RETRIES) {
                if (retryTimerRef.current) clearInterval(retryTimerRef.current);
                setConnState('disconnected');
                return;
            }

            try {
                const res = await fetchWithTimeout(`/api/live?status=all`, {}, 5000);
                if (res.ok) {
                    const data = await res.json();
                    const found = data.sessions?.find((s: any) => s.id === sessionId);

                    if (found && found.status === 'live') {
                        // Reconnected!
                        if (retryTimerRef.current) clearInterval(retryTimerRef.current);
                        setConnState('connected');
                        setRetryCount(0);
                        hostLastSeen.current = Date.now();
                        // Show "reconnected" toast briefly
                        setJustReconnected(true);
                        setTimeout(() => setJustReconnected(false), 3000);
                    } else if (found && found.status === 'ended') {
                        if (retryTimerRef.current) clearInterval(retryTimerRef.current);
                        setConnState('ended');
                    }
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_connection_guard_reconnect_error' });
            }
        }, RETRY_INTERVAL_MS);
    }, [sessionId]);

    // ── Browser online/offline (debounce: evita overlay en PCs con "offline" espurio) ──
    useEffect(() => {
        const handleOnline = () => {
            if (offlineDebounceRef.current) {
                clearTimeout(offlineDebounceRef.current);
                offlineDebounceRef.current = null;
            }
            setIsOnline(true);
            const cs = connStateRef.current;
            if (cs === 'reconnecting' || cs === 'disconnected') {
                startAutoReconnect();
            }
        };
        const handleOffline = () => {
            setIsOnline(false);
            if (offlineDebounceRef.current) clearTimeout(offlineDebounceRef.current);
            offlineDebounceRef.current = setTimeout(() => {
                offlineDebounceRef.current = null;
                if (typeof navigator !== 'undefined' && navigator.onLine) return;
                if (connStateRef.current !== 'connected') return;
                setConnState('reconnecting');
                setRetryCount(0);
                startAutoReconnect();
            }, OFFLINE_DEBOUNCE_MS);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            if (offlineDebounceRef.current) {
                clearTimeout(offlineDebounceRef.current);
                offlineDebounceRef.current = null;
            }
        };
    }, [startAutoReconnect]);

    // ── Watch session status (live ended externally) ─────────────────────────
    useEffect(() => {
        if (sessionStatus === 'ended') {
            setConnState('ended');
            if (retryTimerRef.current) clearInterval(retryTimerRef.current);
        }
    }, [sessionStatus]);

    // ── Host presence monitor (PPV only) ─────────────────────────────────────
    useEffect(() => {
        if (!isPPV) return;

        const interval = setInterval(async () => {
            try {
                const res = await fetchWithTimeout(`/api/live?status=all`, {}, 5000);
                if (res.ok) {
                    const data = await res.json();
                    const found = data.sessions?.find((s: any) => s.id === sessionId);
                    if (found && found.status === 'live') {
                        hostLastSeen.current = Date.now();
                    } else if (Date.now() - hostLastSeen.current > HOST_OFFLINE_TIMEOUT_MS) {
                        setConnState('host_offline');
                        setShowRefundNotice(true);
                    }
                }
            } catch {
                logClientUiIssue({ eventType: 'ui_connection_guard_host_check_error' });
            }
        }, 15_000);

        return () => clearInterval(interval);
    }, [isPPV, sessionId]);

    // ── Refund countdown (PPV) ───────────────────────────────────────────────
    useEffect(() => {
        if (!showRefundNotice || refundCountdown <= 0) return;
        const t = setInterval(() => {
            setRefundCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(t);
                    triggerRefund();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(t);
    }, [showRefundNotice, refundCountdown]);

    const triggerRefund = async () => {
        try {
            const { supabase } = await import('@/lib/supabase/client');
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) return;
            await fetchWithTimeout('/api/live/refund', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ session_id: sessionId, reason: 'host_no_show' }),
            });
        } catch {
            logClientUiIssue({ eventType: 'ui_connection_guard_refund_error' });
        }
    };

    // ── Manual retry ─────────────────────────────────────────────────────────
    const manualRetry = async () => {
        setManualRetrying(true);
        try {
            const res = await fetchWithTimeout(`/api/live?status=all`, {}, 8000);
            if (res.ok) {
                const data = await res.json();
                const found = data.sessions?.find((s: any) => s.id === sessionId);
                if (found && found.status === 'live') {
                    window.location.reload();
                    return;
                } else if (found && found.status === 'ended') {
                    setConnState('ended');
                } else {
                    setConnState('disconnected');
                }
            } else {
                setConnState('reconnecting');
                setRetryCount(0);
                startAutoReconnect();
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_connection_guard_manual_retry_error' });
            setConnState('reconnecting');
            setRetryCount(0);
            startAutoReconnect();
        } finally {
            setManualRetrying(false);
        }
    };

    // ── Cleanup ──────────────────────────────────────────────────────────────
    useEffect(() => {
        return () => { if (retryTimerRef.current) clearInterval(retryTimerRef.current); };
    }, []);

    const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // ── "Reconnected" toast ──────────────────────────────────────────────────
    if (justReconnected) {
        return (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] animate-bounce">
                <div className="bg-green-600 text-white text-sm font-bold px-4 py-2 rounded-xl flex items-center gap-2 shadow-2xl">
                    <Wifi className="w-4 h-4" /> ¡Reconectado!
                </div>
            </div>
        );
    }

    // ── Nothing to show ──────────────────────────────────────────────────────
    if (connState === 'connected') return null;

    // ── Overlay ──────────────────────────────────────────────────────────────
    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md">
            <div className="max-w-sm w-full mx-4">
                {connState === 'reconnecting' && (
                    <div className="bg-[#1a1b1e] border border-white/10 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
                        <div className="w-16 h-16 mx-auto rounded-full bg-yellow-500/20 flex items-center justify-center">
                            <RefreshCw className="w-8 h-8 text-yellow-400 animate-spin" />
                        </div>
                        <h2 className="text-white text-lg font-bold">Reconectando...</h2>
                        <p className="text-gray-400 text-sm">
                            {isOnline ? 'Restableciendo conexión con el servidor' : 'Esperando conexión a internet'}
                        </p>
                        <div className="bg-white/5 rounded-xl p-3">
                            <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                                <span>Intento {retryCount}/{MAX_AUTO_RETRIES}</span>
                                <span>{Math.round(((MAX_AUTO_RETRIES - retryCount) * RETRY_INTERVAL_MS) / 1000)}s</span>
                            </div>
                            <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-yellow-500 to-amber-500 rounded-full transition-all duration-300"
                                    style={{ width: `${(retryCount / MAX_AUTO_RETRIES) * 100}%` }} />
                            </div>
                        </div>
                        <p className="text-gray-600 text-[10px]">No te preocupes — volverás al live automáticamente</p>
                    </div>
                )}

                {connState === 'disconnected' && (
                    <div className="bg-[#1a1b1e] border border-white/10 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
                        <div className="w-16 h-16 mx-auto rounded-full bg-red-500/20 flex items-center justify-center">
                            <WifiOff className="w-8 h-8 text-red-400" />
                        </div>
                        <h2 className="text-white text-lg font-bold">Sin conexión</h2>
                        <p className="text-gray-400 text-sm">No pudimos restablecer la conexión automáticamente.</p>
                        <button onClick={manualRetry} disabled={manualRetrying}
                            className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                            {manualRetrying
                                ? <><RefreshCw className="w-4 h-4 animate-spin" /> Reintentando...</>
                                : <><Wifi className="w-4 h-4" /> Reintentar conexión</>}
                        </button>
                        <a href="/live" className="flex items-center justify-center gap-1 text-gray-500 text-xs hover:text-white transition-colors">
                            <ArrowLeft className="w-3 h-3" /> Volver a los lives
                        </a>
                    </div>
                )}

                {connState === 'host_offline' && (
                    <div className="bg-[#1a1b1e] border border-white/10 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
                        <div className="w-16 h-16 mx-auto rounded-full bg-amber-500/20 flex items-center justify-center">
                            <AlertTriangle className="w-8 h-8 text-amber-400" />
                        </div>
                        <h2 className="text-white text-lg font-bold">{hostName} perdió conexión</h2>
                        <p className="text-gray-400 text-sm">El host se desconectó. Esperando a que regrese...</p>
                        {isPPV && showRefundNotice && (
                            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                                <div className="flex items-center gap-2 justify-center">
                                    <Shield className="w-4 h-4 text-emerald-400" />
                                    <span className="text-emerald-400 text-xs font-bold">Garantía GoPocket</span>
                                </div>
                                <p className="text-emerald-300 text-[11px]">
                                    Si el host no regresa, recibirás reembolso automático de
                                    <strong className="text-white"> ${ticketPrice?.toLocaleString('es-MX')}</strong> a tu PocketCash.
                                </p>
                                <div className="flex items-center justify-center gap-1.5 text-amber-400">
                                    <Clock className="w-3 h-3" />
                                    <span className="text-xs font-mono font-bold">{formatTime(refundCountdown)}</span>
                                    <span className="text-[10px] text-gray-500">para reembolso</span>
                                </div>
                            </div>
                        )}
                        <div className="flex gap-2">
                            <button onClick={manualRetry}
                                className="flex-1 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs transition-all">Esperar</button>
                            <a href="/live" className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold rounded-xl text-xs text-center transition-all">Salir</a>
                        </div>
                    </div>
                )}

                {connState === 'ended' && (
                    <div className="bg-[#1a1b1e] border border-white/10 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
                        <div className="w-16 h-16 mx-auto rounded-full bg-gray-500/20 flex items-center justify-center">
                            <Clock className="w-8 h-8 text-gray-400" />
                        </div>
                        <h2 className="text-white text-lg font-bold">Este Live ha terminado</h2>
                        <p className="text-gray-400 text-sm">La transmisión finalizó. ¡Gracias por vernos!</p>
                        <a href="/live" className="block w-full py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-sm text-center transition-all">
                            Ver más Lives
                        </a>
                    </div>
                )}
            </div>
        </div>
    );
}
