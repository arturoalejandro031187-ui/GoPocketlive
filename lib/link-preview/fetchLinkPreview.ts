import { assertUrlSafeForServerSideFetch } from '@/lib/link-preview/ssrf';
import { parseOpenGraphFromHtml } from '@/lib/link-preview/parseHtmlMeta';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { tryBuildGopocketInternalPostLinkPreview } from '@/lib/link-preview/internalGopocketPostPreview';

const MAX_REDIRECTS = 5;
const MAX_BYTES = 600_000;
const FETCH_TIMEOUT_MS = 8_000;

async function readBodyWithCap(res: Response, maxBytes: number): Promise<string> {
    const reader = res.body?.getReader();
    if (!reader) return '';
    const dec = new TextDecoder('utf-8', { fatal: false });
    let total = 0;
    let out = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            break;
        }
        out += dec.decode(value, { stream: true });
    }
    out += dec.decode();
    return out;
}

async function fetchHtmlFollowingRedirects(initial: string): Promise<{ html: string; finalUrl: string } | null> {
    let current = initial;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const parsed = await assertUrlSafeForServerSideFetch(current);
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
        let res: Response;
        try {
            res = await fetch(parsed.href, {
                method: 'GET',
                redirect: 'manual',
                signal: ctrl.signal,
                headers: {
                    Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
                    'User-Agent':
                        'Mozilla/5.0 (compatible; GoPocketLinkPreview/1.0; +https://live.gopocket.com.mx)',
                },
            });
        } catch {
            clearTimeout(t);
            return null;
        } finally {
            clearTimeout(t);
        }

        if (res.status >= 300 && res.status < 400) {
            const loc = res.headers.get('location');
            if (!loc) return null;
            try {
                current = new URL(loc, parsed.href).href;
            } catch {
                return null;
            }
            continue;
        }

        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
            return null;
        }
        const html = await readBodyWithCap(res, MAX_BYTES);
        const finalUrl = (typeof res.url === 'string' && res.url.length > 0 ? res.url : parsed.href) || parsed.href;
        return { html, finalUrl };
    }
    return null;
}

/** Descarga HTML público y extrae metadatos tipo Open Graph. */
export async function fetchLinkPreviewForUrl(pageUrl: string): Promise<LinkPreviewRecord | null> {
    const first = (pageUrl || '').trim();
    if (!first) return null;

    const internal = await tryBuildGopocketInternalPostLinkPreview(first);
    if (internal) return internal;

    const got = await fetchHtmlFollowingRedirects(first);
    if (!got?.html) return null;

    const og = parseOpenGraphFromHtml(got.html, got.finalUrl);
    const title = og.title || null;
    const description = og.description || null;
    if (!title && !description && !og.image) return null;

    const rec: LinkPreviewRecord = {
        url: first,
        canonical_url: og.canonical_url,
        title,
        description,
        image: og.image,
        site_name: og.site_name,
        fetched_at: new Date().toISOString(),
    };
    return rec;
}
