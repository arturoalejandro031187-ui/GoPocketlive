import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/middleware';
import { buildAdminSessionsOverview } from '@/lib/live/build-admin-sessions-overview';

export const dynamic = 'force-dynamic';

/**
 * Panel admin en el navegador (legacy): JWT Bearer del usuario admin.
 * Para integraciones servidor ↔ servidor sin JWT, usar POST /api/bridge/live/sessions-overview.
 */
export async function GET(req: NextRequest) {
    try {
        await requireAdmin(req);
        const data = await buildAdminSessionsOverview(300);
        return NextResponse.json(data);
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
    }
}
