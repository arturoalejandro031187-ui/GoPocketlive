import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
/** Descargas largas (MP4 grandes para transcode en cliente) — ajustar según plan Vercel. */
export const maxDuration = 300;

export async function GET(req: NextRequest) {
    const url = req.nextUrl.searchParams.get('url');
    
    if (!url) {
        return new NextResponse('URL required', { status: 400 });
    }

    try {
        const lower = url.toLowerCase();
        const looksLikeManifest = lower.includes('.m3u8');
        /**
         * Manifiestos HLS: timeout corto (solo texto).
         * Segmentos / MP4 / otros: sin tope agresivo — el cuerpo se transmite en streaming
         * y un timeout de 20s rompía descargas grandes vía este proxy (transcode HEVC en web).
         */
        const upstreamSignal = looksLikeManifest ? AbortSignal.timeout(25_000) : undefined;

        const response = await fetch(url, {
            headers: {
                Accept: '*/*',
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            next: { revalidate: 0 },
            ...(upstreamSignal ? { signal: upstreamSignal } : {}),
        });
        
        if (!response.ok) {
            return new NextResponse(`Failed to fetch: ${response.statusText}`, { status: response.status });
        }

        /** Tras redirects, los segmentos relativos deben resolverse contra la URL final del manifiesto */
        const resolvedUrl = typeof response.url === 'string' && response.url.length > 0 ? response.url : url;

        const contentType = response.headers.get('Content-Type') || '';
        const isManifest =
            resolvedUrl.endsWith('.m3u8') ||
            url.endsWith('.m3u8') ||
            contentType.includes('mpegurl') ||
            contentType.includes('application/x-mpegURL');

        if (isManifest) {
            let text = await response.text();
            const baseUrl = resolvedUrl.substring(0, resolvedUrl.lastIndexOf('/') + 1);
            text = text.replace(/^(?!#|http)(.+)$/gm, (match) => baseUrl + match);
            text = text.replace(/^(https?:\/\/.+)$/gm, (match) => {
                return `${req.nextUrl.origin}/api/video-proxy?url=${encodeURIComponent(match)}`;
            });

            return new NextResponse(text, {
                headers: {
                    'Content-Type': 'application/vnd.apple.mpegurl',
                    'Access-Control-Allow-Origin': '*',
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                },
            });
        }

        // OPTIMIZACIÓN: Usar streaming para los segmentos (.ts)
        // Esto evita que el servidor tenga que descargar todo el archivo antes de enviarlo
        return new NextResponse(response.body, {
            status: response.status,
            headers: {
                'Content-Type': contentType || 'application/octet-stream',
                'Access-Control-Allow-Origin': '*',
                // Live segments: short cache to avoid iOS Safari serving stale chunks
                'Cache-Control': url.includes('.ts') || url.includes('.aac')
                    ? 'public, max-age=5, s-maxage=5'
                    : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=60',
            },
        });
    } catch (error: any) {
        return new NextResponse(error.message, { status: 500 });
    }
}
