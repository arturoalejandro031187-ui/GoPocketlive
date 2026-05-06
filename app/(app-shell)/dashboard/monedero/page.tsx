'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import {
    DollarSign,
    Wallet,
    ArrowUpRight,
    Clock,
    CheckCircle,
    Shield,
    AlertTriangle,
    TrendingUp,
    Gift,
    ChevronLeft,
    ChevronRight,
    Loader2,
} from 'lucide-react';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';
import { GoCoinSVG } from '@/components/gocoins/GoCoinSVG';

type MonederoApiRow = {
    id: string;
    amount: number;
    type: string;
    description?: string;
    created_at: string;
};

function parseBridgeConfiguredFlag(v: unknown): boolean | null {
    if (typeof v === 'boolean') return v;
    if (v === 'true' || v === true) return true;
    if (v === 'false' || v === false) return false;
    return null;
}

export default function MonederoPage() {
    const [balance, setBalance] = useState(0);
    const [available, setAvailable] = useState(0);
    const [held, setHeld] = useState(0);
    const [gocoinsBalance, setGocoinsBalance] = useState(0);
    const [withdrawals, setWithdrawals] = useState<any[]>([]);
    const [txPage, setTxPage] = useState(1);
    const [totalTxPages, setTotalTxPages] = useState(1);
    const [totalTxCount, setTotalTxCount] = useState(0);
    const [canReleaseGifts, setCanReleaseGifts] = useState(false);
    const [isContentCreator, setIsContentCreator] = useState(false);
    const [releasingGifts, setReleasingGifts] = useState(false);
    const [loading, setLoading] = useState(true);
    const [dataSource, setDataSource] = useState<'pocketcash' | 'live' | null>(null);
    /** null = API antigua sin campo; false = sin URL en servidor; true = URL definida */
    const [bridgeConfigured, setBridgeConfigured] = useState<boolean | null>(null);
    const [pocketcashFallbackReason, setPocketcashFallbackReason] = useState<string | null>(null);
    /** Si /api/dashboard/monedero falla (401/500), mostramos el motivo real en lugar del aviso genérico */
    const [monederoLoadError, setMonederoLoadError] = useState<string | null>(null);

    const [menuUserId, setMenuUserId] = useState<string | null>(null);
    const { gate: adminMenuGate } = usePlatformAdminMenuAccess(menuUserId);
    const canMonederoAdminView = Boolean(
        adminMenuGate &&
            (adminMenuGate.hasFullPlatformAdmin || adminMenuGate.staffMenuKeys.includes('admin_monedero')),
    );
    const [showMaster, setShowMaster] = useState(false);
    const [masterWallet, setMasterWallet] = useState<any>(null);

    const loadPersonalMonedero = useCallback(async (page: number = 1) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) {
            setLoading(false);
            return;
        }

        const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
        const res = await fetch(`/api/dashboard/monedero?${qs}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));

        if (!res.ok || !json?.ok) {
            console.error('[monedero]', json);
            const errMsg =
                (json && typeof json.error === 'string' && json.error) ||
                (res.status === 401
                    ? 'Sesión no válida o expirada. Cierra sesión y vuelve a entrar.'
                    : `Error del servidor (${res.status}).`);
            setMonederoLoadError(errMsg);
            setDataSource('live');
            setBridgeConfigured(null);
            setPocketcashFallbackReason(null);
            setBalance(0);
            setAvailable(0);
            setHeld(0);
            setGocoinsBalance(0);
            setWithdrawals([]);
            return;
        }

        setMonederoLoadError(null);
        const src = json.source === 'pocketcash' ? 'pocketcash' : 'live';
        setDataSource(src);
        let bc = parseBridgeConfiguredFlag(json.bridge_configured);
        if (bc === null) {
            if (src === 'pocketcash') bc = true;
            else if (src === 'live') bc = false;
        }
        setBridgeConfigured(bc);
        setPocketcashFallbackReason(json.pocketcash_fallback_reason || null);
        const bal = Number(json.balance) || 0;
        setBalance(bal);
        setAvailable(typeof json.available === 'number' && !Number.isNaN(json.available) ? json.available : bal);
        setHeld(Number(json.held ?? json.gift_held) || 0);
        setGocoinsBalance(Number(json.gocoins_balance) || 0);
        setCanReleaseGifts(Boolean(json.can_release_gifts));
        setIsContentCreator(Boolean(json.is_content_creator));
        setTxPage(Number(json.page) || page);
        setTotalTxPages(Number(json.total_pages) || 1);
        setTotalTxCount(Number(json.total_transactions) || 0);
        const rows: MonederoApiRow[] = Array.isArray(json.transactions) ? json.transactions : [];
        setWithdrawals(
            rows.map((w) => ({
                ...w,
                description: w.description || w.type,
            }))
        );
    }, []);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) {
                setLoading(false);
                return;
            }

            setMenuUserId(userData.user.id);

            const { data: adminRow } = await supabaseLiveBrowser
                .from('admin_users')
                .select('role')
                .eq('user_id', userData.user.id)
                .maybeSingle();

            if (!showMaster) {
                await loadPersonalMonedero(1);
                setTxPage(1);
            } else if (adminRow) {
                const { data: settings } = await supabaseLiveBrowser.from('app_settings').select('master_account_id').single();
                const masterId = settings?.master_account_id;
                if (masterId) {
                    const { data: mWallet } = await supabaseLiveBrowser
                        .from('wallets')
                        .select('balance, available_balance')
                        .eq('user_id', masterId)
                        .maybeSingle();
                    setMasterWallet(mWallet);
                }
                const { data: txns } = await supabaseLiveBrowser
                    .from('wallet_transactions')
                    .select('*')
                    .eq('user_id', masterId || userData.user.id)
                    .in('type', [
                        'withdrawal',
                        'release',
                        'escrow_release',
                        'gift_sent',
                        'gift_received',
                        'platform_fee',
                        'subscription',
                        'subscription_income',
                        'platform_gain',
                        'topup',
                        'purchase',
                    ])
                    .order('created_at', { ascending: false })
                    .limit(50);
                setWithdrawals(txns || []);
                setDataSource(null);
                setBridgeConfigured(null);
                setPocketcashFallbackReason(null);
            }

            setLoading(false);
        };
        void load();
    }, [showMaster, loadPersonalMonedero]);

    const goTxPage = async (next: number) => {
        const p = Math.max(1, Math.min(next, totalTxPages));
        setTxPage(p);
        await loadPersonalMonedero(p);
    };

    const handleReleaseGiftsToAvailable = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        setReleasingGifts(true);
        try {
            const res = await fetch('/api/wallet/gifts/release-to-available', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(typeof json.error === 'string' ? json.error : 'No se pudo liberar regalos');
                return;
            }
            await loadPersonalMonedero(txPage);
        } finally {
            setReleasingGifts(false);
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-gray-200 rounded w-48" />
                    <div className="h-40 bg-gray-200 rounded-xl" />
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 bg-gray-200 rounded-xl" />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-5xl">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <DollarSign className={`w-6 h-6 ${showMaster ? 'text-blue-500' : 'adm-icon'}`} />
                    {showMaster ? 'Cuenta Maestra GoPocket' : 'Mi Monedero GoPocket'}
                </h1>

                {canMonederoAdminView && (
                    <button
                        onClick={() => {
                            setShowMaster(!showMaster);
                            setLoading(true);
                        }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all shadow-sm border ${
                            showMaster ? 'adm-badge-soft adm-border' : 'bg-blue-50 text-blue-600 border-blue-100'
                        }`}
                    >
                        {showMaster ? <Wallet className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
                        {showMaster ? 'Ver Mi Monedero' : 'Ver Cuenta Maestra'}
                    </button>
                )}
            </div>

            {!showMaster && monederoLoadError && (
                <div className="flex flex-col gap-2 text-xs font-bold rounded-xl px-4 py-3 border bg-rose-50 text-rose-900 border-rose-200 mb-4">
                    <span className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                            <strong>No se pudo cargar el monedero desde el servidor.</strong> {monederoLoadError}
                        </span>
                    </span>
                </div>
            )}

            {/* Balance Card */}
            <div
                className={`relative rounded-3xl p-6 text-white mb-6 shadow-2xl transition-all duration-500 overflow-hidden ${
                    showMaster ? 'bg-gradient-to-br from-indigo-600 to-violet-800' : 'adm-gradient-br'
                }`}
            >
                {/* Decoration */}
                <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-white/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="relative z-10">
                    <p className="text-[10px] sm:text-xs text-white/70 font-black uppercase tracking-[0.2em] mb-1">
                        {showMaster ? 'Administración General' : 'Balance total acumulado'}
                    </p>
                    <div className="flex items-baseline gap-2">
                        <p className="text-4xl sm:text-5xl font-black tracking-tighter">
                            $
                            {(showMaster ? masterWallet?.available_balance || 0 : balance).toLocaleString('es-MX', {
                                minimumFractionDigits: 2,
                            })}
                        </p>
                        <span className="text-[11px] font-black bg-white/20 px-2 py-1 rounded-md uppercase tracking-widest backdrop-blur-sm">
                            Pesos MXN
                        </span>
                    </div>
                    {!showMaster && (
                        <p className="text-[10px] text-white/60 font-medium mt-1 flex items-center gap-1">
                             (Disponible + Retenido)
                        </p>
                    )}
                </div>


                {!showMaster ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
                        {/* Disponible */}
                        <div className="bg-white/10 rounded-2xl p-4 border border-white/10 backdrop-blur-md shadow-inner flex flex-col justify-between">
                            <div>
                                <p className="text-[9px] text-white/60 flex items-center gap-1.5 uppercase font-black tracking-widest">
                                    <CheckCircle className="w-3.5 h-3.5 text-emerald-300" /> Saldo Disponible
                                </p>
                                <p className="text-2xl font-black mt-2">
                                    ${available.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                            <p className="text-[9px] text-white/40 mt-3 font-bold">Listos para usar o retirar</p>
                        </div>

                        {/* Retenido */}
                        <div className={`rounded-2xl p-4 border backdrop-blur-md shadow-inner flex flex-col justify-between transition-all ${
                            held > 0 ? 'bg-black/20 border-white/20' : 'bg-white/5 border-white/5 opacity-50'
                        }`}>
                            <div>
                                <p className="text-[9px] text-white/60 flex items-center gap-1.5 uppercase font-black tracking-widest">
                                    <Clock className="w-3.5 h-3.5 text-amber-300" /> Saldo en espera
                                </p>
                                <p className="text-2xl font-black mt-2">
                                    ${held.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                            <p className="text-[9px] text-white/40 mt-3 font-bold">Por regalos o ventas recientes</p>
                        </div>
                    </div>
                ) : (
                    <div className="mt-6 flex items-center gap-3">
                        <div className="bg-white/20 rounded-full px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-white/20">
                            Fondo Acumulado Live
                        </div>
                        <div className="bg-white/20 rounded-full px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-white/20">
                            Comisiones 10%
                        </div>
                    </div>
                )}
            </div>

            {/* GoCoins Separated Section */}
            {!showMaster && (
                <div className="adm-gradient-r rounded-2xl p-4 sm:p-6 mb-6 text-white shadow-lg overflow-hidden relative">
                    <div className="absolute right-0 top-0 -mr-4 -mt-4 opacity-10">
                         <GoCoinSVG size={120} />
                    </div>
                    <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-md border border-white/30">
                                <GoCoinSVG size={28} />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-widest text-white/90">Saldo GoCoins</h3>
                                <p className="text-xs text-white/70 font-bold">Créditos virtuales para la comunidad</p>
                            </div>
                        </div>
                        <div className="text-center sm:text-right">
                            <p className="text-4xl font-black tabular-nums">
                                {gocoinsBalance.toLocaleString('es-MX')} <span className="text-sm">GC</span>
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {!showMaster && (
                <div className="mb-6 space-y-3 px-2">
                    <p className="text-[11px] text-gray-500 leading-relaxed italic">
                        * El <strong>Balance Total</strong> en Pesos MXN refleja la suma de tu saldo <strong>Disponible</strong> (listo para retirar) y tu saldo <strong>En Espera</strong> (regalos o ventas recientes en proceso de liberación).
                    </p>

                    <div className="rounded-xl border adm-border gom-accent-bg-soft px-4 py-3 text-[11px] text-[color:var(--admin-p-ink)] leading-relaxed shadow-sm">
                        <p className="font-black uppercase tracking-wide adm-text mb-2 flex items-center gap-2">
                            <Shield className="w-4 h-4 shrink-0 adm-icon" />
                            PocketCash, rifas en vivo y retiros
                        </p>
                        <ul className="list-disc pl-4 space-y-1.5 text-[color:var(--admin-p-ink)]/95">
                            <li>
                                Los movimientos en <strong>PocketCash</strong> (pesos MXN) descuentan o suman a tu monedero; los débitos por compras en vivo salen de tu saldo disponible según el producto.
                            </li>
                            <li>
                                En <strong>rifas y regalos</strong> durante un live, una parte del pago corresponde a la <strong>comisión de plataforma</strong> (acreditada a la cuenta de tesorería) y el <strong>neto</strong> corresponde al anfitrión/creador, según la configuración de monetización del evento.
                            </li>
                            <li>
                                Si eres creador, parte de tus ingresos puede mostrarse en <strong>saldo en espera</strong> hasta cumplir los requisitos de liberación. Al <strong>retirar</strong> a tu banco pueden aplicarse <strong>retenciones e impuestos</strong> conforme a tu régimen fiscal y a lo indicado en tu proceso de retiro.
                            </li>
                        </ul>
                    </div>
                    
                    {canReleaseGifts && (
                        <button
                            type="button"
                            onClick={() => void handleReleaseGiftsToAvailable()}
                            disabled={releasingGifts}
                            className="w-full flex items-center justify-center gap-2 rounded-2xl gom-accent-bg font-black text-xs px-6 py-4 shadow-xl active:scale-95 disabled:opacity-60 transition-all uppercase tracking-widest border-b-4 border-[color:var(--admin-p-hover)]"
                        >
                            {releasingGifts ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
                            Liberar regalos PocketCash a Disponible
                        </button>
                    )}
                    
                    {!canReleaseGifts && held > 0 && (
                        <div className="adm-surface rounded-2xl p-4">
                             <p className="text-[11px] adm-text-ink font-bold flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 adm-icon" /> REQUISITOS PARA LIBERAR
                            </p>
                            <p className="text-[10px] text-[color:var(--admin-p-text)]/90 mt-1 leading-relaxed">
                                {!isContentCreator && (
                                    <span>Para pasar tu saldo en espera a disponible, necesitas registrarte y obtener la insignia de <strong>creador de contenido</strong>. </span>
                                )}
                                {isContentCreator && held < 1000 && (
                                    <span>
                                        Te faltan <strong className="text-[color:var(--admin-p-ink)]">${Math.max(0, 1000 - held).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>{' '}
                                        en tu bolsa retenida para alcanzar el mínimo de liberación ($1,000.00 MXN).
                                    </span>
                                )}
                            </p>
                        </div>
                    )}
                </div>
            )}


            {/* Recent Transactions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-gray-400" />
                    {showMaster ? 'Ingresos Totales Plataforma' : 'Historial de Movimientos'}
                </h2>
                {!showMaster && totalTxCount > 0 && (
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest bg-gray-100 px-2 py-1 rounded-md self-start sm:self-auto">
                        {totalTxCount} movimientos · Pág. {txPage} / {totalTxPages}
                    </span>
                )}
                {showMaster && (
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest bg-gray-100 px-2 py-1 rounded-md">
                        Últimos 50
                    </span>
                )}
            </div>

            {!showMaster && totalTxPages > 1 && (
                <div className="flex items-center justify-center gap-2 mb-4">
                    <button
                        type="button"
                        onClick={() => void goTxPage(txPage - 1)}
                        disabled={txPage <= 1 || loading}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                        <ChevronLeft className="w-4 h-4" /> Anterior
                    </button>
                    <span className="text-xs text-gray-500 font-medium px-2">
                        {txPage} / {totalTxPages}
                    </span>
                    <button
                        type="button"
                        onClick={() => void goTxPage(txPage + 1)}
                        disabled={txPage >= totalTxPages || loading}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                        Siguiente <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            )}

            {withdrawals.length > 0 ? (
                <div className="space-y-3">
                    {withdrawals.map((w: any) => {
                        const isIncome = String(w.type).toLowerCase() === 'credit';
                        return (
                            <div
                                key={w.id}
                                className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all flex items-center justify-between group"
                            >
                                <div className="flex items-center gap-4">
                                    <div
                                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                                            isIncome
                                                ? 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100'
                                                : 'bg-rose-50 text-rose-600 group-hover:bg-rose-100'
                                        }`}
                                    >
                                        {isIncome ? <ArrowUpRight className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <p className="text-sm font-bold text-gray-900">{w.description || w.type}</p>
                                            <span className="text-[9px] font-black text-gray-300 uppercase tracking-tighter border border-gray-100 px-1.5 rounded bg-gray-50">
                                                {w.type}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-gray-400 font-medium">
                                            {new Date(w.created_at).toLocaleDateString('es-MX', {
                                                day: 'numeric',
                                                month: 'short',
                                                year: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </p>
                                    </div>
                                </div>
                                <p className={`text-base font-black ${isIncome ? 'text-emerald-500' : 'text-rose-500'}`}>
                                    {isIncome ? '+' : ''}$
                                    {Number(w.amount).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <Wallet className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">Sin movimientos</h3>
                    <p className="text-sm text-gray-400 mt-1">Los pagos liberados y retiros aparecerán aquí</p>
                </div>
            )}
        </div>
    );
}
