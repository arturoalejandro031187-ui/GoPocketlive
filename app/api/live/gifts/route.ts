import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');

        if (!sessionId) {
            return NextResponse.json({ error: 'ID de sesión requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();

        // Fuente normalizada: live_gift_events (evita depender de metadata)
        let query = admin
            .from('live_gift_events')
            .select(`
                id,
                coins,
                created_at,
                sender_id,
                message,
                gift:gift_catalog ( name, emoji, price_coins )
            `)
            .eq('session_id', sessionId)
            .eq('status', 'ok')
            .order('created_at', { ascending: false });

        // Optional: only return gifts after a certain timestamp (for polling)
        const since = searchParams.get('since');
        if (since) {
            query = query.gte('created_at', since).limit(20);
        } else {
            query = query.limit(200);
        }

        const { data: events, error } = await query;

        if (error) {
            console.error('[Gifts API] Error fetching live_gift_events:', error);
            return NextResponse.json({ error: 'Error al obtener regalos' }, { status: 500 });
        }

        const senderIds = Array.from(new Set((events || []).map((e: any) => e.sender_id).filter(Boolean)));
        const { data: profiles } = senderIds.length
            ? await admin.from('profiles').select('id, full_name, nickname, avatar_url, email').in('id', senderIds)
            : { data: [] as any[] };

        const profileMap = (profiles || []).reduce((acc: any, p: any) => {
            acc[p.id] = p;
            return acc;
        }, {});

        const formattedGifts = (events || []).map((e: any) => ({
            id: e.id,
            userId: e.sender_id,
            user: profileMap[e.sender_id]?.full_name || profileMap[e.sender_id]?.nickname || profileMap[e.sender_id]?.email || 'Un Fan',
            avatar: profileMap[e.sender_id]?.avatar_url,
            gift: e.gift?.name || 'Regalo',
            emoji: e.gift?.emoji || '🎁',
            price: e.coins,
            message: e.message || null,
            time: e.created_at,
        }));

        return NextResponse.json({ ok: true, gifts: formattedGifts });

    } catch (e: any) {
        console.error('[Gifts API Error]:', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
