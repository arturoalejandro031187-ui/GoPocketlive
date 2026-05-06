import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { notifyFollowersOnLiveStart } from '@/lib/live/notifyFollowersOnLiveStart';

export const dynamic = 'force-dynamic';

/**
 * POST: reenviar avisos a seguidores (misma lógica que al pasar la sesión a live).
 * Solo el host; útil para pruebas o reintentos manuales.
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const dataAdmin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const { session_id } = await req.json();

        const { data: session } = await dataAdmin
            .from('live_sessions')
            .select('host_id, title')
            .eq('id', session_id)
            .single();

        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el host puede notificar' }, { status: 403 });
        }

        const { followerCount } = await notifyFollowersOnLiveStart({
            sessionId: session_id,
            hostId: user.id,
            title: session.title,
        });

        return NextResponse.json({ ok: true, notified: followerCount, total_followers: followerCount });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[NotifyFollowers] Error:', e);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
