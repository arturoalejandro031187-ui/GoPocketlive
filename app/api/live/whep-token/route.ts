import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';

export const dynamic = 'force-dynamic';

/**
 * GET /api/live/whep-token?session_id=xxx
 * 
 * Genera un AccessToken de LiveKit con permisos de SOLO VIEWER:
 *   - canSubscribe: true   → puede recibir video/audio del host
 *   - canPublish: false    → NO puede emitir (diferente al token del host)
 *   - canPublishData: true → puede enviar mensajes de chat via LiveKit Data
 * 
 * TTL: 4 horas (suficiente para un live normal, pero limitado para seguridad).
 * No requiere autenticación: los lives públicos son visibles por todos.
 * Para lives de pago/código, se debe extender este endpoint con verificación.
 */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');

        if (!sessionId) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

        if (!apiKey || !apiSecret) {
            return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
        }

        // Identidad anónima para el viewer móvil (no requiere login para lives públicos)
        const viewerIdentity = `mobile-viewer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        const token = new AccessToken(apiKey, apiSecret, {
            identity: viewerIdentity,
            ttl: '4h',
        });

        // ⚠️ Scopes explícitos: VIEWER solo puede SUSCRIBIRSE, nunca publicar
        token.addGrant({
            roomJoin: true,
            room: sessionId,
            canSubscribe: true,
            canPublish: false,           // ← HOST tiene canPublish: true; viewer nunca
            canPublishData: true,        // permite enviar mensajes de chat
            hidden: true,               // no aparece en la lista de participantes del host
        });

        const jwt = await token.toJwt();

        return NextResponse.json({
            ok: true,
            token: jwt,
            identity: viewerIdentity,
            // URL del endpoint WHEP de LiveKit (valida contra tu versión de servidor antes de usar)
            // LiveKit >= 1.5: POST https://<host>/whep?room=<room>&access_token=<token>
            whep_url: `${(process.env.LIVEKIT_URL || 'wss://livekit.gopocket.com.mx').replace('wss://', 'https://').replace('ws://', 'http://')}/whep`,
        });

    } catch (e: any) {
        console.error('[whep-token]', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
