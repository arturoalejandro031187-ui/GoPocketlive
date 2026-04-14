import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST: Save subscription config (title, price, benefits, enabled) to live_sessions
 * Requires auth — only the host can save.
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const body = await req.json();
        const { session_id, sub_title, sub_price, sub_benefits, sub_enabled } = body;

        if (!session_id) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });

        // Verify user is the host
        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .single();

        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el host puede modificar la suscripción' }, { status: 403 });
        }

        // Build update object with only provided fields
        const updateData: any = {};
        if (sub_title !== undefined) updateData.sub_title = sub_title;
        if (sub_price !== undefined) updateData.sub_price = sub_price;
        if (sub_benefits !== undefined) updateData.sub_benefits = sub_benefits;
        if (sub_enabled !== undefined) updateData.sub_enabled = sub_enabled;

        const { error } = await admin
            .from('live_sessions')
            .update(updateData)
            .eq('id', session_id);

        if (error) {
            console.error('[SubConfig] Update error:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        console.error('[SubConfig] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
