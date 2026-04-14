import { NextRequest, NextResponse } from 'next/server';
import { verifyBridgeInboundRequest } from '@/lib/bridge/inbound';
import { buildAdminSessionsOverview } from '@/lib/live/build-admin-sessions-overview';

export const dynamic = 'force-dynamic';

/**
 * Listado / métricas de lives para pocket-app (servidor → servidor), sin JWT de usuario.
 *
 * POST body JSON (firmar exactamente estos bytes): { "limit"?: number }  — puede ser {}.
 * Headers: x-bridge-signature (HMAC-SHA256 del body crudo), x-bridge-client (opcional si defines BRIDGE_INBOUND_ALLOWED_CLIENTS).
 */
export async function POST(req: NextRequest) {
    try {
        const rawBody = await req.text();
        const sig = req.headers.get('x-bridge-signature');
        const client = req.headers.get('x-bridge-client');

        const v = verifyBridgeInboundRequest(rawBody, sig, client);
        if (!v.ok) {
            return NextResponse.json({ error: v.message }, { status: v.status });
        }

        let limit = 300;
        try {
            const b = JSON.parse(rawBody || '{}');
            if (typeof b.limit === 'number' && Number.isFinite(b.limit)) {
                limit = b.limit;
            }
        } catch {
            return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
        }

        const data = await buildAdminSessionsOverview(limit);
        return NextResponse.json(data);
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
    }
}
