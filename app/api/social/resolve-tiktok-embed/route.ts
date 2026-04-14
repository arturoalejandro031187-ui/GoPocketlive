import { NextRequest, NextResponse } from 'next/server';
import { extractTiktokVideoIdFromUrl } from '@/lib/utils/tiktok';

export const dynamic = 'force-dynamic';

const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function isAllowedTiktokHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return h === 'tiktok.com' || h.endsWith('.tiktok.com');
}

function isAllowedInputUrl(u: string): boolean {
    try {
        return isAllowedTiktokHost(new URL(u).hostname);
    } catch {
        return false;
    }
}

function parseVideoIdFromOembedHtml(html: string): string | null {
    const m1 = html.match(/data-video-id="(\d{8,})"/i);
    if (m1?.[1]) return m1[1];
    const m2 = html.match(/\/video\/(\d{8,})/i);
    if (m2?.[1]) return m2[1];
    return null;
}

async function tryOembed(pageUrl: string): Promise<{ videoId: string; thumbnailUrl: string | null } | null> {
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(pageUrl)}`;
    const res = await fetch(oembedUrl, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { html?: string; thumbnail_url?: string };
    const html = typeof j.html === 'string' ? j.html : '';
    const videoId = parseVideoIdFromOembedHtml(html);
    if (!videoId) return null;
    const thumbnailUrl = typeof j.thumbnail_url === 'string' ? j.thumbnail_url : null;
    return { videoId, thumbnailUrl };
}

async function resolveCanonicalUrl(raw: string): Promise<string> {
    const res = await fetch(raw, {
        method: 'GET',
        redirect: 'follow',
        headers: {
            'User-Agent': UA,
            Accept: 'text/html,application/xhtml+xml',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
    });
    if (res.body) {
        try {
            await res.body.cancel();
        } catch {
            /* ignore */
        }
    }
    const final = res.url || raw;
    try {
        if (isAllowedTiktokHost(new URL(final).hostname)) return final;
    } catch {
        /* ignore */
    }
    return raw;
}

export async function GET(req: NextRequest) {
    const raw = req.nextUrl.searchParams.get('u')?.trim();
    if (!raw || !raw.startsWith('http')) {
        return NextResponse.json({ ok: false, error: 'missing_u' }, { status: 400 });
    }
    if (!isAllowedInputUrl(raw)) {
        return NextResponse.json({ ok: false, error: 'invalid_host' }, { status: 400 });
    }

    try {
        const oFirst = await tryOembed(raw).catch(() => null);
        if (oFirst) {
            return NextResponse.json({
                ok: true,
                videoId: oFirst.videoId,
                thumbnailUrl: oFirst.thumbnailUrl,
            });
        }

        const direct = extractTiktokVideoIdFromUrl(raw);
        if (direct) {
            return NextResponse.json({ ok: true, videoId: direct, thumbnailUrl: null });
        }

        const canonical = await resolveCanonicalUrl(raw);
        const fromPath = extractTiktokVideoIdFromUrl(canonical);
        if (fromPath) {
            const o = await tryOembed(canonical).catch(() => null);
            return NextResponse.json({
                ok: true,
                videoId: fromPath,
                thumbnailUrl: o?.thumbnailUrl ?? null,
            });
        }

        const oLast = await tryOembed(canonical).catch(() => null);
        if (oLast) {
            return NextResponse.json({
                ok: true,
                videoId: oLast.videoId,
                thumbnailUrl: oLast.thumbnailUrl,
            });
        }

        return NextResponse.json({ ok: false, error: 'unresolved' }, { status: 422 });
    } catch {
        return NextResponse.json({ ok: false, error: 'resolve_failed' }, { status: 502 });
    }
}
