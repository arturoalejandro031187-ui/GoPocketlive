import { NextRequest, NextResponse } from 'next/server';
import { AccessToken, IngressClient, IngressInput } from 'livekit-server-sdk';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { liveKitHostIdentityForRoom } from '@/lib/live/livekitIdentity';

export const dynamic = 'force-dynamic';

/**
 * GET /api/live/whip-token?session_id=<id>&role=host
 * Retorna JWT de LiveKit con permiso de publicación para WHIP.
 * Ahora crea un objeto Ingress real en LiveKit para obtener un stream_key legítimo.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const sessionId = (searchParams.get('session_id') || '').trim();
    const role = (searchParams.get('role') || 'host').trim();

    if (!sessionId) {
      return NextResponse.json({ error: 'session_id required' }, { status: 400 });
    }
    if (role !== 'host') {
      return NextResponse.json({ error: 'role not supported' }, { status: 400 });
    }

    const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
    const livekitUrl = (process.env.LIVEKIT_URL || '').trim();
    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
    }

    const adminLive = supabaseLiveDataAdmin();
    const { data: session } = await adminLive
      .from('live_sessions')
      .select('id,host_id,status,stream_key,ingress_id')
      .eq('id', sessionId)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ error: 'Sesion no encontrada' }, { status: 404 });
    }
    if (session.host_id !== auth.effectiveUserId) {
      return NextResponse.json({ error: 'No autorizado para publicar en esta sesion' }, { status: 403 });
    }

    const identity = liveKitHostIdentityForRoom(auth.effectiveUserId, sessionId);
    
    // 1. Crear Ingress real si no existe (con lock DB para evitar duplicados)
    const ingressClient = new IngressClient(livekitUrl, apiKey, apiSecret);
    let ingressId = session.ingress_id;
    let streamKey = session.stream_key;

    if (!ingressId || !streamKey) {
      console.log(`[whip-token] Creando nuevo Ingress WHIP para sesion ${sessionId}`);
      
      // Intentar "lock" optimista: solo actualiza si aún no hay ingress_id
      const { data: locked } = await adminLive
        .from('live_sessions')
        .update({ broadcast_mode: 'whip' } as any)
        .eq('id', sessionId)
        .is('ingress_id', null)
        .select('id')
        .maybeSingle();

      if (!locked) {
        // Otra petición ya creó el ingress — recargar desde DB
        const { data: fresh } = await adminLive
          .from('live_sessions')
          .select('stream_key,ingress_id')
          .eq('id', sessionId)
          .maybeSingle();
        ingressId = fresh?.ingress_id ?? null;
        streamKey = fresh?.stream_key ?? null;
      }

      if (!ingressId || !streamKey) {
        try {
          const ingress = await ingressClient.createIngress(IngressInput.WHIP_INPUT, {
            name: `whip-${sessionId}`,
            roomName: sessionId,
            participantIdentity: identity,
            participantName: auth.displayName || 'Host',
          });
          ingressId = ingress.ingressId;
          streamKey = ingress.streamKey;

          // Guardar en DB
          await adminLive
            .from('live_sessions')
            .update({ 
              ingress_id: ingressId,
              stream_key: streamKey,
            } as any)
            .eq('id', sessionId);
            
        } catch (err: any) {
          console.error('[whip-token] Error al crear Ingress:', err);
          return NextResponse.json({ error: 'Fallo al inicializar Ingress en LiveKit' }, { status: 500 });
        }
      }
    }

    // 2. Generar AccessToken
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      ttl: '4h',
    });

    at.addGrant({
      roomJoin: true,
      room: sessionId,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    const whipBase = `${livekitUrl.replace('wss://', 'https://').replace('ws://', 'http://')}/whip`;

    return NextResponse.json({
      ok: true,
      token,
      identity,
      whip_url: `${whipBase}/${streamKey}`,
      whip_base_url: whipBase,
      stream_key: streamKey,
      ingress_id: ingressId,
    });
  } catch (e: any) {
    if (e?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[whip-token]', e);
    return NextResponse.json({ error: e?.message || 'Internal error' }, { status: 500 });
  }
}
