import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

// ─── POST /api/stories/[id]/view ─── Registrar vista ─────────
export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { data: { user } } = await supabaseAuthAdmin().auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const { id: storyId } = await params;
    if (!storyId || !/^[0-9a-f-]{36}$/i.test(storyId)) {
        return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();

    // Verificar que la historia existe y no es del propio usuario (no se auto-cuenta)
    const { data: story } = await admin
        .from('stories')
        .select('id, user_id, expires_at')
        .eq('id', storyId)
        .gt('expires_at', new Date().toISOString()) // Solo activas
        .maybeSingle();

    if (!story) return NextResponse.json({ ok: true }); // Silencioso si no existe
    if (story.user_id === user.id) return NextResponse.json({ ok: true }); // El autor no cuenta su propia vista

    // Upsert silencioso (ignora duplicado)
    await admin.from('story_views').upsert(
        { story_id: storyId, viewer_id: user.id },
        { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
    );

    return NextResponse.json({ ok: true });
}

// ─── GET /api/stories/[id]/view ─── Quién vio (solo el autor) ─
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { data: { user } } = await supabaseAuthAdmin().auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const { id: storyId } = await params;
    const admin = supabaseLiveDataAdmin();

    // Solo el autor puede ver quién vio su historia
    const { data: story } = await admin
        .from('stories')
        .select('id, user_id')
        .eq('id', storyId)
        .eq('user_id', user.id) // Forzamos que sea del mismo usuario
        .maybeSingle();

    if (!story) return NextResponse.json({ error: 'No autorizado o historia no encontrada' }, { status: 403 });

    const { data: views } = await admin
        .from('story_views')
        .select('viewer_id, viewed_at, profiles(nickname, full_name, avatar_url)')
        .eq('story_id', storyId)
        .order('viewed_at', { ascending: false })
        .limit(200);

    return NextResponse.json({ ok: true, views: views || [] });
}
