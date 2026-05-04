import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { getRegistrationEmailsByUserIds } from '@/lib/admin/getRegistrationEmailsByUserIds';

export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/**
 * GET /api/admin/users?q=&page=1&pageSize=25
 * Lista perfiles con conteos de canales, seguidores perfil y seguidores en canales (suma).
 */
export async function GET(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(5, parseInt(sp.get('pageSize') || String(DEFAULT_PAGE_SIZE), 10) || DEFAULT_PAGE_SIZE));
    const q = (sp.get('q') || '').trim();

    let query = db
        .from('profiles')
        .select('id, nickname, full_name, avatar_url, created_at', { count: 'exact' })
        .order('created_at', { ascending: false });

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (q.length >= 2) {
        if (uuidRe.test(q)) {
            query = query.eq('id', q.toLowerCase());
        } else {
            const esc = q.replace(/%/g, '\\%').replace(/_/g, '\\_');
            query = query.or(`nickname.ilike.%${esc}%,full_name.ilike.%${esc}%`);
        }
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: rows, error, count } = await query.range(from, to);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const ids = (rows || []).map((r: { id: string }) => r.id);
    if (ids.length === 0) {
        return NextResponse.json({ users: [], page, pageSize, total: count ?? 0 });
    }

    const emailById = await getRegistrationEmailsByUserIds(ids);

    const [{ data: chRows }, { data: sfRows }, { data: cfData }] = await Promise.all([
        db.from('creator_channels').select('owner_id, id').in('owner_id', ids),
        db.from('social_follows').select('following_id').in('following_id', ids),
        (async () => {
            const { data: chans } = await db.from('creator_channels').select('id, owner_id').in('owner_id', ids);
            const cids = (chans || []).map((c: { id: string }) => c.id);
            if (cids.length === 0) return { data: [] as { channel_id: string }[] };
            return db.from('channel_follows').select('channel_id').in('channel_id', cids);
        })(),
    ]);

    const channelsByOwner: Record<string, number> = {};
    (chRows || []).forEach((r: { owner_id: string }) => {
        channelsByOwner[r.owner_id] = (channelsByOwner[r.owner_id] || 0) + 1;
    });

    const channelIdToOwner: Record<string, string> = {};
    (chRows || []).forEach((r: { id: string; owner_id: string }) => {
        channelIdToOwner[r.id] = r.owner_id;
    });

    const socialFollowersByUser: Record<string, number> = {};
    (sfRows || []).forEach((r: { following_id: string }) => {
        socialFollowersByUser[r.following_id] = (socialFollowersByUser[r.following_id] || 0) + 1;
    });

    const channelFollowersByOwner: Record<string, number> = {};
    (cfData || []).forEach((r: { channel_id: string }) => {
        const oid = channelIdToOwner[r.channel_id];
        if (oid) channelFollowersByOwner[oid] = (channelFollowersByOwner[oid] || 0) + 1;
    });

    const users = (rows || []).map((r: Record<string, unknown>) => {
        const id = String(r.id);
        return {
            ...r,
            registration_email: emailById[id] ?? null,
            channel_count: channelsByOwner[id] ?? 0,
            social_followers_count: socialFollowersByUser[id] ?? 0,
            channel_followers_count: channelFollowersByOwner[id] ?? 0,
        };
    });

    return NextResponse.json({
        users,
        page,
        pageSize,
        total: count ?? users.length,
    });
}
