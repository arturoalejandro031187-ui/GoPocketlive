'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import { Loader2, Send, MessageSquare, Smile } from 'lucide-react';
import { toast } from 'sonner';
import { EmojiPicker } from '@/components/EmojiPicker';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

interface ChatMessage {
    id: string;
    body: string;
    created_at: string;
    user_id: string;
    channel_owner_id: string;
    profiles?: {
        full_name?: string | null;
        nickname?: string | null;
        avatar_url?: string | null;
        canal_name?: string | null;
        canal_avatar_url?: string | null;
    } | null;
}

interface LiveChatProps {
    /** Dueño del canal (perfil) — fallback realtime si no hay creatorChannelId */
    channelOwnerId: string;
    /** UUID de `creator_channels` cuando exista (chat y realtime por canal concreto) */
    creatorChannelId?: string | null;
    token: string | null;
    viewerId: string | null;
    channelBranding?: {
        name: string;
        avatar_url: string | null;
        owner_id: string;
    };
}

function timeShort(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export function LiveChat({
    channelOwnerId,
    creatorChannelId,
    token,
    viewerId,
    channelBranding,
}: LiveChatProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const bottomRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    // ── Cargar mensajes iniciales ─────────────────────────────────────
    const chatApiRef = creatorChannelId || channelOwnerId;

    const loadMessages = useCallback(async () => {
        if (!channelOwnerId) return;
        setLoading(true);
        try {
            const res = await fetchWithTimeout(`/api/canal/${encodeURIComponent(chatApiRef)}/chat`);
            const data = await res.json();
            if (res.ok) setMessages(data.messages || []);
        } catch {
            logClientUiIssue({ eventType: 'ui_live_chat_load_error' });
        } finally {
            setLoading(false);
        }
    }, [channelOwnerId, chatApiRef]);

    useEffect(() => {
        void loadMessages();
    }, [loadMessages]);

    // ── Realtime — escucha nuevos mensajes del canal ──────────────────
    useEffect(() => {
        if (!channelOwnerId) return;

        const realtimeFilter = creatorChannelId
            ? `channel_id=eq.${creatorChannelId}`
            : `channel_owner_id=eq.${channelOwnerId}`;

        const channel = supabaseLiveBrowser
            .channel(`canal_chat:${chatApiRef}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'canal_chat_messages',
                    filter: realtimeFilter,
                },
                async (payload) => {
                    const newMsg = payload.new as ChatMessage;
                    setMessages((prev) => {
                        if (prev.some((m) => m.id === newMsg.id)) return prev;
                        // Fetch perfil del que envió
                        void (async () => {
                            const pRes = await fetchWithTimeout(`/api/profile?userId=${newMsg.user_id}`);
                            const pData = await pRes.json().catch(() => ({}));
                            const profile = pData.profile || null;
                            setMessages((cur) =>
                                cur.map((m) => (m.id === newMsg.id ? { ...m, profiles: profile } : m))
                            );
                        })();
                        return [...prev, { ...newMsg, profiles: null }];
                    });
                }
            )
            .subscribe();

        return () => {
            void supabaseLiveBrowser.removeChannel(channel);
        };
    }, [channelOwnerId, creatorChannelId, chatApiRef]);

    // ── Auto-scroll al último mensaje ─────────────────────────────────
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // ── Enviar mensaje ─────────────────────────────────────────────────
    async function sendMessage() {
        const text = draft.trim();
        if (!text || !token || sending) return;
        setSending(true);
        try {
            const res = await fetchWithTimeout(`/api/canal/${encodeURIComponent(chatApiRef)}/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ text }),
            });
            const data = await res.json();
            if (res.ok && data.message) {
                setMessages((prev) => {
                    if (prev.some((m) => m.id === data.message.id)) return prev;
                    return [...prev, data.message];
                });
                setDraft('');
                inputRef.current?.focus();
            } else {
                toast.error(data.error || 'Error al enviar');
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_live_chat_send_error' });
            toast.error('Error de conexión');
        } finally {
            setSending(false);
        }
    }

    // ── Helpers de identidad ───────────────────────────────────────────
    function getDisplayName(msg: ChatMessage): string {
        if (msg.user_id === channelBranding?.owner_id) {
            return channelBranding?.name || 'Canal';
        }
        const p = msg.profiles;
        if (!p) return 'Usuario';
        // Si el mismo usuario tiene nombre de canal configurado
        const cName = (p.canal_name || '').trim();
        if (cName) return cName;
        const nick = (p.nickname || '').trim().replace(/^@+/, '');
        if (nick) return `@${nick}`;
        return (p.full_name || 'Usuario').trim();
    }

    function getAvatar(msg: ChatMessage): string | null {
        if (msg.user_id === channelBranding?.owner_id) {
            return channelBranding?.avatar_url || null;
        }
        const p = msg.profiles;
        if (!p) return null;
        return p.canal_avatar_url || p.avatar_url || null;
    }

    function getInitial(msg: ChatMessage): string {
        return getDisplayName(msg)[0]?.toUpperCase() || '?';
    }

    const isOwner = (msg: ChatMessage) => msg.user_id === channelBranding?.owner_id;

    return (
        <div className="flex flex-col h-full min-h-[420px] max-h-[600px] lg:max-h-[700px] bg-white rounded-xl border border-gray-200 shadow-sm overflow-visible">
            {/* Header */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 bg-gray-50/80 shrink-0">
                <MessageSquare className="w-4 h-4 text-[#E91E63]" />
                <span className="text-sm font-black text-gray-900 tracking-tight">Chat del Canal</span>
                <div className="ml-auto flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    <span className="text-[10px] font-bold text-gray-400">En vivo</span>
                </div>
            </div>

            {/* Messages List */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 scroll-smooth">
                {loading ? (
                    <div className="flex items-center justify-center py-12 text-gray-300">
                        <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-2 text-center">
                        <MessageSquare className="w-10 h-10 text-gray-200" />
                        <p className="text-xs text-gray-400 font-medium">Sé el primero en comentar</p>
                    </div>
                ) : (
                    messages.map((msg) => {
                        const isMine = msg.user_id === viewerId;
                        const avatar = getAvatar(msg);
                        const name = getDisplayName(msg);
                        const owner = isOwner(msg);

                        return (
                            <div
                                key={msg.id}
                                className={`flex items-end gap-2 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
                            >
                                {/* Avatar */}
                                <div
                                    className={`w-7 h-7 rounded-full shrink-0 overflow-hidden flex items-center justify-center text-[10px] font-black ${
                                        owner
                                            ? 'ring-2 ring-[#E91E63] bg-gray-100'
                                            : 'bg-gray-200 text-gray-500'
                                    }`}
                                >
                                    {avatar ? (
                                        <img src={avatar} className="w-full h-full object-cover" alt="" />
                                    ) : (
                                        <span>{getInitial(msg)}</span>
                                    )}
                                </div>

                                {/* Bubble */}
                                <div className={`max-w-[75%] ${isMine ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
                                    <span
                                        className={`text-[10px] font-bold px-1 ${
                                            owner ? 'text-[#E91E63]' : 'text-gray-500'
                                        } ${isMine ? 'text-right' : 'text-left'}`}
                                    >
                                        {owner ? `🎙 ${name}` : name}
                                    </span>
                                    <div
                                        className={`px-3 py-2 rounded-2xl text-sm leading-snug break-words ${
                                            isMine
                                                ? 'bg-[#E91E63] text-white rounded-br-sm'
                                                : owner
                                                ? 'bg-pink-50 border border-pink-200 text-gray-900 rounded-bl-sm'
                                                : 'bg-gray-100 text-gray-900 rounded-bl-sm'
                                        }`}
                                    >
                                        {msg.body}
                                    </div>
                                    <span className="text-[9px] text-gray-400 px-1">
                                        {timeShort(msg.created_at)}
                                    </span>
                                </div>
                            </div>
                        );
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {/* Input Area */}
            <div className="shrink-0 border-t border-gray-100 bg-white px-3 py-2 relative z-20">
                {!token ? (
                    <p className="text-center text-xs text-gray-400 py-2 font-medium">
                        <a href="/login" className="text-[#E91E63] font-bold hover:underline">Inicia sesión</a> para chatear
                    </p>
                ) : (
                    <div className="flex items-center gap-2 relative overflow-visible">
                        {/* Emoji Picker — se abre siempre hacia arriba */}
                        <div className="shrink-0 relative z-30">
                            <EmojiPicker
                                onEmojiSelect={(emoji) => setDraft((prev) => prev + emoji)}
                                popupClassName="right-0 bottom-full mb-2 z-[120]"
                            />
                        </div>

                        <input
                            ref={inputRef}
                            type="text"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void sendMessage();
                                }
                            }}
                            placeholder="Escribe un mensaje..."
                            maxLength={500}
                            className="flex-1 min-w-0 rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#E91E63]/30 focus:bg-white transition-all"
                        />

                        <button
                            type="button"
                            onClick={() => void sendMessage()}
                            disabled={!draft.trim() || sending}
                            className="shrink-0 w-9 h-9 rounded-full bg-[#E91E63] text-white flex items-center justify-center hover:bg-pink-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                        >
                            {sending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Send className="w-4 h-4" />
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
