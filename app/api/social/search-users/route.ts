import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

const DEFAULT_FOLLOWERS_LIMIT = 50;

type ProfileRow = { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null };

async function resolveProfilesByIds(ids: string[]): Promise<ProfileRow[]> {
    if (ids.length === 0) return [];
    const db = supabaseAdminLive();
    const adminAuth = supabaseAdminAuth();
    const { data: profsAuth } = await adminAuth
        .from('profiles')
        .select('id, full_name, nickname, avatar_url')
        .in('id', ids);
    const map: Record<string, ProfileRow> = Object.fromEntries((profsAuth || []).map((p: ProfileRow) => [p.id, p]));
    const missing = ids.filter((id) => !map[id]);
    if (missing.length) {
        const { data: profsLive } = await db.from('profiles').select('id, full_name, nickname, avatar_url').in('id', missing);
        for (const p of profsLive || []) {
            map[(p as ProfileRow).id] = p as ProfileRow;
        }
    }
    return ids.map((id) => map[id]).filter(Boolean);
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const queryParam = (searchParams.get('q') ?? '').trim();

        const authHeader = request.headers.get('Authorization');
        const token = authHeader?.replace('Bearer ', '') ?? '';

        if (!queryParam) {
            if (!authHeader || !token) {
                return NextResponse.json({ users: [] });
            }
            const adminAuth = supabaseAdminAuth();
            const {
                data: { user },
                error: authError,
            } = await adminAuth.auth.getUser(token);
            if (authError || !user) {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
            }

            const db = supabaseAdminLive();
            const { data: rows, error: folErr } = await db
                .from('social_follows')
                .select('follower_id, created_at')
                .eq('following_id', user.id)
                .order('created_at', { ascending: false })
                .limit(DEFAULT_FOLLOWERS_LIMIT);

            if (folErr) {
                console.error('search-users followers:', folErr);
                return NextResponse.json({ error: 'Failed to load followers' }, { status: 500 });
            }

            const seen = new Set<string>();
            const ids: string[] = [];
            for (const r of rows || []) {
                const fid = (r as { follower_id: string }).follower_id;
                if (!fid || fid === user.id || seen.has(fid)) continue;
                seen.add(fid);
                ids.push(fid);
            }

            const users = await resolveProfilesByIds(ids);
            return NextResponse.json({ users });
        }

        if (!authHeader) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const adminAuth = supabaseAdminAuth();
        const {
            data: { user },
            error: authError,
        } = await adminAuth.auth.getUser(token);
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const escapedQuery = queryParam.replace(/[%_]/g, '\\$&');

        const { data, error } = await supabaseAdmin()
            .from('profiles')
            .select('id, nickname, full_name, avatar_url')
            .or(`nickname.ilike.%${escapedQuery}%,full_name.ilike.%${escapedQuery}%`)
            .limit(6);

        if (error) {
            console.error('Error searching users:', error);
            return NextResponse.json({ error: 'Search failed' }, { status: 500 });
        }

        const filtered = (data || []).filter((p: { id: string }) => p.id !== user.id);
        return NextResponse.json({ users: filtered });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Unknown error';
        console.error('API Error searching users:', msg);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
