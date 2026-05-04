import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/users/[userId]/followers?kind=social|channel&page=1
 * kind=social: quien sigue al usuario en perfil (social_follows.follower_id → profiles).
 * kind=channel: seguidores de cada canal del usuario (channel_follows + canal).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const { userId } = await ctx.params;
    const ownerId = String(userId || '').trim().toLowerCase();
    if (!ownerId) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    const kind = (req.nextUrl.searchParams.get('kind') || 'social').toLowerCase();
    const page = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(10, parseInt(req.nextUrl.searchParams.get('pageSize') || '30', 10) || 30));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    if (kind === 'social') {
        const { data: rows, error, count } = await db
            .from('social_follows')
            .select('follower_id, created_at', { count: 'exact' })
            .eq('following_id', ownerId)
            .order('created_at', { ascending: false })
            .range(from, to);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        const fids = [...new Set((rows || []).map((r: { follower_id: string }) => r.follower_id))];
        const { data: profs } = fids.length
            ? await db.from('profiles').select('id, nickname, full_name, avatar_url').in('id', fids)
            : { data: [] };

        const pmap = Object.fromEntries((profs || []).map((p: { id: string }) => [p.id, p]));

        const followers = (rows || []).map((r: { follower_id: string; created_at: string }) => ({
            followed_at: r.created_at,
            follower: pmap[r.follower_id] || { id: r.follower_id },
        }));

        return NextResponse.json({ kind: 'social', followers, page, pageSize, total: count ?? 0 });
    }

    const { data: channels } = await db.from('creator_channels').select('id, slug, display_name').eq('owner_id', ownerId);
    const cids = (channels || []).map((c: { id: string }) => c.id);
    if (cids.length === 0) {
        return NextResponse.json({ kind: 'channel', rows: [], page, pageSize, total: 0, channels: [] });
    }

    const { data: cfRows, error: cfErr, count } = await db
        .from('channel_follows')
        .select('channel_id, follower_id, created_at', { count: 'exact' })
        .in('channel_id', cids)
        .order('created_at', { ascending: false })
        .range(from, to);

    if (cfErr) return NextResponse.json({ error: cfErr.message }, { status: 500 });

    const fids = [...new Set((cfRows || []).map((r: { follower_id: string }) => r.follower_id))];
    const { data: profs } = fids.length
        ? await db.from('profiles').select('id, nickname, full_name, avatar_url').in('id', fids)
        : { data: [] };
    const pmap = Object.fromEntries((profs || []).map((p: { id: string }) => [p.id, p]));
    const cmap = Object.fromEntries((channels || []).map((c: { id: string }) => [c.id, c]));

    const rows = (cfRows || []).map((r: { channel_id: string; follower_id: string; created_at: string }) => ({
        followed_at: r.created_at,
        channel: cmap[r.channel_id] || { id: r.channel_id },
        follower: pmap[r.follower_id] || { id: r.follower_id },
    }));

    return NextResponse.json({
        kind: 'channel',
        rows,
        page,
        pageSize,
        total: count ?? 0,
        channels: channels || [],
    });
}
