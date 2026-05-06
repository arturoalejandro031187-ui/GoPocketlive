'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import { ArrowLeft, ChevronsLeft, Loader2, Paperclip, Send, Link2, X, FileText, Gift } from 'lucide-react';
import { LinkPreviewCard } from '@/components/social/LinkPreviewCard';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { dmSenderLabel, formatDmTime } from '@/lib/dm/format';
import { publicProfileHeadlineName } from '@/lib/social/publicDisplayName';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

const GiftReactionAnimation = dynamic(() => import('./GiftReactionAnimation').then(mod => mod.GiftReactionAnimation), { ssr: false });

type SenderSnippet = {
    id: string;
    full_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
    acting_as?: 'business' | 'channel';
    acting_id?: string;
    acting_handle?: string | null;
};

type Att = {
    id?: string;
    kind: string;
    url: string;
    mime?: string | null;
    file_name?: string | null;
    size_bytes?: number | null;
    meta?: Record<string, any> | null;
};

type Msg = {
    id: string;
    sender_id: string;
    body: string;
    created_at: string;
    attachments: Att[];
    link_preview?: LinkPreviewRecord | null;
    sender?: SenderSnippet;
};

type PendingAtt = {
    kind: 'image' | 'video' | 'file' | 'link';
    url: string;
    mime?: string | null;
    file_name?: string | null;
    size_bytes?: number | null;
};

function resolveSenderSnippet(
    m: Msg,
    me: string | null,
    myProfile: SenderSnippet | null,
    peerProfile: SenderSnippet | null
): SenderSnippet {
    const base = m.sender;

    // Yo: identidad explícita del API (canal/empresa) o snapshot del perfil
    if (me && m.sender_id === me) {
        if (base?.acting_as === 'business' || base?.acting_as === 'channel') {
            return base as SenderSnippet;
        }
        if (base?.full_name || base?.nickname || base?.avatar_url) {
            return base as SenderSnippet;
        }
        if (myProfile) return myProfile;
        return (base ?? { id: m.sender_id, full_name: null, nickname: null, avatar_url: null }) as SenderSnippet;
    }

    // Otro participante: el API suele adjuntar solo el perfil personal del host; para visitantes
    // la lista de conversaciones ya enriqueció peer con nombre/foto de canal o empresa.
    if (peerProfile && m.sender_id === peerProfile.id) {
        if (base?.acting_as === 'business' || base?.acting_as === 'channel') {
            return {
                ...peerProfile,
                ...base,
                full_name: base.full_name ?? peerProfile.full_name,
                nickname: base.nickname ?? peerProfile.nickname,
                avatar_url: base.avatar_url ?? peerProfile.avatar_url,
            };
        }
        return peerProfile;
    }

    if (base?.acting_as || base?.full_name || base?.nickname || base?.avatar_url) return base as SenderSnippet;
    return base ?? { id: m.sender_id, full_name: null, nickname: null, avatar_url: null };
}

/** Si el API no trae marca de empresa/canal en el mensaje, alineamos nombre y foto con la bandeja activa. */
function resolveSenderSnippetForThread(
    m: Msg,
    me: string | null,
    myProfile: SenderSnippet | null,
    peerProfile: SenderSnippet | null,
    opts: {
        sendActingChannelId: string | null;
        sendActingBusinessId: string | null;
        actingChannelPreview: { id: string; displayName: string; avatar_url: string | null } | null;
        actingBusinessPreview: { id: string; name: string; avatar_url: string | null; handle?: string | null } | null;
    }
): SenderSnippet {
    const base = resolveSenderSnippet(m, me, myProfile, peerProfile);
    if (!me || m.sender_id !== me) return base;

    const { sendActingChannelId, sendActingBusinessId, actingChannelPreview, actingBusinessPreview } = opts;

    if (sendActingChannelId && actingChannelPreview?.id === sendActingChannelId) {
        const apiOk =
            m.sender?.acting_as === 'channel' && m.sender?.acting_id === sendActingChannelId;
        if (apiOk) return base;
        return {
            id: me,
            full_name: actingChannelPreview.displayName,
            nickname: null,
            avatar_url: actingChannelPreview.avatar_url,
            acting_as: 'channel',
            acting_id: sendActingChannelId,
        };
    }

    if (sendActingBusinessId && actingBusinessPreview?.id === sendActingBusinessId) {
        const apiOk =
            m.sender?.acting_as === 'business' && m.sender?.acting_id === sendActingBusinessId;
        if (apiOk) return base;
        return {
            id: me,
            full_name: actingBusinessPreview.name,
            nickname: null,
            avatar_url: actingBusinessPreview.avatar_url,
            acting_as: 'business',
            acting_id: sendActingBusinessId,
            acting_handle: actingBusinessPreview.handle ?? null,
        };
    }

    return base;
}

function senderLinkHref(s: SenderSnippet): string {
    if (s.acting_as === 'channel' && s.acting_id) {
        return `/canal/${encodeURIComponent(s.acting_id)}`;
    }
    const h = s.acting_handle?.trim();
    if (s.acting_as === 'business' && h) {
        return `/negocio/${encodeURIComponent(h)}`;
    }
    return `/perfil/${encodeURIComponent(s.id)}`;
}

function MessageAvatar({ url, label }: { url: string | null | undefined; label: string }) {
    const initial = (label.trim()[0] || '?').toUpperCase();
    return (
        <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200 shrink-0 ring-1 ring-gray-100">
            {url ? (
                <img src={url} alt="" className="w-full h-full object-cover" />
            ) : (
                <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-gray-500">{initial}</div>
            )}
        </div>
    );
}

export function MensajesThread({
    conversationId,
    peerLabel,
    peerProfile = null,
    threadAvatarUrl = null,
    threadInboxKind = null,
    sendActingBusinessId = null,
    sendActingChannelId = null,
    actingChannelPreview = null,
    actingBusinessPreview = null,
    onBackMobile,
    onCollapseList,
}: {
    conversationId: string;
    peerLabel: string;
    peerProfile?: SenderSnippet | null;
    /** Avatar del contexto del hilo (empresa/canal), si aplica; si no, se usa el peer. */
    threadAvatarUrl?: string | null;
    /** inbox_kind del hilo (visitante en DM con canal/empresa). */
    threadInboxKind?: string | null;
    /** En bandeja empresa/canal: el servidor marca el mensaje como enviado en ese nombre. */
    sendActingBusinessId?: string | null;
    sendActingChannelId?: string | null;
    /** Datos de UI para alinear remitente y barra “Enviando como…” con la bandeja canal. */
    actingChannelPreview?: { id: string; displayName: string; avatar_url: string | null } | null;
    actingBusinessPreview?: { id: string; name: string; avatar_url: string | null; handle?: string | null } | null;
    /** Vuelve a la lista de chats sin salir de /mensajes (móvil y escritorio). */
    onBackMobile?: () => void;
    /** Solo escritorio: oculta el panel izquierdo de conversaciones para ganar espacio. */
    onCollapseList?: () => void;
}) {
    const [me, setMe] = useState<string | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [myProfile, setMyProfile] = useState<SenderSnippet | null>(null);
    const [messages, setMessages] = useState<Msg[]>([]);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [text, setText] = useState('');
    const [pending, setPending] = useState<PendingAtt[]>([]);
    const [animatedMessages] = useState(() => new Set<string>()); // Para asegurar que la animación solo ocurra una vez por mensaje
    const [peerOnline, setPeerOnline] = useState<boolean | null>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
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

    const threadActingOpts = useMemo(
        () => ({
            sendActingChannelId: sendActingChannelId ?? null,
            sendActingBusinessId: sendActingBusinessId ?? null,
            actingChannelPreview: actingChannelPreview ?? null,
            actingBusinessPreview: actingBusinessPreview ?? null,
        }),
        [sendActingChannelId, sendActingBusinessId, actingChannelPreview, actingBusinessPreview]
    );

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setMe(data.session?.user.id ?? null);
            setToken(data.session?.access_token ?? null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setMe(session?.user.id ?? null);
            setToken(session?.access_token ?? null);
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!me) {
            setMyProfile(null);
            return;
        }
        void (async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const u = sessionData.session?.user;
            const meta = (u?.user_metadata || {}) as Record<string, unknown>;
            const metaName = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
            const metaNick = typeof meta.nickname === 'string' ? meta.nickname.trim() : '';
            const metaAvatar =
                (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
                (typeof meta.picture === 'string' && meta.picture.trim()) ||
                '';
            const fromEmail = u?.email?.split('@')[0]?.trim() || '';

            const { data } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .eq('id', me)
                .maybeSingle();

            const full_name = data?.full_name?.trim() || metaName || null;
            const nickname = data?.nickname?.trim() || metaNick || (fromEmail && !full_name ? fromEmail : null) || null;
            const avatar_url = data?.avatar_url?.trim() || metaAvatar || null;

            setMyProfile({
                id: me,
                full_name: full_name || null,
                nickname,
                avatar_url: avatar_url || null,
            });
        })();
    }, [me]);

    useEffect(() => {
        const pid = peerProfile?.id;
        if (!token || !pid) {
            setPeerOnline(null);
            return;
        }
        let cancelled = false;
        const load = async () => {
            try {
                const res = await fetchWithTimeout(`/api/dm/presence?ids=${encodeURIComponent(pid)}`, {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json().catch(() => ({}));
                const on = Boolean(data.presence?.[pid]?.online);
                if (!cancelled) setPeerOnline(on);
            } catch {
                if (!cancelled) setPeerOnline(false);
            }
        };
        void load();
        const iv = window.setInterval(() => void load(), 15000);
        return () => {
            cancelled = true;
            window.clearInterval(iv);
        };
    }, [token, peerProfile?.id, fetchWithTimeout]);

    const loadInitial = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const res = await fetchWithTimeout(`/api/dm/conversations/${conversationId}/messages?limit=50`, {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Error');
            setMessages(data.messages || []);
            setNextCursor(data.nextCursor || null);
            await fetchWithTimeout(`/api/dm/conversations/${conversationId}/read`, {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
            });
        } catch {
            logClientUiIssue({ eventType: 'ui_dm_thread_load_error', details: `conversation:${conversationId}` });
            setMessages([]);
        } finally {
            setLoading(false);
        }
    }, [conversationId, token, fetchWithTimeout]);

    useEffect(() => {
        void loadInitial();
    }, [loadInitial]);

    const appendMessage = useCallback((m: Msg) => {
        setMessages((prev) => {
            if (prev.some((x) => x.id === m.id)) return prev;
            return [...prev, m];
        });
    }, []);

    useEffect(() => {
        if (!conversationId || !me) return;

        const channel = supabaseLive
            .channel(`dm-msg:${conversationId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'dm_messages',
                    filter: `conversation_id=eq.${conversationId}`,
                },
                async (payload) => {
                    const row = payload.new as Record<string, unknown>;
                    const id = row.id as string;
                    if (!id) return;
                    const { data: session } = await supabase.auth.getSession();
                    const tok = session.session?.access_token;
                    if (!tok) return;
                    const res = await fetchWithTimeout(`/api/dm/conversations/${conversationId}/messages?limit=40`, {
                        headers: { authorization: `Bearer ${tok}` },
                    });
                    const j = await res.json().catch(() => ({}));
                    const list: Msg[] = Array.isArray(j.messages) ? j.messages : [];
                    const found = list.find((x) => x.id === id);
                    if (found) {
                        appendMessage(found);
                    } else {
                        const sid = row.sender_id as string;
                        const snippet: SenderSnippet =
                            sid === me && myProfile
                                ? myProfile
                                : peerProfile && sid === peerProfile.id
                                  ? peerProfile
                                  : { id: sid, full_name: null, nickname: null, avatar_url: null };
                        appendMessage({
                            id,
                            sender_id: sid,
                            body: (row.body as string) || '',
                            created_at: row.created_at as string,
                            attachments: [],
                            link_preview: (row.link_preview as LinkPreviewRecord | null | undefined) ?? null,
                            sender: snippet,
                        });
                    }
                    if (row.sender_id !== me) {
                        await fetchWithTimeout(`/api/dm/conversations/${conversationId}/read`, {
                            method: 'POST',
                            headers: { authorization: `Bearer ${tok}` },
                        });
                    }
                }
            )
            .subscribe();

        return () => {
            void supabaseLive.removeChannel(channel);
        };
    }, [conversationId, me, myProfile, peerProfile, appendMessage, fetchWithTimeout]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages.length, loading]);

    const loadMore = async () => {
        if (!token || !nextCursor || loadingMore) return;
        setLoadingMore(true);
        try {
            const res = await fetchWithTimeout(
                `/api/dm/conversations/${conversationId}/messages?limit=40&cursor=${encodeURIComponent(nextCursor)}`,
                { headers: { authorization: `Bearer ${token}` } }
            );
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.messages?.length) {
                const prevScroll = listRef.current?.scrollHeight ?? 0;
                setMessages((prev) => [...data.messages, ...prev]);
                setNextCursor(data.nextCursor || null);
                requestAnimationFrame(() => {
                    if (listRef.current) {
                        listRef.current.scrollTop = listRef.current.scrollHeight - prevScroll;
                    }
                });
            } else {
                setNextCursor(null);
            }
        } finally {
            setLoadingMore(false);
        }
    };

    const uploadFile = async (file: File) => {
        if (!token) return;
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetchWithTimeout('/api/dm/upload', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
            body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Error al subir');
        setPending((p) => [
            ...p,
            {
                kind: data.kind,
                url: data.url,
                mime: data.mime,
                file_name: data.file_name,
                size_bytes: data.size_bytes,
            },
        ]);
    };

    const addLink = () => {
        const raw = window.prompt('Pega el enlace (https://...)');
        if (!raw?.trim()) return;
        let u = raw.trim();
        if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
        try {
            // eslint-disable-next-line no-new
            new URL(u);
        } catch {
            return;
        }
        setPending((p) => [...p, { kind: 'link', url: u, file_name: u, mime: null, size_bytes: null }]);
    };

    const send = async () => {
        const t = text.trim();
        if (!token || (!t && pending.length === 0) || sending) return;
        setSending(true);
        try {
            const res = await fetchWithTimeout(`/api/dm/conversations/${conversationId}/messages`, {
                method: 'POST',
                headers: {
                    authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    body: t,
                    attachments: pending,
                    ...(sendActingBusinessId ? { actingBusinessProfileId: sendActingBusinessId } : {}),
                    ...(sendActingChannelId ? { actingChannelId: sendActingChannelId } : {}),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Error');
            if (data.message) appendMessage(data.message);
            setText('');
            setPending([]);
        } catch {
            logClientUiIssue({ eventType: 'ui_dm_send_error', details: `conversation:${conversationId}` });
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="flex flex-col h-full min-h-0 bg-[#F0F2F5]">
            <header className="shrink-0 flex items-center gap-2 px-2 sm:px-3 py-3 border-b border-gray-200 bg-white lg:rounded-tr-2xl">
                {onBackMobile ? (
                    <button
                        type="button"
                        className="p-2 rounded-xl hover:bg-gray-100 shrink-0"
                        onClick={onBackMobile}
                        aria-label="Volver a la lista de chats"
                        title="Volver a la lista de chats"
                    >
                        <ArrowLeft className="w-5 h-5 text-gray-700" />
                    </button>
                ) : (
                    <span className="w-9 shrink-0" aria-hidden />
                )}
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                    {peerProfile?.id ? (
                        <Link
                            href={`/perfil/${encodeURIComponent(peerProfile.id)}`}
                            className="relative shrink-0 block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
                            title="Ver perfil"
                        >
                            <div className="h-10 w-10 rounded-full overflow-hidden bg-gray-200 ring-1 ring-gray-100">
                                {threadAvatarUrl || peerProfile.avatar_url ? (
                                    <img
                                        src={threadAvatarUrl || peerProfile.avatar_url || ''}
                                        alt=""
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <div className="h-full w-full flex items-center justify-center text-sm font-bold text-gray-500">
                                        {peerLabel[0]?.toUpperCase() ?? '?'}
                                    </div>
                                )}
                            </div>
                            {peerOnline !== null ? (
                                <span
                                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                                        peerOnline
                                            ? 'bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.35)] animate-status-online'
                                            : 'bg-gray-400'
                                    }`}
                                    aria-hidden
                                />
                            ) : null}
                        </Link>
                    ) : threadAvatarUrl ? (
                        <div className="relative shrink-0 h-10 w-10 rounded-full overflow-hidden bg-gray-200 ring-1 ring-gray-100">
                            <img src={threadAvatarUrl} alt="" className="h-full w-full object-cover" />
                        </div>
                    ) : null}
                    <div className="min-w-0 flex-1">
                        <p className="font-bold text-gray-900 truncate">{peerLabel}</p>
                        <p className="text-[11px] text-gray-500">
                            {!peerProfile?.id
                                ? threadInboxKind === 'channel'
                                    ? 'Canal'
                                    : threadInboxKind === 'business'
                                      ? 'Empresa'
                                      : 'Mensajes privados'
                                : peerOnline === null
                                  ? 'Comprobando estado…'
                                  : peerOnline
                                    ? 'En línea'
                                    : 'Desconectado'}
                        </p>
                    </div>
                </div>
                {onCollapseList ? (
                    <button
                        type="button"
                        className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 border border-transparent hover:border-gray-200 shrink-0"
                        onClick={onCollapseList}
                        title="Ocultar lista de conversaciones"
                        aria-label="Ocultar lista de conversaciones"
                    >
                        <ChevronsLeft className="w-4 h-4" />
                        <span className="max-w-[7rem] truncate">Lista</span>
                    </button>
                ) : null}
            </header>

            <div
                ref={listRef}
                className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-3"
                onScroll={(e) => {
                    const el = e.currentTarget;
                    if (el.scrollTop < 80 && nextCursor && !loadingMore) void loadMore();
                }}
            >
                {loadingMore && (
                    <div className="flex justify-center py-2">
                        <Loader2 className="w-5 h-5 animate-spin text-pink-600" />
                    </div>
                )}
                {loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-pink-600" />
                    </div>
                ) : (
                    messages.map((m) => {
                        const mine = m.sender_id === me;
                        const sender = resolveSenderSnippetForThread(m, me, myProfile, peerProfile, threadActingOpts);
                        let label = dmSenderLabel(sender);
                        if (mine) {
                            const headline = publicProfileHeadlineName(sender);
                            if (headline !== 'Usuario') label = headline;
                            else if (label === 'Usuario' || !label.trim()) label = 'Tú';
                        }
                        const profileHref = senderLinkHref(sender);
                        const avatarUrl = sender.avatar_url;

                        return (
                            <div
                                key={m.id}
                                className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                            >
                                {!mine ? <MessageAvatar url={avatarUrl} label={label} /> : null}
                                <div className={`min-w-0 max-w-[min(85%,28rem)] flex flex-col gap-0.5 ${mine ? 'items-end' : 'items-start'}`}>
                                    <Link
                                        href={profileHref}
                                        className={`text-[11px] font-semibold text-gray-600 hover:text-pink-600 truncate max-w-full px-0.5 ${mine ? 'text-right' : 'text-left'}`}
                                    >
                                        {label}
                                    </Link>
                                    <div
                                        className={`${
                                            m.attachments?.some(a => a.meta?.is_gift || a.meta?.gift_id) || m.body?.includes('🎁')
                                                ? 'bg-transparent shadow-none ring-0' // El sticker no lleva burbuja ni sombras de caja
                                                : mine 
                                                    ? 'bg-white text-gray-900 ring-1 ring-gray-200/90 rounded-2xl shadow-sm' 
                                                    : 'bg-gray-100 text-gray-900 rounded-2xl shadow-sm'
                                        } px-3 py-2 w-full relative transition-all`}
                                    >
                                        {m.body ? (
                                            <p className={`text-sm whitespace-pre-wrap break-words ${
                                                m.attachments?.some(a => a.meta?.is_gift || a.meta?.gift_id) || m.body?.includes('🎁')
                                                    ? 'font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-600 via-pink-600 to-purple-600 mb-4 drop-shadow-sm italic text-lg tracking-tight' 
                                                    : ''
                                            }`}>
                                                {m.body}
                                            </p>
                                        ) : null}
                                        {m.attachments?.map((a) => {
                                            const isGift = a.meta?.is_gift;
                                            const shouldAnimate = isGift && !mine && !animatedMessages.has(m.id);
                                            
                                            // Si debe animar, lo marcamos para no repetir
                                            if (shouldAnimate) animatedMessages.add(m.id);

                                            return (
                                                <div key={a.id || a.url} className={m.body && !isGift ? 'mt-2' : ''}>
                                                    {shouldAnimate && <GiftReactionAnimation imageUrl={a.url} />}
                                                    <AttachmentBubble att={a} mine={mine} />
                                                </div>
                                            );
                                        })}
                                        {m.link_preview ? (
                                            <div className="mt-2 -mx-1">
                                                <LinkPreviewCard preview={m.link_preview} />
                                            </div>
                                        ) : null}
                                        <p className="text-[10px] mt-1 text-gray-400">{formatDmTime(m.created_at)}</p>
                                    </div>
                                </div>
                                {mine ? <MessageAvatar url={avatarUrl} label={label} /> : null}
                            </div>
                        );
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {pending.length > 0 && (
                <div className="shrink-0 px-3 py-2 flex flex-wrap gap-2 border-t border-gray-100 bg-white">
                    {pending.map((a, i) => (
                        <span
                            key={`${a.url}-${i}`}
                            className="inline-flex items-center gap-1 text-xs bg-pink-50 text-pink-800 px-2 py-1 rounded-lg max-w-full"
                        >
                            <span className="truncate">{a.kind === 'link' ? a.url : a.file_name || a.kind}</span>
                            <button
                                type="button"
                                className="p-0.5 hover:bg-pink-100 rounded"
                                onClick={() => setPending((p) => p.filter((_, j) => j !== i))}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </span>
                    ))}
                </div>
            )}

            {(sendActingChannelId && actingChannelPreview) || (sendActingBusinessId && actingBusinessPreview) ? (
                <div className="shrink-0 px-3 pt-2 pb-1.5 border-t border-gray-100 bg-[#fafafa] flex items-center gap-2">
                    <span className="text-[10px] text-gray-500 shrink-0">Enviando como</span>
                    {sendActingChannelId && actingChannelPreview ? (
                        <>
                            <MessageAvatar
                                url={actingChannelPreview.avatar_url}
                                label={actingChannelPreview.displayName}
                            />
                            <span className="text-xs font-semibold text-gray-800 truncate min-w-0">
                                {actingChannelPreview.displayName}
                            </span>
                            <span className="text-[10px] text-pink-600 font-medium ml-auto shrink-0 hidden sm:inline">
                                Canal
                            </span>
                        </>
                    ) : sendActingBusinessId && actingBusinessPreview ? (
                        <>
                            <MessageAvatar
                                url={actingBusinessPreview.avatar_url}
                                label={actingBusinessPreview.name}
                            />
                            <span className="text-xs font-semibold text-gray-800 truncate min-w-0">
                                {actingBusinessPreview.name}
                            </span>
                            <span className="text-[10px] text-pink-600 font-medium ml-auto shrink-0 hidden sm:inline">
                                Empresa
                            </span>
                        </>
                    ) : null}
                </div>
            ) : null}

            <div className="shrink-0 p-3 border-t border-gray-200 bg-white flex items-end gap-2">
                <input
                    type="file"
                    className="hidden"
                    id="dm-file-input"
                    multiple
                    accept="image/*,video/*,.pdf,.doc,.docx,.zip"
                    onChange={(e) => {
                        const files = e.target.files;
                        if (!files) return;
                        Array.from(files).forEach((f) => void uploadFile(f).catch(() => {}));
                        e.target.value = '';
                    }}
                />
                <label
                    htmlFor="dm-file-input"
                    className="p-2.5 rounded-xl hover:bg-gray-100 text-gray-600 cursor-pointer shrink-0"
                    title="Adjuntar"
                >
                    <Paperclip className="w-5 h-5" />
                </label>
                <button
                    type="button"
                    className="p-2.5 rounded-xl hover:bg-gray-100 text-gray-600 shrink-0"
                    title="Enlace"
                    onClick={addLink}
                >
                    <Link2 className="w-5 h-5" />
                </button>
                <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void send();
                        }
                    }}
                    placeholder="Escribe un mensaje…"
                    rows={1}
                    className="flex-1 min-w-0 resize-none rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 max-h-32"
                />
                <button
                    type="button"
                    disabled={sending || (!text.trim() && pending.length === 0)}
                    onClick={() => void send()}
                    className="p-3 rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 disabled:opacity-40 disabled:hover:bg-gray-200 shrink-0 transition-colors"
                >
                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                </button>
            </div>
        </div>
    );
}

function AttachmentBubble({ att, mine }: { att: Att; mine: boolean }) {
    if (att.kind === 'image') {
        const isGift = att.meta?.is_gift || att.meta?.gift_id;
        const isPackSticker = typeof att.url === 'string' && att.url.includes('/emojis/');
        const maxWClass = isPackSticker && !isGift ? 'max-w-[240px]' : 'max-w-xs';
        const giftStickerImgClass = isPackSticker
            ? 'w-48 h-48 sm:w-60 sm:h-60 select-none'
            : 'w-64 h-64 sm:w-80 sm:h-80 select-none';

        return (
            <motion.a 
                href={att.url} 
                target="_blank" 
                rel="noopener noreferrer" 
                animate={isGift ? {
                    y: [0, -15, 0],
                    rotate: [1, -1, 1],
                } : {}}
                transition={isGift ? {
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut"
                } : {}}
                className={`block relative overflow-hidden ${maxWClass} ${isGift ? 'ring-0 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.4)] scale-125 my-12 ' : 'rounded-lg'}`}
            >
                {isGift && (
                    <>
                        {/* Brillo ambiental pulsante */}
                        <motion.div 
                            animate={{ opacity: [0.1, 0.4, 0.1], scale: [1, 1.4, 1] }}
                            transition={{ duration: 3, repeat: Infinity }}
                            className="absolute inset-x-0 bottom-0 top-1/4 bg-gradient-to-t from-yellow-400/30 via-pink-500/10 to-transparent blur-3xl -z-10 rounded-full"
                        />
                        {/* EFECTO SHINE (Barrido de luz metálico) */}
                        <motion.div 
                            initial={{ x: '-200%', skewX: -45 }}
                            animate={{ x: '200%' }}
                            transition={{ 
                                repeat: Infinity, 
                                duration: 1.5, 
                                repeatDelay: 4,
                                ease: "easeInOut"
                            }}
                            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent z-10 pointer-events-none"
                        />
                    </>
                )}
                <img 
                    src={att.url} 
                    alt={isGift ? `Regalo: ${att.meta.gift_name}` : ""} 
                    className={`${isGift ? giftStickerImgClass : 'w-full h-auto'} object-contain filter drop-shadow-[0_15px_40px_rgba(0,0,0,0.3)]`} 
                />
            </motion.a>
        );
    }
    if (att.kind === 'video') {
        return (
            <video src={att.url} controls className="max-w-full rounded-lg max-h-60" playsInline>
                <track kind="captions" />
            </video>
        );
    }
    if (att.kind === 'link') {
        return (
            <Link
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`text-sm underline break-all ${mine ? 'text-sky-600' : 'text-pink-600'}`}
            >
                {att.url}
            </Link>
        );
    }
    return (
        <a
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-sm text-gray-800"
        >
            <FileText className="w-4 h-4 shrink-0" />
            <span className="truncate">{att.file_name || 'Archivo'}</span>
        </a>
    );
}
