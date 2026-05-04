import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export async function GET(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const { searchParams } = new URL(req.url);
        const query = searchParams.get('q') || '';

        // Buscar usuarios por nickname o full_name
        let dbQuery = supabaseAdminLive()
            .from('profiles')
            .select('id, full_name, nickname, avatar_url')
            .is('email', null)
            .not('avatar_url', 'is', null)
            .not('nickname', 'is', null)
            .order('updated_at', { ascending: false })
            .limit(50);

        if (query.trim()) {
            dbQuery = dbQuery.or(`nickname.ilike.%${query}%,full_name.ilike.%${query}%`);
        }

        const { data: users, error } = await dbQuery;

        if (error) throw error;

        return NextResponse.json({ users });
    } catch (err: any) {
        console.error('[Admin Bots API] Error fetching users:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
