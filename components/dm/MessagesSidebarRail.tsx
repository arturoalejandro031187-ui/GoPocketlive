'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, ChevronRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useDmPresenceHeartbeat } from '@/components/dm/useDmPresenceHeartbeat';
import { formatDmTime } from '@/lib/dm/format';

type Conv = {
    id: string;
    peer: {
        id: string;
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    } | null;
    last_message_preview: string | null;
    last_message_at: string | null;
    unread_count: number;
};

function label(p: Conv['peer']) {
    if (!p) return 'Usuario';
    return p.full_name?.trim() || p.nickname?.replace(/^@/, '') || 'Usuario';
}

export function MessagesSidebarRail() {
    const [token, setToken] = useState<string | null>(null);
    const [list, setList] = useState<Conv[]>([]);
    const [presence, setPresence] = useState<Record<string, { online: boolean }>>({});
    const [loading, setLoading] = useState(true);

    useDmPresenceHeartbeat(true);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setToken(s?.access_token ?? null));
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) {
            setList([]);
            setLoading(false);
            return;
        }
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const res = await fetch('/api/dm/conversations', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json().catch(() => ({}));
                if (!cancelled) setList(Array.isArray(data.conversations) ? data.conversations.slice(0, 5) : []);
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

    const peerIds = [...new Set(list.map((c) => c.peer?.id).filter(Boolean) as string[])];

    useEffect(() => {
        if (!token || peerIds.length === 0) return;
        let cancelled = false;
        (async () => {
            const res = await fetch(`/api/dm/presence?ids=${peerIds.join(',')}`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!cancelled && data.presence) setPresence(data.presence);
        })();
        return () => {
            cancelled = true;
        };
    }, [token, peerIds.join(',')]);

    if (!token) return null;

    return (
        <div className="px-2 pb-1.5">
            <div className="rounded-xl bg-white border border-gray-100 shadow-sm overflow-hidden">
                <Link
                    href="/mensajes"
                    className="flex items-center justify-between px-2.5 py-2 border-b border-gray-50 bg-gradient-to-r from-pink-50/80 to-white"
                >
                    <span className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-widest text-pink-700">
                        <MessageCircle className="w-3.5 h-3.5" />
                        Mensajes
                    </span>
                    <ChevronRight className="w-4 h-4 text-pink-400" />
                </Link>
                {loading ? (
                    <div className="flex justify-center py-6">
                        <Loader2 className="w-5 h-5 animate-spin text-pink-500" />
                    </div>
                ) : list.length === 0 ? (
                    <p className="text-[11px] text-gray-500 px-2 py-3 text-center">Sin conversaciones aún</p>
                ) : (
                    <ul className="divide-y divide-gray-50">
                        {list.slice(0, 4).map((c) => {
                            const p = c.peer;
                            const online = p?.id ? !!presence[p.id]?.online : false;
                            return (
                                <li key={c.id}>
                                    <Link
                                        href={`/mensajes/${c.id}`}
                                        className="flex items-center gap-2 px-2.5 py-2 hover:bg-gray-50/80 transition-colors"
                                    >
                                        <div className="relative shrink-0">
                                            <div className="w-8 h-8 rounded-full overflow-hidden ring-1 ring-gray-100 bg-gray-100">
                                                {p?.avatar_url ? (
                                                    <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-500">
                                                        {label(p)[0]?.toUpperCase()}
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500 animate-status-online' : 'bg-gray-400'}`} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-gray-900 truncate">{label(p)}</p>
                                            <p className="text-[11px] text-gray-500 truncate">
                                                {c.last_message_preview || ' '}
                                            </p>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                            <span className="text-[9px] text-gray-400">
                                                {formatDmTime(c.last_message_at)}
                                            </span>
                                            {c.unread_count > 0 && (
                                                <span className="min-w-[1rem] h-4 px-1 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center">
                                                    {c.unread_count > 9 ? '+' : c.unread_count}
                                                </span>
                                            )}
                                        </div>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <Link
                    href="/mensajes"
                    className="block text-center text-[11px] font-semibold text-pink-600 hover:text-pink-700 py-2 border-t border-gray-50"
                >
                    Ver todos
                </Link>
            </div>
        </div>
    );
}
