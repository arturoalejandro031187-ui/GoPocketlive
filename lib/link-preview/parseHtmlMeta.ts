function decodeBasicEntities(s: string): string {
    return s
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/gi, "'");
}

function stripTags(s: string): string {
    return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function metaContent(html: string, key: 'property' | 'name', value: string): string | null {
    const esc = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
        new RegExp(
            `<meta[^>]+${key}=["']${esc}["'][^>]*content=["']([^"']+)["']`,
            'i'
        ),
        new RegExp(
            `<meta[^>]+content=["']([^"']+)["'][^>]*${key}=["']${esc}["']`,
            'i'
        ),
    ];
    for (const re of patterns) {
        const m = html.match(re);
        if (m?.[1]) {
            const v = decodeBasicEntities(m[1].trim());
            if (v) return v;
        }
    }
    return null;
}

function pickTitle(html: string): string | null {
    const og = metaContent(html, 'property', 'og:title') || metaContent(html, 'name', 'twitter:title');
    if (og) return stripTags(og);
    const m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (m?.[1]) return stripTags(decodeBasicEntities(m[1].trim()));
    return null;
}

function pickDescription(html: string): string | null {
    const og =
        metaContent(html, 'property', 'og:description') ||
        metaContent(html, 'name', 'twitter:description') ||
        metaContent(html, 'name', 'description');
    if (og) return stripTags(og);
    return null;
}

function pickImage(html: string): string | null {
    return (
        metaContent(html, 'property', 'og:image') ||
        metaContent(html, 'name', 'twitter:image') ||
        metaContent(html, 'name', 'twitter:image:src')
    );
}

function pickSiteName(html: string): string | null {
    return metaContent(html, 'property', 'og:site_name');
}

function pickCanonical(html: string): string | null {
    const m = html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
    if (m?.[1]) return m[1].trim();
    const m2 = html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
    return m2?.[1]?.trim() || null;
}

export function parseOpenGraphFromHtml(html: string, finalUrl: string) {
    const title = pickTitle(html);
    const description = pickDescription(html);
    const imageRaw = pickImage(html);
    const site_name = pickSiteName(html);
    const canonical = pickCanonical(html);

    let image: string | null = null;
    if (imageRaw) {
        try {
            image = new URL(imageRaw, finalUrl).href;
        } catch {
            image = imageRaw;
        }
    }

    return { title, description, image, site_name, canonical_url: canonical };
}
