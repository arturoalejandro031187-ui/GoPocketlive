import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import {
    getUserIdFromBearer,
    gomartSellerDisplayName,
    parseGomartListingBody,
    profileAvatarAbsoluteUrl,
    requireProfileAddressForGomart,
} from '@/lib/gomart/server';

export const dynamic = 'force-dynamic';

const SELECT_PUBLIC =
    'id,seller_id,title,description,price_mxn,is_free,category,condition,photos,status,seller_city,seller_state,hearts_count,shares_count,views_count,created_at';

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const db = supabaseAdminLive();
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));

    const { data: listing, error } = await db.from('gomart_listings').select(SELECT_PUBLIC).eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!listing) return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });

    const row = listing as { seller_id: string; status?: string };
    if (String(row.status) === 'deleted' && String(row.seller_id) !== String(userId || '')) {
        return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });
    }

    let likedByMe = false;
    if (userId) {
        const { data: liked } = await db
            .from('gomart_listing_reactions')
            .select('listing_id')
            .eq('listing_id', id)
            .eq('user_id', userId)
            .maybeSingle();
        likedByMe = Boolean(liked);
    }

    const sid = String((listing as { seller_id: string }).seller_id);
    const { data: sellerProf } = await db
        .from('profiles')
        .select('id,full_name,nickname,avatar_url')
        .eq('id', sid)
        .maybeSingle();
    const sp = sellerProf as { full_name?: string | null; nickname?: string | null; avatar_url?: string | null } | null;

    let memberSince: string | null = null;
    try {
        const { data: authU } = await supabaseAdminAuth().auth.admin.getUserById(sid);
        const c = authU?.user?.created_at;
        memberSince = typeof c === 'string' && c.trim() ? c : null;
    } catch {
        memberSince = null;
    }

    const seller = {
        id: sid,
        display_name: gomartSellerDisplayName(sp),
        avatar_url: profileAvatarAbsoluteUrl(sp?.avatar_url ?? null) ?? null,
        member_since: memberSince,
    };

    return NextResponse.json({ listing, liked_by_me: likedByMe, seller });
}

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const db = supabaseAdminLive();
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;

    const { data: current } = await db.from('gomart_listings').select('seller_id,status').eq('id', id).maybeSingle();
    if (!current) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    if (String((current as { seller_id: string }).seller_id) !== userId) {
        return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
    }

    const hasContent =
        'title' in body ||
        'description' in body ||
        'category' in body ||
        'condition' in body ||
        'photos' in body ||
        'is_free' in body ||
        'price' in body;

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (hasContent) {
        const parsed = parseGomartListingBody(body);
        if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
        const addr = await requireProfileAddressForGomart(userId);
        if (!addr.ok) return NextResponse.json({ error: addr.error }, { status: 400 });
        Object.assign(updates, {
            title: parsed.data.title,
            description: parsed.data.description,
            price_mxn: parsed.data.price_mxn,
            is_free: parsed.data.is_free,
            category: parsed.data.category,
            condition: parsed.data.condition,
            photos: parsed.data.photos,
            seller_city: addr.city,
            seller_state: addr.state,
        });
    }

    if ('status' in body && body.status !== undefined && body.status !== null) {
        const status = String(body.status).toLowerCase();
        if (!['active', 'paused', 'sold', 'deleted'].includes(status)) {
            return NextResponse.json({ error: 'Estado invalido.' }, { status: 400 });
        }
        updates.status = status;
    }

    if (Object.keys(updates).length <= 1) {
        return NextResponse.json({ error: 'Nada que actualizar.' }, { status: 400 });
    }

    const { error } = await db.from('gomart_listings').update(updates).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}

/** Baja lógica: marca `deleted` (no borra filas). */
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const db = supabaseAdminLive();
    const { data: current } = await db.from('gomart_listings').select('seller_id').eq('id', id).maybeSingle();
    if (!current) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    if (String((current as { seller_id: string }).seller_id) !== userId) {
        return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
    }
    const { error } = await db
        .from('gomart_listings')
        .update({ status: 'deleted', updated_at: new Date().toISOString() })
        .eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}
