import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

// ═══════════════════════════════════════════════════════════════════════════════
// Create Live Event API — Uses service role to bypass RLS
// Called by /dashboard/crear when user publishes an event
// ═══════════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        const body = await req.json();

        const { data: session, error } = await admin
            .from('live_sessions')
            .insert({
                host_id: user.id,
                title: body.title || 'Sin título',
                description: body.description || '',
                status: 'scheduled',
                event_type: body.event_type || 'venta_live',
                cover_url: body.thumbnail_url || body.cover_url || null,
                price: parseFloat(body.price) || 0,
                viewer_count: 0,
                business_profile_id: body.business_profile_id || null,
            })
            .select('id')
            .single();

        if (error) {
            console.error('[Create Event] DB Error:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ id: session.id });
    } catch (e: any) {
        console.error('[Create Event] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
