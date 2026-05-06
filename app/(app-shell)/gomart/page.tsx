'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import type { GomartListing, GomartSellerListBanner } from '@/lib/gomart/client';
import { Heart, MapPin, Search, Share2, PlusCircle } from 'lucide-react';
import { PublishMoreCta } from '@/components/gomart/PublishMoreCta';

const CATEGORIES = ['electronica', 'hogar', 'moda', 'vehiculos', 'deportes', 'otros'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function GoMartPageInner() {
    const searchParams = useSearchParams();
    const vendedorId = useMemo(() => {
        const v = (searchParams.get('vendedor') || '').trim();
        return UUID_RE.test(v) ? v : '';
    }, [searchParams]);

    const [token, setToken] = useState<string | null>(null);
    const [items, setItems] = useState<GomartListing[]>([]);
    const [sellerBanner, setSellerBanner] = useState<GomartSellerListBanner | null>(null);
    const [q, setQ] = useState('');
    const [category, setCategory] = useState('');
    const [mode, setMode] = useState<'all' | 'near' | 'interests'>('all');
    const [loading, setLoading] = useState(true);

    async function load() {
        setLoading(true);
        const params = new URLSearchParams();
        if (vendedorId) params.set('seller', vendedorId);
        else {
            if (mode !== 'all') params.set('mode', mode);
        }
        if (q.trim()) params.set('q', q.trim());
        if (category) params.set('category', category);
        const res = await fetch(`/api/gomart/listings?${params.toString()}`, {
            headers: token ? { authorization: `Bearer ${token}` } : {},
            cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        setItems(Array.isArray(data.listings) ? data.listings : []);
        const sb = (data as { seller?: GomartSellerListBanner }).seller;
        setSellerBanner(vendedorId && sb?.id && sb.display_name ? sb : null);
        setLoading(false);
    }

    useEffect(() => {
        void (async () => {
            const { data } = await supabase.auth.getSession();
            setToken(data.session?.access_token ?? null);
        })();
    }, []);

    useEffect(() => {
        void load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, category, mode, vendedorId]);

    const title = useMemo(() => {
        if (vendedorId) return 'Anuncios del vendedor';
        return mode === 'near' ? 'GoMart cerca de ti' : mode === 'interests' ? 'GoMart por tus intereses' : 'GoMart';
    }, [mode, vendedorId]);

    return (
        <div className="mx-auto max-w-6xl px-4 py-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                    {vendedorId && sellerBanner ? (
                        <Link
                            href={`/perfil/${encodeURIComponent(sellerBanner.id)}`}
                            className="group mb-3 flex flex-wrap items-center gap-3 rounded-2xl border gom-accent-banner px-4 py-3 transition-colors adm-hover-soft gom-accent-outline"
                        >
                            {sellerBanner.avatar_url ? (
                                <img
                                    src={sellerBanner.avatar_url}
                                    alt=""
                                    className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white"
                                />
                            ) : (
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full gom-accent-bg-soft text-lg font-black gom-accent-text">
                                    {(sellerBanner.display_name[0] || '?').toUpperCase()}
                                </div>
                            )}
                            <div className="min-w-0">
                                <div className="text-xs font-bold uppercase tracking-wide gom-accent-text">Vendedor</div>
                                <div className="truncate text-lg font-black text-gray-900 underline-offset-2 group-hover:underline decoration-2">
                                    {sellerBanner.display_name}
                                </div>
                            </div>
                        </Link>
                    ) : null}
                    <h1 className="text-3xl font-black text-gray-900">{title}</h1>
                    <p className="text-sm text-gray-600">
                        {vendedorId ? (
                            <>
                                Solo anuncios activos de este perfil.{' '}
                                <Link href="/gomart" className="font-bold gom-accent-link underline">
                                    Ver todo GoMart
                                </Link>
                            </>
                        ) : (
                            <>
                                Compra y vende en web y móvil. En <strong>Mis artículos publicados</strong> puedes editar o dar de baja tus
                                anuncios.
                            </>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Link
                        href="/gomart/mis-anuncios"
                        className="inline-flex items-center gap-2 rounded-xl border gom-accent-border bg-white px-4 py-2.5 text-sm font-bold gom-accent-text adm-hover-soft"
                    >
                        Mis artículos publicados
                    </Link>
                    <Link
                        href="/gomart/publicar"
                        className="inline-flex items-center gap-2 rounded-xl gom-accent-bg px-4 py-2.5 text-sm font-bold"
                    >
                        <PlusCircle className="h-4 w-4" />
                        Publicar en GoMart
                    </Link>
                </div>
            </div>

            <PublishMoreCta className="mb-4" />

            <div className="mb-4 grid gap-2 rounded-2xl border border-gray-200 bg-white p-3 sm:grid-cols-4">
                <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-gray-300 px-3 py-2">
                    <Search className="h-4 w-4 text-gray-500" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void load();
                        }}
                        placeholder="Buscar en GoMart..."
                        className="w-full bg-transparent text-sm outline-none"
                    />
                </label>
                <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
                >
                    <option value="">Todas las categorias</option>
                    {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                            {c}
                        </option>
                    ))}
                </select>
                <button
                    onClick={() => void load()}
                    className="rounded-xl border gom-accent-border gom-accent-bg-soft px-3 py-2 text-sm font-semibold gom-accent-text"
                >
                    Buscar
                </button>
            </div>

            {!vendedorId ? (
                <div className="mb-4 flex flex-wrap gap-2 text-sm">
                    {[
                        { id: 'all', label: 'Todos los lugares' },
                        { id: 'near', label: 'Cercania' },
                        { id: 'interests', label: 'Intereses' },
                    ].map((opt) => (
                        <button
                            key={opt.id}
                            onClick={() => setMode(opt.id as 'all' | 'near' | 'interests')}
                            className={`rounded-full border px-3 py-1.5 ${mode === opt.id ? 'gom-accent-border-strong gom-accent-bg text-white' : 'border-gray-300 bg-white text-gray-700'}`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            ) : null}

            {loading ? <div className="py-12 text-center text-gray-500">Cargando GoMart...</div> : null}
            {!loading && items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-gray-600">
                    No hay anuncios por ahora. Prueba otro filtro o publica el primero.
                </div>
            ) : null}

            <PublishMoreCta className="mb-3" />

            {/* 2 columnas en móvil (p. ej. WebView de la app); 3 en pantallas grandes — estilo marketplace */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
                {items.map((item) => (
                    <Link
                        key={item.id}
                        href={`/gomart/${item.id}`}
                        className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm hover:shadow-md sm:rounded-2xl"
                    >
                        <div className="aspect-square bg-gray-100 sm:aspect-[4/3]">
                            {item.photos?.[0] ? (
                                <img src={item.photos[0]} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                            ) : null}
                        </div>
                        <div className="space-y-0.5 p-2 sm:space-y-1 sm:p-3">
                            <div className="line-clamp-2 text-[11px] font-bold leading-snug text-gray-900 sm:text-sm">
                                {item.title}
                            </div>
                            <div className="text-sm font-black gom-accent-text sm:text-lg">
                                {item.is_free ? 'Gratis' : `$${Number(item.price_mxn || 0).toLocaleString('es-MX')}`}
                            </div>
                            <div className="inline-block max-w-full truncate rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-gray-600 sm:px-2 sm:text-[11px]">
                                {item.condition}
                            </div>
                            <div className="flex min-w-0 items-center gap-0.5 text-[10px] text-gray-500 sm:gap-1 sm:text-xs">
                                <MapPin className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                                <span className="truncate">
                                    {item.seller_city}, {item.seller_state}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[10px] text-gray-500 sm:gap-3 sm:pt-1 sm:text-xs">
                                <span className="inline-flex items-center gap-0.5">
                                    <Heart className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                    {item.hearts_count}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                    <Share2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                    {item.shares_count}
                                </span>
                                <span className="whitespace-nowrap">{item.views_count} vistas</span>
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </div>
    );
}

export default function GoMartPage() {
    return (
        <Suspense
            fallback={
                <div className="mx-auto max-w-6xl px-4 py-12 text-center text-gray-500">Cargando GoMart...</div>
            }
        >
            <GoMartPageInner />
        </Suspense>
    );
}
