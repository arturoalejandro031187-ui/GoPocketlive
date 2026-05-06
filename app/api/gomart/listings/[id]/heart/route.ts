import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getUserIdFromBearer } from '@/lib/gomart/server';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const db = supabaseAdminLive();

    const { data: lst } = await db.from('gomart_listings').select('status').eq('id', id).maybeSingle();
    if (!lst || String((lst as { status?: string }).status) === 'deleted') {
        return NextResponse.json({ error: 'Anuncio no disponible.' }, { status: 404 });
    }

    const { data: ex } = await db
        .from('gomart_listing_reactions')
        .select('listing_id')
        .eq('listing_id', id)
        .eq('user_id', userId)
        .maybeSingle();

    if (ex) {
        await db.from('gomart_listing_reactions').delete().eq('listing_id', id).eq('user_id', userId);
        const { data: row } = await db.from('gomart_listings').select('hearts_count').eq('id', id).maybeSingle();
        const next = Math.max(0, Number((row as { hearts_count?: number } | null)?.hearts_count || 0) - 1);
        await db.from('gomart_listings').update({ hearts_count: next, updated_at: new Date().toISOString() }).eq('id', id);
        return NextResponse.json({ hearted: false });
    }

    await db.from('gomart_listing_reactions').insert({ listing_id: id, user_id: userId });
    const { data: row } = await db.from('gomart_listings').select('hearts_count').eq('id', id).maybeSingle();
    const next = Number((row as { hearts_count?: number } | null)?.hearts_count || 0) + 1;
    await db.from('gomart_listings').update({ hearts_count: next, updated_at: new Date().toISOString() }).eq('id', id);
    return NextResponse.json({ hearted: true });
}
