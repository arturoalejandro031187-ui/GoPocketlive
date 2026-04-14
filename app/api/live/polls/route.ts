import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';

export const dynamic = 'force-dynamic';

const MAX_QUESTION = 500;
const MAX_OPTIONS = 12;
const MAX_OPT_LEN = 200;

/** Lista encuestas de la sesión; si hay Bearer, incluye en qué encuestas ya votó el usuario. */
export async function GET(req: NextRequest) {
    try {
        const sessionId = new URL(req.url).searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: polls, error } = await admin
            .from('live_polls')
            .select('*')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: false })
            .limit(100);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        let votedPollIds: string[] = [];
        const authHeader = req.headers.get('authorization');
        if (authHeader?.startsWith('Bearer ') && polls && polls.length > 0) {
            try {
                const auth = await requireAuth(req);
                const pollIds = polls.map((p: { id: string }) => p.id);
                const { data: votes } = await admin
                    .from('live_poll_votes')
                    .select('poll_id')
                    .eq('user_id', auth.effectiveUserId)
                    .in('poll_id', pollIds);
                votedPollIds = [...new Set((votes || []).map((v: { poll_id: string }) => v.poll_id))];
            } catch {
                /* sin sesión válida: solo devolvemos encuestas */
            }
        }

        return NextResponse.json({ polls: polls || [], voted_poll_ids: votedPollIds });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

/** Host: crear encuesta activa. */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body?.session_id as string | undefined;
        const question = typeof body?.question === 'string' ? body.question.trim() : '';
        const rawOpts = body?.options;
        const optionsList = Array.isArray(rawOpts)
            ? rawOpts.map((o: unknown) => String(o ?? '').trim()).filter(Boolean)
            : [];

        if (!session_id || !question || optionsList.length < 2) {
            return NextResponse.json({ error: 'session_id, question y al menos 2 opciones requeridos' }, { status: 400 });
        }
        if (question.length > MAX_QUESTION) {
            return NextResponse.json({ error: `Pregunta máximo ${MAX_QUESTION} caracteres` }, { status: 400 });
        }
        if (optionsList.length > MAX_OPTIONS) {
            return NextResponse.json({ error: `Máximo ${MAX_OPTIONS} opciones` }, { status: 400 });
        }
        for (const o of optionsList) {
            if (o.length > MAX_OPT_LEN) {
                return NextResponse.json({ error: `Cada opción máximo ${MAX_OPT_LEN} caracteres` }, { status: 400 });
            }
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
            return NextResponse.json({ error: 'Solo el host puede crear encuestas' }, { status: 403 });
        }

        const options = optionsList.map((text: string) => ({ text, votes: 0 }));

        const { data: row, error } = await admin
            .from('live_polls')
            .insert({
                session_id,
                question,
                options,
                is_active: true,
            })
            .select('*')
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, poll: row });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

type PatchBody = {
    session_id?: string;
    action?: 'close' | 'vote';
    poll_id?: string;
    option_index?: number;
};

/** Host: cerrar encuesta. Usuario: votar (una vez por encuesta). */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = (await req.json()) as PatchBody;
        const session_id = body.session_id;
        const poll_id = body.poll_id;
        const action = body.action;

        if (!session_id || !poll_id || !action || !['close', 'vote'].includes(action)) {
            return NextResponse.json({ error: 'session_id, poll_id y action (close|vote) requeridos' }, { status: 400 });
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

        const { data: pollRow, error: pollErr } = await admin
            .from('live_polls')
            .select('id, session_id, options, is_active')
            .eq('id', poll_id)
            .eq('session_id', session_id)
            .maybeSingle();

        if (pollErr || !pollRow) {
            return NextResponse.json({ error: 'Encuesta no encontrada' }, { status: 404 });
        }

        if (action === 'close') {
            if (session.host_id !== auth.effectiveUserId) {
                return NextResponse.json({ error: 'Solo el host puede cerrar encuestas' }, { status: 403 });
            }
            const { error } = await admin.from('live_polls').update({ is_active: false }).eq('id', poll_id);
            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ ok: true });
        }

        /* vote */
        if (pollRow.is_active === false) {
            return NextResponse.json({ error: 'Esta encuesta está cerrada' }, { status: 400 });
        }
        const optionIndex = Number(body.option_index);
        if (!Number.isInteger(optionIndex) || optionIndex < 0) {
            return NextResponse.json({ error: 'option_index inválido' }, { status: 400 });
        }

        const optionsRaw = pollRow.options;
        const optsArr = Array.isArray(optionsRaw) ? optionsRaw : [];
        if (optionIndex >= optsArr.length) {
            return NextResponse.json({ error: 'Opción fuera de rango' }, { status: 400 });
        }

        const { error: insErr } = await admin.from('live_poll_votes').insert({
            poll_id,
            user_id: auth.effectiveUserId,
            option_index: optionIndex,
        });

        if (insErr) {
            const code = (insErr as { code?: string }).code;
            if (code === '23505') {
                return NextResponse.json({ ok: true, already_voted: true });
            }
            return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        const newOptions = optsArr.map((o: unknown, i: number) => {
            if (typeof o === 'string') {
                return { text: o, votes: i === optionIndex ? 1 : 0 };
            }
            if (o && typeof o === 'object') {
                const text = String((o as { text?: string }).text || '');
                const votes = Number((o as { votes?: number }).votes) || 0;
                return { text, votes: i === optionIndex ? votes + 1 : votes };
            }
            return { text: '', votes: i === optionIndex ? 1 : 0 };
        });

        const { error: upErr } = await admin.from('live_polls').update({ options: newOptions }).eq('id', poll_id);
        if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
