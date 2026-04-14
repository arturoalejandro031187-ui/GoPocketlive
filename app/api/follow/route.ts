import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

// ═══════════════════════════════════════════════════════════════════════════════
// Follow API — Follow/unfollow sellers
// GET:    ?seller_id=X → check if following
// POST:   { seller_id } → toggle follow
// ═══════════════════════════════════════════════════════════════════════════════

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const { data: { user } } = await supabaseAdmin().auth.getUser(token);
    return user;
}

export async function GET(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ following: false });

        const { searchParams } = new URL(req.url);
        const sellerId = searchParams.get('seller_id');
        if (!sellerId) return NextResponse.json({ following: false });

        const { data } = await supabaseAdmin()
            .from('follows')
            .select('id')
            .eq('follower_id', user.id)
            .eq('seller_id', sellerId)
            .maybeSingle();

        return NextResponse.json({ following: !!data });
    } catch {
        return NextResponse.json({ following: false });
    }
}

export async function POST(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'Inicia sesión' }, { status: 401 });

        const body = await req.json();
        const { seller_id } = body;
        if (!seller_id) return NextResponse.json({ error: 'seller_id required' }, { status: 400 });
        if (seller_id === user.id) return NextResponse.json({ error: 'No puedes seguirte a ti mismo' }, { status: 400 });

        const admin = supabaseAdmin();

        // Check if already following
        const { data: existing } = await admin
            .from('follows')
            .select('id')
            .eq('follower_id', user.id)
            .eq('seller_id', seller_id)
            .maybeSingle();

        if (existing) {
            // Unfollow
            await admin.from('follows').delete().eq('id', existing.id);
            return NextResponse.json({ following: false });
        } else {
            // Follow
            await admin.from('follows').insert({ follower_id: user.id, seller_id });
            return NextResponse.json({ following: true });
        }
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
