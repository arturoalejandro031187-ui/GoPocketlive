import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/** GET: material compartido en masterclass (público por session_id). */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }
        const admin = supabaseLiveDataAdmin();
        const { data, error } = await admin
            .from('live_sessions')
            .select('masterclass_materials')
            .eq('id', sessionId)
            .maybeSingle();
        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        const raw = data?.masterclass_materials;
        const materials = Array.isArray(raw) ? raw : [];
        return NextResponse.json({ materials });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

/** PATCH: solo el host guarda la lista de material (JSON en live_sessions). */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const { session_id, materials } = body as { session_id?: string; materials?: unknown };
        if (!session_id || !Array.isArray(materials)) {
            return NextResponse.json({ error: 'session_id y materials[] requeridos' }, { status: 400 });
        }
        const admin = supabaseLiveDataAdmin();
        const { data: session, error: selErr } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .maybeSingle();
        if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el host puede editar el material' }, { status: 403 });
        }
        const { error } = await admin
            .from('live_sessions')
            .update({ masterclass_materials: materials })
            .eq('id', session_id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
