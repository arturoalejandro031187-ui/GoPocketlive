import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export async function POST(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const body = await req.json();
        const { botId, content, urls, youtube_url, community_id } = body;

        if (!botId) {
            return NextResponse.json({ error: 'Se requiere botId' }, { status: 400 });
        }

        const insertPayload: Record<string, unknown> = {
            user_id: botId,
            body: youtube_url ? `${content || ''}\n\n${youtube_url}`.trim() : (content || ''),
            images: Array.isArray(urls) ? urls : [],
        };

        if (community_id) {
            insertPayload.community_id = community_id;
        } else {
            insertPayload.post_audience = 'public';
        }

        const { data: newPost, error } = await supabaseAdminLive()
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
