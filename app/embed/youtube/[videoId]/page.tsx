import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { resolvePublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export const metadata: Metadata = {
    title: 'YouTube',
    robots: { index: false, follow: false },
};

/**
 * Puente de embed: el documento vive en nuestro origen para que el iframe de YouTube
 * reciba Referer/origen válidos (evita error 153 "configuración del reproductor").
 * Usado por el feed web y por WebView en apps nativas (EXPO_PUBLIC_API_URL).
 */
export default async function YoutubeEmbedBridgePage({
    params,
}: {
    params: Promise<{ videoId: string }>;
}) {
    const { videoId: raw } = await params;
    const id = decodeURIComponent(String(raw || '').trim());
    if (!id || !YT_ID_RE.test(id)) notFound();

    const siteOrigin = await resolvePublicSiteBaseUrl();
    const qs = new URLSearchParams({
        autoplay: '1',
        mute: '1',
        playsinline: '1',
        rel: '0',
        modestbranding: '1',
        origin: siteOrigin,
    });
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${qs.toString()}`;

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                margin: 0,
                background: '#000',
            }}
        >
            <iframe
                title="YouTube"
                style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
                src={src}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
            />
        </div>
    );
}
