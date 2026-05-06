import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * Lectura pública de causa/meta beneficencia (PostgREST vía service_role; sin filtrar por JWT del navegador).
 * Necesario cuando el proyecto Live no comparte el mismo cliente anónimo autenticado que Auth.
 */
export async function GET(req: NextRequest) {
    try {
        const sessionId = req.nextUrl.searchParams.get('session_id')?.trim();
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data, error } = await admin
            .from('live_sessions')
            .select('beneficencia_cause_text, beneficencia_goal_mxn, beneficencia_show_goal_bar')
            .eq('id', sessionId)
            .maybeSingle();

        if (error) {
            console.error('[beneficencia-session GET]', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        if (!data) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        return NextResponse.json({
            beneficencia_cause_text: data.beneficencia_cause_text ?? null,
            beneficencia_goal_mxn: data.beneficencia_goal_mxn ?? null,
            beneficencia_show_goal_bar: data.beneficencia_show_goal_bar !== false,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[beneficencia-session GET]', e);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

/**
 * Actualización solo por el host (JWT proyecto Auth + comprobación host_id en live_sessions).
 */
export async function PATCH(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const {
            data: { user },
        } = await authAdmin.auth.getUser(token);
        if (!user) {
            return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });
        }

        const body = (await req.json()) as {
            session_id?: string;
            beneficencia_cause_text?: string | null;
            beneficencia_goal_mxn?: number | null;
            beneficencia_show_goal_bar?: boolean;
        };

        const sessionId = typeof body.session_id === 'string' ? body.session_id.trim() : '';
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const { data: session } = await admin.from('live_sessions').select('host_id').eq('id', sessionId).single();

        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el host puede actualizar la causa' }, { status: 403 });
        }

        const updateData: Record<string, unknown> = {};
        if (body.beneficencia_cause_text !== undefined) {
            updateData.beneficencia_cause_text =
                typeof body.beneficencia_cause_text === 'string' ? body.beneficencia_cause_text.trim() || null : null;
        }
        if (body.beneficencia_goal_mxn !== undefined) {
            updateData.beneficencia_goal_mxn = body.beneficencia_goal_mxn;
        }
        if (body.beneficencia_show_goal_bar !== undefined) {
            updateData.beneficencia_show_goal_bar = Boolean(body.beneficencia_show_goal_bar);
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 });
        }

        const { error } = await admin.from('live_sessions').update(updateData).eq('id', sessionId);

        if (error) {
            console.error('[beneficencia-session PATCH]', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[beneficencia-session PATCH]', e);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
