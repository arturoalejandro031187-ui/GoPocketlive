import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export async function POST(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const { botId, avatar_url, cover_url, full_name, nickname } = await req.json();

        if (!botId) {
            return NextResponse.json({ error: 'Se requiere botId' }, { status: 400 });
        }

        const updates: any = {};
        if (avatar_url !== undefined) updates.avatar_url = avatar_url;
        if (cover_url !== undefined) updates.cover_url = cover_url;
        if (full_name !== undefined) updates.full_name = full_name;
        if (nickname !== undefined) updates.nickname = nickname;

        if (Object.keys(updates).length === 0) {
            return NextResponse.json({ error: 'No hay campos para actualizar' }, { status: 400 });
        }

        updates.updated_at = new Date().toISOString();

        const { error } = await supabaseAdminLive()
            .from('profiles')
            .update(updates)
            .eq('id', botId);

        if (error) throw error;

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error('[Admin Bots API] Error updating profile:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
