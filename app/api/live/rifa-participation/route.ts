import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';

export const dynamic = 'force-dynamic';

/**
 * GET ?session_id=&scope=mine|pending
 * - mine: última solicitud del usuario autenticado para esa sesión.
 * - pending: lista pendiente (solo host de la sesión).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const { searchParams } = new URL(req.url);
        const sessionId = String(searchParams.get('session_id') || '').trim();
        const scope = String(searchParams.get('scope') || 'mine').trim();
        if (!sessionId) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });

        const admin = supabaseLiveDataAdmin();

        if (scope === 'pending') {
            const { data: session, error: se } = await admin
                .from('live_sessions')
                .select('id, host_id')
                .eq('id', sessionId)
                .maybeSingle();
            if (se) return NextResponse.json({ error: se.message }, { status: 500 });
            if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
            if (session.host_id !== auth.effectiveUserId) {
                return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
            }
            const { data: rows, error } = await admin
                .from('live_rifa_participation_requests')
                .select('id, session_id, user_id, buyer_name, status, ticket_number, created_at, decided_at')
                .eq('session_id', sessionId)
                .eq('status', 'pending')
                .order('created_at', { ascending: true });
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ ok: true, requests: rows || [] });
        }

        const { data: row, error } = await admin
            .from('live_rifa_participation_requests')
            .select('id, session_id, user_id, buyer_name, status, ticket_number, created_at, decided_at')
            .eq('session_id', sessionId)
            .eq('user_id', auth.effectiveUserId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, request: row });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e?.message || 'Error' }, { status: 500 });
    }
}
