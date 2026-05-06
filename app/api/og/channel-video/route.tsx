import { ImageResponse } from 'next/og';
import { ChannelVideoOgImage } from '@/lib/og/ChannelVideoOgImage';
import { fetchImageAsDataUrlForOg } from '@/lib/og/fetchImageAsDataUrlForOg';
import { loadPublicUserVideoForWatchPage } from '@/lib/storage/loadPublicUserVideoForWatchPage';

export const dynamic = 'force-dynamic';

const OG_W = 1200;
const OG_H = 630;

const NOTO_SANS_TTF =
    'https://fonts.gstatic.com/s/notosans/v36/o-0IIpQlx3QUlC5A4PNr5TRA.ttf';

const FILE_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fallbackOg() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    background: '#0a0a0a',
                }}
            />
        ),
        { width: OG_W, height: OG_H },
    );
}

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const raw = (searchParams.get('fileId') || '').trim().toLowerCase();
        if (!FILE_UUID_RE.test(raw)) {
            const res = fallbackOg();
            res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
            return res;
        }

        let row;
        try {
            row = await loadPublicUserVideoForWatchPage(raw);
        } catch (e) {
            console.error('[og/channel-video] loadPublicUserVideoForWatchPage', e);
            row = null;
        }
        if (!row) {
            const res = fallbackOg();
            res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
            return res;
        }

        const base = new URL(req.url).origin;
        const siteHostname = (() => {
            try {
                return new URL(base).hostname.replace(/^www\./, '');
            } catch {
                return 'live.gopocket.com.mx';
            }
        })();

        const title =
            row.title?.trim() ||
            (row.isVideo ? `Vídeo de ${row.authorDisplayName}` : `Audio de ${row.authorDisplayName}`);

        let thumbForRender = row.thumbnailUrl?.trim() || null;
        if (thumbForRender && (thumbForRender.startsWith('http://') || thumbForRender.startsWith('https://'))) {
            if (thumbForRender.toLowerCase().includes('.webp') || thumbForRender.toLowerCase().includes('.avif')) {
                // Compress it with wsrv.nl to guarantee a tiny JPEG for WhatsApp
                thumbForRender = `https://wsrv.nl/?url=${encodeURIComponent(thumbForRender)}&output=jpg&w=1200&h=630&fit=contain&cbg=black&q=70`;
            }

            // BYPASS SATORI ENTIRELY FOR IMAGES
            // Satori WASM constantly crashes or hangs on Vercel Node/Edge with large images.
            // Returning the raw JPEG directly guarantees a 100% stable image for WhatsApp/Facebook.
            try {
                const imgRes = await fetch(thumbForRender, {
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
                    signal: AbortSignal.timeout(10000),
                });
                if (imgRes.ok) {
                    const buf = await imgRes.arrayBuffer();
                    if (buf.byteLength > 0) {
                        return new Response(buf, {
                            status: 200,
                            headers: {
                                'Content-Type': 'image/jpeg',
                                'Cache-Control': 'public, max-age=3600, s-maxage=86400',
                            },
                        });
                    }
                }
            } catch (e) {
                console.error('[og/channel-video] Raw Image Fetch Error', e);
            }
        }

        // Only fallback to Satori if there is NO thumbnail
        let fonts: { name: string; data: ArrayBuffer; style: 'normal'; weight: 400 }[] | undefined;
        try {
            const fontRes = await fetch(NOTO_SANS_TTF);
            if (fontRes.ok) {
                const data = await fontRes.arrayBuffer();
                fonts = [{ name: 'Noto Sans', data, style: 'normal', weight: 400 }];
            }
        } catch {
            fonts = undefined;
        }

        try {
            if (!fonts) {
                console.warn('[og/channel-video] fuente Noto no cargada; Satori usará fallback tipográfico');
            }
            const res = new ImageResponse(
                (
                    <ChannelVideoOgImage
                        title={title}
                        authorName={row.authorDisplayName}
                        isVideo={row.isVideo}
                        thumbnailUrl={thumbForRender}
                        siteHostname={siteHostname}
                        bytes={row.bytes}
                        createdAtIso={row.createdAt}
                    />
                ),
                { width: OG_W, height: OG_H, ...(fonts?.length ? { fonts } : {}) },
            );
            res.headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
            return res;
        } catch (e: any) {
            console.error('[og/channel-video] ImageResponse', e);
            const res = fallbackOg();
            res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
            return res;
        }
    } catch (criticalError: any) {
        console.error('[og/channel-video] CRITICAL', criticalError);
        const res = fallbackOg();
        res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
        return res;
    }
}
