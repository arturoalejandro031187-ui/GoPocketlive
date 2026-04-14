import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff } from '@/lib/communities/staff';

export const dynamic = 'force-dynamic';

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const admin = supabaseAdminAuth();
    const {
        data: { user },
        error,
    } = await admin.auth.getUser(token);
    if (error || !user) return null;
    return user;
}

/** Listar posts pendientes de aprobación */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff) return NextResponse.json({ error: 'No tienes permisos de moderación' }, { status: 403 });

    const { data: posts, error } = await db
        .from('social_posts')
        .select(`
            id, body, images, created_at, user_id, 
            profiles ( nickname, full_name, avatar_url )
        `)
        .eq('community_id', communityId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ posts: posts || [] });
}

/** Aprobar o Rechazar un post */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { postId, action } = body;
    if (!postId || !['approve', 'reject'].includes(action)) {
        return NextResponse.json({ error: 'postId y action (approve|reject) requeridos' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff) return NextResponse.json({ error: 'No tienes permisos de moderación' }, { status: 403 });

    // Verificar que el post pertenece a esta comunidad
    const { data: post } = await db.from('social_posts').select('id, community_id').eq('id', postId).maybeSingle();
    if (!post || post.community_id !== communityId) {
        return NextResponse.json({ error: 'Post no encontrado en esta comunidad' }, { status: 404 });
    }

    if (action === 'approve') {
        const { error } = await db.from('social_posts').update({ status: 'approved' }).eq('id', postId);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, status: 'approved' });
    } else {
        // Reject = Eliminar post
        const { error } = await db.from('social_posts').delete().eq('id', postId);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, status: 'deleted' });
    }
}
