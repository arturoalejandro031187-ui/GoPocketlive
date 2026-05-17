import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminAuth, supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { generateLiveAccessCode, normalizeAccessType } from '@/lib/live/session-access';

export const dynamic = 'force-dynamic';

type ProfileRow = { id: string; full_name?: string | null; nickname?: string | null; avatar_url?: string | null };

function hasDisplayName(p: ProfileRow | undefined): boolean {
    if (!p) return false;
    return Boolean(String(p.full_name || '').trim() || String(p.nickname || '').trim());
}

/** Live puede no tener fila en profiles o nombres vacíos; completar desde BD central y Auth. */
async function enrichProfilesForUserIds(
    adminLive: ReturnType<typeof supabaseLiveDataAdmin>,
    userIds: string[]
): Promise<Record<string, ProfileRow>> {
    const map: Record<string, ProfileRow> = {};
    if (userIds.length === 0) return map;

    const { data: liveProfs } = await adminLive
        .from('profiles')
        .select('id, full_name, nickname, avatar_url')
        .in('id', userIds);
    (liveProfs || []).forEach((p: ProfileRow) => {
        map[p.id] = p;
    });

    const missingName = userIds.filter((id) => !hasDisplayName(map[id]));
    if (missingName.length > 0) {
        try {
            const authDb = supabaseAdminAuth();
            const { data: mainProfs } = await authDb
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .in('id', missingName);
            (mainProfs || []).forEach((p: ProfileRow) => {
                const cur = map[p.id];
                map[p.id] = {
                    id: p.id,
                    full_name: cur?.full_name || p.full_name,
                    nickname: cur?.nickname || p.nickname,
                    avatar_url: cur?.avatar_url || p.avatar_url,
                };
            });
        } catch {
            /* p. ej. mismo proyecto: duplicado OK */
        }
    }

    const still = userIds.filter((id) => !hasDisplayName(map[id]));
    if (still.length > 0) {
        const authDb = supabaseAdminAuth();
        await Promise.all(
            still.map(async (uid) => {
                try {
                    const { data, error } = await authDb.auth.admin.getUserById(uid);
                    if (error || !data?.user) return;
                    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
                    const fromMeta = [meta.full_name, meta.name, meta.display_name, meta.nickname, meta.preferred_username].find(
                        (v) => typeof v === 'string' && String(v).trim()
                    ) as string | undefined;
                    const email = data.user.email;
                    const label =
                        (fromMeta && fromMeta.trim()) || (email ? email.split('@')[0] : '') || '';
                    if (!label) return;
                    const cur = map[uid];
                    map[uid] = {
                        id: uid,
                        full_name: cur?.full_name || label,
                        nickname: cur?.nickname,
                        avatar_url: cur?.avatar_url,
                    };
                } catch {
                    /* ignore */
                }
            })
        );
    }

    return map;
}

/**
 * GET /api/live/session-access?session_id=
 * Solo el host: access_type, access_code, solicitudes (live_access + perfiles).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const sessionId = new URL(req.url).searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: sErr } = await admin
            .from('live_sessions')
            .select('host_id, access_type, access_code')
            .eq('id', sessionId)
            .maybeSingle();

        if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede ver esto' }, { status: 403 });
        }

        const { data: rows, error: rErr } = await admin
            .from('live_access')
            .select('id, user_id, status, created_at')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: false });

        if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

        const userIds = [...new Set((rows || []).map((r: { user_id: string }) => r.user_id))];
        const profileMap = await enrichProfilesForUserIds(admin, userIds);

        const requests = (rows || []).map((r: any) => ({
            ...r,
            ...profileMap[r.user_id],
        }));

        return NextResponse.json({
            access_type: normalizeAccessType(session.access_type),
            access_code: session.access_code ?? null,
            requests,
        });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

/**
 * PATCH /api/live/session-access
 * Body: { session_id, access_type?: 'public'|'code'|'approval'|'invitation', regenerate_code?: boolean }
 */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body.session_id as string | undefined;
        const regenerate_code = Boolean(body.regenerate_code);
        const hasType = body.access_type !== undefined && body.access_type !== null;

        if (!session_id) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }
        if (!regenerate_code && !hasType) {
            return NextResponse.json({ error: 'access_type o regenerate_code requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: sErr } = await admin
            .from('live_sessions')
            .select('host_id, access_type, access_code')
            .eq('id', session_id)
            .maybeSingle();

        if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede cambiar el acceso' }, { status: 403 });
        }

        const updates: Record<string, unknown> = {};

        if (regenerate_code) {
            updates.access_code = generateLiveAccessCode();
        } else {
            const t = normalizeAccessType(body.access_type);
            updates.access_type = t;
            if (t === 'code') {
                const hadCode =
                    normalizeAccessType(session.access_type) === 'code' && session.access_code;
                updates.access_code = hadCode ? session.access_code : generateLiveAccessCode();
            } else {
                updates.access_code = null;
            }
        }

        const { data: updated, error: uErr } = await admin
            .from('live_sessions')
            .update(updates)
            .eq('id', session_id)
            .select('access_type, access_code')
            .single();

        if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

        return NextResponse.json({
            ok: true,
            access_type: updated.access_type,
            access_code: updated.access_code ?? null,
        });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
