import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { ensureLiveFeedPostForSession } from '@/lib/social/ensureLiveFeedPost';

export const dynamic = 'force-dynamic';

/**
 * Crea el post de muro para un live público si aún no existe (idempotente).
 * Público: cualquier cliente puede invocarlo para que el feed muestre PostCard (corazón, comentarios, etc.).
 */
export async function POST(req: NextRequest) {
    let body: { session_id?: string };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }
    const sessionId = typeof body.session_id === 'string' ? body.session_id.trim() : '';
    if (!sessionId || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
        return NextResponse.json({ error: 'session_id inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data: session, error } = await db
        .from('live_sessions')
        .select('id, host_id, title, description, access_type, status, business_profile_id')
        .eq('id', sessionId)
        .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });

    const st = String((session as { status?: string }).status || '').toLowerCase();
    if (st !== 'live' && st !== 'active') {
        return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
    }

    const result = await ensureLiveFeedPostForSession(
        {
            id: String((session as { id: string }).id),
            host_id: String((session as { host_id: string }).host_id),
            title: (session as { title?: string | null }).title ?? null,
            description: (session as { description?: string | null }).description ?? null,
            access_type: (session as { access_type?: string | null }).access_type ?? null,
            business_profile_id: (session as { business_profile_id?: string | null }).business_profile_id ?? null,
        },
        db
    );

    return NextResponse.json({
        ok: true,
        post_id: result.post_id,
        created: result.created,
    });
}
