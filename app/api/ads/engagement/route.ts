import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';

const COMMENT_PROFILE_FIELDS =
    'id, full_name, nickname, avatar_url, first_name, last_name, avatar_ring_color, updated_at' as const;

async function profileMergedForUserId(userId: string) {
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const [{ data: authP }, { data: liveP }] = await Promise.all([
        authAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).eq('id', userId).maybeSingle(),
        liveAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).eq('id', userId).maybeSingle(),
    ]);
    const merged = mergeLiveAuthProfilesPreferNewest(
        liveP as Record<string, unknown> | null,
        authP as Record<string, unknown> | null
    );
    return merged && Object.keys(merged).length > 0 ? merged : null;
}

async function campaignAcceptsEngagement(db: ReturnType<typeof supabaseAdminLive>, campaignId: string) {
    const now = new Date().toISOString();
    const { data: row, error } = await db
        .from('live_ad_campaigns')
        .select('id, is_active, approval_status, start_date, end_date')
        .eq('id', campaignId)
        .maybeSingle();
    if (error || !row) return { ok: false as const, reason: 'not_found' };
    if (!row.is_active || row.approval_status !== 'approved') return { ok: false as const, reason: 'inactive' };
    if (row.start_date && String(row.start_date) > now) return { ok: false as const, reason: 'not_started' };
    if (row.end_date && String(row.end_date) < now) return { ok: false as const, reason: 'ended' };
    return { ok: true as const };
}

async function countReactions(db: ReturnType<typeof supabaseAdminLive>, campaignId: string) {
    const { count, error } = await db
        .from('live_ad_reactions')
        .select('*', { count: 'exact', head: true })
        .eq('campaign_id', campaignId);
    if (error) return 0;
    return count ?? 0;
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const campaign_id = searchParams.get('campaign_id');
    if (!campaign_id) return NextResponse.json({ error: 'campaign_id required' }, { status: 400 });

    const db = supabaseAdminLive();
    const gate = await campaignAcceptsEngagement(db, campaign_id);
    if (!gate.ok) return NextResponse.json({ error: 'Campaña no disponible' }, { status: 404 });

    const { data: rows, error } = await db
        .from('live_ad_campaign_comments')
        .select('id, body, created_at, user_id')
        .eq('campaign_id', campaign_id)
        .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const list = rows ?? [];
    if (list.length === 0) return NextResponse.json({ comments: [] });

    const userIds = [...new Set(list.map((c) => c.user_id))];
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const [{ data: authRows }, { data: liveRows }] = await Promise.all([
        authAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).in('id', userIds),
        liveAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).in('id', userIds),
    ]);
    const authBy = Object.fromEntries((authRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));
    const liveBy = Object.fromEntries((liveRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));

    const enriched = list.map((c) => {
        const k = String(c.user_id).toLowerCase();
        const mergedProf = mergeLiveAuthProfilesPreferNewest(liveBy[k], authBy[k]);
        return {
            ...c,
            profiles: mergedProf && Object.keys(mergedProf).length > 0 ? mergedProf : null,
        };
    });

    return NextResponse.json({ comments: enriched });
}

export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let payload: { action?: string; campaign_id?: string; body?: string };
    try {
        payload = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const campaign_id = typeof payload.campaign_id === 'string' ? payload.campaign_id.trim() : '';
    if (!campaign_id) return NextResponse.json({ error: 'campaign_id required' }, { status: 400 });

    const db = supabaseAdminLive();
    const gate = await campaignAcceptsEngagement(db, campaign_id);
    if (!gate.ok) return NextResponse.json({ error: 'Campaña no disponible' }, { status: 404 });

    const action = payload.action;

    if (action === 'reaction_toggle') {
        const { data: existing } = await db
            .from('live_ad_reactions')
            .select('id')
            .eq('campaign_id', campaign_id)
            .eq('user_id', user.id)
            .maybeSingle();

        if (existing) {
            await db.from('live_ad_reactions').delete().eq('id', existing.id);
            const reaction_count = await countReactions(db, campaign_id);
            return NextResponse.json({ liked: false, reaction_count });
        }
        const { error: insErr } = await db
            .from('live_ad_reactions')
            .insert({ campaign_id, user_id: user.id, emoji: '❤️' });
        if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
        const reaction_count = await countReactions(db, campaign_id);
        return NextResponse.json({ liked: true, reaction_count });
    }

    if (action === 'comment') {
        const body = typeof payload.body === 'string' ? payload.body.trim() : '';
        if (!body) return NextResponse.json({ error: 'body required' }, { status: 400 });
        if (body.length > 500) return NextResponse.json({ error: 'Comentario demasiado largo (máx. 500)' }, { status: 400 });

        const { data: commentRaw, error } = await db
            .from('live_ad_campaign_comments')
            .insert({ campaign_id, user_id: user.id, body })
            .select('id, body, created_at, user_id')
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        try {
            const prof = await profileMergedForUserId(user.id);
            const { count } = await db
                .from('live_ad_campaign_comments')
                .select('*', { count: 'exact', head: true })
                .eq('campaign_id', campaign_id);
            return NextResponse.json(
                { comment: { ...commentRaw, profiles: prof }, comment_count: count ?? 0 },
                { status: 201 }
            );
        } catch {
            const { count } = await db
                .from('live_ad_campaign_comments')
                .select('*', { count: 'exact', head: true })
                .eq('campaign_id', campaign_id);
            return NextResponse.json(
                { comment: { ...commentRaw, profiles: null }, comment_count: count ?? 0 },
                { status: 201 }
            );
        }
    }

    return NextResponse.json({ error: 'action inválida' }, { status: 400 });
}
