import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { detectTrafficSource } from '@/lib/analytics/traffic';
import { tryRequireAuth } from '@/lib/auth/middleware';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function pickIp(req: NextRequest): string {
    const fwd = req.headers.get('x-forwarded-for') || '';
    const first = fwd.split(',')[0]?.trim();
    return first || req.headers.get('x-real-ip') || '';
}

function hashVisitor(ip: string, ua: string): string {
    return crypto.createHash('sha256').update(`${ip}|${ua}|post-view`).digest('hex');
}

function limit(v: string, n: number): string {
    return v.length > n ? v.slice(0, n) : v;
}

export async function POST(req: NextRequest) {
    try {
        const auth = await tryRequireAuth(req);
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const postId = String(body.post_id || '').trim();
        if (!UUID_RE.test(postId)) {
            return NextResponse.json({ error: 'post_id inválido' }, { status: 400 });
        }

        const pagePath = String(body.page_path || '').trim() || null;
        const pageUrl = String(body.page_url || '').trim() || null;
        const referrerUrl = String(body.referrer_url || '').trim() || req.headers.get('referer') || null;
        const sessionId = String(body.session_id || '').trim() || null;
        const source = detectTrafficSource({ landingUrl: pageUrl, referrerUrl });
        const ua = req.headers.get('user-agent') || '';
        const visitorHash = hashVisitor(pickIp(req), ua);

        const db = supabaseAdminLive();
        const { error } = await db.from('web_post_views').insert({
            post_id: postId,
            viewer_user_id: auth?.userId || null,
            is_guest: !auth?.userId,
            session_id: sessionId ? limit(sessionId, 120) : null,
            source: source.source,
            social_network: source.socialNetwork,
            page_path: pagePath ? limit(pagePath, 300) : null,
            visitor_hash: visitorHash,
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error interno' }, { status: 500 });
    }
}
