'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Clock, PlusCircle, ChevronRight, Shield } from 'lucide-react';
import { getRecentCommunities, type RecentCommunity } from '@/lib/communities/recentVisits';

type Mine = { id: string; name: string; cover_url: string | null; privacy: string; my_role?: string };

/** Mis comunidades + visitados recientes — cualquier usuario con sesión */
export function DashboardCommunitiesRail() {
    const [mine, setMine] = useState<Mine[]>([]);
    const [recent, setRecent] = useState<RecentCommunity[]>([]);

    const refreshRecent = () => setRecent(getRecentCommunities());

    useEffect(() => {
        refreshRecent();
        const onVis = () => refreshRecent();
        window.addEventListener('gp_community_visit', onVis);
        return () => window.removeEventListener('gp_community_visit', onVis);
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const { supabase } = await import('@/lib/supabase/client');
            const { data: s } = await supabase.auth.getSession();
            const tok = s.session?.access_token;
            if (!tok) return;
            try {
                const res = await fetch('/api/communities?mine=1', {
                    headers: { authorization: `Bearer ${tok}` },
                });
                const data = await res.json().catch(() => ({}));
                if (!cancelled) setMine(data.communities || []);
            } catch {
                if (!cancelled) setMine([]);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <div className="px-2 pb-1.5 space-y-2">
            <div className="rounded-xl adm-gradient-soft-br border adm-border p-2.5">
                <Link
                    href="/dashboard/comunidades/crear"
                    className="flex items-center gap-2 text-sm font-bold adm-text hover:opacity-90"
                >
                    <PlusCircle className="w-4 h-4 shrink-0 adm-icon" />
                    Crear comunidad
                </Link>
                <p className="text-[10px] adm-text mt-1 leading-snug opacity-90">Grupos públicos o privados — para todos los perfiles</p>
                <Link
                    href="/dashboard/comunidades"
                    className="mt-2 flex items-center gap-1.5 text-[11px] font-bold adm-text hover:opacity-90"
                >
                    <Shield className="h-3.5 w-3.5 shrink-0 adm-icon" />
                    Administrar mis comunidades
                </Link>
            </div>

            {mine.length > 0 && (
                <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 px-3 mb-1.5 flex items-center gap-1">
                        <Users className="w-3 h-3" /> Mis comunidades
                    </p>
                    <div className="space-y-0.5">
                        {mine.slice(0, 5).map((c) => (
                            <Link
                                key={c.id}
                                href={`/comunidad/${c.id}`}
                                className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-50 group"
                            >
                                <div className="w-7 h-7 rounded-lg bg-gray-200 overflow-hidden shrink-0 ring-1 ring-gray-100">
                                    {c.cover_url ? (
                                        <img src={c.cover_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-gray-400">
                                            {c.name[0]}
                                        </div>
                                    )}
                                </div>
                                <span className="truncate flex-1 font-medium group-hover:text-[var(--admin-p)]">{c.name}</span>
                                <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            {recent.length > 0 && (
                <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 px-3 mb-1.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Visitadas
                    </p>
                    <div className="space-y-0.5">
                        {recent.slice(0, 4).map((c) => (
                            <Link
                                key={c.id}
                                href={`/comunidad/${c.id}`}
                                className="flex items-center gap-2 px-2 py-1 rounded-lg text-[11px] text-gray-600 hover:bg-gray-50 truncate"
                            >
                                <span className="truncate">{c.name}</span>
                            </Link>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
