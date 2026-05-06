export type TrafficSource = {
    source: string | null;
    socialNetwork: string | null;
};

const SOCIAL_HOST_RULES: Array<{ network: string; test: RegExp }> = [
    { network: 'facebook', test: /(^|\.)facebook\.com$/i },
    { network: 'instagram', test: /(^|\.)instagram\.com$/i },
    { network: 'threads', test: /(^|\.)threads\.net$/i },
    { network: 'x', test: /(^|\.)x\.com$/i },
    { network: 'x', test: /(^|\.)twitter\.com$/i },
    { network: 'tiktok', test: /(^|\.)tiktok\.com$/i },
    { network: 'youtube', test: /(^|\.)youtube\.com$/i },
    { network: 'youtube', test: /(^|\.)youtu\.be$/i },
];

function normalizeLower(v: string | null | undefined): string {
    return String(v || '').trim().toLowerCase();
}

function socialFromHost(hostname: string): string | null {
    const h = normalizeLower(hostname);
    if (!h) return null;
    const hit = SOCIAL_HOST_RULES.find((r) => r.test.test(h));
    return hit?.network ?? null;
}

function socialFromUtmSource(utmSource: string | null | undefined): string | null {
    const s = normalizeLower(utmSource);
    if (!s) return null;
    if (s.includes('facebook') || s === 'fb' || s === 'meta') return 'facebook';
    if (s.includes('instagram') || s === 'ig') return 'instagram';
    if (s.includes('threads')) return 'threads';
    if (s === 'x' || s.includes('twitter')) return 'x';
    if (s.includes('tiktok')) return 'tiktok';
    if (s.includes('youtube')) return 'youtube';
    return null;
}

export function detectTrafficSource(params: {
    landingUrl?: string | null;
    referrerUrl?: string | null;
}): TrafficSource {
    const landing = String(params.landingUrl || '').trim();
    const ref = String(params.referrerUrl || '').trim();

    let utmSource = '';
    try {
        if (landing) {
            const u = new URL(landing);
            utmSource = normalizeLower(u.searchParams.get('utm_source'));
        }
    } catch {
        utmSource = '';
    }

    const socialFromUtm = socialFromUtmSource(utmSource);
    if (socialFromUtm) {
        return { source: 'utm', socialNetwork: socialFromUtm };
    }

    try {
        if (ref) {
            const r = new URL(ref);
            const socialByRef = socialFromHost(r.hostname);
            if (socialByRef) return { source: 'referrer', socialNetwork: socialByRef };
            return { source: 'referrer', socialNetwork: null };
        }
    } catch {
        // noop
    }

    if (utmSource) return { source: 'utm', socialNetwork: null };
    return { source: 'direct', socialNetwork: null };
}
