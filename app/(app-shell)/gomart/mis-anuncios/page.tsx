'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import type { GomartListing } from '@/lib/gomart/client';
import { PlusCircle } from 'lucide-react';
import { PublishMoreCta } from '@/components/gomart/PublishMoreCta';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export default function GoMartMisAnunciosPage() {
    const [token, setToken] = useState<string | null>(null);
    const [items, setItems] = useState<GomartListing[]>([]);
    const [err, setErr] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    async function reload(t: string) {
        const res = await fetchWithTimeout('/api/gomart/listings?mine=1', {
            headers: { authorization: `Bearer ${t}` },
            cache: 'no-store',
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
            setErr(typeof j.error === 'string' ? j.error : 'No se pudieron cargar tus anuncios.');
            setItems([]);
        } else {
            setErr(null);
            setItems(Array.isArray(j.listings) ? j.listings : []);
        }
    }

    useEffect(() => {
        void (async () => {
            const { data } = await supabase.auth.getSession();
            const t = data.session?.access_token ?? null;
            setToken(t);
            if (!t) {
                setErr('Inicia sesión para ver tus anuncios de GoMart.');
                setItems([]);
                setLoading(false);
                return;
            }
            await reload(t);
            setLoading(false);
        })();
    }, []);

    async function handleDelete(listingId: string) {
        if (!token) return;
        if (!window.confirm('¿Eliminar este anuncio? Dejará de mostrarse en GoMart (se puede conservar en historial interno).')) return;
        setDeletingId(listingId);
        try {
            const res = await fetchWithTimeout(`/api/gomart/listings/${listingId}`, {
                method: 'DELETE',
                headers: { authorization: `Bearer ${token}` },
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                window.alert(typeof j.error === 'string' ? j.error : 'No se pudo eliminar.');
            } else {
                setItems((prev) => prev.filter((x) => x.id !== listingId));
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_gomart_my_listings_delete_error' });
            window.alert('Error de red eliminando el anuncio.');
        } finally {
            setDeletingId(null);
        }
    }

    if (loading) return <div className="p-8 text-center text-gray-500">Cargando tus anuncios…</div>;

    if (!token) {
        return (
            <div className="mx-auto max-w-lg px-4 py-16 text-center">
                <p className="font-semibold text-gray-800">{err}</p>
                <Link href="/login" className="mt-4 inline-block gom-accent-link font-medium underline">
                    Ir a iniciar sesión
                </Link>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-6xl px-4 py-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-black text-gray-900">Mis artículos en GoMart</h1>
                    <p className="text-sm text-gray-600">
                        Aquí ves lo que publicaste (activo, pausado o vendido). Usa <strong>Editar</strong> o <strong>Eliminar</strong> en cada tarjeta.
                    </p>
                </div>
                <Link
                    href="/gomart/publicar"
                    className="inline-flex items-center gap-2 rounded-xl gom-accent-bg px-4 py-2.5 text-sm font-bold"
                >
                    <PlusCircle className="h-4 w-4" />
                    Publicar nuevo
                </Link>
            </div>

            <PublishMoreCta className="mb-6" />

            {err ? <p className="mb-4 text-sm text-red-700">{err}</p> : null}

            {!err && items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-gray-600">
                    Aún no tienes anuncios.{' '}
                    <Link href="/gomart/publicar" className="font-bold gom-accent-link underline">
                        Publica el primero
                    </Link>
                    .
                </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
                {items.map((item) => (
                    <div
                        key={item.id}
                        className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm sm:rounded-2xl"
                    >
                        <Link href={`/gomart/${item.id}`} className="block hover:opacity-95">
                            <div className="aspect-square bg-gray-100 sm:aspect-[4/3]">
                                {item.photos?.[0] ? (
                                    <img src={item.photos[0]} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                                ) : null}
                            </div>
                            <div className="space-y-0.5 p-2 sm:space-y-1 sm:p-3">
                                <div className="line-clamp-2 text-[11px] font-bold leading-snug text-gray-900 sm:text-sm">{item.title}</div>
                                <div className="text-sm font-black gom-accent-text sm:text-lg">
                                    {item.is_free ? 'Gratis' : `$${Number(item.price_mxn || 0).toLocaleString('es-MX')}`}
                                </div>
                                <div className="text-[10px] font-semibold uppercase text-gray-500">{item.status || 'active'}</div>
                            </div>
                        </Link>
                        <div className="flex gap-1 border-t border-gray-100 p-2 sm:gap-2 sm:p-2">
                            <Link
                                href={`/gomart/publicar?edit=${item.id}`}
                                className="flex-1 rounded-lg gom-accent-bg py-2 text-center text-[10px] font-bold sm:text-xs"
                            >
                                Editar
                            </Link>
                            <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void handleDelete(item.id)}
                                className="flex-1 rounded-lg border border-red-200 bg-white py-2 text-[10px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 sm:text-xs"
                            >
                                {deletingId === item.id ? '…' : 'Eliminar'}
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            <div className="mt-8">
                <PublishMoreCta />
            </div>
        </div>
    );
}
