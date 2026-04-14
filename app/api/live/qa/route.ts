import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';

export const dynamic = 'force-dynamic';

const MAX_Q = 2000;

/** Lectura pública de Q&A de una sesión en vivo (mismo patrón que GET /api/chat). */
export async function GET(req: NextRequest) {
    try {
        const sessionId = new URL(req.url).searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }
        const admin = supabaseLiveDataAdmin();
        const { data, error } = await admin
            .from('live_qa_items')
            .select('*')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: false })
            .limit(200);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ items: data || [] });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

/** Enviar pregunta (JWT de Auth validado en servidor; insert con service role en Live). */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body?.session_id as string | undefined;
        const question = typeof body?.question === 'string' ? body.question.trim() : '';
        const user_name =
            typeof body?.user_name === 'string' && body.user_name.trim()
                ? body.user_name.trim().slice(0, 120)
                : 'Participante';

        if (!session_id || !question) {
            return NextResponse.json({ error: 'session_id y question requeridos' }, { status: 400 });
        }
        if (question.length > MAX_Q) {
            return NextResponse.json({ error: `Máximo ${MAX_Q} caracteres` }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session } = await admin
            .from('live_sessions')
            .select('id, status')
            .eq('id', session_id)
            .maybeSingle();

        if (!session || session.status !== 'live') {
            return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
        }

        const { data: row, error } = await admin
            .from('live_qa_items')
            .insert({
                session_id,
                user_id: auth.effectiveUserId,
                user_name,
                question,
            })
            .select('*')
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, item: row });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

type QaPatchAction = 'pin' | 'answer';

/** Solo host: fijar o marcar respondida. */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body?.session_id as string | undefined;
        const question_id = body?.question_id as string | undefined;
        const action = body?.action as QaPatchAction | undefined;
        const answer = typeof body?.answer === 'string' ? body.answer.trim() || null : null;

        if (!session_id || !question_id || !action || !['pin', 'answer'].includes(action)) {
            return NextResponse.json({ error: 'session_id, question_id y action (pin|answer) requeridos' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session } = await admin
            .from('live_sessions')
            .select('id, status, host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (!session || session.status !== 'live') {
            return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
        }
        if (session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el host puede moderar Q&A' }, { status: 403 });
        }

        if (action === 'pin') {
            await admin.from('live_qa_items').update({ is_pinned: false }).eq('session_id', session_id);
            const { error } = await admin
                .from('live_qa_items')
                .update({ is_pinned: true })
                .eq('id', question_id)
                .eq('session_id', session_id);
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ ok: true });
        }

        const { error } = await admin
            .from('live_qa_items')
            .update({ is_answered: true, is_pinned: false, answer })
            .eq('id', question_id)
            .eq('session_id', session_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
