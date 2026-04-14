import { NextRequest, NextResponse } from 'next/server';
import { verifyBridgeInboundRequest } from '@/lib/bridge/inbound';
import { endLiveSessionServer } from '@/lib/live/end-session-server';

export const dynamic = 'force-dynamic';

/**
 * Cierre de sesión live desde GoPocket (pocket-app / marketplace), sin JWT de usuario.
 *
 * POST body (JSON): { "session_id": "<uuid>", "broadcast_secs"?: number }
 * Headers: x-bridge-signature (HMAC-SHA256 del body crudo UTF-8), x-bridge-client (si usas BRIDGE_INBOUND_ALLOWED_CLIENTS).
 *
 * Mismo BRIDGE_SECRET en Live y pocket-app (≥32 caracteres en Vercel).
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

        let body: { session_id?: string; broadcast_secs?: number };
        try {
            body = JSON.parse(rawBody);
        } catch {
            return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
        }

        const sessionId = typeof body.session_id === 'string' ? body.session_id.trim() : '';
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const broadcastSecs =
            typeof body.broadcast_secs === 'number' && Number.isFinite(body.broadcast_secs)
                ? body.broadcast_secs
                : undefined;

        const result = await endLiveSessionServer(sessionId, broadcastSecs);
        return NextResponse.json(result);
    } catch (e: any) {
        const status = e.status === 404 ? 404 : 500;
        return NextResponse.json({ error: e.message || 'Error interno' }, { status });
    }
}
