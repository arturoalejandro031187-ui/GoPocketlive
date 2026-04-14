'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { ChevronRight, MessageCircle, Plus, Search, Loader2, X } from 'lucide-react';
import { MensajesThread } from '@/components/dm/MensajesThread';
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

type SearchUser = { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseConversationId(pathname: string): string | null {
    const parts = pathname.replace(/\/$/, '').split('/').filter(Boolean);
    const idx = parts.indexOf('mensajes');
    if (idx < 0) return null;
    const seg = parts[idx + 1];
    if (!seg || !UUID_RE.test(seg)) return null;
    return seg;
}

function peerLabel(p: Conv['peer']) {
    if (!p) return 'Usuario';
    return p.full_name?.trim() || p.nickname?.replace(/^@/, '') || 'Usuario';
}

export function MensajesShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();
    const conversationId = parseConversationId(pathname || '');

    const [token, setToken] = useState<string | null>(null);
    const [conversations, setConversations] = useState<Conv[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [presence, setPresence] = useState<Record<string, { online: boolean }>>({});
    const [q, setQ] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [searchQ, setSearchQ] = useState('');
    const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [openingPeer, setOpeningPeer] = useState(false);
    const [peerBootstrap, setPeerBootstrap] = useState(false);
    /** Escritorio: oculta la columna de conversaciones para ampliar el hilo (se reabre con la pestaña). */
    const [listCollapsed, setListCollapsed] = useState(false);

    useDmPresenceHeartbeat(true);

    useEffect(() => {
        if (!conversationId) setListCollapsed(false);
    }, [conversationId]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) =>
            setToken(s?.access_token ?? null)
        );
        return () => sub.subscription.unsubscribe();
    }, []);

    const refreshList = useCallback(async () => {
        if (!token) {
            setConversations([]);
            setLoadingList(false);
            return;
        }
        setLoadingList(true);
        try {
            const res = await fetch('/api/dm/conversations', { headers: { authorization: `Bearer ${token}` } });
            const data = await res.json().catch(() => ({}));
            setConversations(Array.isArray(data.conversations) ? data.conversations : []);
        } catch {
            setConversations([]);
        } finally {
            setLoadingList(false);
        }
    }, [token]);

    useEffect(() => {
        void refreshList();
    }, [refreshList]);

    const peerIds = useMemo(() => {
        const ids = conversations.map((c) => c.peer?.id).filter(Boolean) as string[];
        return [...new Set(ids)];
    }, [conversations]);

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
        const t = setInterval(async () => {
            const res = await fetch(`/api/dm/presence?ids=${peerIds.join(',')}`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!cancelled && data.presence) setPresence(data.presence);
        }, 30000);
        return () => {
            cancelled = true;
            clearInterval(t);
        };
    }, [token, peerIds.join(',')]);

    useEffect(() => {
        const peer = searchParams.get('peer');
        if (!peer || !UUID_RE.test(peer) || !token || peerBootstrap) return;
        if (conversationId) return;
        if (!pathname?.endsWith('/mensajes') && pathname?.split('/').pop() !== 'mensajes') return;

        setPeerBootstrap(true);
        (async () => {
            try {
                const res = await fetch('/api/dm/conversations', {
                    method: 'POST',
                    headers: {
                        authorization: `Bearer ${token}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ peerId: peer }),
                });
                const data = await res.json().catch(() => ({}));
                if (data.conversationId) {
                    router.replace(`/mensajes/${data.conversationId}`);
                }
            } finally {
                setPeerBootstrap(false);
            }
        })();
    }, [searchParams, token, conversationId, pathname, router, peerBootstrap]);

    useEffect(() => {
        if (!modalOpen || !token) {
            setSearchResults([]);
            return;
        }
        const q = searchQ.trim();
        if (!q) {
            let cancelled = false;
            setSearchLoading(true);
            void (async () => {
                try {
                    const res = await fetch('/api/social/search-users', {
                        headers: { Authorization: `Bearer ${token}` },
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!cancelled) setSearchResults(Array.isArray(data.users) ? data.users : []);
                } catch {
                    if (!cancelled) setSearchResults([]);
                } finally {
                    if (!cancelled) setSearchLoading(false);
                }
            })();
            return () => {
                cancelled = true;
            };
        }
        const t = setTimeout(async () => {
            setSearchLoading(true);
            try {
                const res = await fetch(
                    `/api/social/search-users?q=${encodeURIComponent(q)}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                const data = await res.json().catch(() => ({}));
                setSearchResults(Array.isArray(data.users) ? data.users : []);
            } catch {
                setSearchResults([]);
            } finally {
                setSearchLoading(false);
            }
        }, 280);
        return () => clearTimeout(t);
    }, [modalOpen, searchQ, token]);

    const openWithUser = async (peerId: string) => {
        if (!token) return;
        setOpeningPeer(true);
        try {
            const res = await fetch('/api/dm/conversations', {
                method: 'POST',
                headers: {
                    authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ peerId }),
            });
            const data = await res.json().catch(() => ({}));
            if (data.conversationId) {
                setModalOpen(false);
                setSearchQ('');
                await refreshList();
                router.push(`/mensajes/${data.conversationId}`);
            }
        } finally {
            setOpeningPeer(false);
        }
    };

    const activeConv = conversations.find((c) => c.id === conversationId);
    const activeLabel = activeConv ? peerLabel(activeConv.peer) : '';

    const onlinePeers = useMemo(
        () =>
            conversations.filter((c) => c.peer?.id && presence[c.peer.id]?.online),
        [conversations, presence]
    );

    const filteredList = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!s) return conversations;
        return conversations.filter((c) => {
            const label = peerLabel(c.peer).toLowerCase();
            const nick = (c.peer?.nickname || '').toLowerCase();
            return label.includes(s) || nick.includes(s);
        });
    }, [conversations, q]);

    const showMobileThread = Boolean(conversationId);
    const hideDesktopList = Boolean(conversationId) && listCollapsed;

    return (
        <div className="flex flex-col lg:flex-row lg:h-[calc(100dvh-0px)] min-h-[calc(100dvh-4rem)] -mx-0 lg:mx-0 relative">
            <aside
                className={[
                    'flex flex-col border-r border-gray-200 bg-white shrink-0 lg:w-[min(100%,320px)] lg:max-w-[360px]',
                    showMobileThread ? 'hidden lg:flex' : 'flex',
                    hideDesktopList ? 'lg:hidden' : '',
                    'w-full lg:min-h-0 min-h-[calc(100dvh-4rem)]',
                ].join(' ')}
            >
                <div className="p-3 border-b border-gray-100 space-y-3 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <MessageCircle className="w-6 h-6 text-pink-600" />
                            Mensajes
                        </h1>
                        <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="p-2 rounded-xl bg-gradient-to-r from-red-600 to-pink-600 text-white shadow-sm"
                            title="Nuevo chat"
                        >
                            <Plus className="w-5 h-5" />
                        </button>
                    </div>
                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Buscar conversaciones…"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25"
                        />
                    </div>
                </div>

                <div className="px-3 pt-3 pb-2 shrink-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 mb-2">
                        En línea
                    </p>
                    <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
                        {loadingList ? (
                            <Loader2 className="w-6 h-6 animate-spin text-pink-500" />
                        ) : onlinePeers.length === 0 ? (
                            <p className="text-xs text-gray-400">Nadie en línea por ahora</p>
                        ) : (
                            onlinePeers.map((c) => {
                                const p = c.peer!;
                                return (
                                    <Link
                                        key={c.id}
                                        href={`/mensajes/${c.id}`}
                                        className="flex flex-col items-center gap-1 shrink-0 w-14"
                                    >
                                        <div className="relative shrink-0">
                                            <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-pink-200 bg-gray-100">
                                                {p.avatar_url ? (
                                                    <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center text-sm font-bold text-gray-600">
                                                        {peerLabel(c.peer)[0]?.toUpperCase()}
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-white ${presence[p.id]?.online ? 'bg-emerald-500 animate-status-online' : 'bg-gray-400'}`} />
                                        </div>
                                        <span className="text-[10px] text-center text-gray-700 truncate w-full">
                                            {(p.nickname || p.full_name || '?').replace(/^@/, '').split(' ')[0]}
                                        </span>
                                    </Link>
                                );
                            })
                        )}
                    </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3">
                    {loadingList ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="w-7 h-7 text-pink-600 animate-spin" />
                        </div>
                    ) : filteredList.length === 0 ? (
                        <p className="text-sm text-gray-500 text-center py-10 px-4">
                            No hay conversaciones. Pulsa + para escribir a alguien.
                        </p>
                    ) : (
                        <ul className="space-y-0.5">
                            {filteredList.map((c) => {
                                const p = c.peer;
                                const online = p?.id ? !!presence[p.id]?.online : false;
                                const active = c.id === conversationId;
                                return (
                                    <li key={c.id}>
                                        <Link
                                            href={`/mensajes/${c.id}`}
                                            className={[
                                                'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors',
                                                active ? 'bg-pink-50 ring-1 ring-pink-100' : 'hover:bg-gray-50',
                                            ].join(' ')}
                                        >
                                            <div className="relative shrink-0">
                                                <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 bg-gray-200 ring-1 ring-gray-100 transition-shadow">
                                                    {p?.avatar_url ? (
                                                        <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-sm font-bold text-gray-500">
                                                            {peerLabel(p)[0]?.toUpperCase()}
                                                        </div>
                                                    )}
                                                </div>
                                                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500 animate-status-online' : 'bg-gray-400'}`} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex justify-between gap-2 items-baseline">
                                                    <span className="font-semibold text-sm text-gray-900 truncate">
                                                        {peerLabel(p)}
                                                    </span>
                                                    <span className="text-[10px] text-gray-400 shrink-0">
                                                        {formatDmTime(c.last_message_at)}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2 items-center mt-0.5">
                                                    <p className="text-xs text-gray-500 truncate">
                                                        {c.last_message_preview || ' '}
                                                    </p>
                                                    {c.unread_count > 0 && (
                                                        <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                                                            {c.unread_count > 9 ? '9+' : c.unread_count}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </aside>

            <section
                className={[
                    'flex-1 min-w-0 min-h-0 flex flex-col bg-[#F0F2F5] lg:rounded-2xl lg:border lg:border-gray-200 lg:overflow-hidden relative',
                    showMobileThread ? 'flex' : 'hidden lg:flex',
                ].join(' ')}
            >
                {hideDesktopList ? (
                    <button
                        type="button"
                        onClick={() => setListCollapsed(false)}
                        className="hidden lg:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 flex-col items-center gap-0.5 pl-1 pr-2 py-2.5 rounded-r-xl bg-white border border-l-0 border-gray-200 shadow-md text-pink-700 hover:bg-pink-50 min-w-[2.75rem]"
                        aria-label="Mostrar lista de conversaciones"
                        title="Mostrar conversaciones"
                    >
                        <ChevronRight className="w-5 h-5 shrink-0" />
                        <span className="text-[9px] font-bold uppercase tracking-wide text-center leading-tight max-w-[2.5rem]">
                            Chats
                        </span>
                    </button>
                ) : null}
                {conversationId ? (
                    <MensajesThread
                        conversationId={conversationId}
                        peerLabel={activeLabel || 'Chat'}
                        peerProfile={activeConv?.peer ?? null}
                        onBackMobile={() => router.push('/mensajes')}
                        onCollapseList={() => setListCollapsed(true)}
                    />
                ) : (
                    <div className="hidden lg:flex flex-1 flex-col items-center justify-center text-gray-500 p-8">
                        <MessageCircle className="w-16 h-16 text-pink-200 mb-4" />
                        <p className="text-lg font-semibold text-gray-700">Tus mensajes privados</p>
                        <p className="text-sm text-center max-w-sm mt-2">
                            Elige una conversación a la izquierda o inicia una nueva con el botón +.
                        </p>
                    </div>
                )}
            </section>

            {modalOpen && (
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <button
                        type="button"
                        className="absolute inset-0 bg-black/40"
                        aria-label="Cerrar"
                        onClick={() => setModalOpen(false)}
                    />
                    <div className="relative bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md max-h-[85vh] flex flex-col">
                        <div className="flex items-center justify-between p-4 border-b border-gray-100">
                            <p className="font-bold text-gray-900">Nuevo mensaje</p>
                            <button
                                type="button"
                                className="p-2 rounded-lg hover:bg-gray-100"
                                onClick={() => setModalOpen(false)}
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-3 border-b border-gray-50">
                            <input
                                autoFocus
                                value={searchQ}
                                onChange={(e) => setSearchQ(e.target.value)}
                                placeholder="Buscar por nombre o @usuario"
                                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                            />
                        </div>
                        <div className="flex-1 overflow-y-auto p-2">
                            {!searchQ.trim() && !searchLoading && (
                                <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                                    Te siguen
                                </p>
                            )}
                            {searchLoading ? (
                                <div className="flex justify-center py-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-pink-600" />
                                </div>
                            ) : searchResults.length === 0 ? (
                                <p className="text-sm text-gray-500 text-center py-8 px-4">
                                    {!searchQ.trim()
                                        ? 'Aún nadie te sigue. Busca por nombre o @usuario abajo.'
                                        : 'Sin resultados.'}
                                </p>
                            ) : (
                                <ul className="space-y-1">
                                    {searchResults.map((u) => (
                                        <li key={u.id}>
                                            <button
                                                type="button"
                                                disabled={openingPeer}
                                                onClick={() => void openWithUser(u.id)}
                                                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-50 text-left"
                                            >
                                                <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 shrink-0">
                                                    {u.avatar_url ? (
                                                        <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-sm font-bold text-gray-500">
                                                            {(u.full_name || u.nickname || '?')[0]}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-sm text-gray-900 truncate">
                                                        {u.full_name || u.nickname || 'Usuario'}
                                                    </p>
                                                    {u.nickname && (
                                                        <p className="text-xs text-gray-500">@{u.nickname.replace(/^@/, '')}</p>
                                                    )}
                                                </div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {peerBootstrap && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] bg-white shadow-lg rounded-full px-4 py-2 flex items-center gap-2 text-sm text-gray-700">
                    <Loader2 className="w-4 h-4 animate-spin text-pink-600" />
                    Abriendo chat…
                </div>
            )}

            {children}
        </div>
    );
}
