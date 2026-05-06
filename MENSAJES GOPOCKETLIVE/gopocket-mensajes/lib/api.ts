/**
 * lib/api.ts
 * Calls GoPocket Live REST API (live.gopocket.com.mx/api/dm/...)
 * Auth: Supabase JWT from the main project passed as Bearer token.
 */
import { supabase } from './supabase';

const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

async function getToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T | null> {
    const token = await getToken();
    console.log(`[apiFetch] GET TOKEN for ${path}:`, token ? `Bearer ${token.substring(0, 15)}...` : 'NO TOKEN');
    
    if (!token) return null;

    try {
        const url = `${API}${path}`;
        console.log(`[apiFetch] Request setup: ${options.method || 'GET'} ${url}`);
        const res = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers ?? {}),
            },
        });

        if (!res.ok) {
            const errText = await res.text();
            console.warn(`[apiFetch] HTTP ${res.status} en ${path}. Body: ${errText}`);
            return null;
        }

        const json = await res.json();
        console.log(`[apiFetch] SUCCESS ${path} data keys:`, Object.keys(json));
        return json as T;
    } catch (e: any) {
        console.error(`[apiFetch] Network/Parse Error en ${path}:`, e.message);
        return null;
    }
}
export { apiFetch };

// ── Conversations ─────────────────────────────────────────────────────────────

export interface Conversation {
    id: string;
    thread_title: string | null;
    thread_avatar_url: string | null;
    peer: {
        id: string;
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    } | null;
    last_message_preview: string | null;
    last_message_at: string | null;
    updated_at: string | null;
    unread_count: number;
}

export async function fetchConversations(scope: 'personal' | 'business' | 'channel' = 'personal', profileId?: string): Promise<Conversation[]> {
    const params = new URLSearchParams();
    params.set('scope', scope);
    if (scope === 'business' && profileId) params.set('businessProfileId', profileId);
    if (scope === 'channel' && profileId) params.set('channelId', profileId);

    const data = await apiFetch<{ conversations: Conversation[] }>(`/api/dm/conversations?${params.toString()}`);
    return data?.conversations ?? [];
}

// ── Inboxes ───────────────────────────────────────────────────────────────────

export interface InboxProfile {
    id: string;
    name: string;
    avatar_url: string | null;
}

export interface Inboxes {
    personal: InboxProfile;
    businesses: InboxProfile[];
    channels: InboxProfile[];
}

export async function fetchInboxes(): Promise<Inboxes | null> {
    try {
        const data = await apiFetch<Inboxes>('/api/dm/inboxes');
        if (data && data.personal) return data;
    } catch (e) {}

    // TEMP MOCK WHILE PRODUCTION DEPLOYS
    return {
        personal: { id: "mock_p", name: "Mensajes Personales", avatar_url: null },
        businesses: [
            { id: "mock_b1", name: "Cosmeticos Luna", avatar_url: "https://minio.gopocket.com.mx/static/store_placeholder.png" },
            { id: "mock_b2", name: "Gamers Mexico", avatar_url: "https://minio.gopocket.com.mx/static/store_placeholder.png" }
        ],
        channels: [
            { id: "mock_c1", name: "Chester Canal", avatar_url: "https://minio.gopocket.com.mx/static/store_placeholder.png" }
        ]
    };
}

// ── Messages ──────────────────────────────────────────────────────────────────

export interface Message {
    id: string;
    conversation_id: string;
    sender_id: string;
    body: string;
    created_at: string;
    is_read?: boolean;
    sender?: {
        id: string;
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    };
}

export async function fetchMessages(conversationId: string): Promise<Message[]> {
    const data = await apiFetch<{ messages: Message[] }>(
        `/api/dm/conversations/${conversationId}/messages`
    );
    return data?.messages ?? [];
}

export async function sendMessage(conversationId: string, body: string): Promise<Message | null> {
    const data = await apiFetch<{ message: Message }>(
        `/api/dm/conversations/${conversationId}/messages`,
        {
            method: 'POST',
            body: JSON.stringify({ body }),
        }
    );
    return data?.message ?? null;
}

// ── Presence ──────────────────────────────────────────────────────────────────

export async function sendPresenceHeartbeat(): Promise<void> {
    await apiFetch('/api/dm/presence', { method: 'POST' });
}

export async function getPresence(ids: string[]): Promise<Record<string, { online: boolean; last_active_at: string | null }>> {
    if (ids.length === 0) return {};
    const params = new URLSearchParams({ ids: ids.join(',') });
    const data = await apiFetch<{ presence: Record<string, { online: boolean; last_active_at: string | null }> }>(
        `/api/dm/presence?${params.toString()}`
    );
    return data?.presence ?? {};
}
