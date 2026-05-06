import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { assertUserIsPlatformBot } from '@/lib/admin/botProfileGuard';

export async function POST(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const body = await req.json();
        const { botId, content, urls, youtube_url, community_id, fake_reactions } = body;

        if (!botId) {
            return NextResponse.json({ error: 'Se requiere botId' }, { status: 400 });
        }

        const botIdNorm = String(botId).trim().toLowerCase();
        if (!/^[0-9a-f-]{36}$/i.test(botIdNorm)) {
            return NextResponse.json({ error: 'botId inválido' }, { status: 400 });
        }

        const db = supabaseAdminLive();
        const botErr = await assertUserIsPlatformBot(db, botIdNorm);
        if (botErr) return botErr;

        const insertPayload: Record<string, unknown> = {
            user_id: botIdNorm,
            body: youtube_url ? `${content || ''}\n\n${youtube_url}`.trim() : (content || ''),
            images: Array.isArray(urls) ? urls : [],
            fake_reactions: parseInt(fake_reactions) || 0,
        };

        if (community_id) {
            insertPayload.community_id = community_id;
        } else {
            insertPayload.post_audience = 'public';
        }

        const { data: newPost, error } = await db
            .from('social_posts')
            .insert(insertPayload)
            .select('*')
            .single();

        if (error) throw error;

        return NextResponse.json({ success: true, post: newPost });
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error';
        console.error('[Admin Bots API] Error creating post:', err);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
