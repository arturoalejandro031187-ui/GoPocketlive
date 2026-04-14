import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const sessionId = req.nextUrl.searchParams.get('session_id');
    if (!sessionId) return NextResponse.json({ ok: false, plans: [] });

    const admin = supabaseLiveDataAdmin();
    const { data } = await admin
        .from('live_sessions')
        .select('sub_title, sub_price, sub_enabled, sub_benefits')
        .eq('id', sessionId)
        .single();

    if (!data || !data.sub_enabled) {
        return NextResponse.json({ ok: true, plans: [] });
    }

    return NextResponse.json({
        ok: true,
        plans: [{
            id: 'sub_live',
            title: data.sub_title || 'Suscripción',
            price_coins: data.sub_price || 200,
            benefits: data.sub_benefits || '',
        }]
    });
}
