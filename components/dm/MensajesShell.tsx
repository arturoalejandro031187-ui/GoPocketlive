'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { ChevronDown, ChevronRight, MessageCircle, Plus, Search, Loader2, X } from 'lucide-react';
import { MensajesThread } from '@/components/dm/MensajesThread';
import { formatDmTime } from '@/lib/dm/format';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';

type Conv = {
    id: string;
    inbox_kind?: string;
    business_profile_id?: string | null;
    channel_id?: string | null;
    thread_title?: string | null;
    thread_avatar_url?: string | null;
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

export type InboxScope =
    | 'personal'
    | { type: 'business'; id: string; name?: string }
    | { type: 'channel'; id: string; name?: string };

function inboxScopeFromSearch(sp: URLSearchParams): InboxScope {
    const s = (sp.get('scope') || 'personal').toLowerCase();
    if (s === 'business') {
        const id = (sp.get('businessProfileId') || '').trim();
        if (id) return { type: 'business', id };
    }
    if (s === 'channel') {
        const id = (sp.get('channelId') || '').trim();
        if (id) return { type: 'channel', id };
    }
    return 'personal';
}

function inboxQuery(scope: InboxScope): string {
    if (scope === 'personal') return 'scope=personal';
    if (scope.type === 'business') return `scope=business&businessProfileId=${encodeURIComponent(scope.id)}`;
    return `scope=channel&channelId=${encodeURIComponent(scope.id)}`;
}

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

function peerLabel(p: Conv['peer'], threadTitle?: string | null) {
    if (threadTitle?.trim()) return threadTitle.trim();
    if (!p) return 'Usuario';
    return p.full_name?.trim() || p.nickname?.replace(/^@/, '') || 'Usuario';
}

function conversationHref(c: Conv, scope: InboxScope): string {
    const q = inboxQuery(scope);
    return `/mensajes/${c.id}?${q}`;
}

/** Avatar compacto en el selector de bandeja (perfil, empresa o canal). */
function BandejaScopeAvatar({
    imageUrl,
    label,
    selected,
}: {
    imageUrl: string | null | undefined;
    label: string;
    selected: boolean;
}) {
    const initial = (label.trim()[0] || '?').toUpperCase();
    return (
        <span
            className={[
                'shrink-0 w-7 h-7 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500',
                selected ? 'ring-2 ring-[var(--admin-p)] ring-offset-1' : 'ring-1 ring-gray-200',
            ].join(' ')}
        >
            {imageUrl ? (
                <img src={imageUrl} alt="" className="w-full h-full object-cover" />
            ) : (
                initial
            )}
        </span>
    );
}

export function MensajesShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();
    const conversationId = parseConversationId(pathname || '');
    const { businessProfiles } = useBusinessProfile();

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
    const [inboxScope, setInboxScope] = useState<InboxScope>('personal');
    const [bandejaDropdownOpen, setBandejaDropdownOpen] = useState(false);
    const bandejaDropdownRef = useRef<HTMLDivElement>(null);
    const [channels, setChannels] = useState<Array<{ id: string; display_name: string | null; avatar_url: string | null }>>([]);
    const [personalBandeja, setPersonalBandeja] = useState<{ avatar_url: string | null; initialLabel: string }>({
        avatar_url: null,
        initialLabel: 'P',
    });

    const fetchWithTimeout = useCallback(
        async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 30000): Promise<Response> => {
            const controller = new AbortController();
            const timer = window.setTimeout(() => controller.abort(), timeoutMs);
            try {
                return await fetch(input, { ...init, signal: controller.signal });
            } finally {
                window.clearTimeout(timer);
            }
        },
        [],
    );

    useEffect(() => {
        setInboxScope(inboxScopeFromSearch(searchParams));
        setBandejaDropdownOpen(false);
    }, [searchParams]);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const uid = sessionData.session?.user?.id;
            if (!uid) {
                if (!cancelled) setPersonalBandeja({ avatar_url: null, initialLabel: 'P' });
                return;
            }
            const { data } = await supabase
                .from('profiles')
                .select('avatar_url, full_name, nickname')
                .eq('id', uid)
                .maybeSingle();
            if (cancelled) return;
            const name =
                data?.full_name?.trim() ||
                data?.nickname?.replace(/^@/, '').trim() ||
                'Personal';
            setPersonalBandeja({
                avatar_url: data?.avatar_url ?? null,
                initialLabel: name,
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [token]);

    useEffect(() => {
        if (!conversationId) setListCollapsed(false);
    }, [conversationId]);

    useEffect(() => {
        if (!bandejaDropdownOpen) return;
        const onDoc = (e: MouseEvent) => {
            if (bandejaDropdownRef.current && !bandejaDropdownRef.current.contains(e.target as Node)) {
                setBandejaDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onDoc);
        return () => document.removeEventListener('mousedown', onDoc);
    }, [bandejaDropdownOpen]);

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
            const q = inboxQuery(inboxScope);
            const res = await fetchWithTimeout(`/api/dm/conversations?${q}`, { headers: { authorization: `Bearer ${token}` } });
            const data = await res.json().catch(() => ({}));
            setConversations(Array.isArray(data.conversations) ? data.conversations : []);
        } catch {
            logClientUiIssue({ eventType: 'ui_dm_load_conversations_error', details: String(inboxScope === 'personal' ? 'personal' : inboxScope.type) });
            setConversations([]);
        } finally {
            setLoadingList(false);
        }
    }, [token, inboxScope, fetchWithTimeout]);

    useEffect(() => {
        if (!token) {
            setChannels([]);
            return;
        }
        let cancelled = false;
        void (async () => {
            try {
                const res = await fetchWithTimeout('/api/creator-channels', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json().catch(() => ({}));
                if (!cancelled && Array.isArray(data.channels)) setChannels(data.channels);
            } catch {
                if (!cancelled) setChannels([]);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [token, fetchWithTimeout]);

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
            const res = await fetchWithTimeout(`/api/dm/presence?ids=${peerIds.join(',')}`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!cancelled && data.presence) setPresence(data.presence);
        })();
        const t = setInterval(async () => {
            const res = await fetchWithTimeout(`/api/dm/presence?ids=${peerIds.join(',')}`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!cancelled && data.presence) setPresence(data.presence);
        }, 20000);
        return () => {
            cancelled = true;
            clearInterval(t);
        };
    }, [token, peerIds.join(','), fetchWithTimeout]);

    useEffect(() => {
        /** GoMart y enlaces antiguos usan `to=`; la bandeja oficial usa `peer=`. */
        const peer = searchParams.get('peer') || searchParams.get('to');
        if (!peer || !UUID_RE.test(peer) || !token || peerBootstrap) return;
        if (conversationId) return;
        if (!pathname?.endsWith('/mensajes') && pathname?.split('/').pop() !== 'mensajes') return;

        const biz = (searchParams.get('businessProfileId') || '').trim();
        const ch = (searchParams.get('channelId') || '').trim();

        setPeerBootstrap(true);
        (async () => {
            try {
                const res = await fetch('/api/dm/conversations', {
                    method: 'POST',
                    headers: {
                        authorization: `Bearer ${token}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        peerId: peer,
                        ...(biz ? { businessProfileId: biz } : {}),
                        ...(ch ? { channelId: ch } : {}),
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (data.conversationId) {
                    let q = 'scope=personal';
                    if (ch) q = `scope=channel&channelId=${encodeURIComponent(ch)}`;
                    else if (biz) q = `scope=business&businessProfileId=${encodeURIComponent(biz)}`;
                    router.replace(`/mensajes/${data.conversationId}?${q}`);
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
            const body: Record<string, string> = { peerId };
            if (inboxScope !== 'personal' && inboxScope.type === 'business') {
                body.businessProfileId = inboxScope.id;
            } else if (inboxScope !== 'personal' && inboxScope.type === 'channel') {
                body.channelId = inboxScope.id;
            }
            const res = await fetch('/api/dm/conversations', {
                method: 'POST',
                headers: {
                    authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (data.conversationId) {
                setModalOpen(false);
                setSearchQ('');
                await refreshList();
                router.push(`/mensajes/${data.conversationId}?${inboxQuery(inboxScope)}`);
            }
        } finally {
            setOpeningPeer(false);
        }
    };

    const activeConv = conversations.find((c) => c.id === conversationId);
    const activeLabel = activeConv ? peerLabel(activeConv.peer, activeConv.thread_title) : '';

    const onlinePeers = useMemo(
        () =>
            conversations.filter((c) => c.peer?.id && presence[c.peer.id]?.online),
        [conversations, presence]
    );

    const filteredList = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!s) return conversations;
        return conversations.filter((c) => {
            const label = peerLabel(c.peer, c.thread_title).toLowerCase();
            const nick = (c.peer?.nickname || '').toLowerCase();
            return label.includes(s) || nick.includes(s);
        });
    }, [conversations, q]);

    /** Canal/empresa efectivos: bandeja en URL o hilo abierto (dueño puede tener scope=personal y seguir en un DM de canal). */
    const effectiveChannelIdForDm = useMemo(() => {
        if (inboxScope !== 'personal' && inboxScope.type === 'channel') {
            const id = inboxScope.id;
            if (channels.some((ch) => ch.id === id) || activeConv?.channel_id === id) return id;
            return null;
        }
        const cid = activeConv?.channel_id;
        if (cid && channels.some((ch) => ch.id === cid)) return cid;
        return null;
    }, [inboxScope, activeConv, channels]);

    const effectiveBusinessIdForDm = useMemo(() => {
        if (inboxScope !== 'personal' && inboxScope.type === 'business') {
            const id = inboxScope.id;
            if (businessProfiles.some((bp) => bp.id === id) || activeConv?.business_profile_id === id) return id;
            return null;
        }
        const bid = activeConv?.business_profile_id;
        if (bid && businessProfiles.some((bp) => bp.id === bid)) return bid;
        return null;
    }, [inboxScope, activeConv, businessProfiles]);

    const actingChannelPreviewForThread = useMemo(() => {
        const id = effectiveChannelIdForDm;
        if (!id) return null;
        const ch = channels.find((c) => c.id === id);
        if (ch) {
            return {
                id: ch.id,
                displayName: ch.display_name?.trim() || 'Canal',
                avatar_url: ch.avatar_url,
            };
        }
        if (activeConv?.channel_id === id) {
            return {
                id,
                displayName: activeConv.thread_title?.trim() || 'Canal',
                avatar_url: activeConv.thread_avatar_url,
            };
        }
        return null;
    }, [effectiveChannelIdForDm, channels, activeConv]);

    const actingBusinessPreviewForThread = useMemo(() => {
        const id = effectiveBusinessIdForDm;
        if (!id) return null;
        const bp = businessProfiles.find((b) => b.id === id);
        if (bp) {
            return {
                id: bp.id,
                name: bp.name,
                avatar_url: bp.avatar_url,
                handle: bp.handle,
            };
        }
        if (activeConv?.business_profile_id === id) {
            return {
                id,
                name: activeConv.thread_title?.trim() || 'Empresa',
                avatar_url: activeConv.thread_avatar_url,
                handle: undefined,
            };
        }
        return null;
    }, [effectiveBusinessIdForDm, businessProfiles, activeConv]);

    const showMobileThread = Boolean(conversationId);
    const hideDesktopList = Boolean(conversationId) && listCollapsed;

    const bandejaSelectionDisplay = useMemo(() => {
        if (inboxScope === 'personal') {
            return {
                label: 'Personal',
                imageUrl: personalBandeja.avatar_url,
                initialLabel: personalBandeja.initialLabel,
            };
        }
        if (inboxScope.type === 'business') {
            const bp = businessProfiles.find((b) => b.id === inboxScope.id);
            return {
                label: bp?.name || 'Empresa',
                imageUrl: bp?.avatar_url ?? null,
                initialLabel: bp?.name || 'E',
            };
        }
        const ch = channels.find((c) => c.id === inboxScope.id);
        return {
            label: ch?.display_name?.trim() || 'Canal',
            imageUrl: ch?.avatar_url ?? null,
            initialLabel: ch?.display_name?.trim() || 'Canal',
        };
    }, [inboxScope, businessProfiles, channels, personalBandeja]);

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
                            <MessageCircle className="w-6 h-6 adm-icon" />
                            Mensajes
                        </h1>
                        <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="p-2 rounded-xl adm-gradient-r shadow-sm"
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
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none adm-input"
                        />
                    </div>
                </div>

                <div className="px-3 pb-2 shrink-0 border-b border-gray-50">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 mb-1.5">Bandeja</p>
                    <div className="relative" ref={bandejaDropdownRef}>
                        <button
                            type="button"
                            onClick={() => setBandejaDropdownOpen((o) => !o)}
                            aria-expanded={bandejaDropdownOpen}
                            aria-haspopup="listbox"
                            className="w-full inline-flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white pl-1.5 pr-2 py-1.5 text-left text-[12px] font-semibold text-gray-800 shadow-sm hover:bg-gray-50/80 transition-colors"
                        >
                            <span className="flex items-center gap-2 min-w-0">
                                <BandejaScopeAvatar
                                    imageUrl={bandejaSelectionDisplay.imageUrl}
                                    label={bandejaSelectionDisplay.initialLabel}
                                    selected={false}
                                />
                                <span className="truncate">{bandejaSelectionDisplay.label}</span>
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 shrink-0 text-gray-500 transition-transform ${bandejaDropdownOpen ? 'rotate-180' : ''}`}
                                aria-hidden
                            />
                        </button>
                        {bandejaDropdownOpen ? (
                            <ul
                                role="listbox"
                                className="absolute left-0 right-0 z-50 mt-1 max-h-[min(16rem,calc(100dvh-12rem))] overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg ring-1 ring-black/5"
                            >
                                <li role="option" aria-selected={inboxScope === 'personal'}>
                                    <button
                                        type="button"
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-left text-[12px] font-medium ${
                                            inboxScope === 'personal' ? 'adm-link-active' : 'text-gray-700 hover:bg-gray-50'
                                        }`}
                                        onClick={() => {
                                            router.push('/mensajes?scope=personal');
                                            setBandejaDropdownOpen(false);
                                        }}
                                    >
                                        <BandejaScopeAvatar
                                            imageUrl={personalBandeja.avatar_url}
                                            label={personalBandeja.initialLabel}
                                            selected={inboxScope === 'personal'}
                                        />
                                        <span className="truncate">Personal</span>
                                    </button>
                                </li>
                                {businessProfiles.map((bp) => {
                                    const sel =
                                        inboxScope !== 'personal' && inboxScope.type === 'business' && inboxScope.id === bp.id;
                                    return (
                                        <li key={bp.id} role="option" aria-selected={sel}>
                                            <button
                                                type="button"
                                                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-[12px] font-medium ${
                                                    sel ? 'adm-link-active' : 'text-gray-700 hover:bg-gray-50'
                                                }`}
                                                onClick={() => {
                                                    router.push(
                                                        `/mensajes?scope=business&businessProfileId=${encodeURIComponent(bp.id)}`,
                                                    );
                                                    setBandejaDropdownOpen(false);
                                                }}
                                            >
                                                <BandejaScopeAvatar imageUrl={bp.avatar_url} label={bp.name} selected={sel} />
                                                <span className="truncate">{bp.name}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                                {channels.map((ch) => {
                                    const sel =
                                        inboxScope !== 'personal' &&
                                        inboxScope.type === 'channel' &&
                                        inboxScope.id === ch.id;
                                    const label = ch.display_name?.trim() || 'Canal';
                                    return (
                                        <li key={ch.id} role="option" aria-selected={sel}>
                                            <button
                                                type="button"
                                                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-[12px] font-medium ${
                                                    sel ? 'adm-link-active' : 'text-gray-700 hover:bg-gray-50'
                                                }`}
                                                onClick={() => {
                                                    router.push(
                                                        `/mensajes?scope=channel&channelId=${encodeURIComponent(ch.id)}`,
                                                    );
                                                    setBandejaDropdownOpen(false);
                                                }}
                                            >
                                                <BandejaScopeAvatar imageUrl={ch.avatar_url} label={label} selected={sel} />
                                                <span className="truncate">{label}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : null}
                    </div>
                </div>

                <div className="px-3 pt-3 pb-2 shrink-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 mb-2">
                        En línea
                    </p>
                    <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
                        {loadingList ? (
                            <Loader2 className="w-6 h-6 animate-spin adm-icon" />
                        ) : onlinePeers.length === 0 ? (
                            <p className="text-xs text-gray-400">Nadie en línea por ahora</p>
                        ) : (
                            onlinePeers.map((c) => {
                                const p = c.peer!;
                                return (
                                    <Link
                                        key={c.id}
                                        href={conversationHref(c, inboxScope)}
                                        className="flex flex-col items-center gap-1 shrink-0 w-14"
                                    >
                                        <div className="relative shrink-0">
                                            <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-[var(--admin-p-border)] bg-gray-100">
                                                {p.avatar_url ? (
                                                    <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center text-sm font-bold text-gray-600">
                                                        {peerLabel(c.peer, c.thread_title)[0]?.toUpperCase()}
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
                            <Loader2 className="w-7 h-7 adm-icon animate-spin" />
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
                                            href={conversationHref(c, inboxScope)}
                                            className={[
                                                'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors',
                                                active ? 'adm-bg-soft ring-1 adm-border-light' : 'hover:bg-gray-50',
                                            ].join(' ')}
                                        >
                                            <div className="relative shrink-0">
                                                <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 bg-gray-200 ring-1 ring-gray-100 transition-shadow">
                                                    {p?.avatar_url ? (
                                                        <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-sm font-bold text-gray-500">
                                                            {peerLabel(p, c.thread_title)[0]?.toUpperCase()}
                                                        </div>
                                                    )}
                                                </div>
                                                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500 animate-status-online' : 'bg-gray-400'}`} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex justify-between gap-2 items-baseline">
                                                    <span className="font-semibold text-sm text-gray-900 truncate">
                                                        {peerLabel(p, c.thread_title)}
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
                                                        <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-[var(--admin-p)] text-white text-[10px] font-bold flex items-center justify-center">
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

                <div className="hidden lg:block shrink-0 border-t border-gray-100 p-3 bg-gray-50/80">
                    <LiveSidebarAd fetchContext="shell" columnSlots={1} className="w-full shrink-0 border-0 shadow-sm" />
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
                        className="hidden lg:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 flex-col items-center gap-0.5 pl-1 pr-2 py-2.5 rounded-r-xl bg-white border border-l-0 border-gray-200 shadow-md adm-text adm-hover-soft min-w-[2.75rem]"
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
                        threadAvatarUrl={activeConv?.thread_avatar_url ?? null}
                        threadInboxKind={activeConv?.inbox_kind ?? null}
                        sendActingBusinessId={effectiveBusinessIdForDm}
                        sendActingChannelId={effectiveChannelIdForDm}
                        actingChannelPreview={actingChannelPreviewForThread}
                        actingBusinessPreview={actingBusinessPreviewForThread}
                        onBackMobile={() => router.push(`/mensajes?${inboxQuery(inboxScope)}`)}
                        onCollapseList={() => setListCollapsed(true)}
                    />
                ) : (
                    <div className="hidden lg:flex flex-1 flex-col items-center justify-center text-gray-500 p-8">
                        <MessageCircle className="w-16 h-16 text-[var(--admin-p-border)] mb-4" />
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
                                    <Loader2 className="w-6 h-6 animate-spin adm-icon" />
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
                    <Loader2 className="w-4 h-4 animate-spin adm-icon" />
                    Abriendo chat…
                </div>
            )}

            {children}
        </div>
    );
}
