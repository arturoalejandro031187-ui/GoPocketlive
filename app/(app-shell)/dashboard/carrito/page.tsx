'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { ShoppingCart, Trash2, CreditCard, Ticket } from 'lucide-react';
import Link from 'next/link';

interface CartItem {
    id: string;
    event_id: string;
    title: string;
    price: number;
    event_type: string;
    thumbnail_url: string | null;
    seller_name: string;
    created_at: string;
}

export default function CarritoPage() {
    const [items, setItems] = useState<CartItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) { setLoading(false); return; }

            try {
                const res = await fetch('/api/cart', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok) setItems(data.items || []);
            } catch { }
            setLoading(false);
        };
        load();
    }, []);

    const removeItem = async (id: string) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) return;
        await fetch(`/api/cart?id=${id}`, {
            method: 'DELETE',
            headers: { authorization: `Bearer ${token}` },
        });
        setItems(prev => prev.filter(i => i.id !== id));
    };

    const total = items.reduce((s, i) => s + (i.price || 0), 0);

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" />{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}</div></div>;
    }

    return (
        <div className="p-6 max-w-4xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <ShoppingCart className="w-6 h-6 text-orange-500" /> Carrito
            </h1>

            {items.length > 0 ? (
                <>
                    <div className="space-y-3 mb-6">
                        {items.map(item => (
                            <div key={item.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center gap-4">
                                <Link href={`/evento/${item.event_id}`} className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0 block">
                                    {item.thumbnail_url ? (
                                        <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <Ticket className="w-5 h-5 text-gray-400" />
                                        </div>
                                    )}
                                </Link>
                                <div className="flex-1 min-w-0">
                                    <h3 className="font-semibold text-sm text-gray-900 truncate">{item.title}</h3>
                                    <p className="text-xs text-gray-500 mt-0.5">{item.seller_name}</p>
                                </div>
                                <p className="text-lg font-bold text-gray-900">
                                    {item.price > 0 ? `$${item.price.toLocaleString('es-MX')}` : 'Gratis'}
                                </p>
                                <button onClick={() => removeItem(item.id)}
                                    className="p-2 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 transition-colors">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                            <span className="text-sm text-gray-500">{items.length} artículo{items.length !== 1 ? 's' : ''}</span>
                            <span className="text-xl font-bold text-gray-900">${total.toLocaleString('es-MX')}</span>
                        </div>
                        <button className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 rounded-xl text-sm transition-colors">
                            <CreditCard className="w-4 h-4" /> Proceder al pago
                        </button>
                    </div>
                </>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <ShoppingCart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">Tu carrito está vacío</h3>
                    <p className="text-sm text-gray-400 mt-1">Agrega eventos y servicios desde las publicaciones</p>
                    <Link href="/"
                        className="inline-flex items-center gap-2 mt-5 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl transition-colors">
                        Explorar eventos
                    </Link>
                </div>
            )}
        </div>
    );
}
