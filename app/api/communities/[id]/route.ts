import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff, isCommunityAdmin } from '@/lib/communities/staff';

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

const communitySelect =
    'id, name, description, cover_url, cover_focal_x, cover_focal_y, privacy, creator_id, created_at, post_approval_enabled, welcome_message, group_chat_enabled';

function clamp01(n: unknown, fallback: number) {
    const x = typeof n === 'number' ? n : Number(n);
    if (!Number.isFinite(x)) return fallback;
    return Math.min(1, Math.max(0, x));
}

/** Vista “ficha” para no miembros: portada y descripción visibles; sin muro ni datos sensibles. */
function privateCommunityTeaser(row: Record<string, unknown>) {
    const desc = row.description;
    return {
        id: row.id,
        name: row.name,
        privacy: 'private' as const,
        description: typeof desc === 'string' && desc.trim() ? desc : null,
        cover_url: typeof row.cover_url === 'string' && row.cover_url.trim() ? row.cover_url : null,
        cover_focal_x: clamp01(row.cover_focal_x, 0.5),
        cover_focal_y: clamp01(row.cover_focal_y, 0.5),
        creator_id: row.creator_id,
        created_at: row.created_at,
    };
}

/** Detalle de comunidad: pública para todos; privada solo datos completos si eres miembro aprobado. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const db = supabaseAdminLive();
    const { data: c, error } = await db.from('communities').select(communitySelect).eq('id', id).maybeSingle();

    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json({ error: 'Comunidades no disponibles' }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!c) return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });

    const row = c as Record<string, unknown>;
    const user = await getUser(req);

    let membership: { status: string; role: string } | null = null;
    if (user) {
        const { data: m } = await db
            .from('community_members')
            .select('status, role')
            .eq('community_id', id)
            .eq('user_id', user.id)
            .maybeSingle();
        if (m) membership = m as { status: string; role: string };
    }

    if (row.privacy === 'public') {
        return NextResponse.json({
            community: c,
            visibility: 'full' as const,
            membership,
        });
    }

    if (!user) {
        return NextResponse.json({
            community: privateCommunityTeaser(row),
            visibility: 'locked' as const,
            membership: null,
        });
    }

    if (membership?.status === 'approved') {
        return NextResponse.json({ community: c, visibility: 'full' as const, membership });
    }

    return NextResponse.json({
        community: privateCommunityTeaser(row),
        visibility: 'locked' as const,
        membership,
    });
}

/** Actualizar comunidad — solo administrador del grupo */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, id, user.id);
    if (!isCommunityAdmin(staff)) {
        return NextResponse.json({ error: 'Solo el administrador puede editar la comunidad' }, { status: 403 });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.name === 'string') {
        const n = body.name.trim();
        if (n.length >= 2) updates.name = n;
    }
    if (typeof body.description === 'string') updates.description = body.description.trim() || null;
    if (body.privacy === 'public' || body.privacy === 'private') updates.privacy = body.privacy;
    if (typeof body.cover_url === 'string') updates.cover_url = body.cover_url.trim() || null;
    if (body.cover_focal_x !== undefined) {
        const x = Number(body.cover_focal_x);
        if (Number.isFinite(x)) updates.cover_focal_x = Math.min(1, Math.max(0, x));
    }
    if (body.cover_focal_y !== undefined) {
        const y = Number(body.cover_focal_y);
        if (Number.isFinite(y)) updates.cover_focal_y = Math.min(1, Math.max(0, y));
    }
    if (typeof body.post_approval_enabled === 'boolean') updates.post_approval_enabled = body.post_approval_enabled;
    if (typeof body.group_chat_enabled === 'boolean') updates.group_chat_enabled = body.group_chat_enabled;
    if (typeof body.welcome_message === 'string') updates.welcome_message = body.welcome_message.trim() || null;

    if (Object.keys(updates).length === 0) {
        return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 });
    }

    const selectExtended = communitySelect + ', post_approval_enabled, welcome_message, group_chat_enabled';

    const { data, error } = await db
        .from('communities')
        .update(updates)
        .eq('id', id)
        .select(selectExtended)
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ community: data });
}
