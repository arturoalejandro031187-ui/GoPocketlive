'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Globe, Loader2, Lock, Shield, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

type Row = { id: string; name: string; cover_url: string | null; privacy: string; created_at?: string };

export function MisComunidadesAdminClient() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [list, setList] = useState<Row[]>([]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const { data: s } = await supabase.auth.getSession();
                const tok = s.session?.access_token;
                if (!tok) {
                    router.replace(`/login?next=${encodeURIComponent('/dashboard/comunidades')}`);
                    return;
                }
                const res = await fetch('/api/communities?created=1&limit=50', {
                    headers: { authorization: `Bearer ${tok}` },
                    cache: 'no-store',
                });
                const data = await res.json().catch(() => ({}));
                if (!cancelled) setList(Array.isArray(data.communities) ? data.communities : []);
            } catch {
                if (!cancelled) setList([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [router]);

    return (
        <div className="mx-auto max-w-2xl px-3 py-6 sm:px-4">
            <div className="mb-5 flex flex-wrap items-center gap-3">
                <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1 text-sm font-bold text-gray-600 hover:text-gray-900"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Panel
                </Link>
                <Link
                    href="/dashboard/comunidades/crear"
                    className="ml-auto inline-flex items-center gap-1 rounded-xl bg-[#E91E63] px-3 py-2 text-xs font-bold text-white hover:bg-pink-600"
                >
                    Crear otra
                </Link>
            </div>

            <div className="mb-4 flex items-start gap-2">
                <Shield className="mt-0.5 h-7 w-7 shrink-0 text-[#E91E63]" aria-hidden />
                <div>
                    <h1 className="text-xl font-bold text-gray-900">Mis comunidades</h1>
                    <p className="mt-1 text-sm text-gray-500">
                        Comunidades que creaste. Desde aquí entras al panel de administración de cada una.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-gray-500">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Cargando…
                </div>
            ) : list.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
                    <Users className="mx-auto mb-3 h-10 w-10 text-gray-300" aria-hidden />
                    <p className="text-sm font-semibold text-gray-800">Aún no has creado ninguna comunidad</p>
                    <p className="mt-1 text-xs text-gray-500">Crea la primera y gestiona miembros, reglas y moderación.</p>
                    <Link
                        href="/dashboard/comunidades/crear"
                        className="mt-4 inline-flex rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-bold text-white hover:bg-pink-600"
                    >
                        Crear comunidad
                    </Link>
                </div>
            ) : (
                <ul className="space-y-3">
                    {list.map((c) => (
                        <li
                            key={c.id}
                            className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                        >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-gray-100">
                                    {c.cover_url ? (
                                        <img src={c.cover_url} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <div className="flex h-full w-full items-center justify-center text-lg font-bold text-gray-400">
                                            {(c.name || '?')[0]}
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate font-bold text-gray-900">{c.name}</p>
                                    <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                                        {c.privacy === 'private' ? (
                                            <>
                                                <Lock className="h-3 w-3" /> Privada
                                            </>
                                        ) : (
                                            <>
                                                <Globe className="h-3 w-3" /> Pública
                                            </>
                                        )}
                                    </span>
                                </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                                <Link
                                    href={`/comunidad/${c.id}`}
                                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-gray-200 px-3 py-2 text-center text-xs font-bold text-gray-700 hover:bg-gray-50 sm:flex-none"
                                >
                                    Ver muro
                                </Link>
                                <Link
                                    href={`/comunidad/${c.id}/admin`}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gray-900 px-3 py-2 text-center text-xs font-bold text-white hover:bg-gray-800 sm:flex-none"
                                >
                                    <Shield className="h-3.5 w-3.5" />
                                    Administrar
                                </Link>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
