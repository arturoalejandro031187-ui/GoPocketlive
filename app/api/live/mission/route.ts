import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

function normalizeMissionActive(v: unknown): boolean {
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return v === 'true' || v === 't' || v === '1';
    return Boolean(v);
}

/**
 * GET /api/live/mission?session_id=uuid
 * Misión global (meta, texto, activa): lectura pública vía service role.
 * El cliente anónimo a menudo no puede SELECT live_sessions por RLS; el host sí veía DB directa.
 */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');
        if (!sessionId) {
            return NextResponse.json({ ok: false, error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data, error } = await admin
            .from('live_sessions')
            .select('mission_text, mission_goal, mission_reward, mission_active')
            .eq('id', sessionId)
            .maybeSingle();

        if (error) {
            console.error('[live/mission] select error:', error);
            return NextResponse.json({ ok: false, error: 'No se pudo leer la misión' }, { status: 500 });
        }
        if (!data) {
            return NextResponse.json({ ok: false, error: 'Sesión no encontrada' }, { status: 404 });
        }

        return NextResponse.json({
            ok: true,
            mission_text: data.mission_text ?? null,
            mission_goal: data.mission_goal ?? null,
            mission_reward: data.mission_reward ?? null,
            mission_active: normalizeMissionActive(data.mission_active),
        });
    } catch (e) {
        console.error('[live/mission]', e);
        return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
    }
}

/**
 * POST /api/live/mission
 * Guarda misión (solo host). Evita depender del anon JWT contra el proyecto Live / RLS.
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
        if (!token) {
            return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 401 });
        }

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user }, error: authErr } = await authAdmin.auth.getUser(token);
        if (authErr || !user) {
            return NextResponse.json({ ok: false, error: 'Sesión inválida' }, { status: 401 });
        }

        const body = await req.json();
        const { session_id, mission_text, mission_goal, mission_reward, mission_active } = body as Record<string, unknown>;
        if (!session_id || typeof session_id !== 'string') {
            return NextResponse.json({ ok: false, error: 'session_id requerido' }, { status: 400 });
        }

        const { data: session } = await admin.from('live_sessions').select('host_id').eq('id', session_id).maybeSingle();
        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ ok: false, error: 'Solo el host puede editar la misión' }, { status: 403 });
        }

        const update: Record<string, unknown> = {};
        if (typeof mission_text === 'string') update.mission_text = mission_text;
        if (typeof mission_goal === 'number' && Number.isFinite(mission_goal)) update.mission_goal = Math.floor(mission_goal);
        if (typeof mission_reward === 'string') update.mission_reward = mission_reward;
        if (typeof mission_active === 'boolean') update.mission_active = mission_active;

        if (Object.keys(update).length === 0) {
            return NextResponse.json({ ok: false, error: 'Sin datos para guardar' }, { status: 400 });
        }

        const { error } = await admin.from('live_sessions').update(update).eq('id', session_id);
        if (error) {
            console.error('[live/mission] POST update:', error);
            return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error('[live/mission] POST', e);
        return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
    }
}
