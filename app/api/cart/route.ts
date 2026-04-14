import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

// ═══════════════════════════════════════════════════════════════════════════════
// Cart API — Add/List/Remove items from the shopping cart
// ═══════════════════════════════════════════════════════════════════════════════

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const admin = supabaseAdmin();
    const { data: { user } } = await admin.auth.getUser(token);
    return user;
}

// GET: List cart items
export async function GET(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const { data } = await supabaseAdmin()
            .from('cart_items')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        return NextResponse.json({ items: data || [] });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// POST: Add to cart
export async function POST(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json();
        const { error } = await supabaseAdmin()
            .from('cart_items')
            .insert({
                user_id: user.id,
                event_id: body.event_id,
                title: body.title,
                price: body.price || 0,
                event_type: body.event_type,
                thumbnail_url: body.thumbnail_url,
                seller_name: body.seller_name,
            });

        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// DELETE: Remove from cart
export async function DELETE(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

        await supabaseAdmin()
            .from('cart_items')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
