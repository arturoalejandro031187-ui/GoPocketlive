import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { getRegistrationEmailsByUserIds } from '@/lib/admin/getRegistrationEmailsByUserIds';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/users/[userId] — resumen admin: perfil, conteos, sanción activa.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const { userId } = await ctx.params;
    const id = String(userId || '').trim().toLowerCase();
    if (!id) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    const { data: profile, error: pErr } = await db
        .from('profiles')
        .select('id, nickname, full_name, avatar_url, created_at')
        .eq('id', id)
        .maybeSingle();

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
    if (!profile) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });

    const emailMap = await getRegistrationEmailsByUserIds([id]);
    const registration_email = emailMap[id] ?? null;

    const [{ data: chRows }, { count: socialFollowers }, { data: ban }, { data: gw }] = await Promise.all([
        db.from('creator_channels').select('id').eq('owner_id', id),
        db.from('social_follows').select('*', { count: 'exact', head: true }).eq('following_id', id),
        db
            .from('user_bans')
            .select('id, ban_type, suspend_until, reason, created_at, is_active')
            .eq('user_id', id)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        db.from('gocoin_wallets').select('balance, updated_at').eq('user_id', id).maybeSingle(),
    ]);

    const channelIds = (chRows || []).map((r: { id: string }) => r.id);
    let channelFollowers = 0;
    if (channelIds.length > 0) {
        const { count } = await db.from('channel_follows').select('*', { count: 'exact', head: true }).in('channel_id', channelIds);
        channelFollowers = count ?? 0;
    }

    let banOut: Record<string, unknown> | null = ban as Record<string, unknown> | null;
    if (banOut && banOut.ban_type === 'suspended' && banOut.suspend_until) {
        if (new Date(String(banOut.suspend_until)) < new Date()) {
            banOut = null;
        }
    }

    return NextResponse.json({
        profile,
        registration_email,
        stats: {
            channel_count: (chRows || []).length,
            social_followers_count: socialFollowers ?? 0,
            channel_followers_count: channelFollowers,
        },
        ban: banOut,
        gocoins_balance: gw ? Number((gw as { balance?: unknown }).balance ?? 0) : 0,
    });
}
