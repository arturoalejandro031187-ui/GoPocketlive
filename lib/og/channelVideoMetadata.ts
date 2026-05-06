import type { Metadata } from 'next';
import { resolvePublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import type { PublicUserVideoShareRow } from '@/lib/storage/loadPublicUserVideoForWatchPage';
import { absolutizeMediaUrl } from '@/lib/og/absolutizeMediaUrl';

function snippet(s: string | null | undefined, n: number) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

export async function buildChannelVideoWatchMetadata(row: PublicUserVideoShareRow): Promise<Metadata> {
    const base = await resolvePublicSiteBaseUrl();
    const canon = `${base}/v/${encodeURIComponent(row.id)}`;
    const hostLabel = (() => {
        try {
            return new URL(base).hostname.replace(/^www\./, '');
        } catch {
            return 'live.gopocket.com.mx';
        }
    })();

    const authorPart = row.authorDisplayName.trim() || 'Creador';
    const titleBase =
        row.title?.trim() ||
        (row.isVideo ? `Vídeo de ${authorPart}` : `Audio de ${authorPart}`);
    const title = `GoPocket Live · ${snippet(titleBase, 56)}`;
    const descCore =
        row.description?.trim() ||
        (row.isVideo
            ? `Vídeo en GoPocket Live (${hostLabel}).`
            : `Audio en GoPocket Live (${hostLabel}).`);
    const description = snippet(`${descCore} Canal de ${authorPart}.`, 160);

    // Determine the absolute best URL for the OG Image to avoid Vercel Serverless timeouts in WhatsApp.
    let finalOgUrl = `${base}/api/og/channel-video?fileId=${encodeURIComponent(row.id)}&ext=.jpg`;
    
    if (row.thumbnailUrl) {
        let thumb = row.thumbnailUrl.trim();
        if (thumb.startsWith('http')) {
            finalOgUrl = thumb;
        }
    }
    
    const ogImages = [
        {
            url: finalOgUrl,
            secureUrl: finalOgUrl.startsWith('https://') ? finalOgUrl : undefined,
            width: 1200,
            height: 630,
            type: finalOgUrl.toLowerCase().includes('.webp') ? 'image/webp' : 'image/jpeg',
            alt: snippet(titleBase, 80),
        },
    ];

    /**
     * Facebook suele dejar un rectángulo gris si `og:type=video.other` + `og:video` apunta a un MP4
     * en R2 (no integran el reproductor como con YouTube). Tarjeta tipo enlace + `og:image` en tu dominio.
     */
    const openGraph: NonNullable<Metadata['openGraph']> = {
        type: 'website',
        url: canon,
        siteName: 'GoPocket Live',
        locale: 'es_MX',
        title,
        description,
        images: ogImages,
    };

    return {
        metadataBase: new URL(`${base}/`),
        title,
        description,
        alternates: { canonical: canon },
        openGraph,
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: ogImages.map((i) => absolutizeMediaUrl(base, i.url)),
        },
    };
}
