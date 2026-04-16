import type { SupabaseClient } from '@supabase/supabase-js';
import { LIVE_CHAT_SELECT_BASE } from '@/lib/live/liveChatMessagesColumns';

type Admin = SupabaseClient;

/**
 * Inserta en live_chat_messages con paridad entre esquemas:
 * - Antiguos: `content` NOT NULL (la app usa `message` en código nuevo).
 * - Nuevos: solo `message`.
 */
export async function insertLiveChatMessage(
    admin: Admin,
    row: {
        session_id: string;
        user_id: string;
        message: string;
        business_profile_id?: string | null;
        metadata?: Record<string, unknown>;
    }
): Promise<{ data: unknown; error: { message: string } | null }> {
    const text = String(row.message || '').trim();
    const base = {
        session_id: row.session_id,
        user_id: row.user_id,
        business_profile_id: row.business_profile_id || null, // Soporte para identidad de negocio
        message: text,
        ...(row.metadata !== undefined ? { metadata: row.metadata } : {}),
    };

    let res = await admin
        .from('live_chat_messages')
        .insert({ ...base, content: text } as Record<string, unknown>)
        .select(LIVE_CHAT_SELECT_BASE)
        .single();

    const errMsg = res.error?.message || '';
    // Solo reintentar si falta la columna (evita falsos positivos con "null value in column …").
    const missingContentColumn =
        /["']content["']\s+does\s+not\s+exist/i.test(errMsg) ||
        /Could not find the ['"]content['"] column/i.test(errMsg) ||
        /schema cache.*content/i.test(errMsg);
    if (res.error && missingContentColumn) {
        res = await admin
            .from('live_chat_messages')
            .insert(base)
            .select(LIVE_CHAT_SELECT_BASE)
            .single();
    }

    const errMsg2 = res.error?.message || '';
    const missingMessageColumn =
        /["']message["']\s+does\s+not\s+exist/i.test(errMsg2) ||
        /Could not find the ['"]message['"] column/i.test(errMsg2) ||
        /schema cache.*message/i.test(errMsg2);
    if (res.error && missingMessageColumn) {
        const legacy = {
            session_id: row.session_id,
            user_id: row.user_id,
            content: text,
            ...(row.metadata !== undefined ? { metadata: row.metadata } : {}),
        };
        res = await admin
            .from('live_chat_messages')
            .insert(legacy as Record<string, unknown>)
            .select(LIVE_CHAT_SELECT_BASE)
            .single();
    }

    const data = res.data as Record<string, unknown> | null;
    if (data && (data.message == null || data.message === '') && data.content != null) {
        data.message = data.content;
    }

    return { data, error: res.error };
}
