import { NextRequest, NextResponse } from 'next/server';
import { tryRequireAuth, type AuthResult } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAdminAuth, supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { createServerClientWrapper } from '@/lib/supabase/server';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';
import { normalizeAccessType } from '@/lib/live/session-access';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_IDS = 48;

/** Bearer (cliente móvil / supabase-js) o cookies SSR (iframe dashboard / Safari). */
async function requireAuthBearerOrCookies(req: NextRequest): Promise<AuthResult> {
    const fromBearer = await tryRequireAuth(req);
    if (fromBearer) return fromBearer;

    const sb = await createServerClientWrapper();
    const {
        data: { user },
        error,
    } = await sb.auth.getUser();
    if (error || !user?.id) {
        throw new UnauthorizedError(error?.message || 'Unauthorized');
    }
    return {
        userId: user.id,
        effectiveUserId: user.id,
        impersonating: false,
        impersonatedUserId: null,
        admin: supabaseAdmin(),
    };
}

/**
 * POST { session_id, user_ids: string[] }
 * Devuelve perfiles públicos (nombre, avatar) para participantes de una sesión en vivo.
 * - Anfitrión: cualquier id de la lista.
 * - Sesión pública y en vivo: cualquier usuario autenticado puede resolver la lista (coincide con quien ya está en LiveKit).
 * - Resto: solo host, tú, filas live_access aprobadas/speaker o autores en el chat de esa sesión.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuthBearerOrCookies(req);
        const body = await req.json().catch(() => ({}));
        const sessionId = typeof body.session_id === 'string' ? body.session_id.trim() : '';
        const rawIds = Array.isArray(body.user_ids) ? body.user_ids : [];

        if (!sessionId || !UUID_RE.test(sessionId)) {
            return NextResponse.json({ error: 'session_id inválido' }, { status: 400 });
        }

        const userIds = [...new Set(rawIds.filter((x: unknown) => typeof x === 'string' && UUID_RE.test(x)))].slice(
            0,
            MAX_IDS,
        );

        if (userIds.length === 0) {
            return NextResponse.json({ profiles: [] });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: sessErr } = await admin
            .from('live_sessions')
            .select('id, host_id, access_type, status')
            .eq('id', sessionId)
            .maybeSingle();

        if (sessErr) {
            return NextResponse.json({ error: sessErr.message }, { status: 500 });
        }
        if (!session?.id) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        const callerId = String(auth.effectiveUserId || '');
        const hostId = session.host_id != null ? String(session.host_id) : '';
        const isHost = Boolean(hostId && callerId && hostId === callerId);
        const accessType = normalizeAccessType(session.access_type);
        const sessionIsActive = session.status === 'live' || session.status === 'active';

        let toQuery: string[];
        if (isHost) {
            toQuery = userIds;
        } else if (accessType === 'public' && sessionIsActive) {
            toQuery = userIds;
        } else {
            const allowed = new Set<string>([hostId, callerId].filter(Boolean));

            const { data: accessRows } = await admin
                .from('live_access')
                .select('user_id')
                .eq('session_id', sessionId)
                .in('status', ['approved', 'speaker']);

            for (const r of accessRows || []) {
                if (r.user_id) allowed.add(r.user_id);
            }

            const { data: chatSenders } = await admin
                .from('live_chat_messages')
                .select('user_id')
                .eq('session_id', sessionId)
                .limit(400);

            for (const m of chatSenders || []) {
                if (m.user_id) allowed.add(m.user_id);
            }

            toQuery = userIds.filter((id) => allowed.has(id));
        }

        if (toQuery.length === 0) {
            return NextResponse.json({ profiles: [] });
        }

        const profileFields =
            'id, full_name, nickname, canal_name, avatar_url, canal_avatar_url, store_logo_url, is_business, updated_at';

        let authRows: { id: string }[] | null = null;
        try {
            const authAdmin = supabaseAdminAuth();
            const { data, error: authErr } = await authAdmin
                .from('profiles')
                .select(profileFields)
                .in('id', toQuery);
            if (authErr) {
                console.warn('[participant-profiles] auth profiles:', authErr.message);
            } else {
                authRows = data;
            }
        } catch (e) {
            console.warn('[participant-profiles] auth admin unavailable:', e);
        }

        const { data: liveRows, error: liveErr } = await admin
            .from('profiles')
            .select(profileFields)
            .in('id', toQuery);

        if (liveErr) {
            return NextResponse.json({ error: liveErr.message }, { status: 500 });
        }

        const authBy = Object.fromEntries((authRows || []).map((p) => [p.id, p as Record<string, unknown>]));
        const liveBy = Object.fromEntries((liveRows || []).map((p) => [p.id, p as Record<string, unknown>]));

        const profiles = toQuery
            .map((id) => {
                const merged = mergeLiveAuthProfilesPreferNewest(liveBy[id], authBy[id]);
                if (!merged || !Object.keys(merged).length) return null;
                return {
                    id: String(merged.id ?? id),
                    full_name: (merged.full_name as string | null | undefined) ?? null,
                    nickname: (merged.nickname as string | null | undefined) ?? null,
                    canal_name: (merged.canal_name as string | null | undefined) ?? null,
                    avatar_url: (merged.avatar_url as string | null | undefined) ?? null,
                    canal_avatar_url: (merged.canal_avatar_url as string | null | undefined) ?? null,
                    store_logo_url: (merged.store_logo_url as string | null | undefined) ?? null,
                    is_business: (merged.is_business as boolean | null | undefined) ?? null,
                };
            })
            .filter((p): p is NonNullable<typeof p> => p != null);

        return NextResponse.json({ profiles });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
