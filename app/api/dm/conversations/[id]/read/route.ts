import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../../../_auth';

export const dynamic = 'force-dynamic';

/** POST — marca conversación como leída hasta ahora. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: conversationId } = await ctx.params;
    if (!conversationId) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

    const db = supabaseAdminLive();
    const { error } = await db
        .from('dm_conversation_members')
        .update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .eq('user_id', user.id);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
}
