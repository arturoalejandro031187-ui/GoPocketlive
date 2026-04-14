'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Clock, PlusCircle, ChevronRight } from 'lucide-react';
import { getRecentCommunities, type RecentCommunity } from '@/lib/communities/recentVisits';

type Mine = { id: string; name: string; cover_url: string | null };

/** Bloque en el perfil propio: mis comunidades + visitadas (cualquier usuario logueado) */
export function ProfileCommunitiesCard() {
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
            if (!tok || cancelled) return;
            const res = await fetch('/api/communities?mine=1', {
                headers: { authorization: `Bearer ${tok}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!cancelled) setMine(data.communities || []);
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">Comunidades</p>
            <Link
                href="/dashboard/comunidades/crear"
                className="flex items-center gap-2 text-sm font-bold text-pink-600 hover:text-pink-700"
            >
                <PlusCircle className="w-4 h-4 shrink-0" />
                Crear comunidad
            </Link>
            <p className="text-[10px] text-gray-400 leading-snug">Grupos públicos o privados — igual que Facebook</p>

            {mine.length > 0 && (
                <div>
                    <p className="text-[10px] font-bold text-gray-500 uppercase mb-1.5 flex items-center gap-1">
                        <Users className="w-3 h-3" /> Mis grupos
                    </p>
                    <ul className="space-y-1">
                        {mine.slice(0, 6).map((c) => (
                            <li key={c.id}>
                                <Link
                                    href={`/comunidad/${c.id}`}
                                    className="flex items-center gap-2 text-sm text-gray-700 hover:text-pink-600 py-1"
                                >
                                    <span className="w-7 h-7 rounded-lg bg-gray-100 overflow-hidden shrink-0">
                                        {c.cover_url ? (
                                            <img src={c.cover_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="flex items-center justify-center text-[10px] font-bold text-gray-400 w-full h-full">
                                                {c.name[0]}
                                            </span>
                                        )}
                                    </span>
                                    <span className="truncate flex-1">{c.name}</span>
                                    <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {recent.length > 0 && (
                <div>
                    <p className="text-[10px] font-bold text-gray-500 uppercase mb-1.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Visitados
                    </p>
                    <ul className="space-y-1">
                        {recent.slice(0, 5).map((c) => (
                            <li key={c.id}>
                                <Link href={`/comunidad/${c.id}`} className="text-xs text-gray-600 hover:text-pink-600 truncate block py-0.5">
                                    {c.name}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
