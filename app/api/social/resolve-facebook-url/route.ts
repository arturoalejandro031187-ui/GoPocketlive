import { NextRequest, NextResponse } from 'next/server';
import { resolveFacebookPageUrlForEmbed } from '@/lib/utils/resolveFacebookPageUrl';

export const dynamic = 'force-dynamic';

function isAllowedFacebookHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (h === 'fb.watch') return true;
    if (h === 'facebook.com' || h === 'm.facebook.com' || h === 'web.facebook.com') return true;
    return h.endsWith('.facebook.com');
}

function isAllowedInputUrl(u: string): boolean {
    try {
        const { hostname } = new URL(u);
        return isAllowedFacebookHost(hostname);
    } catch {
        return false;
    }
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
        const resolved = await resolveFacebookPageUrlForEmbed(raw);
        let finalUrl = resolved;
        try {
            const h = new URL(finalUrl).hostname;
            if (!isAllowedFacebookHost(h)) {
                finalUrl = raw;
            }
        } catch {
            finalUrl = raw;
        }
        return NextResponse.json({ ok: true, resolved: finalUrl });
    } catch {
        return NextResponse.json({ ok: true, resolved: raw });
    }
}
