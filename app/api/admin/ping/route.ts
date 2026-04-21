import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalAdminApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

/** GET /api/admin/ping — 200 si el JWT es administrador global de plataforma. */
export async function GET(req: NextRequest) {
    const r = await requireGlobalAdminApi(req);
    if (r instanceof NextResponse) return r;
    return NextResponse.json({ ok: true });
}
