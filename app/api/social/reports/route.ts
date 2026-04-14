import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';

export async function POST(req: NextRequest) {
    const { targetId, targetType, reason, comment, destination } = await req.json();
    if (!targetId || !targetType || !reason) {
        return NextResponse.json({ error: 'Faltan campos obligatorios' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authError,
    } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

    const db = supabaseAdminLive();

    const destTag = destination === 'community' ? '[COMUNIDAD] ' : '[GOPOCKET] ';
    const prefixedReason = `${destTag}${reason}`;

    const { error } = await db.from('social_reports').insert({
        reporter_id: user.id,
        target_id: targetId,
        target_type: targetType,
        reason: prefixedReason,
        comment,
        status: 'pending'
    });

    if (error) {
        console.error('Error creating report:', error);
        return NextResponse.json({ error: 'No se pudo crear el reporte' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
}

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authError } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

    const db = supabaseAdminLive();
    
    // Validar si es global admin (Check endurecido con auto-healing)
    const { isAdmin, error: adminErr } = await validateGlobalAdmin(user.id, db);
    
    if (!isAdmin) {
        return NextResponse.json(
            {
                error: adminErr || 'No tienes permisos de administrador global.'
            },
            { status: 403 }
        );
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'pending';

    const { data: reports, error } = await db
        .from('social_reports')
        .select(`
            id, post_id:target_id, reporter_user_id:reporter_id, reason, status, admin_note, created_at,
            social_posts:social_posts!target_id(id, body, images, community_id, user_id, created_at, profiles(nickname, full_name, avatar_url))
        `)
        .eq('status', status)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching admin reports:', error);
        return NextResponse.json({ error: 'Error interno o tabla social_reports incompleta' }, { status: 500 });
    }

    // Filtramos para Global Admins: todos los que no digan [COMUNIDAD] explícitamente
    const gplReports = reports?.filter(r => !String(r.reason).includes('[COMUNIDAD]')) || [];

    return NextResponse.json({ reports: gplReports });
}

export async function PATCH(req: NextRequest) {
    const { id, status } = await req.json();
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authError } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

    const db = supabaseAdminLive();
    const { isAdmin } = await validateGlobalAdmin(user.id, db);
    if (!isAdmin) return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });

    await db.from('social_reports').update({ status }).eq('id', id);
    return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const postId = searchParams.get('post_id');
    const reportId = searchParams.get('report_id');

    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authError } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

    if (!postId || !reportId) return NextResponse.json({ error: 'Faltan parámetros id' }, { status: 400 });

    const db = supabaseAdminLive();
    const { isAdmin } = await validateGlobalAdmin(user.id, db);
    if (!isAdmin) return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });

    await db.from('social_posts').delete().eq('id', postId);
    await db.from('social_reports').update({ status: 'reviewed' }).eq('id', reportId);
    
    return NextResponse.json({ success: true });
}
