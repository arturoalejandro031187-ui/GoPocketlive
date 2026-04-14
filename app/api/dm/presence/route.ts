import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

const ONLINE_SEC = 120;

/** POST — heartbeat. GET ?ids=a,b — estado online para UUIDs (solo compañeros de DM en RLS; aquí service valida membresía). */
export async function POST(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const now = new Date().toISOString();
    const { error } = await db.from('dm_user_presence').upsert(
        {
            user_id: user.id,
            last_active_at: now,
            show_online: true,
        },
        { onConflict: 'user_id' }
    );

    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json({ ok: true, skipped: true });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
}

export async function GET(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('ids') || '';
    const ids = [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 80);
    if (ids.length === 0) return NextResponse.json({ presence: {} });

    const db = supabaseAdminLive();

    const { data: myMemberships } = await db
        .from('dm_conversation_members')
        .select('conversation_id')
        .eq('user_id', user.id);

    const myConv = new Set((myMemberships || []).map((r: any) => r.conversation_id));
    if (myConv.size === 0) {
        const self: Record<string, { online: boolean; last_active_at: string | null }> = {};
        if (ids.includes(user.id)) {
            self[user.id] = { online: true, last_active_at: new Date().toISOString() };
        }
        return NextResponse.json({ presence: self });
    }

    const { data: peers } = await db
        .from('dm_conversation_members')
        .select('user_id, conversation_id')
        .in('conversation_id', [...myConv]);

    const allowed = new Set<string>();
    for (const p of peers || []) {
        if (p.user_id !== user.id) allowed.add(p.user_id);
    }
    allowed.add(user.id);

    const filtered = ids.filter((id) => allowed.has(id));
    if (filtered.length === 0) return NextResponse.json({ presence: {} });

    const { data: rows, error } = await db
        .from('dm_user_presence')
        .select('user_id, last_active_at, show_online')
        .in('user_id', filtered);

    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json({ presence: {} });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const now = Date.now();
    const presence: Record<string, { online: boolean; last_active_at: string | null }> = {};
    for (const id of filtered) {
        const row = (rows || []).find((r: any) => r.user_id === id);
        if (!row) {
            presence[id] = { online: false, last_active_at: null };
            continue;
        }
        const show = row.show_online !== false;
        const last = row.last_active_at ? new Date(row.last_active_at).getTime() : 0;
        const online = show && last > 0 && now - last < ONLINE_SEC * 1000;
        presence[id] = { online, last_active_at: row.last_active_at };
    }

    return NextResponse.json({ presence });
}
