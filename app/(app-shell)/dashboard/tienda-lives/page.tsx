'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { 
    AlertTriangle, Store, Zap, ShoppingBag 
} from 'lucide-react';
import { LIVE_PACKAGES } from '@/lib/live/hours';

export default function TiendaLivesPage() {
    const [loading, setLoading] = useState(true);
    const [pocketCash, setPocketCash] = useState<{ amount: number, status: 'loading' | 'ok' | 'error', error?: string }>({ amount: 0, status: 'loading' });
    const [hoursStatus, setHoursStatus] = useState<any>(null);
    const [buying, setBuying] = useState<string | null>(null);

    // Estado real-time para live stream activo
    const [elapsedActive, setElapsedActive] = useState<number>(0);
    const [buyError, setBuyError] = useState('');
    const [buySuccess, setBuySuccess] = useState('');

    // Timer para cuenta regresiva en vivo
    useEffect(() => {
        if (!hoursStatus?.is_live) return;
        setElapsedActive(hoursStatus.active_session_secs || 0);

        const iv = setInterval(() => {
            setElapsedActive(prev => prev + 1);
        }, 1000);

        return () => clearInterval(iv);
    }, [hoursStatus?.is_live, hoursStatus?.active_session_secs]);

    useEffect(() => {
        fetchInitialData();
    }, []);

    const fetchInitialData = async () => {
        try {
            // Obtener token de sesión para autenticación
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (!token) {
                setPocketCash({ amount: 0, status: 'error', error: 'no_session' });
                setLoading(false);
                return;
            }

            const res = await fetch('/api/hours', {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
            });
            if (res.ok) {
                const data = await res.json();
                // pocket_cash es un objeto { amount, status, source } — verificar por tipo
                const pc = data.pocket_cash;
                if (pc && typeof pc === 'object' && 'status' in pc) {
                    setPocketCash(pc);
                } else if (typeof pc === 'number') {
                    setPocketCash({ amount: pc, status: 'ok' });
                } else {
                    setPocketCash({ amount: 0, status: 'error', error: 'no_data' });
                }
                setHoursStatus(data);
            } else {
                setPocketCash({ amount: 0, status: 'error', error: `http_${res.status}` });
            }
        } catch (e) {
            console.error('Error fetching tienda data:', e);
            setPocketCash({ amount: 0, status: 'error', error: 'network' });
        } finally {
            setLoading(false);
        }
    };

    const handleBuyPackage = async (pkgId: string) => {
        setBuying(pkgId); 
        setBuyError(''); 
        setBuySuccess('');
        
        try {
            // Obtener token de sesión para autenticación
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (!token) {
                setBuyError('Sesión expirada. Por favor recarga la página.');
                return;
            }

            const res = await fetch('/api/live/hours', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ package_id: pkgId }),
            });
            
            const data = await res.json();
            
            if (!res.ok) { 
                setBuyError(data.error || 'Error al procesar la compra'); 
                return; 
            }
            
            if (data.new_pocket_cash !== undefined) {
                setPocketCash({ amount: data.new_pocket_cash, status: 'ok' });
            }
            
            // Disparar evento global para que el Navbar actualice el saldo
            window.dispatchEvent(new CustomEvent('wallet-balance-updated', { 
                detail: { balance: data.new_pocket_cash } 
            }));
            
            // Re-fetch horas post-compra
            const { data: sessionData2 } = await supabase.auth.getSession();
            const token2 = sessionData2?.session?.access_token;
            if (token2) {
                const hRes = await fetch('/api/hours', { 
                    headers: { Authorization: `Bearer ${token2}` },
                    cache: 'no-store',
                });
                if (hRes.ok) {
                    const statusData = await hRes.json();
                    setHoursStatus(statusData);
                    setElapsedActive(statusData.active_session_secs || 0);
                }
            }
            
            setBuySuccess(`✅ +${fmtDynamicSecs(data.minutes_added * 60)} agregados a tu saldo de horas extra`);
        } catch (e: any) { 
            setBuyError(e.message || 'Error de conexión'); 
        } finally {
            setBuying(null);
        }
    };

    const fmtDynamicSecs = (totalSecs: number) => {
        if (totalSecs <= 0) return '0 min';
        const h = Math.floor(totalSecs / 3600);
        const m = Math.floor((totalSecs % 3600) / 60);
        const s = totalSecs % 60;
        
        if (h > 0) return `${h}h ${m}m ${s > 0 && hoursStatus?.is_live ? s + 's' : ''}`;
        return `${m}m ${hoursStatus?.is_live ? s + 's' : ''}`;
    };

    const getDynamicRemaining = () => {
        const baseFreeMins = hoursStatus?.free_mins_remaining_today || 0;
        const baseExtraMins = hoursStatus?.extra_mins_balance || 0;
        
        const baseFreeSecs = baseFreeMins * 60;
        const baseExtraSecs = baseExtraMins * 60;

        if (!hoursStatus?.is_live) {
            return { freeSecs: baseFreeSecs, extraSecs: baseExtraSecs, isConsumingExtra: false };
        }

        let free = baseFreeSecs;
        let extra = baseExtraSecs;
        let isConsumingExtra = false;

        if (elapsedActive > 0) {
            if (free >= elapsedActive) {
                free -= elapsedActive;
            } else {
                const overflow = elapsedActive - free;
                free = 0;
                extra = Math.max(0, extra - overflow);
                isConsumingExtra = true;
            }
        }
        return { freeSecs: free, extraSecs: extra, isConsumingExtra };
    };

    if (loading) {
        return (
            <div className="p-8 text-center text-gray-500">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent mx-auto mb-3" />
                Cargando tienda...
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto py-8 px-4">
            {/* ══ HEADER PREMIUM IDENTICO A GOPOCKET MAIN ══ */}
            <div className="relative rounded-2xl overflow-hidden mb-6" style={{ background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)' }}>
                <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, rgba(255,255,255,0.15) 0%, transparent 50%), radial-gradient(circle at 80% 50%, rgba(255,107,53,0.2) 0%, transparent 50%)' }} />
                <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6">
                    <div>
                        <h2 className="text-xl font-black text-white flex items-center gap-2">
                            🔥 Tienda de Horas Live
                        </h2>
                        <p className="text-sm text-gray-300 mt-1">Compra horas extra con PocketCash — <span className="text-orange-400 font-semibold">no caducan nunca</span></p>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl px-5 py-3 backdrop-blur-sm" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}>
                        <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #f59e0b, #f97316)' }}>
                            <span className="text-lg">💰</span>
                        </div>
                        <div>
                            <p className="text-[11px] text-gray-400 font-medium">Tu Saldo PocketCash</p>
                            {pocketCash.status === 'loading' ? (
                                <p className="text-sm font-bold text-gray-400 animate-pulse">Cargando...</p>
                            ) : pocketCash.status === 'error' ? (
                                <div className="flex items-center gap-2">
                                    <p className="text-xs font-bold text-red-400">Error</p>
                                    <button onClick={() => { setPocketCash({ ...pocketCash, status: 'loading' }); fetchInitialData(); }} className="text-[10px] bg-red-500/20 hover:bg-red-500/40 text-red-200 px-2 py-0.5 rounded-lg border border-red-500/30 transition-all">Reintentar</button>
                                </div>
                            ) : (
                                <p className="text-xl font-black text-white">${pocketCash.amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ══ ESTADO DE HORAS ══ */}
            {hoursStatus && (() => {
                const { freeSecs, extraSecs, isConsumingExtra } = getDynamicRemaining();
                
                return (
                    <div className="flex flex-col sm:flex-row gap-3 mb-6">
                        {/* Tarjeta Izquierda: Horas Gratuitas — Solo Plan Pro o Platinum */}
                        {hoursStatus.free_mins_daily > 0 && (() => {
                            const totalFree = hoursStatus.free_mins_daily * 60; // en segundos
                            const usedPct = totalFree > 0 ? Math.round(((totalFree - freeSecs) / totalFree) * 100) : 100;
                            const pct = Math.max(0, Math.min(100, 100 - usedPct)); // % restante
                            const radius = 22;
                            const circ = 2 * Math.PI * radius;
                            const dash = (pct / 100) * circ;
                            const isPulsing = hoursStatus.is_live && !isConsumingExtra && freeSecs > 0;

                            return (
                                <div className={`flex-1 flex items-center gap-4 rounded-2xl border p-4 transition-colors ${
                                    isPulsing ? 'border-green-400 bg-green-50 shadow-[0_0_15px_rgba(34,197,94,0.15)]' : 'border-green-200 bg-green-50'
                                }`}>
                                    <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center shrink-0">
                                        <svg className={`w-5 h-5 text-green-600 ${isPulsing ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                                        </svg>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-semibold mb-0.5" style={{ color: isPulsing ? '#15803d' : '#166534' }}>Horas gratuitas hoy</p>
                                        <p className="text-xl font-black text-green-800">{fmtDynamicSecs(freeSecs)}</p>
                                        <p className="text-[11px] text-green-600">de {Math.floor(totalFree/3600)}h {(totalFree%3600)/60}m disponibles · se renueva a medianoche</p>
                                    </div>
                                    {/* Circular progress */}
                                    <svg width="56" height="56" className="shrink-0 -rotate-90">
                                        <circle cx="28" cy="28" r={radius} fill="none" stroke="#bbf7d0" strokeWidth="4"/>
                                        <circle cx="28" cy="28" r={radius} fill="none" stroke="#16a34a" strokeWidth="4"
                                            strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
                                            style={{ transition: 'stroke-dasharray 1s linear' }}/>
                                        <text x="28" y="28" dominantBaseline="middle" textAnchor="middle"
                                            className="rotate-90" transform="rotate(90, 28, 28)"
                                            style={{ fontSize: '10px', fontWeight: 700, fill: '#16a34a' }}>
                                            {pct}%
                                        </text>
                                    </svg>
                                </div>
                            );
                        })()}

                        {/* Tarjeta Derecha: Horas Extra Compradas — Siempre visible */}
                        <div className={`flex-1 flex items-center gap-4 rounded-2xl border p-4 transition-colors ${
                            isConsumingExtra ? 'border-amber-400 bg-amber-50 shadow-[0_0_15px_rgba(245,158,11,0.15)]' : 'border-amber-200 bg-amber-50'
                        }`}>
                            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                                <Zap className={`w-5 h-5 text-amber-600 ${isConsumingExtra ? 'animate-pulse' : ''}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold mb-0.5" style={{ color: isConsumingExtra ? '#b45309' : '#b45309' }}>Horas extra compradas</p>
                                <p className="text-xl font-black text-amber-800">{fmtDynamicSecs(extraSecs)}</p>
                                <p className="text-[11px] text-amber-600">No caducan · se usan cuando se agoten las gratuitas</p>
                            </div>
                            <button
                                onClick={() => document.getElementById('paquetes-grid')?.scrollIntoView({ behavior: 'smooth' })}
                                className="shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-amber-700 hover:bg-amber-100 transition-all"
                            >
                                + Comprar
                            </button>
                        </div>
                    </div>
                );
            })()}

            {buySuccess && (
                <div className="my-3 rounded-xl bg-green-50 border border-green-200 p-3 text-green-800 text-sm flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
                    ✅ {buySuccess}
                    <button onClick={() => setBuySuccess('')} className="ml-auto text-green-400 hover:text-green-600">✕</button>
                </div>
            )}
            {buyError && (
                <div className="my-3 rounded-xl bg-red-50 border border-red-200 p-3 text-red-700 text-sm flex items-center gap-2 animate-in fade-in shake">
                    <AlertTriangle className="w-4 h-4 shrink-0" /> {buyError}
                    <button onClick={() => setBuyError('')} className="ml-auto text-red-400 hover:text-red-600">✕</button>
                </div>
            )}

            {/* GRID DE PAQUETES */}
            <div id="paquetes-grid" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-2">
                {LIVE_PACKAGES.map((pkg, idx) => {
                    const pricePerHour = (pkg.price_mxn / pkg.hours).toFixed(2);
                    const canAfford = pocketCash.status === 'ok' && pocketCash.amount >= pkg.price_mxn;
                    const isBest = pkg.id === 'h10' || pkg.id === 'h50';
                    const savings = pkg.hours >= 10 ? Math.round((1 - (pkg.price_mxn / pkg.hours) / 59) * 100) : 0;
                    
                    return (
                        <div
                            key={pkg.id}
                            className={`group relative flex flex-col rounded-2xl p-[2px] transition-all duration-300 ${buying ? 'opacity-50 pointer-events-none' : 'hover:scale-[1.03] hover:shadow-xl'}`}
                            style={{
                                animationDelay: `${idx * 60}ms`,
                                background: isBest
                                    ? 'linear-gradient(135deg, #f97316, #ef4444, #f97316)'
                                    : 'linear-gradient(135deg, #e5e7eb, #d1d5db)',
                            }}
                        >
                            {/* Inner card */}
                            <div className="flex flex-col flex-1 rounded-[14px] bg-white p-4 relative overflow-hidden">
                                {isBest && (
                                    <div className="absolute inset-0 opacity-[0.04]" style={{ background: 'radial-gradient(circle at 50% 0%, #f97316 0%, transparent 70%)' }} />
                                )}

                                {isBest && (
                                    <div className="absolute -top-0 -right-0">
                                        <div className="text-[9px] font-black text-white px-3 py-1 rounded-bl-xl" style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }}>
                                            ⭐ MEJOR PRECIO
                                        </div>
                                    </div>
                                )}

                                <div className="text-center mb-3 relative">
                                    <p className="text-4xl font-black" style={{ color: isBest ? '#ea580c' : '#111827' }}>
                                        {pkg.hours}<span className="text-lg font-bold text-gray-400">h</span>
                                    </p>
                                    <p className="text-[11px] text-gray-400 font-medium">${pricePerHour}/hora</p>
                                    {savings > 0 && (
                                        <span className="inline-block mt-1 text-[10px] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                                            Ahorra {savings}%
                                        </span>
                                    )}
                                </div>

                                <div className="mt-auto">
                                    <p className="text-center text-2xl font-black text-gray-900 mb-3">
                                        ${pkg.price_mxn.toLocaleString('es-MX')}
                                    </p>
                                    <button
                                        onClick={() => handleBuyPackage(pkg.id)}
                                        disabled={!!buying || !canAfford}
                                        className="w-full py-2.5 rounded-xl text-sm font-bold transition-all duration-300 relative overflow-hidden"
                                        style={
                                            !canAfford
                                                ? { background: '#f3f4f6', color: '#9ca3af' }
                                                : isBest
                                                    ? { background: 'linear-gradient(135deg, #f97316, #ef4444)', color: 'white', boxShadow: '0 4px 15px rgba(249,115,22,0.3)' }
                                                    : { background: 'linear-gradient(135deg, #111827, #374151)', color: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }
                                        }
                                    >
                                        {buying === pkg.id ? (
                                            <span className="flex items-center justify-center gap-2">
                                                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                Comprando...
                                            </span>
                                        ) : !canAfford ? 'Sin saldo' : '🔥 Comprar'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="text-center text-xs text-gray-400 mt-5">Las horas extra no caducan · 1 PocketCash = $1 MXN · Se descuentan después de las gratuitas</p>
        </div>
    );
}
