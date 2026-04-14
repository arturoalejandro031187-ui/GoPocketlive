import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';

export const dynamic = 'force-dynamic';

/** Espectadores leen resaltados sin JWT del proyecto Live (evita depender solo de Realtime broadcast). */
export async function GET(req: NextRequest) {
    try {
        const sessionId = new URL(req.url).searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }
        const admin = supabaseLiveDataAdmin();
        const { data, error } = await admin
            .from('live_sessions')
            .select('pdf_reader_highlights')
            .eq('id', sessionId)
            .maybeSingle();
        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        const raw = data?.pdf_reader_highlights;
        const highlights = Array.isArray(raw) ? raw : [];
        return NextResponse.json({ highlights });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}

/** Solo el host persiste resaltados (normalizados JSON en la fila de sesión). */
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body?.session_id as string | undefined;
        const highlights = body?.highlights;

        if (!session_id || !Array.isArray(highlights)) {
            return NextResponse.json({ error: 'session_id y highlights (array) requeridos' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session } = await admin.from('live_sessions').select('host_id').eq('id', session_id).maybeSingle();

        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el host puede actualizar resaltados' }, { status: 403 });
        }

        const { error } = await admin.from('live_sessions').update({ pdf_reader_highlights: highlights }).eq('id', session_id);

        if (error) {
            return NextResponse.json(
                {
                    error: error.message,
                    hint: 'Si falta la columna: ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS pdf_reader_highlights jsonb DEFAULT \'[]\'::jsonb;',
                },
                { status: 500 },
            );
        }
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
