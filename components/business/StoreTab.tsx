'use client';

import { ShoppingBag, ArrowUpRight, PlusCircle, Store, ExternalLink } from 'lucide-react';
import Link from 'next/link';

export function StoreTab({
    sellerId,
    isOwner,
    businessName,
    dashboardEditHref,
}: {
    sellerId?: string | null;
    isOwner: boolean;
    businessName: string;
    /** En dashboard «Mis empresas» para enlazar `gopocket_seller_id`. */
    dashboardEditHref?: string | null;
}) {

    const gopocketStoreUrl = sellerId
        ? `https://gopocket.com.mx/seller/${sellerId}`
        : 'https://gopocket.com.mx';

    const handleRedirectToSell = () => {
        window.open('https://gopocket.com.mx/sell', '_blank');
    };

    if (!sellerId) return (
        <div className="py-8 flex flex-col items-center justify-center text-center" aria-label={`Tienda de ${businessName}`}>
            <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center mb-3">
                <ShoppingBag className="w-6 h-6 text-gray-300" />
            </div>
            <p className="text-xs text-gray-400 mb-1">Sin tienda vinculada</p>
            {isOwner && (
                <div className="mt-3 flex flex-col gap-2 w-full max-w-xs">
                    {dashboardEditHref ? (
                        <Link
                            href={dashboardEditHref}
                            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-xl font-bold text-xs hover:bg-gray-800 transition-colors text-center"
                        >
                            <PlusCircle className="w-3.5 h-3.5 shrink-0" /> Enlazar tienda (Mi empresa)
                        </Link>
                    ) : null}
                    <button
                        type="button"
                        onClick={handleRedirectToSell}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 border border-gray-200 bg-white text-gray-800 rounded-xl font-bold text-xs hover:bg-gray-50 transition-colors"
                    >
                        <Store className="w-3.5 h-3.5 shrink-0" /> Abrir GoPocket vender
                    </button>
                </div>
            )}
        </div>
    );

    return (
        <div className="space-y-3" aria-label={`Tienda de ${businessName}`}>
            <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    Tienda Oficial
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                </h3>
            </div>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                Artículos disponibles en GoPocket
            </p>

            {/* Link principal a la tienda */}
            <a
                href={gopocketStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-gray-100 transition-colors group"
            >
                <div className="w-10 h-10 rounded-xl bg-pink-50 flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5 text-pink-500" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 group-hover:text-pink-600 transition-colors">Ver artículos</p>
                    <p className="text-[10px] text-gray-400">gopocket.com.mx</p>
                </div>
                <ExternalLink className="w-4 h-4 text-gray-300 group-hover:text-pink-500 transition-colors shrink-0" />
            </a>

            {isOwner && (
                <div className="space-y-2">
                    <a
                        href="https://gopocket.com.mx/sell"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-gray-100 transition-colors group"
                    >
                        <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                            <PlusCircle className="w-5 h-5 text-blue-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                                Gestionar catálogo
                            </p>
                            <p className="text-[10px] text-gray-400">Publicar o editar artículos en GoPocket</p>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-gray-300 group-hover:text-blue-500 transition-colors shrink-0" />
                    </a>
                    {dashboardEditHref ? (
                        <Link
                            href={dashboardEditHref}
                            className="block text-center text-[10px] font-bold text-pink-600 hover:underline"
                        >
                            Cambiar ID de tienda vinculada
                        </Link>
                    ) : null}
                </div>
            )}

            <p className="text-[9px] text-gray-300 text-center pt-1">
                Transacciones seguras en GoPocket.com.mx
            </p>
        </div>
    );
}
