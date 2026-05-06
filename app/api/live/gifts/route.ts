import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { resolveGiftMediaUrl } from '@/lib/gifts/resolveGiftMediaUrl';
export { POST } from '../purchase/route';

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
                gift:gift_catalog ( name, emoji, price_coins, media_url )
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
            ? await admin
                  .from('profiles')
                  .select(
                      'id, full_name, first_name, last_name, nickname, avatar_url, email, address_city, address_state, address_postal_code'
                  )
                  .in('id', senderIds)
            : { data: [] as any[] };

        const profileMap = (profiles || []).reduce((acc: any, p: any) => {
            acc[p.id] = p;
            return acc;
        }, {});

        const donorDisplayName = (p: any) => {
            const fn = [p?.first_name, p?.last_name]
                .map((x: unknown) => (typeof x === 'string' ? x.trim() : ''))
                .filter(Boolean)
                .join(' ')
                .trim();
            if (fn) return fn;
            const full = typeof p?.full_name === 'string' ? p.full_name.trim() : '';
            if (full) return full;
            const nick = typeof p?.nickname === 'string' ? p.nickname.trim() : '';
            if (nick) return nick;
            const em = typeof p?.email === 'string' ? p.email.trim() : '';
            return em || 'Participante';
        };

        const donorLocationLine = (p: any) => {
            const city = typeof p?.address_city === 'string' ? p.address_city.trim() : '';
            const state = typeof p?.address_state === 'string' ? p.address_state.trim() : '';
            if (city && state) return `${city}, ${state}`;
            if (state) return state;
            if (city) return city;
            const cp = typeof p?.address_postal_code === 'string' ? p.address_postal_code.trim() : '';
            if (cp) return `C.P. ${cp}`;
            return null;
        };

        const formattedGifts = (events || []).map((e: any) => {
            const prof = profileMap[e.sender_id];
            const rawMedia = e.gift?.media_url;
            const mediaUrl =
                typeof rawMedia === 'string' && rawMedia.trim() ? resolveGiftMediaUrl(rawMedia) : null;
            return {
                id: e.id,
                userId: e.sender_id,
                user: donorDisplayName(prof),
                userLocation: donorLocationLine(prof),
                avatar: prof?.avatar_url,
                gift: e.gift?.name || 'Regalo',
                emoji: e.gift?.emoji || '🎁',
                price: e.coins,
                message: e.message || null,
                time: e.created_at,
                mediaUrl,
            };
        });

        return NextResponse.json({ ok: true, gifts: formattedGifts });

    } catch (e: any) {
        console.error('[Gifts API Error]:', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
