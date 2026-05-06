/**
 * Tarjeta OG 1200×630: prioridad al contenido (miniatura del vídeo/audio a pantalla
 * casi completa). Título solo como leyenda en gradiente inferior — sin marca,
 * canal ni avatar en la imagen (og:title sigue llevando contexto en redes).
 */
import { satoriSafeClip } from '@/lib/og/satoriSafeText';

const BRAND_PINK = '#E91E63';
const OG_W = 1200;
const OG_H = 630;

const OG_FONT =
    "'Noto Sans', ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif";

export type ChannelVideoOgImageProps = {
    title: string;
    authorName: string;
    isVideo: boolean;
    thumbnailUrl: string | null;
    siteHostname: string;
    bytes: number | null;
    createdAtIso: string | null;
};

function titleForOverlay(raw: string): string {
    const t = satoriSafeClip(raw, 96);
    return t || 'GoPocket Live';
}

function formatVideoFileSizeLabel(bytes: number | null | undefined): string | null {
    if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return null;
    const gb = bytes / 1024 ** 3;
    if (gb >= 1) {
        const g = gb >= 10 ? Math.round(gb) : Math.round(gb * 10) / 10;
        return `${String(g).replace(/\.0$/, '')} GB`;
    }
    const mb = bytes / 1024 ** 2;
    if (mb >= 1) {
        const m = mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10;
        return `${String(m).replace(/\.0$/, '')} MB`;
    }
    const kb = bytes / 1024;
    return `${Math.max(1, Math.round(kb))} KB`;
}

function PlayMark() {
    return (
        <div
            style={{
                width: 96,
                height: 96,
                borderRadius: 999,
                background: 'rgba(233,30,99,0.92)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 14px 44px rgba(0,0,0,0.5)',
            }}
        >
            <svg
                width="44"
                height="44"
                viewBox="0 0 24 24"
                fill="white"
                style={{ marginLeft: 8 }}
            >
                <path d="M8 5v14l11-7z" />
            </svg>
        </div>
    );
}

function BottomTitleOverlay({ title }: { title: string }) {
    const line = titleForOverlay(title);
    return (
        <div
            style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 8,
                padding: '36px 40px 32px',
                background: 'linear-gradient(0deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.5) 55%, transparent 100%)',
                fontFamily: OG_FONT,
            }}
        >
            <div
                style={{
                    color: BRAND_PINK,
                    fontSize: 32,
                    fontWeight: 800,
                    lineHeight: 1.2,
                    textShadow: '0 2px 18px rgba(0,0,0,0.9)',
                }}
            >
                {line}
            </div>
        </div>
    );
}

export function ChannelVideoOgImage({
    title,
    authorName: _authorName,
    isVideo,
    thumbnailUrl,
    siteHostname: _siteHostname,
    bytes,
    createdAtIso: _createdAtIso,
}: ChannelVideoOgImageProps) {
    const thumb = thumbnailUrl?.trim() || '';
    const hasThumb =
        thumb.startsWith('https://') ||
        thumb.startsWith('http://') ||
        thumb.startsWith('data:image/');

    const sizeLabel = formatVideoFileSizeLabel(bytes);

    if (hasThumb) {
        return (
            <div
                style={{
                    width: OG_W,
                    height: OG_H,
                    position: 'relative',
                    background: '#000',
                    fontFamily: OG_FONT,
                }}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={thumb}
                    alt=""
                    width={OG_W}
                    height={OG_H}
                    style={{
                        width: OG_W,
                        height: OG_H,
                        objectFit: 'cover',
                        objectPosition: 'center',
                        display: 'block',
                    }}
                />
                {isVideo ? (
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(0,0,0,0.18)',
                            zIndex: 3,
                        }}
                    >
                        <PlayMark />
                    </div>
                ) : null}
                {sizeLabel ? (
                    <div
                        style={{
                            position: 'absolute',
                            bottom: 120,
                            right: 28,
                            zIndex: 7,
                            padding: '10px 16px',
                            borderRadius: 12,
                            background: 'rgba(0,0,0,0.78)',
                            color: '#ffffff',
                            fontSize: 20,
                            fontWeight: 800,
                            letterSpacing: 0.2,
                        }}
                    >
                        {sizeLabel}
                    </div>
                ) : null}
                <BottomTitleOverlay title={title} />
            </div>
        );
    }

    return (
        <div
            style={{
                width: OG_W,
                height: OG_H,
                position: 'relative',
                background: 'linear-gradient(145deg, #07040f 0%, #2d0a1f 50%, #1a0b2e 100%)',
                fontFamily: OG_FONT,
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {isVideo ? <PlayMark /> : null}
                {!isVideo ? (
                    <div
                        style={{
                            padding: '12px 22px',
                            borderRadius: 999,
                            background: 'rgba(255,255,255,0.1)',
                            border: `2px solid ${BRAND_PINK}`,
                            color: '#fff',
                            fontSize: 26,
                            fontWeight: 800,
                        }}
                    >
                        Audio
                    </div>
                ) : null}
            </div>
            {sizeLabel ? (
                <div
                    style={{
                        position: 'absolute',
                        bottom: 120,
                        right: 28,
                        zIndex: 7,
                        padding: '10px 16px',
                        borderRadius: 12,
                        background: 'rgba(0,0,0,0.55)',
                        color: '#ffffff',
                        fontSize: 20,
                        fontWeight: 800,
                    }}
                >
                    {sizeLabel}
                </div>
            ) : null}
            <BottomTitleOverlay title={title} />
        </div>
    );
}
