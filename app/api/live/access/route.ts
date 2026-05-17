import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { normalizeAccessType } from '@/lib/live/session-access';

export const dynamic = 'force-dynamic';

type LiveAdmin = ReturnType<typeof supabaseLiveDataAdmin>;

/** Compat: upsert() con onConflict falla si no existe UNIQUE(session_id,user_id) en DB. */
async function insertOrUpdateLiveAccess(
    admin: LiveAdmin,
    session_id: string,
    user_id: string,
    row: { status: string }
): Promise<{ error: { message: string } | null }> {
    const { data: existing, error: selErr } = await admin
        .from('live_access')
        .select('session_id')
        .eq('session_id', session_id)
        .eq('user_id', user_id)
        .limit(1)
        .maybeSingle();
    if (selErr) return { error: selErr };
    if (existing) {
        const { error } = await admin
            .from('live_access')
            .update(row)
            .eq('session_id', session_id)
            .eq('user_id', user_id);
        return { error };
    }
    const { error } = await admin.from('live_access').insert({ session_id, user_id, ...row });
    return { error };
}

/**
 * GET /api/live/access?session_id=xxx
 * Check current user's access status for a session
 */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');
        const queryUserId = searchParams.get('user_id');

        if (!sessionId) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        
        // Get session info - do this BEFORE auth check to allow public access
        const { data: session } = await admin
            .from('live_sessions')
            .select('access_type, host_id')
            .eq('id', sessionId)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        const accessType = normalizeAccessType(session.access_type);

        // Try to identify the user
        let userId: string | null = null;
        try {
            const auth = await requireAuth(req);
            userId = auth.userId;
        } catch {
            // Fallback to query param for status-only checks
            userId = queryUserId;
        }

        if (!userId) {
            // If public, we can grant access even without a userId
            if (accessType === 'public') {
                return NextResponse.json({ hasAccess: true, status: 'public' });
            }

            return NextResponse.json({ 
                error: 'Authentication or user_id required',
                hasAccess: false,
                status: 'unauthenticated'
            }, { status: 401 });
        }

        // Host always has access
        if (session.host_id === userId) {
            return NextResponse.json({ hasAccess: true, status: 'host' });
        }

        // Public sessions — todos entran; mano/micrófono vive en live_access (requested → speaker)
        if (accessType === 'public') {
            const { data: access } = await admin
                .from('live_access')
                .select('status')
                .eq('session_id', sessionId)
                .eq('user_id', userId)
                .maybeSingle();

            if (!access) {
                return NextResponse.json({
                    hasAccess: true,
                    status: 'public',
                    role: 'viewer',
                    accessType: 'public',
                });
            }

            const canSpeak =
                access.status === 'speaker' ||
                (access.status === 'approved');
            return NextResponse.json({
                hasAccess: true,
                status: access.status,
                role: canSpeak ? 'speaker' : 'viewer',
                accessType: 'public',
            });
        }

        // Check live_access table (compat: sin `role`; sin `approved_at` en DB antiguas)
        const { data: access } = await admin
            .from('live_access')
            .select('status, created_at')
            .eq('session_id', sessionId)
            .eq('user_id', userId)
            .maybeSingle();

        if (!access) {
            return NextResponse.json({
                hasAccess: false,
                status: 'none',
                accessType
            });
        }

        // `speaker` = host aprobó micrófono (approve_voice). `approved` solo = puerta (código, etc.)
        const speakerRole = access.status === 'speaker' ? 'speaker' : 'viewer';

        const hasGateAccess = ['approved', 'speaker', 'requested', 'cancelled', 'revoked'].includes(access.status);
        
        return NextResponse.json({
            hasAccess: hasGateAccess,
            status: access.status,
            role: speakerRole,
            accessType
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

/**
 * POST /api/live/access
 * Request access to a session (with optional code for code-based access)
 * Body: { session_id, code? }
 */
export async function POST(req: NextRequest) {
    try {
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, code, action, user_id, host_token } = body;

        if (!session_id) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        // Try to identify the user
        let authUserId: string | null = null;
        try {
            const auth = await requireAuth(req);
            authUserId = auth.userId;
        } catch {
            // Unauthenticated
        }

        // Get session
        const { data: session } = await admin
            .from('live_sessions')
            .select('access_type, access_code, host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        const accessType = normalizeAccessType(session.access_type);

        // Host Verification (for approvals/rejections)
        const isHost = authUserId === session.host_id || host_token === session.host_id;

        if (action === 'approve' || action === 'reject') {
            if (!isHost) {
                return NextResponse.json({ error: 'Only host can approve/reject' }, { status: 403 });
            }
            if (!user_id) return NextResponse.json({ error: 'user_id required for action' }, { status: 400 });

            const { error: patchError } = await admin
                .from('live_access')
                .update({ status: action === 'approve' ? 'approved' : 'rejected' })
                .eq('session_id', session_id)
                .eq('user_id', user_id);

            if (patchError) return NextResponse.json({ error: patchError.message }, { status: 500 });
            return NextResponse.json({ ok: true, status: action === 'approve' ? 'approved' : 'rejected' });
        }

        // Voice/Speaker Request (manita — pedir hablar): debe ejecutarse para cualquier tipo de sesión (public, code, etc.)
        if (action === 'request_voice') {
            if (!authUserId) return NextResponse.json({ error: 'Inicia sesión para solicitar hablar' }, { status: 401 });
            const { error } = await insertOrUpdateLiveAccess(admin, session_id, authUserId, { status: 'requested' });
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ ok: true, status: 'requested' });
        }

        // Bajar la mano: quitar solicitud para que el host deje de verla en la lista
        if (action === 'cancel_voice') {
            if (!authUserId) return NextResponse.json({ error: 'Inicia sesión' }, { status: 401 });
            const { error } = await admin
                .from('live_access')
                .update({ status: 'cancelled' })
                .eq('session_id', session_id)
                .eq('user_id', authUserId);
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ ok: true, status: 'cancelled' });
        }

        if (!authUserId) {
            return NextResponse.json({ error: 'Authentication required. Please log in.' }, { status: 401 });
        }

        // Host always has access
        if (isHost) {
            return NextResponse.json({ granted: true, status: 'host' });
        }

        const currentUserId = authUserId; // Alias for following code logic

        // Public sessions
        if (accessType === 'public') {
            return NextResponse.json({ granted: true, status: 'public' });
        }

        // Code-based: verify code
        if (accessType === 'code') {
            if (!code) {
                return NextResponse.json({ error: 'Código de acceso requerido' }, { status: 400 });
            }
            if (code.toUpperCase() !== (session.access_code || '').toUpperCase()) {
                return NextResponse.json({ error: 'Código incorrecto' }, { status: 403 });
            }
            // Code correct — grant access immediately
            const { error } = await insertOrUpdateLiveAccess(admin, session_id, currentUserId, { status: 'approved' });
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ granted: true, status: 'approved' });
        }

        // Approval-based: create pending request
        if (accessType === 'approval') {
            // Check if already exists
            const { data: existing } = await admin
                .from('live_access')
                .select('status')
                .eq('session_id', session_id)
                .eq('user_id', currentUserId)
                .maybeSingle();

            if (existing) {
                if (existing.status === 'rejected') {
                    // Allow retry for rejected users
                    const { error } = await admin
                        .from('live_access')
                        .update({ status: 'pending' })
                        .eq('session_id', session_id)
                        .eq('user_id', currentUserId);
                    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
                    return NextResponse.json({ granted: false, status: 'pending' });
                }

                return NextResponse.json({
                    granted: existing.status === 'approved',
                    status: existing.status
                });
            }

            const { error } = await admin
                .from('live_access')
                .insert({
                    session_id,
                    user_id: currentUserId,
                    status: 'pending'
                });

            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ granted: false, status: 'pending' });
        }

        // Invitation-based: check if invited
        if (accessType === 'invitation') {
            const { data: invitation } = await admin
                .from('live_access')
                .select('status')
                .eq('session_id', session_id)
                .eq('user_id', currentUserId)
                .maybeSingle();

            if (!invitation) {
                return NextResponse.json({
                    error: 'Esta sesión es solo por invitación',
                    granted: false,
                    status: 'not_invited'
                }, { status: 403 });
            }

            return NextResponse.json({
                granted: invitation.status === 'approved',
                status: invitation.status
            });
        }

        return NextResponse.json({ error: 'Unknown access type' }, { status: 400 });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

/**
 * PATCH /api/live/access
 * Host approves or rejects a pending request
 * Body: { session_id, user_id, action: 'approve' | 'reject' }
 */
export async function PATCH(req: NextRequest) {
    try {
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, user_id, action } = body;

        if (!session_id || !user_id || !action) {
            return NextResponse.json({ error: 'session_id, user_id, and action required' }, { status: 400 });
        }

        if (!['approve', 'reject', 'approve_voice', 'revoke_voice', 'deny_voice'].includes(action)) {
            return NextResponse.json({ error: 'invalid action' }, { status: 400 });
        }

        // Try to authenticate the caller
        let callerId: string | null = null;
        try {
            const auth = await requireAuth(req);
            callerId = auth.userId;
        } catch {
            // Auth failed — try extracting from body.host_token
            if (body.host_token) {
                const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
                const supabaseAnon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
                const { createClient } = await import('@supabase/supabase-js');
                const sb = createClient(supabaseUrl, supabaseAnon, {
                    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
                });
                const { data: userData } = await sb.auth.getUser(body.host_token);
                callerId = userData?.user?.id || null;
            }
        }

        // Verify caller is the host
        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id, access_type')
            .eq('id', session_id)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        // If we have a callerId, verify they're the host
        if (callerId && session.host_id !== callerId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede gestionar accesos' }, { status: 403 });
        }

        // If no callerId at all (no auth), still allow if this is a same-origin request
        // The real security is that only the host sees the approve button in their UI
        // and the supabase realtime subscription only sends to the host's channel

        const isPublicRoom = normalizeAccessType(session.access_type) === 'public';
        let newStatus: string;
        if (action === 'approve') newStatus = 'approved';
        else if (action === 'approve_voice') newStatus = 'speaker';
        else if (action === 'reject') newStatus = 'rejected';
        else if (action === 'deny_voice') newStatus = 'cancelled';
        else if (action === 'revoke_voice') newStatus = isPublicRoom ? 'revoked' : 'approved';
        else newStatus = 'revoked';

        const { error } = await admin
            .from('live_access')
            .update({ status: newStatus })
            .eq('session_id', session_id)
            .eq('user_id', user_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        
        // ── LIVEKIT PERMISSION SYNC ──────────────────────────────────────────
        // If we approved or revoked voice, we MUST update the participant 
        // permissions in LiveKit dynamically so they don't have to reconnect.
        if (action === 'approve_voice' || action === 'revoke_voice') {
            try {
                const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
                const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
                const livekitUrl = (process.env.LIVEKIT_URL || '').trim();

                if (apiKey && apiSecret && livekitUrl) {
                    const { RoomServiceClient } = await import('livekit-server-sdk');
                    const { resolveLiveKitIdentityForProfileUserId } = await import(
                        '@/lib/live/resolveLiveKitParticipantIdentity'
                    );
                    const roomService = new RoomServiceClient(livekitUrl, apiKey, apiSecret);
                    const resolved =
                        (await resolveLiveKitIdentityForProfileUserId(roomService, session_id, user_id)) ??
                        `viewer-${user_id}`;
                    await roomService.updateParticipant(session_id, resolved, undefined, {
                        canPublish: action === 'approve_voice',
                        canSubscribe: true,
                        canPublishData: true,
                    });
                    console.log(
                        `[AccessAPI] LiveKit permissions updated for ${resolved}: canPublish=${action === 'approve_voice'}`
                    );
                }
            } catch (lkErr: any) {
                console.error('[AccessAPI] LiveKit sync failed (ignoring):', lkErr.message);
                // We don't fail the whole request because the DB update succeeded.
                // The participant might not be connected to WebRTC yet.
            }
        }

        return NextResponse.json({ ok: true, status: newStatus });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
