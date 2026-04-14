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

    const [isAdmin, setIsAdmin] = useState(false);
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


            const { data: adminRow } = await supabaseLiveBrowser
                .from('admin_users')
                .select('role')
                .eq('user_id', userData.user.id)
                .maybeSingle();

            if (adminRow) setIsAdmin(true);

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
                    <DollarSign className={`w-6 h-6 ${showMaster ? 'text-blue-500' : 'text-pink-500'}`} />
                    {showMaster ? 'Cuenta Maestra GoPocket' : 'Mi Monedero GoPocket'}
                </h1>

                {isAdmin && (
                    <button
                        onClick={() => {
                            setShowMaster(!showMaster);
                            setLoading(true);
                        }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all shadow-sm border ${
                            showMaster ? 'bg-pink-50 text-pink-600 border-pink-100' : 'bg-blue-50 text-blue-600 border-blue-100'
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
                className={`rounded-2xl p-6 text-white mb-6 shadow-lg transition-all duration-500 bg-gradient-to-br ${
                    showMaster ? 'from-blue-600 to-indigo-700' : 'from-pink-600 to-rose-700'
                }`}
            >
                <p className="text-sm text-white/70 font-medium">
                    {showMaster ? 'Administración General de Plataforma' : 'Balance total (PocketCash)'}
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                    <p className="text-4xl font-black">
                        $
                        {(showMaster ? masterWallet?.available_balance || 0 : balance).toLocaleString('es-MX', {
                            minimumFractionDigits: 2,
                        })}
                    </p>
                    <span className="text-xs font-bold bg-white/20 px-2 py-1 rounded-lg uppercase tracking-widest">Coins</span>
                </div>

                {!showMaster ? (
                    <div className="grid grid-cols-2 gap-4 mt-6">
                        <div className="bg-white/15 rounded-xl p-4 border border-white/10 backdrop-blur-sm">
                            <p className="text-xs text-white/70 flex items-center gap-1.5 uppercase font-bold tracking-wider">
                                <CheckCircle className="w-3.5 h-3.5" /> Disponible
                            </p>
                            <p className="text-xl font-black mt-1">
                                ${available.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </p>
                        </div>
                        <div className="bg-white/15 rounded-xl p-4 border border-white/10 backdrop-blur-sm">
                            <p className="text-xs text-white/70 flex items-center gap-1.5 uppercase font-bold tracking-wider">
                                <span className="inline-flex items-center gap-1">
                                    <GoCoinSVG size={14} className="opacity-95" /> GoCoins
                                </span>
                            </p>
                            <p className="text-xl font-black mt-1 tabular-nums">
                                {gocoinsBalance.toLocaleString('es-MX')} <span className="text-sm font-semibold text-white/80">GC</span>
                            </p>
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

                {!showMaster && (
                    <div className="mt-5 space-y-3 border-t border-white/15 pt-4">
                        <p className="text-[11px] text-white/85 leading-relaxed">
                            <strong>GoCoins</strong> son un saldo interno para la app (compras en Tienda GoCoins y donaciones en posts).
                            El contador muestra el total acreditado <strong>sin descuentos</strong> en el momento del regalo o la compra.
                            Comisiones, retenciones o impuestos que apliquen al pasar fondos a PocketCash o a retiros bancarios se muestran
                            y calculan en el flujo de <strong>liberación o retiro</strong>, no aquí.
                        </p>
                        {held > 0 && (
                            <p className="text-[10px] text-white/75 leading-relaxed rounded-lg bg-black/15 px-3 py-2 border border-white/10">
                                <strong className="text-white/90">Regalos retenidos en PocketCash (MXN):</strong> ingresos históricos o en
                                vivo que aún no pasan a Disponible:{' '}
                                <span className="font-black text-white">${held.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>.
                                Las nuevas donaciones en publicaciones con GoCoins no suman a esta cifra; viven en tu saldo GoCoins.
                            </p>
                        )}
                        <p className="text-[11px] text-white/85 leading-relaxed">
                            El dinero en <strong>PocketCash</strong> que recibes por algunos <strong>regalos en vivo</strong> o{' '}
                            <strong>regalos de catálogo</strong> en publicaciones puede quedar retenido como arriba. Para moverlo a{' '}
                            <strong>Disponible</strong> necesitas insignia de <strong>creador de contenido</strong> y al menos{' '}
                            <strong>$1,000.00 MXN</strong> en esa bolsa retenida.
                        </p>
                        {canReleaseGifts && (
                            <button
                                type="button"
                                onClick={() => void handleReleaseGiftsToAvailable()}
                                disabled={releasingGifts}
                                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-white text-pink-700 font-bold text-sm px-5 py-3 shadow-md hover:bg-white/95 disabled:opacity-60 transition-colors"
                            >
                                {releasingGifts ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
                                Liberar regalos PocketCash a Disponible
                            </button>
                        )}
                        {!canReleaseGifts && held > 0 && (
                            <p className="text-[10px] text-white/65">
                                {!isContentCreator && (
                                    <span>Regístrate y obtén la insignia de creador de contenido para liberar esos fondos. </span>
                                )}
                                {isContentCreator && held < 1000 && (
                                    <span>
                                        Te faltan ${Math.max(0, 1000 - held).toLocaleString('es-MX', { minimumFractionDigits: 2 })}{' '}
                                        para llegar a $1,000.00 en regalos retenidos PocketCash.
                                    </span>
                                )}
                            </p>
                        )}
                    </div>
                )}
            </div>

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
