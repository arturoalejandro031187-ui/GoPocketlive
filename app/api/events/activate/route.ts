import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

// ═══════════════════════════════════════════════════════════════════════════════
// Activate Event — Change status from 'scheduled' to 'live'
// Called when host clicks "Iniciar Transmisión" in the studio/preview
// ═══════════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json();
        const { session_id } = body;
        if (!session_id) return NextResponse.json({ error: 'session_id required' }, { status: 400 });

        // Verify session belongs to user
        const { data: session, error: findErr } = await admin
            .from('live_sessions')
            .select('id, host_id, status, broadcast_mode')
            .eq('id', session_id)
            .single();

        if (findErr || !session) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        if (session.host_id !== user.id) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        const updatePayload: Record<string, unknown> = {
            status: 'live',
            started_at: new Date().toISOString(),
        };
        // No pisar broadcast_mode: el estudio ya puede haber guardado 'obs' o 'browser-hls'.
        // Antes forzábamos siempre 'browser' y al activar el live se borraba OBS en todas las salas.
        const bm = (session as { broadcast_mode?: string | null }).broadcast_mode;
        if (bm == null || String(bm).trim() === '') {
            updatePayload.broadcast_mode = 'browser';
        }

        const { error } = await admin
            .from('live_sessions')
            .update(updatePayload as never)
            .eq('id', session_id);

        if (error) throw error;

        return NextResponse.json({ ok: true, status: 'live' });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
