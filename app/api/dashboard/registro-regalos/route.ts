import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { fetchGocoinBalance } from '@/lib/gocoins/balance';

export const dynamic = 'force-dynamic';

type GiftRow = {
    id: string;
    post_id: string;
    sender_id: string;
    gross_coins: number | string;
    value_unit?: string | null;
    gift_name?: string | null;
    created_at: string;
};

/**
 * GET — panel “Registro de Regalos”: donaciones recibidas (posts GoCoins + legacy),
 * top donadores, posts y lives con más ingresos, y reparto por estado (según dirección del donador en perfil).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const gocoins_balance = await fetchGocoinBalance(admin, userId);

        const { data: giftRows, error: gErr } = await admin
            .from('social_post_gifts')
            .select('id, post_id, sender_id, gross_coins, value_unit, gift_name, created_at')
            .eq('recipient_id', userId)
            .order('created_at', { ascending: false })
            .limit(120);

        if (gErr) {
            console.error('[registro-regalos] social_post_gifts', gErr);
            return NextResponse.json({ error: 'No se pudieron cargar los regalos de publicaciones' }, { status: 500 });
        }

        const gifts = (giftRows || []) as GiftRow[];
        const senderIds = [...new Set(gifts.map((g) => String(g.sender_id)).filter(Boolean))];

        const profileMap = new Map<string, { nickname?: string | null; full_name?: string | null; avatar_url?: string | null; address_state?: string | null }>();
        if (senderIds.length) {
            const { data: profs } = await admin
                .from('profiles')
                .select('id, nickname, full_name, avatar_url, address_state')
                .in('id', senderIds);
            for (const p of profs || []) {
                const row = p as { id: string; nickname?: string | null; full_name?: string | null; avatar_url?: string | null; address_state?: string | null };
                profileMap.set(String(row.id), row);
            }
        }

        const postIds = [...new Set(gifts.map((g) => String(g.post_id)).filter(Boolean))];
        const postMap = new Map<string, { body: string | null; user_id: string }>();
        if (postIds.length) {
            const { data: posts } = await admin.from('social_posts').select('id, body, user_id').in('id', postIds);
            for (const p of posts || []) {
                const row = p as { id: string; body: string | null; user_id: string };
                postMap.set(String(row.id), { body: row.body, user_id: String(row.user_id) });
            }
        }

        const donorAgg = new Map<string, { total: number; count: number }>();
        const postAgg = new Map<string, { total: number; count: number }>();
        const stateDonationAgg = new Map<string, number>();

        for (const g of gifts) {
            const sid = String(g.sender_id);
            const unit = String(g.value_unit || 'pocket_mxn');
            const amt = Math.max(0, Number(g.gross_coins) || 0);
            const isGocoin = unit === 'gocoin';
            if (!isGocoin) continue;

            const gc = Math.floor(amt);
            const da = donorAgg.get(sid) || { total: 0, count: 0 };
            da.total += gc;
            da.count += 1;
            donorAgg.set(sid, da);

            const pid = String(g.post_id);
            const pa = postAgg.get(pid) || { total: 0, count: 0 };
            pa.total += gc;
            pa.count += 1;
            postAgg.set(pid, pa);

            const st = (profileMap.get(sid)?.address_state || '').trim();
            if (st) {
                stateDonationAgg.set(st, (stateDonationAgg.get(st) || 0) + gc);
            }
        }

        const top_donors = [...donorAgg.entries()]
            .map(([sender_id, v]) => ({
                sender_id,
                total_amount: v.total,
                gift_count: v.count,
                profile: profileMap.get(sender_id) || null,
            }))
            .sort((a, b) => b.total_amount - a.total_amount)
            .slice(0, 12);

        const top_posts = [...postAgg.entries()]
            .map(([post_id, v]) => {
                const p = postMap.get(post_id);
                const snippet = (p?.body || '').replace(/\s+/g, ' ').trim().slice(0, 120);
                return {
                    post_id,
                    total_amount: v.total,
                    gift_count: v.count,
                    body_snippet: snippet || '(sin texto)',
                };
            })
            .sort((a, b) => b.total_amount - a.total_amount)
            .slice(0, 10);

        const donations_log = gifts.slice(0, 60).map((g) => {
            const prof = profileMap.get(String(g.sender_id));
            const post = postMap.get(String(g.post_id));
            const unit = String(g.value_unit || 'pocket_mxn');
            const amt = Number(g.gross_coins) || 0;
            return {
                id: g.id,
                created_at: g.created_at,
                value_unit: unit,
                amount: unit === 'gocoin' ? Math.floor(amt) : amt,
                currency_label: unit === 'gocoin' ? 'GoCoins' : 'MXN (catálogo)',
                gift_name: g.gift_name,
                sender: {
                    id: String(g.sender_id),
                    nickname: prof?.nickname ?? null,
                    full_name: prof?.full_name ?? null,
                    avatar_url: prof?.avatar_url ?? null,
                },
                post: {
                    id: String(g.post_id),
                    snippet: (post?.body || '').replace(/\s+/g, ' ').trim().slice(0, 100) || '—',
                },
            };
        });

        const donations_by_state = [...stateDonationAgg.entries()]
            .map(([state, total_gocoins]) => ({ state, total_gocoins }))
            .sort((a, b) => b.total_gocoins - a.total_gocoins);

        let live_top: Array<{ session_id: string; title: string | null; total_coins: number; gift_count: number }> = [];
        try {
            const { data: liveRows, error: liveErr } = await admin
                .from('live_gift_events')
                .select('session_id, coins')
                .eq('streamer_id', userId)
                .eq('status', 'ok')
                .limit(500);
            if (!liveErr && liveRows?.length) {
                const liveAgg = new Map<string, { total: number; count: number }>();
                for (const r of liveRows as { session_id: string; coins: number }[]) {
                    const sid = String(r.session_id);
                    const c = Number(r.coins) || 0;
                    const cur = liveAgg.get(sid) || { total: 0, count: 0 };
                    cur.total += c;
                    cur.count += 1;
                    liveAgg.set(sid, cur);
                }
                const sessionIds = [...liveAgg.keys()];
                const titleMap = new Map<string, string | null>();
                if (sessionIds.length) {
                    const { data: sess } = await admin.from('live_sessions').select('id, title').in('id', sessionIds);
                    for (const s of sess || []) {
                        const row = s as { id: string; title: string | null };
                        titleMap.set(String(row.id), row.title);
                    }
                }
                live_top = [...liveAgg.entries()]
                    .map(([session_id, v]) => ({
                        session_id,
                        title: titleMap.get(session_id) ?? null,
                        total_coins: v.total,
                        gift_count: v.count,
                    }))
                    .sort((a, b) => b.total_coins - a.total_coins)
                    .slice(0, 8);
            }
        } catch (e) {
            console.warn('[registro-regalos] live_gift_events skip', e);
        }

        const gocoinReceived = gifts
            .filter((g) => String(g.value_unit || '') === 'gocoin')
            .reduce((s, g) => s + Math.floor(Number(g.gross_coins) || 0), 0);
        const gocoinDonationCount = gifts.filter((g) => String(g.value_unit || '') === 'gocoin').length;

        return NextResponse.json({
            ok: true,
            gocoins_balance,
            stats: {
                gocoins_received_total: gocoinReceived,
                gocoin_donations_count: gocoinDonationCount,
                post_gift_events: gifts.length,
            },
            donations_log,
            top_donors,
            top_posts,
            live_top_sessions: live_top,
            donations_by_state,
            views_by_state: [] as { state: string; views: number }[],
            views_by_state_note:
                'Las vistas por estado requieren analítica regional (IP o app) que aún no está conectada aquí. Cuando esté disponible, se mostrará en esta misma sección.',
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 });
    }
}
