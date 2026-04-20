import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * GET /api/storage/video/:fileId/gift-post-public
 * Resuelve el post_id del muro que publicó este vídeo (misma URL en images), para visitantes del canal.
 * No requiere ser el dueño del archivo.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    const { fileId } = await ctx.params;
    const id = String(fileId || '').trim();
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
        return NextResponse.json({ error: 'file_id inválido' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();
    const { data: file, error: fErr } = await admin
        .from('user_video_files')
        .select('id, user_id, public_url')
        .eq('id', id)
        .maybeSingle();

    if (fErr || !file?.public_url) {
        return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
    }

    const url = String(file.public_url).trim();
    const ownerId = String(file.user_id);

    const { data: posts, error: pErr } = await admin
        .from('social_posts')
        .select('id, images, created_at')
        .eq('user_id', ownerId)
        .order('created_at', { ascending: false })
        .limit(100);

    if (pErr) {
        console.error('[storage/video/gift-post-public]', pErr);
        return NextResponse.json({ error: 'No se pudo buscar la publicación' }, { status: 500 });
    }

    const match = (posts || []).find(
        (p: { id: string; images?: string[] | null }) =>
            Array.isArray(p.images) && p.images.some((img) => String(img).trim() === url),
    );

    return NextResponse.json({ post_id: match?.id ?? null });
}
