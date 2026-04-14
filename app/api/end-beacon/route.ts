import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/live/end-beacon
 * Fire-and-forget endpoint for navigator.sendBeacon() when host closes tab.
 * Uses supabaseAdmin directly (no auth) since sendBeacon can't send headers.
 * The session_id is trusted because it was already validated when the session was created.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { session_id, broadcast_secs } = body;

        if (!session_id) {
            return NextResponse.json({ error: 'Missing session_id' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();

        // ── Arquitectura "The Architect" ──
        // No terminamos el live aquí. Solo marcamos que el host pasó a segundo plano o cerró la pestaña.
        // Un job de limpieza o el botón explícito de "Terminar" harán el cierre real.
        const { error } = await admin
            .from('live_sessions')
            .update({
                host_presence: 'background',
                host_last_seen: new Date().toISOString(),
                host_offline_candidate: true,
            } as any)
            .eq('id', session_id)
            .eq('status', 'live');

        if (error) {
            console.error('[end-beacon] Soft update error:', error);
            return NextResponse.json({ ok: false }, { status: 500 });
        }

        return NextResponse.json({ ok: true, mode: 'soft_presence' });
    } catch {
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}
