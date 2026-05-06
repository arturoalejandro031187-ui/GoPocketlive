import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

/**
 * GET — Listado de versiones publicadas (admin).
 */
export async function GET(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    const { db } = auth;

    const { data, error } = await db
        .from('mobile_app_releases')
        .select(
            'id, platform, version_name, version_code, public_url, file_size_bytes, release_notes, is_latest, created_at, created_by',
        )
        .eq('platform', 'android')
        .order('created_at', { ascending: false });

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ releases: data ?? [] });
}
