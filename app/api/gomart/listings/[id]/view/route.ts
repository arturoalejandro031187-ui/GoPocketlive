import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getUserIdFromBearer } from '@/lib/gomart/server';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    const db = supabaseAdminLive();
    if (!userId) return NextResponse.json({ ok: true });

    const { data: listing } = await db.from('gomart_listings').select('status').eq('id', id).maybeSingle();
    if (!listing || String((listing as { status?: string }).status) === 'deleted') {
        return NextResponse.json({ ok: true });
    }

    const { data: existing } = await db
        .from('gomart_listing_views')
        .select('listing_id')
        .eq('listing_id', id)
        .eq('viewer_id', userId)
        .maybeSingle();
    if (existing) return NextResponse.json({ ok: true });

    await db.from('gomart_listing_views').insert({ listing_id: id, viewer_id: userId });
    const { data: row } = await db.from('gomart_listings').select('views_count').eq('id', id).maybeSingle();
    const next = Number((row as { views_count?: number } | null)?.views_count || 0) + 1;
    await db.from('gomart_listings').update({ views_count: next, updated_at: new Date().toISOString() }).eq('id', id);
    return NextResponse.json({ ok: true, views_count: next });
}
