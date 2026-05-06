'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Users, Lock, Globe, Loader2, Search, ArrowLeft, PlusCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

type C = { id: string; name: string; cover_url: string | null; privacy: string };

export function ComunidadesBrowseClient() {
    const [token, setToken] = useState<string | null>(null);
    const [list, setList] = useState<C[]>([]);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');

    useEffect(() => {
        void (async () => {
            const { data } = await supabase.auth.getSession();
            setToken(data.session?.access_token ?? null);
        })();
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const headers: HeadersInit = {};
                if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
                const [browseRes, mineRes] = await Promise.all([
                    fetch('/api/communities?browse=1&limit=500', { headers, cache: 'no-store' }),
                    token ? fetch('/api/communities?mine=1&limit=30', { headers, cache: 'no-store' }) : Promise.resolve(null),
                ]);
                const browseData = browseRes.ok ? await browseRes.json().catch(() => ({})) : {};
                const pubList: C[] = Array.isArray(browseData.communities) ? browseData.communities : [];
                let merged: C[] = pubList;
                if (mineRes && mineRes.ok) {
                    const mineData = await mineRes.json().catch(() => ({}));
                    const mineList: C[] = Array.isArray(mineData.communities) ? mineData.communities : [];
                    const seen = new Set<string>();
                    merged = [];
                    for (const c of mineList) {
                        if (c?.id && !seen.has(c.id)) {
                            seen.add(c.id);
                            merged.push(c);
                        }
                    }
                    for (const c of pubList) {
                        if (c?.id && !seen.has(c.id)) {
                            seen.add(c.id);
                            merged.push(c);
                        }
                    }
                    merged.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }));
                }
                if (!cancelled) setList(merged);
            } catch {
                if (!cancelled) setList([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [token]);

    const filtered = useMemo(() => {
        const needle = q.trim().toLowerCase();
        if (!needle) return list;
        return list.filter((c) => (c.name || '').toLowerCase().includes(needle));
    }, [list, q]);

    return (
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-6 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <Link
                    href="/"
                    className="inline-flex items-center gap-1 text-sm font-bold text-gray-600 hover:text-gray-900"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Inicio
                </Link>
                {!!token && (
                    <Link
                        href="/dashboard/comunidades/crear"
                        className="inline-flex items-center gap-1 ml-auto text-xs font-bold adm-gradient-r px-3 py-2 rounded-xl hover:opacity-95 transition-opacity"
                    >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Crear comunidad
                    </Link>
                )}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-4 py-4 border-b border-gray-100 space-y-3">
                    <div className="flex items-start gap-2">
                        <Users className="w-6 h-6 adm-icon shrink-0 mt-0.5" />
                        <div>
                            <h1 className="text-lg font-bold text-gray-900">Comunidades</h1>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Todas las públicas (hasta 500). Si iniciaste sesión, también se listan las privadas en las
                                que eres miembro. Usa el buscador para filtrar por nombre.
                            </p>
                        </div>
                    </div>
                    <label className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 focus-within:ring-2 focus-within:ring-[color:var(--admin-p-border)]">
                        <Search className="w-4 h-4 text-gray-400 shrink-0" />
                        <input
                            type="search"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Buscar por nombre…"
                            className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-gray-400"
                            autoComplete="off"
                        />
                    </label>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-gray-500 text-sm">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Cargando comunidades…
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="px-4 py-12 text-center text-sm text-gray-500">
                        {list.length === 0
                            ? 'No hay comunidades públicas registradas todavía.'
                            : 'Ninguna comunidad coincide con tu búsqueda.'}
                    </div>
                ) : (
                    <ul className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {filtered.map((c) => (
                            <li key={c.id}>
                                <Link
                                    href={`/comunidad/${c.id}`}
                                    className="block rounded-xl border border-gray-100 bg-white shadow-sm hover:ring-2 hover:ring-[color:var(--admin-p-border)] transition-all overflow-hidden group"
                                >
                                    <div className="aspect-[16/10] adm-gradient-soft-br overflow-hidden">
                                        {c.cover_url ? (
                                            <img src={c.cover_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                <Users className="w-8 h-8 text-white/80" />
                                            </div>
                                        )}
                                    </div>
                                    <div className="p-2.5">
                                        <p className="text-xs font-bold text-gray-900 line-clamp-2 leading-tight group-hover:text-[color:var(--admin-p-text)]">
                                            {c.name}
                                        </p>
                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-gray-400 mt-1">
                                            {c.privacy === 'private' ? (
                                                <>
                                                    <Lock className="w-2.5 h-2.5" /> Privado
                                                </>
                                            ) : (
                                                <>
                                                    <Globe className="w-2.5 h-2.5" /> Público
                                                </>
                                            )}
                                        </span>
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
