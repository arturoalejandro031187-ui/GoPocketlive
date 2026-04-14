import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { deleteStoryFromR2 } from '@/lib/stories/r2-stories.service';

export const dynamic = 'force-dynamic';

// ─── DELETE /api/stories/[id] ─── El dueño elimina su historia (R2 + DB) ─
export async function DELETE(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const params = await context.params;
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { data: { user } } = await supabaseAuthAdmin().auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const storyId = params.id;
    if (!storyId || !/^[0-9a-f-]{36}$/i.test(storyId)) {
        return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();

    // Verificar propiedad antes de borrar
    const { data: story } = await admin
        .from('stories')
        .select('id, user_id, r2_key, thumbnail_url')
        .eq('id', storyId)
        .maybeSingle();

    if (!story) return NextResponse.json({ error: 'Historia no encontrada' }, { status: 404 });
    if (story.user_id !== user.id) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

    // Borrar de R2 primero (con validación de prefijo)
    try {
        await deleteStoryFromR2(story.r2_key, story.thumbnail_url);
    } catch (e) {
        console.error('[stories DELETE] R2 delete failed:', e);
        // Continuamos para al menos borrar de DB
    }

    // Borrar de DB
    await admin.from('stories').delete().eq('id', storyId).eq('user_id', user.id);

    return NextResponse.json({ ok: true });
}
