import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

type SessionRow = {
    id: string;
    host_id: string;
    title?: string | null;
    description?: string | null;
    access_type?: string | null;
    /** Si el live es “como empresa”, el post de muro queda ligado al negocio (un solo post por sesión). */
    business_profile_id?: string | null;
};

function isPublicAccess(access: string | null | undefined): boolean {
    const a = (access || 'public').trim().toLowerCase();
    return a === 'public' || a === '';
}

/**
 * Crea (si no existe) un post de muro global ligado a la sesión cuando el live es público.
 */
export async function ensureLiveFeedPostForSession(
    session: SessionRow,
    db: SupabaseClient = supabaseAdminLive()
): Promise<{ post_id: string | null; created: boolean }> {
    if (!session?.id || !session.host_id) return { post_id: null, created: false };
    if (!isPublicAccess(session.access_type)) return { post_id: null, created: false };

    // .limit(1): si hay filas duplicadas (p. ej. maybeSingle falló antes e insertó otra), no crear más.
    const { data: existingRows, error: exErr } = await db
        .from('social_posts')
        .select('id')
        .eq('live_session_id', session.id)
        .limit(1);

    if (exErr && !/live_session_id/i.test(exErr.message || '')) {
        console.warn('[ensureLiveFeedPostForSession] select:', exErr.message);
    }
    const existingId = existingRows?.[0]?.id;
    if (existingId) return { post_id: String(existingId), created: false };

    const title = (session.title || '').trim();
    const desc = (session.description || '').trim();
    const body =
        [title && `🔴 ${title}`, desc].filter(Boolean).join('\n\n') || '🔴 Transmisión en vivo';

    let businessProfileId: string | null = null;
    const rawBp = session.business_profile_id;
    if (typeof rawBp === 'string' && /^[0-9a-f-]{36}$/i.test(rawBp.trim())) {
        const bid = rawBp.trim().toLowerCase();
        const { data: bp } = await db.from('business_profiles').select('id, owner_id').eq('id', bid).maybeSingle();
        if (bp && String(bp.owner_id).toLowerCase() === String(session.host_id).toLowerCase()) {
            businessProfileId = bid;
        }
    }

    const insertPayload: Record<string, unknown> = {
        user_id: session.host_id,
        body,
        images: [] as string[],
        profile_wall_only: false,
        live_session_id: session.id,
        business_profile_id: businessProfileId,
    };

    let ins = await db
        .from('social_posts')
        .insert(insertPayload as any)
        .select('id')
        .single();

    if (ins.error && /business_profile_id|column.*does not exist/i.test(ins.error.message || '')) {
        const { business_profile_id: _drop, ...withoutBiz } = insertPayload;
        ins = await db.from('social_posts').insert(withoutBiz as any).select('id').single();
    }

    if (ins.error && /live_session_id|column.*does not exist/i.test(ins.error.message || '')) {
        return { post_id: null, created: false };
    }

    if (ins.error?.code === '23505') {
        const { data: againRows } = await db.from('social_posts').select('id').eq('live_session_id', session.id).limit(1);
        const aid = againRows?.[0]?.id;
        return { post_id: aid ? String(aid) : null, created: false };
    }

    if (ins.error) {
        console.warn('[ensureLiveFeedPostForSession] insert:', ins.error.message);
        return { post_id: null, created: false };
    }

    return { post_id: ins.data?.id ? String(ins.data.id) : null, created: true };
}
