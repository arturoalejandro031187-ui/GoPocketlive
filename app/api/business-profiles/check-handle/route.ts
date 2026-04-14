import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { assertBusinessHandleAvailable } from '@/lib/business/assertBusinessHandleAvailable';

/** GET ?handle=foo&exclude=uuid-negocio (exclude opcional al editar el mismo perfil) */
export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const handleRaw = searchParams.get('handle')?.trim() || '';
    const exclude = searchParams.get('exclude')?.trim() || null;

    const db = supabaseAdminLive();
    const excludeId = exclude && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(exclude) ? exclude : null;
    const r = await assertBusinessHandleAvailable(db, adminAuth, handleRaw, excludeId);
    if (!r.ok) {
        const invalid = r.status === 400;
        return NextResponse.json({ available: false, error: r.error, invalid }, { status: 200 });
    }
    return NextResponse.json({ available: true });
}
