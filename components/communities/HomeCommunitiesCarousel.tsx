'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, ChevronRight, PlusCircle, Lock, Globe, Loader2 } from 'lucide-react';

type C = { id: string; name: string; cover_url: string | null; privacy: string };

export function HomeCommunitiesCarousel({ token, loggedIn }: { token: string | null; loggedIn: boolean }) {
    const [list, setList] = useState<C[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const headers: HeadersInit = {};
                if (token) (headers as Record<string, string>).authorization = `Bearer ${token}`;
                const res = await fetch('/api/communities?suggested=1&limit=16', { headers });
                const data = await res.json().catch(() => ({}));
                if (!cancelled) setList(data.communities || []);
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

    if (loading && list.length === 0) {
        return (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 flex items-center justify-center gap-2 text-gray-500 text-sm">
                <Loader2 className="w-5 h-5 animate-spin" />
                Cargando comunidades…
            </div>
        );
    }

    if (!list.length && !loggedIn) return null;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-100">
                <div className="flex items-center gap-2 min-w-0">
                    <Users className="w-5 h-5 text-pink-600 shrink-0" />
                    <div className="min-w-0">
                        <h2 className="font-bold text-gray-900 text-sm">Comunidades</h2>
                        <p className="text-[10px] text-gray-400 truncate">Grupos públicos — cualquier cuenta puede crear uno</p>
                    </div>
                </div>
                {loggedIn && (
                    <Link
                        href="/dashboard/comunidades/crear"
                        className="flex items-center gap-1 shrink-0 text-xs font-bold text-white bg-gradient-to-r from-pink-600 to-rose-600 px-3 py-2 rounded-xl hover:opacity-95 transition-opacity"
                    >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Crear
                    </Link>
                )}
            </div>
            {list.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto p-3 pb-4 scrollbar-hide snap-x snap-mandatory">
                    {list.map((c) => (
                        <Link
                            key={c.id}
                            href={`/comunidad/${c.id}`}
                            className="flex-shrink-0 w-[140px] sm:w-[160px] snap-start group"
                        >
                            <div className="aspect-[16/10] rounded-xl bg-gradient-to-br from-pink-200 to-rose-300 overflow-hidden ring-1 ring-gray-100 group-hover:ring-pink-400 transition-all shadow-sm">
                                {c.cover_url ? (
                                    <img src={c.cover_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <Users className="w-8 h-8 text-white/80" />
                                    </div>
                                )}
                            </div>
                            <p className="mt-1.5 text-xs font-bold text-gray-900 line-clamp-2 leading-tight group-hover:text-pink-600">
                                {c.name}
                            </p>
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-gray-400 mt-0.5">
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
                        </Link>
                    ))}
                </div>
            ) : (
                <div className="px-4 py-6 text-center text-sm text-gray-500">
                    Aún no hay comunidades públicas. {loggedIn ? '¡Crea la primera!' : 'Entra y crea una.'}
                </div>
            )}
            {list.length > 0 && loggedIn && (
                <Link
                    href="/dashboard"
                    className="flex items-center justify-center gap-1 py-2.5 text-xs font-bold text-pink-600 hover:bg-pink-50 border-t border-gray-100"
                >
                    Mis comunidades en el panel <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            )}
        </div>
    );
}
