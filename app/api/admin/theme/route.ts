import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { normalizeHexOrDefault } from '@/lib/admin/adminThemePalette';

const KEY = 'admin_primary_hex';

export async function GET(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_apariencia' });
        const admin = supabaseLiveDataAdmin();
        const { data } = await admin.from('platform_settings').select('value').eq('key', KEY).maybeSingle();
        const hex = normalizeHexOrDefault((data as { value?: { hex?: string } } | null)?.value?.hex);
        return NextResponse.json({ ok: true, hex });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}

export async function PUT(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_apariencia' });
        const body = await req.json().catch(() => ({}));
        const hex = normalizeHexOrDefault(body?.hex);
        const admin = supabaseLiveDataAdmin();
        await admin
            .from('platform_settings')
            .upsert({ key: KEY, value: { hex }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
        return NextResponse.json({ ok: true, hex });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}
