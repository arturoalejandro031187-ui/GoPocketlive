import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: businessId } = await params;
    const body = await req.json();
    const { ids } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
        return NextResponse.json({ error: 'Missing ids' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    const { error } = await db
        .from('business_notifications')
        .update({ is_read: true })
        .in('id', ids)
        .eq('business_profile_id', businessId); // Enforce BP ownership via FK check logic in RLS or simple match

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}
