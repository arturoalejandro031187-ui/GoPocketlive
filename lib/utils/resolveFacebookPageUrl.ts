/**
 * Resuelve enlaces de Facebook (p. ej. /share/v/…) a una URL de página estable
 * para el plugin video.php (reel/watch/videos).
 * Solo para uso en servidor (API).
 */

const UA_DESKTOP =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const UA_MOBILE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

function fbHeaders(ua: string): Record<string, string> {
    return {
        'User-Agent': ua,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    };
}

const FB_HEADERS = fbHeaders(UA_DESKTOP);

function isAllowedFacebookHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (h === 'fb.watch') return true;
    if (h === 'facebook.com' || h === 'm.facebook.com' || h === 'web.facebook.com') return true;
    return h.endsWith('.facebook.com');
}

function safeHostname(u: string): string | null {
    try {
        return new URL(u).hostname;
    } catch {
        return null;
    }
}

function pathnameLooksLikeShareV(url: string): boolean {
    try {
        return /\/share\/v\//i.test(new URL(url).pathname);
    } catch {
        return false;
    }
}

/** Quita parámetros que suelen acompañar redirecciones y pueden molestar al embed. */
export function normalizeFacebookEmbedHref(url: string): string {
    try {
        const u = new URL(url);
        const strip = [
            'rdid',
            'share_url',
            'refsrc',
            'ref',
            'comment_id',
            'reply_comment_id',
            '_rdc',
            '_rdr',
            'fs',
        ];
        for (const k of strip) {
            u.searchParams.delete(k);
        }
        const reel = u.pathname.match(/^\/reel\/(\d+)\/?$/i);
        if (reel?.[1]) {
            u.pathname = `/reel/${reel[1]}/`;
        }
        u.hash = '';
        const q = u.searchParams.toString();
        return q ? `${u.origin}${u.pathname}?${q}` : `${u.origin}${u.pathname}`;
    } catch {
        return url;
    }
}

function extractOgUrl(html: string): string | null {
    const m =
        html.match(/property=["']og:url["']\s+content=["']([^"']+)["']/i) ??
        html.match(/content=["']([^"']+)["']\s+property=["']og:url["']/i);
    if (!m?.[1]) return null;
    const v = m[1].replace(/&amp;/g, '&').trim();
    if (!v.startsWith('http')) return null;
    const host = safeHostname(v);
    if (!host || !isAllowedFacebookHost(host)) return null;
    return v;
}

/** Meta suele incrustar la URL canónica del reel/watch en JSON o rutas escapadas. */
function extractReelOrWatchFromHtml(html: string): string | null {
    const reelM =
        html.match(/https:\\\/\\\/www\.facebook\.com\\\/reel\\\/(\d+)/i) ??
        html.match(/https:\/\/www\.facebook\.com\/reel\/(\d+)/i);
    if (reelM?.[1]) {
        return `https://www.facebook.com/reel/${reelM[1]}/`;
    }
    const pathReel = html.match(/\/reel\/(\d{8,})\b/);
    if (pathReel?.[1]) {
        return `https://www.facebook.com/reel/${pathReel[1]}/`;
    }
    const watchM =
        html.match(/https:\\\/\\\/www\.facebook\.com\\\/watch\\\/?\?v=(\d+)/i) ??
        html.match(/https:\/\/www\.facebook\.com\/watch\/?\?v=(\d+)/i);
    if (watchM?.[1]) {
        return `https://www.facebook.com/watch/?v=${watchM[1]}`;
    }
    const videosM =
        html.match(/https:\/\/www\.facebook\.com\/[^"'\\\s]+\/videos\/(\d+)/i) ??
        html.match(/https:\\\/\\\/www\.facebook\.com\\\/[^"'\\\s]+\\\/videos\\\/(\d+)/i);
    if (videosM?.[1]) {
        return `https://www.facebook.com/watch/?v=${videosM[1]}`;
    }
    return null;
}

/** Lee solo el principio del HTML y devuelve URL canónica (og:url o reel/watch en el markup). */
async function readCanonicalFromResponseBody(res: Response, maxBytes: number): Promise<string | null> {
    const reader = res.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let acc = '';
    try {
        while (acc.length < maxBytes) {
            const { done, value } = await reader.read();
            if (done) break;
            acc += decoder.decode(value, { stream: true });
            const og = extractOgUrl(acc);
            if (og) return og;
            const alt = extractReelOrWatchFromHtml(acc);
            if (alt) return alt;
        }
        return extractOgUrl(acc) ?? extractReelOrWatchFromHtml(acc);
    } finally {
        try {
            await reader.cancel();
        } catch {
            /* ignore */
        }
    }
}

async function followHeadRedirects(start: string): Promise<string | null> {
    let current = start;
    for (let hop = 0; hop < 16; hop++) {
        const res = await fetch(current, {
            method: 'HEAD',
            redirect: 'manual',
            headers: { ...FB_HEADERS },
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
        });
        if ([301, 302, 303, 307, 308].includes(res.status)) {
            const loc = res.headers.get('location');
            if (!loc) return current;
            const next = new URL(loc, current).href;
            const h = safeHostname(next);
            if (!h || !isAllowedFacebookHost(h)) return current;
            current = next;
            continue;
        }
        if (res.status === 405 || res.status === 403 || res.status === 401) {
            return null;
        }
        return current;
    }
    return current;
}

async function tryResolveOgUrl(pageUrl: string): Promise<string | null> {
    const res = await fetch(pageUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: FB_HEADERS,
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
    });
    return readCanonicalFromResponseBody(res, 512 * 1024);
}

/**
 * Devuelve la mejor URL de página para pasar a video.php?href=
 */
export async function resolveFacebookPageUrlForEmbed(raw: string): Promise<string> {
    const trimmed = raw.trim();
    let current = trimmed;

    try {
        const viaHead = await followHeadRedirects(trimmed);
        if (viaHead) {
            current = viaHead;
        }
    } catch {
        /* seguir con GET */
    }

    current = normalizeFacebookEmbedHref(current);

    if (pathnameLooksLikeShareV(current)) {
        try {
            const res = await fetch(trimmed, {
                method: 'GET',
                redirect: 'follow',
                headers: FB_HEADERS,
                cache: 'no-store',
                signal: AbortSignal.timeout(12_000),
            });
            let next = res.url || current;
            const fromHtml = await readCanonicalFromResponseBody(res, 512 * 1024).catch(() => null);
            if (fromHtml) {
                next = fromHtml;
            } else if (res.body) {
                try {
                    await res.body.cancel();
                } catch {
                    /* ignore */
                }
            }
            const h = safeHostname(next);
            if (h && isAllowedFacebookHost(h)) {
                current = normalizeFacebookEmbedHref(next);
            }
        } catch {
            /* keep */
        }
    }

    if (pathnameLooksLikeShareV(current)) {
        const og = await tryResolveOgUrl(trimmed).catch(() => null);
        if (og) {
            current = normalizeFacebookEmbedHref(og);
        }
    }

    if (pathnameLooksLikeShareV(current)) {
        try {
            const u = new URL(trimmed);
            const mobileUrl = `https://m.facebook.com${u.pathname}${u.search}`;
            const res = await fetch(mobileUrl, {
                method: 'GET',
                redirect: 'follow',
                headers: fbHeaders(UA_MOBILE),
                cache: 'no-store',
                signal: AbortSignal.timeout(12_000),
            });
            let next = res.url || current;
            const fromHtml = await readCanonicalFromResponseBody(res, 512 * 1024).catch(() => null);
            if (fromHtml) {
                next = fromHtml;
            } else if (res.body) {
                try {
                    await res.body.cancel();
                } catch {
                    /* ignore */
                }
            }
            const h = safeHostname(next);
            if (h && isAllowedFacebookHost(h)) {
                current = normalizeFacebookEmbedHref(next);
            }
        } catch {
            /* ignore */
        }
    }

    return current;
}
