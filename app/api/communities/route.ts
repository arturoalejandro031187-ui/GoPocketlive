import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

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

/** GET ?suggested=1 — públicas recientes. GET ?mine=1 — comunidades del usuario (auth). GET ?created=1 — comunidades creadas por el usuario (auth). GET ?browse=1 — todas las públicas (orden por nombre, límite). */
export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const db = supabaseAdminLive();

    if (searchParams.get('browse') === '1') {
        const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') || '300', 10) || 300));
        const { data, error } = await db
            .from('communities')
            .select('id, name, description, cover_url, privacy, created_at')
            .eq('privacy', 'public')
            .order('name', { ascending: true })
            .limit(limit);
        if (error) {
            const m = (error.message || '').toLowerCase();
            if (m.includes('does not exist') || m.includes('relation')) {
                return NextResponse.json({ communities: [] });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ communities: data || [] });
    }

    if (searchParams.get('suggested') === '1') {
        const limit = Math.min(24, Math.max(1, parseInt(searchParams.get('limit') || '12', 10) || 12));
        const { data, error } = await db
            .from('communities')
            .select('id, name, description, cover_url, privacy, created_at')
            .eq('privacy', 'public')
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error) {
            const m = (error.message || '').toLowerCase();
            if (m.includes('does not exist') || m.includes('relation')) {
                return NextResponse.json({ communities: [] });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ communities: data || [] });
    }

    if (searchParams.get('mine') === '1') {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const { data: rows, error } = await db
            .from('community_members')
            .select('status, role, communities ( id, name, cover_url, privacy, created_at )')
            .eq('user_id', user.id)
            .eq('status', 'approved')
            .order('joined_at', { ascending: false })
            .limit(30);
        if (error) {
            const m = (error.message || '').toLowerCase();
            if (m.includes('does not exist') || m.includes('relation')) {
                return NextResponse.json({ communities: [] });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        const list = (rows || [])
            .map((r: any) => {
                const c = r.communities;
                const row = Array.isArray(c) ? c[0] : c;
                if (!row?.id) return null;
                return { ...row, my_role: r.role };
            })
            .filter(Boolean);
        return NextResponse.json({ communities: list });
    }

    if (searchParams.get('created') === '1') {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));
        const { data, error } = await db
            .from('communities')
            .select('id, name, description, cover_url, privacy, created_at')
            .eq('creator_id', user.id)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error) {
            const m = (error.message || '').toLowerCase();
            if (m.includes('does not exist') || m.includes('relation')) {
                return NextResponse.json({ communities: [] });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ communities: data || [] });
    }

    return NextResponse.json({ error: 'Usa ?suggested=1, ?mine=1, ?created=1 o ?browse=1' }, { status: 400 });
}

export async function POST(req: NextRequest) {
    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    if (body.accept_engine_terms !== true) {
        return NextResponse.json(
            { error: 'Debes aceptar el reglamento del motor de comunidades GoPocket.' },
            { status: 400 }
        );
    }

    const name = String(body.name || '').trim();
    const description = body.description != null ? String(body.description).trim() : null;
    const privacy = body.privacy === 'private' ? 'private' : 'public';
    const cover_url = typeof body.cover_url === 'string' ? body.cover_url.trim() || null : null;
    const cover_focal_x = Number(body.cover_focal_x);
    const cover_focal_y = Number(body.cover_focal_y);

    if (name.length < 2) {
        return NextResponse.json({ error: 'El nombre debe tener al menos 2 caracteres.' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data, error } = await db
        .from('communities')
        .insert({
            name,
            description,
            privacy,
            creator_id: user.id,
            cover_url,
            cover_focal_x: Number.isFinite(cover_focal_x) ? Math.min(1, Math.max(0, cover_focal_x)) : 0.5,
            cover_focal_y: Number.isFinite(cover_focal_y) ? Math.min(1, Math.max(0, cover_focal_y)) : 0.5,
        })
        .select('id, name, privacy, description, cover_url, created_at')
        .single();

    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json(
                { error: 'Las comunidades aún no están activas en la base de datos. Ejecuta la migración SQL.' },
                { status: 503 }
            );
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ community: data }, { status: 201 });
}
