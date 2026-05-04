import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { EMOJI_PACK_CATALOG } from '@/lib/emojis/packCatalog';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/users/[userId]/purchases — skins tienda live + packs de emojis (GoCoins).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const { userId } = await ctx.params;
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    const skins: Record<string, unknown>[] = [];
    const emojiPacks: Record<string, unknown>[] = [];

    const { data: ownedSkins, error: sErr } = await db.from('user_owned_skins').select('skin_id, created_at').eq('user_id', uid);
    if (!sErr && ownedSkins?.length) {
        const sids = [...new Set(ownedSkins.map((r: { skin_id: string }) => r.skin_id))];
        const { data: cat } = await db.from('live_skins_catalog').select('id, name, type, price_coins').in('id', sids);
        const cmap = Object.fromEntries((cat || []).map((c: { id: string }) => [c.id, c]));
        for (const o of ownedSkins) {
            const r = o as { skin_id: string; created_at: string };
            skins.push({
                kind: 'skin',
                purchased_at: r.created_at,
                skin_id: r.skin_id,
                catalog: cmap[r.skin_id] || null,
            });
        }
    }

    const { data: ownedEmoji, error: eErr } = await db.from('user_owned_emoji_packs').select('pack_id, purchased_at').eq('user_id', uid);
    if (!eErr && ownedEmoji?.length) {
        for (const o of ownedEmoji) {
            const r = o as { pack_id: string; purchased_at: string | null };
            const cat = EMOJI_PACK_CATALOG[r.pack_id];
            emojiPacks.push({
                kind: 'emoji_pack',
                purchased_at: r.purchased_at,
                pack_id: r.pack_id,
                pack: cat ? { name: cat.name, price_coins: cat.price_coins } : null,
            });
        }
    }

    return NextResponse.json({
        skins,
        emoji_packs: emojiPacks,
    });
}
