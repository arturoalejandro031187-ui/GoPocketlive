import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export async function GET(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const { searchParams } = new URL(req.url);
        const query = searchParams.get('q') || '';

        // Buscar comunidades por nombre
        let dbQuery = supabaseAdminLive()
            .from('communities')
            .select('id, name, cover_url')
            .limit(20);

        if (query.trim()) {
            dbQuery = dbQuery.ilike('name', `%${query}%`);
        }

        const { data: communities, error } = await dbQuery;

        if (error) throw error;

        return NextResponse.json({ communities });
    } catch (err: any) {
        console.error('[Admin Bots API] Error fetching communities:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
