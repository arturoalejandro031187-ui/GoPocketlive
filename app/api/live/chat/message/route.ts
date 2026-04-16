import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';
import { isMissingChatModerationColumnsError } from '@/lib/live/liveChatMessagesColumns';

export const dynamic = 'force-dynamic';

type MessageModerationAction = 'hide' | 'show' | 'delete';

/**
 * PATCH /api/live/chat/message
 * Host o admin: ocultar mensaje a espectadores, volver a mostrar, o eliminar (soft).
 * Body: { session_id, message_id, action: 'hide' | 'show' | 'delete' }
 */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body?.session_id as string | undefined;
        const message_id = body?.message_id as string | undefined;
        const action = body?.action as MessageModerationAction | undefined;

        if (!session_id || !message_id || !['hide', 'show', 'delete'].includes(String(action))) {
            return NextResponse.json(
                { error: 'session_id, message_id y action (hide|show|delete) requeridos' },
                { status: 400 },
            );
        }

        const admin = supabaseLiveDataAdmin();

        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        let allowed = session.host_id === auth.effectiveUserId;
        if (!allowed) {
            const { data: prof } = await admin
                .from('profiles')
                .select('is_admin')
                .eq('id', auth.effectiveUserId)
                .maybeSingle();
            allowed = !!prof?.is_admin;
        }

        if (!allowed) {
            return NextResponse.json({ error: 'Solo el anfitrión o un admin puede moderar mensajes' }, { status: 403 });
        }

        const { data: existing, error: selErr } = await admin
            .from('live_chat_messages')
            .select('id, session_id')
            .eq('id', message_id)
            .eq('session_id', session_id)
            .maybeSingle();

        if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });
        if (!existing) {
            return NextResponse.json({ error: 'Mensaje no encontrado' }, { status: 404 });
        }

        const migrationHint =
            'En Supabase (proyecto Live), ejecuta el SQL de supabase/migrations/20260415190000_live_chat_messages_hide_delete.sql y recarga el esquema (o Dashboard → Settings → API → Reload schema).';

        if (action === 'hide') {
            const { error } = await admin
                .from('live_chat_messages')
                .update({ is_hidden: true })
                .eq('id', message_id)
                .eq('session_id', session_id);
            if (error) {
                if (isMissingChatModerationColumnsError(error.message)) {
                    return NextResponse.json({ error: migrationHint, migrationRequired: true }, { status: 503 });
                }
                return NextResponse.json({ error: error.message }, { status: 500 });
            }
            return NextResponse.json({ ok: true });
        }

        if (action === 'show') {
            const { error } = await admin
                .from('live_chat_messages')
                .update({ is_hidden: false })
                .eq('id', message_id)
                .eq('session_id', session_id);
            if (error) {
                if (isMissingChatModerationColumnsError(error.message)) {
                    return NextResponse.json({ error: migrationHint, migrationRequired: true }, { status: 503 });
                }
                return NextResponse.json({ error: error.message }, { status: 500 });
            }
            return NextResponse.json({ ok: true });
        }

        const { error } = await admin
            .from('live_chat_messages')
            .update({ deleted_at: new Date().toISOString(), is_hidden: false })
            .eq('id', message_id)
            .eq('session_id', session_id);
        if (error) {
            if (isMissingChatModerationColumnsError(error.message)) {
                return NextResponse.json({ error: migrationHint, migrationRequired: true }, { status: 503 });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        console.error('[live/chat/message PATCH]', e);
        return NextResponse.json({ error: e?.message || 'Error' }, { status: 500 });
    }
}
