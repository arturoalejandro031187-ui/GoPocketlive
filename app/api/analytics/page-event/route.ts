import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { detectTrafficSource } from '@/lib/analytics/traffic';
import { tryRequireAuth } from '@/lib/auth/middleware';

export const dynamic = 'force-dynamic';

function pickIp(req: NextRequest): string {
    const fwd = req.headers.get('x-forwarded-for') || '';
    const first = fwd.split(',')[0]?.trim();
    return first || req.headers.get('x-real-ip') || '';
}

function hashVisitor(ip: string, ua: string): string {
    const raw = `${ip}|${ua}|${process.env.NEXT_PUBLIC_APP_URL || ''}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
}

function limit(v: string, n: number): string {
    return v.length > n ? v.slice(0, n) : v;
}

export async function POST(req: NextRequest) {
    try {
        const auth = await tryRequireAuth(req);
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const pagePath = String(body.page_path || '').trim();
        const pageUrl = String(body.page_url || '').trim();
        const referrerUrl =
            String(body.referrer_url || '').trim() || req.headers.get('referer') || '';
        const sessionId = String(body.session_id || '').trim();
        const eventType = String(body.event_type || 'page_view').trim();

        if (!pagePath) {
            return NextResponse.json({ error: 'page_path requerido' }, { status: 400 });
        }

        const ua = req.headers.get('user-agent') || '';
        const ip = pickIp(req);
        const vHash = hashVisitor(ip, ua);
        const src = detectTrafficSource({ landingUrl: pageUrl, referrerUrl });
        const db = supabaseAdminLive();

        const row = {
            event_type: limit(eventType || 'page_view', 32),
            page_path: limit(pagePath, 300),
            page_url: pageUrl ? limit(pageUrl, 1200) : null,
            referrer_url: referrerUrl ? limit(referrerUrl, 1200) : null,
            source: src.source,
            social_network: src.socialNetwork,
            is_guest: !auth?.userId,
            user_id: auth?.userId || null,
            session_id: sessionId ? limit(sessionId, 120) : null,
            visitor_hash: vHash,
            user_agent: ua ? limit(ua, 500) : null,
            country: req.headers.get('x-vercel-ip-country') || null,
        };

        const { error } = await db.from('web_page_events').insert(row);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error interno' }, { status: 500 });
    }
}
