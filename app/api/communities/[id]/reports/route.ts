import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff } from '@/lib/communities/staff';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authError,
    } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();

    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff || (staff.role !== 'admin' && staff.role !== 'moderator')) {
        return NextResponse.json({ error: 'No tienes permisos de moderación' }, { status: 403 });
    }

    // Obtener reportes vinculados a posts de esta comunidad
    const { data: reports, error } = await db
        .from('social_reports')
        .select(`
            *,
            reporter:profiles!reporter_id(nickname, full_name, avatar_url),
            post:social_posts!target_id(id, body, images, community_id, user_id, profiles(nickname, full_name, avatar_url))
        `)
        .eq('target_type', 'post')
        .eq('social_posts.community_id', communityId)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching community reports:', error);
        return NextResponse.json({ error: 'Error al obtener reportes' }, { status: 500 });
    }

    // Filter reports that actually correspond to this community posts
    // Exclude reports specifically sent to GoPocket admins (with the [GOPOCKET] tag)
    const communityReports = reports?.filter(r => 
        r.post && 
        r.post.community_id === communityId && 
        !String(r.reason).includes('[GOPOCKET]')
    ) || [];

    return NextResponse.json({ reports: communityReports });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    const { reportId, action } = await req.json(); // action: 'dismiss' | 'resolved_delete'

    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authError,
    } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();

    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff || (staff.role !== 'admin' && staff.role !== 'moderator')) {
        return NextResponse.json({ error: 'No tienes permisos' }, { status: 403 });
    }

    if (action === 'dismiss') {
        const { error } = await db.from('social_reports').update({ status: 'dismissed' }).eq('id', reportId);
        if (error) return NextResponse.json({ error: 'Error al descartar' }, { status: 500 });
    } else if (action === 'resolved_delete') {
        // En un mundo ideal, marcamos resuelto y borramos el post
        // Pero primero obtenemos el target_id del reporte
        const { data: rep } = await db.from('social_reports').select('target_id').eq('id', reportId).single();
        if (rep) {
            await db.from('social_posts').delete().eq('id', rep.target_id).eq('community_id', communityId);
            await db.from('social_reports').update({ status: 'resolved' }).eq('id', reportId);
        }
    }

    return NextResponse.json({ success: true });
}
