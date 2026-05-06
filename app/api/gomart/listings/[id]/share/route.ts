import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export async function POST(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const db = supabaseAdminLive();
    const { data: lst } = await db.from('gomart_listings').select('status,shares_count').eq('id', id).maybeSingle();
    if (!lst || String((lst as { status?: string }).status) === 'deleted') {
        return NextResponse.json({ error: 'Anuncio no disponible.' }, { status: 404 });
    }
    const next = Number((lst as { shares_count?: number }).shares_count || 0) + 1;
    const { error } = await db
        .from('gomart_listings')
        .update({ shares_count: next, updated_at: new Date().toISOString() })
        .eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, shares_count: next });
}
