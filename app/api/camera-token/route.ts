import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import {
    saveCameraCodeToSessionJsonb,
    redeemCameraCodeFromSessionJsonb,
    isUniqueViolation,
    type CameraCodePayload,
} from '@/lib/live/camera-codes-fallback';

export const dynamic = 'force-dynamic';

function shortCode(len = 8): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < len; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
}

const SQL_HELP =
    'En el proyecto Supabase Live: SQL Editor → pega el bloque «D) Cámaras QR» de scripts/sql/GO_LIVE_STANDALONE_TODO_EN_UNO.sql (o la migración 20260401190000_masterclass_camera_materials.sql) y ejecuta.';

// POST: Generate a camera-2 token and store it with a short code
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const sessionId = body.session_id;

        if (!sessionId) return NextResponse.json({ error: 'session_id required' }, { status: 400 });

        const baseLive = supabaseAdminLive();
        const baseMain = supabaseAdminAuth();

        // 1. Parallel verification (Hybrid Approach)
        const [liveRes, mainRes] = await Promise.all([
            baseLive.from('live_sessions').select('id, host_id, status').eq('id', sessionId).maybeSingle(),
            baseMain.from('live_sessions').select('id, host_id, status').eq('id', sessionId).maybeSingle()
        ]);

        const session = liveRes.data || mainRes.data;
        const source = liveRes.data ? 'Standalone' : (mainRes.data ? 'Main' : 'None');
        const admin = source === 'Standalone' ? baseLive : baseMain;

        console.log(`[Camera Token] ID=${sessionId} Source=${source} User=${auth.effectiveUserId}`);

        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'No autorizado o sesión no encontrada' }, { status: 403 });
        }

        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
        const livekitUrl = (process.env.LIVEKIT_URL || '').trim();

        if (!apiKey || !apiSecret || !livekitUrl) {
            return NextResponse.json(
                { error: 'LiveKit no configurado en el servidor', detail: 'Faltan LIVEKIT_API_KEY, LIVEKIT_API_SECRET o LIVEKIT_URL en Vercel.' },
                { status: 500 },
            );
        }

        const cameraIdentity = `cam2-${auth.effectiveUserId}-${Date.now()}`;

        const at = new AccessToken(apiKey, apiSecret, {
            identity: cameraIdentity,
            ttl: 4 * 3600,
        });

        at.addGrant({
            roomJoin: true,
            room: sessionId,
            canPublish: true,
            canSubscribe: false,
            canPublishData: false,
        });

        const token = await at.toJwt();
        const expiresAt = new Date(Date.now() + 4 * 3600 * 1000).toISOString();

        const jsonPayload: CameraCodePayload = {
            token,
            livekit_url: livekitUrl,
            identity: cameraIdentity,
            expires_at: expiresAt,
            session_id: sessionId,
        };

        for (let attempt = 0; attempt < 8; attempt++) {
            const code = shortCode();
            const { error: insertError } = await admin.from('live_camera_codes').insert({
                code,
                session_id: sessionId,
                token,
                livekit_url: livekitUrl,
                identity: cameraIdentity,
                expires_at: expiresAt,
            });

            if (!insertError) {
                const origin =
                    req.headers.get('origin') ||
                    req.headers.get('referer')?.replace(/\/[^/]*$/, '') ||
                    'https://live.gopocket.com.mx';
                const qrUrl = `${origin}/live/camera2?c=${code}`;
                return NextResponse.json({ ok: true, code, qr_url: qrUrl, identity: cameraIdentity, storage: 'table' });
            }

            if (isUniqueViolation(insertError)) {
                continue;
            }

            // Table insert failed with a non-unique error — try JSONB fallback
            const fb = await saveCameraCodeToSessionJsonb(admin, sessionId, code, jsonPayload);
            if ('ok' in fb) {
                const origin =
                    req.headers.get('origin') ||
                    req.headers.get('referer')?.replace(/\/[^/]*$/, '') ||
                    'https://live.gopocket.com.mx';
                const qrUrl = `${origin}/live/camera2?c=${code}`;
                return NextResponse.json({
                    ok: true,
                    code,
                    qr_url: qrUrl,
                    identity: cameraIdentity,
                    storage: 'session_jsonb',
                });
            }

            console.error('[Camera Token] Table insert failed:', insertError, 'JSONB fallback failed:', fb.error);
            return NextResponse.json(
                {
                    error: 'Error al guardar código',
                    detail: insertError.message,
                    fallback_detail: fb.error,
                    hint: SQL_HELP,
                },
                { status: 500 },
            );
        }

        return NextResponse.json({ error: 'No se pudo generar un código único. Reintenta.' }, { status: 500 });
    } catch (e: any) {
        console.error('[Camera Token] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// GET: Redeem a short code to get the actual LiveKit token
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const raw = searchParams.get('code');
        const code = raw?.trim().toUpperCase() ?? '';

        if (!code) return NextResponse.json({ error: 'code required' }, { status: 400 });

        const baseLive = supabaseAdminLive();
        const baseMain = supabaseAdminAuth();
        const nowIso = new Date().toISOString();

        // Parallel lookup in both databases
        const [liveRes, mainRes] = await Promise.all([
            baseLive.from('live_camera_codes').select('token, livekit_url, session_id, identity, expires_at').eq('code', code).gt('expires_at', nowIso).maybeSingle(),
            baseMain.from('live_camera_codes').select('token, livekit_url, session_id, identity, expires_at').eq('code', code).gt('expires_at', nowIso).maybeSingle()
        ]);

        const row = liveRes.data || mainRes.data;

        if (row?.token) {
            return NextResponse.json({
                token: row.token,
                url: row.livekit_url,
                session_id: row.session_id,
                identity: row.identity,
            });
        }

        // Try JSONB fallback in both (Parallel)
        const [liveJson, mainJson] = await Promise.all([
            redeemCameraCodeFromSessionJsonb(baseLive, code),
            redeemCameraCodeFromSessionJsonb(baseMain, code)
        ]);

        const fromJson = liveJson || mainJson;
        if (fromJson) {
            return NextResponse.json({
                token: fromJson.token,
                url: fromJson.url,
                session_id: fromJson.session_id,
                identity: fromJson.identity,
            });
        }

        return NextResponse.json({ error: 'Código inválido o expirado' }, { status: 404 });
    } catch (e: any) {
        console.error('[Camera Token GET] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
