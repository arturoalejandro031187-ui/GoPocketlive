'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Coins, ShieldCheck, ChevronRight, Loader2, Sparkles } from 'lucide-react';
import { GoCoinSVG } from '@/components/gocoins/GoCoinSVG';
import { GOCOINS_PACKAGES } from '@/lib/gocoins/packages';
import Link from 'next/link';

/** Solo ocultar en UI los paquetes de la captura (100 GC / $10 y 500 GC / $50); el resto sigue visible. */
const HIDDEN_GOCOIN_PACKAGE_IDS = new Set<string>(['p10', 'p50']);

export default function TiendaGoCoinsPage() {
    const [pocketBalance, setPocketBalance] = useState<number | null>(null);
    const [gocoinsBalance, setGocoinsBalance] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [purchasing, setPurchasing] = useState<string | null>(null);
    const [purchaseError, setPurchaseError] = useState<string | null>(null);

    const visiblePackages = GOCOINS_PACKAGES.filter((p) => !HIDDEN_GOCOIN_PACKAGE_IDS.has(p.id));

    const loadBalances = useCallback(async () => {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData?.user) {
            setLoading(false);
            return;
        }
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session.session?.access_token;
            if (!token) {
                setLoading(false);
                return;
            }
            const [pRes, gRes] = await Promise.all([
                fetch('/api/wallet/balance', { headers: { authorization: `Bearer ${token}` } }),
                fetch('/api/wallet/gocoins', { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' }),
            ]);
            if (pRes.ok) {
                const d = await pRes.json().catch(() => ({}));
                setPocketBalance(typeof d.balance === 'number' ? d.balance : Number(d.balance) || 0);
            }
            if (gRes.ok) {
                const d = await gRes.json().catch(() => ({}));
                setGocoinsBalance(typeof d.balance === 'number' ? d.balance : Number(d.balance) || 0);
            }
        } catch {
            /* silencioso */
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadBalances();
    }, [loadBalances]);

    const handlePurchase = async (pkg: (typeof GOCOINS_PACKAGES)[number]) => {
        setPurchaseError(null);
        setPurchasing(pkg.id);
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session.session?.access_token;
            if (!token) {
                setPurchaseError('Inicia sesión para comprar.');
                return;
            }
            const res = await fetch('/api/wallet/gocoins/purchase', {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ package_id: pkg.id }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setPurchaseError(
                    data.code === 'INSUFFICIENT_FUNDS'
                        ? 'Saldo insuficiente en PocketCash. Recarga tu monedero y vuelve a intentar.'
                        : typeof data.error === 'string'
                          ? data.error
                          : 'No se pudo completar la compra.'
                );
                if (typeof data.pocket_balance === 'number') setPocketBalance(data.pocket_balance);
                return;
            }
            if (typeof data.pocket_balance === 'number') setPocketBalance(data.pocket_balance);
            if (typeof data.gocoins_balance === 'number') setGocoinsBalance(data.gocoins_balance);
            await loadBalances();
        } catch {
            setPurchaseError('Error de red al comprar.');
        } finally {
            setPurchasing(null);
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-gray-200 rounded w-56" />
                    <div className="h-32 bg-gray-200 rounded-2xl" />
                    <div className="space-y-3">
                        {Array.from({ length: 5 }).map((_, i) => (
                            <div key={i} className="h-16 bg-gray-200 rounded-xl" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 max-w-3xl">
            <div className="flex items-center gap-3 mb-5">
                <GoCoinSVG size={38} />
                <div>
                    <h1 className="text-xl font-bold text-gray-900">Tienda GoCoins</h1>
                    <p className="text-xs text-gray-500">Tipo de cambio fijo: $1.00 MXN = 10 GoCoins</p>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 mb-5">
                <div className="rounded-2xl bg-teal-600 p-5 text-white shadow-md">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                            <Coins className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <p className="text-[10px] font-semibold text-teal-100 uppercase tracking-wider">PocketCash (cargo)</p>
                            <p className="text-xl font-bold tabular-nums">
                                ${pocketBalance !== null ? pocketBalance.toLocaleString('es-MX', { minimumFractionDigits: 2 }) : '—'}
                                <span className="text-sm font-normal text-teal-200 ml-1">MXN</span>
                            </p>
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-teal-50/95">
                        La compra descuenta de tu saldo <strong>PocketCash</strong> disponible. No mezcla con la bolsa de regalos retenidos
                        en MXN.
                    </p>
                </div>
                <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-5 shadow-sm">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-teal-500/10 flex items-center justify-center border border-teal-200/80">
                            <Sparkles className="w-5 h-5 text-teal-600" />
                        </div>
                        <div>
                            <p className="text-[10px] font-semibold text-teal-800 uppercase tracking-wider">Monedero GoCoins</p>
                            <p className="text-xl font-bold text-teal-900 tabular-nums">
                                {gocoinsBalance !== null ? gocoinsBalance.toLocaleString('es-MX') : '—'}{' '}
                                <span className="text-sm font-semibold text-teal-700">GC</span>
                            </p>
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-gray-600">
                        Úsalos para <strong>donar en publicaciones</strong>. El saldo se muestra completo al acreditar; retenciones o
                        comisiones al liberar fondos a PocketCash, si aplican, se verán en <Link href="/dashboard/monedero" className="font-semibold text-teal-700 underline">Mi monedero</Link>.
                    </p>
                </div>
            </div>

            {purchaseError && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{purchaseError}</div>
            )}

            <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-700 leading-relaxed">
                <strong className="text-gray-900">Cómo funciona:</strong> eliges un paquete, se cobra en MXN a tu PocketCash y se acreditan
                los GoCoins al instante en tu monedero interno. Los GoCoins no son moneda de curso legal; son puntos de uso dentro de
                GoPocket Live. Para donar en un post, abre el menú de la publicación y usa <strong>GoCoins</strong>.
            </div>

            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Paquetes</p>
            <div className="space-y-2">
                {visiblePackages.map((pkg) => (
                    <div
                        key={pkg.id}
                        className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4 hover:border-teal-300 hover:shadow-sm transition-all"
                    >
                        <div className="shrink-0">
                            <GoCoinSVG size={36} />
                        </div>

                        <div className="flex-1 min-w-0">
                            <p className="text-base font-bold text-gray-900 tabular-nums">
                                {pkg.coins.toLocaleString('es-MX')} <span className="text-sm font-medium text-gray-500">GoCoins</span>
                            </p>
                            <p className="text-sm text-gray-600">${pkg.priceMXN.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN</p>
                        </div>

                        <button
                            type="button"
                            onClick={() => void handlePurchase(pkg)}
                            disabled={purchasing === pkg.id}
                            className="shrink-0 px-5 py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                        >
                            {purchasing === pkg.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <>
                                    Comprar <ChevronRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </div>
                ))}
            </div>

            <div className="mt-6 flex items-start gap-2 text-gray-500">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed">
                    Transacción segura vía ledger PocketCash + acreditación GoCoins en base Live. Si algo falla tras el cobro, el sistema
                    intenta reembolsar el MXN automáticamente.
                </p>
            </div>
        </div>
    );
}
