import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

function normUuid(s: string | null | undefined): string {
    return (s || '').trim().toLowerCase();
}

/**
 * GET — Cola de solicitudes de micrófono (`status = requested`) para el anfitrión.
 * Usa service role. Perfiles se cargan en 2º paso (más fiable que embed si falla la relación en PostgREST).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const sessionId = req.nextUrl.searchParams.get('session_id')?.trim();
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: liveSession, error: sessErr } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', sessionId)
            .maybeSingle();

        if (sessErr) {
            return NextResponse.json({ error: sessErr.message }, { status: 500 });
        }
        if (!liveSession?.host_id) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        const hostId = normUuid(String(liveSession.host_id));
        const uid = normUuid(auth.userId);
        const eff = normUuid(auth.effectiveUserId);
        const isHostCaller = hostId === uid || hostId === eff;

        if (!isHostCaller) {
            return NextResponse.json({ error: 'Solo el anfitrión puede ver la cola de llamadas' }, { status: 403 });
        }

        const { data: accessRows, error: accErr } = await admin
            .from('live_access')
            .select('user_id')
            .eq('session_id', sessionId)
            .eq('status', 'requested');

        if (accErr) {
            return NextResponse.json({ error: accErr.message }, { status: 500 });
        }

        const rows = (accessRows ?? []) as Array<{ user_id: string }>;
        const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[];

        const profileById = new Map<string, { nickname: string | null; full_name: string | null; avatar_url: string | null }>();
        if (ids.length > 0) {
            const { data: profs, error: profErr } = await admin
                .from('profiles')
                .select('id, nickname, full_name, avatar_url')
                .in('id', ids);
            if (!profErr && profs) {
                for (const p of profs as Array<{ id: string; nickname?: string | null; full_name?: string | null; avatar_url?: string | null }>) {
                    if (p?.id) profileById.set(p.id, { nickname: p.nickname ?? null, full_name: p.full_name ?? null, avatar_url: p.avatar_url ?? null });
                }
            }
        }

        const requests = rows.map((r) => ({
            user_id: r.user_id,
            profiles: profileById.get(r.user_id) ?? null,
        }));

        return NextResponse.json({ requests });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message || 'No autorizado' }, { status: 401 });
        }
        const msg = e instanceof Error ? e.message : 'Error del servidor';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
