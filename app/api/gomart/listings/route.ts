import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import {
    getUserIdFromBearer,
    gomartSellerDisplayName,
    normCategory,
    normText,
    parseGomartListingBody,
    parseGomartSellerIdParam,
    profileAvatarAbsoluteUrl,
    requireProfileAddressForGomart,
} from '@/lib/gomart/server';

export const dynamic = 'force-dynamic';

const SELECT_LISTING_ROW =
    'id,seller_id,title,description,price_mxn,is_free,category,condition,photos,status,seller_city,seller_state,hearts_count,shares_count,views_count,created_at';

export async function GET(req: NextRequest) {
    const db = supabaseAdminLive();
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    const url = new URL(req.url);
    const q = normText(url.searchParams.get('q'), 120).toLowerCase();
    const category = normCategory(url.searchParams.get('category'));
    const mode = normText(url.searchParams.get('mode'), 20).toLowerCase();
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get('limit') || 24)));
    const mineRaw = normText(url.searchParams.get('mine'), 8).toLowerCase();

    if (mineRaw === '1' || mineRaw === 'true') {
        if (!userId) {
            return NextResponse.json({ error: 'Inicia sesión para ver tus anuncios.' }, { status: 401 });
        }
        let mineQuery = db
            .from('gomart_listings')
            .select(SELECT_LISTING_ROW)
            .eq('seller_id', userId)
            .in('status', ['active', 'paused', 'sold'])
            .order('created_at', { ascending: false })
            .limit(limit);
        if (category) mineQuery = mineQuery.eq('category', category);
        if (q) mineQuery = mineQuery.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
        const { data: mineRows, error: mineErr } = await mineQuery;
        if (mineErr) return NextResponse.json({ error: mineErr.message }, { status: 500 });
        return NextResponse.json({ listings: mineRows || [] });
    }

    const sellerFilter = parseGomartSellerIdParam(url.searchParams.get('seller') || url.searchParams.get('vendedor'));
    if (sellerFilter) {
        let sellerQuery = db
            .from('gomart_listings')
            .select(SELECT_LISTING_ROW)
            .eq('seller_id', sellerFilter)
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(limit);
        if (category) sellerQuery = sellerQuery.eq('category', category);
        if (q) sellerQuery = sellerQuery.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
        const { data: sellerListings, error: sellerErr } = await sellerQuery;
        if (sellerErr) return NextResponse.json({ error: sellerErr.message }, { status: 500 });

        const { data: sp } = await db
            .from('profiles')
            .select('id,full_name,nickname,avatar_url')
            .eq('id', sellerFilter)
            .maybeSingle();
        const prof = sp as { full_name?: string | null; nickname?: string | null; avatar_url?: string | null } | null;
        const displayName = gomartSellerDisplayName(prof);
        const avatarAbs = profileAvatarAbsoluteUrl(prof?.avatar_url ?? null);

        return NextResponse.json({
            listings: sellerListings || [],
            seller: {
                id: sellerFilter,
                display_name: displayName,
                avatar_url: avatarAbs ?? null,
            },
        });
    }

    let cityFilter = normText(url.searchParams.get('city'), 80);
    let stateFilter = normText(url.searchParams.get('state'), 80);

    if ((mode === 'near' || mode === 'cercania') && userId) {
        const { data: viewer } = await db
            .from('profiles')
            .select('address_city, address_state')
            .eq('id', userId)
            .maybeSingle();
        cityFilter = cityFilter || normText((viewer as Record<string, unknown> | null)?.address_city, 80);
        stateFilter = stateFilter || normText((viewer as Record<string, unknown> | null)?.address_state, 80);
    }

    let query = db
        .from('gomart_listings')
        .select(SELECT_LISTING_ROW)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(limit);

    if (category) query = query.eq('category', category);
    if (cityFilter) query = query.ilike('seller_city', cityFilter);
    if (stateFilter) query = query.ilike('seller_state', stateFilter);
    if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);

    const { data: listings, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let rows = listings || [];

    // Modo intereses: priorizar categorías que el usuario dio corazón recientemente.
    if ((mode === 'interests' || mode === 'intereses') && userId) {
        const { data: liked } = await db
            .from('gomart_listing_reactions')
            .select('listing_id')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(80);
        const likedIds = (liked || []).map((r: { listing_id: string }) => r.listing_id);
        if (likedIds.length > 0) {
            const { data: likedListings } = await db
                .from('gomart_listings')
                .select('category')
                .in('id', likedIds);
            const freq = new Map<string, number>();
            for (const l of likedListings || []) {
                const c = normCategory((l as { category?: string }).category);
                if (!c) continue;
                freq.set(c, (freq.get(c) || 0) + 1);
            }
            rows = [...rows].sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
                const af = freq.get(normCategory(a.category)) || 0;
                const bf = freq.get(normCategory(b.category)) || 0;
                return bf - af;
            });
        }
    }

    return NextResponse.json({ listings: rows });
}

export async function POST(req: NextRequest) {
    const db = supabaseAdminLive();
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const addr = await requireProfileAddressForGomart(userId);
    if (!addr.ok) return NextResponse.json({ error: addr.error }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const parsed = parseGomartListingBody(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { title, description, category, condition, is_free: isFree, price_mxn: priceMxn, photos } = parsed.data;

    const { data, error } = await db
        .from('gomart_listings')
        .insert({
            seller_id: userId,
            title,
            description,
            price_mxn: priceMxn,
            is_free: isFree,
            category,
            condition,
            photos,
            seller_city: addr.city,
            seller_state: addr.state,
            status: 'active',
        })
        .select('id')
        .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: string }).id }, { status: 201 });
}
