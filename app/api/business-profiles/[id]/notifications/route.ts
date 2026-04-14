import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function GET(
    req: NextRequest,
    { params }: { params: { id: string } }
) {
    const businessId = params.id;
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '30');

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    // Verify ownership
    const { data: business, error: bizErr } = await db
        .from('business_profiles')
        .select('owner_id')
        .eq('id', businessId)
        .single();

    if (bizErr || !business) return NextResponse.json({ error: 'Perfil de negocio no encontrado' }, { status: 404 });
    if (business.owner_id !== user.id) return NextResponse.json({ error: 'No autorizado para ver estas notificaciones' }, { status: 403 });

    const { data: rows, error: notifErr, count } = await db
        .from('business_notifications')
        .select('*', { count: 'exact' })
        .eq('business_profile_id', businessId)
        .order('created_at', { ascending: false })
        .limit(limit);

    if (notifErr) return NextResponse.json({ error: notifErr.message }, { status: 500 });

    const unreadCountRes = await db
        .from('business_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('business_profile_id', businessId)
        .eq('is_read', false);

    return NextResponse.json({ 
        rows: rows || [], 
        unread_count: unreadCountRes.count || 0 
    });
}
