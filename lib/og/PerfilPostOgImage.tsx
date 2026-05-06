/**
 * Vista previa Open Graph (1200×630) para publicaciones.
 * Con multimedia: imagen a pantalla completa + solo título (sin avatar ni canal en el PNG).
 * Sin multimedia: fondo + texto del post (sin foto de perfil).
 */
import type { PublicPostOgModel } from '@/lib/og/socialPostForOg';
import { satoriSafeClip } from '@/lib/og/satoriSafeText';

const ACCENT = '#f43f5e';
const BG0 = '#07040f';
const BG1 = '#1a0b2e';
const MUTED = 'rgba(255,255,255,0.72)';

const OG_W = 1200;
const OG_H = 630;

/** Logotipo tipográfico (solo posts sin multimedia o usos legacy). */
export function GpLiveWordmarkWhite({ variant }: { variant: 'hero' | 'compact' | 'overlay' }) {
    const isHero = variant === 'hero';
    const isOverlay = variant === 'overlay';
    const line1 = isHero ? 44 : isOverlay ? 32 : 26;
    const line2 = isHero ? 56 : isOverlay ? 42 : 34;
    const gap = isHero ? 6 : 4;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap }}>
            <div
                style={{
                    color: '#ffffff',
                    fontSize: line1,
                    fontWeight: 900,
                    letterSpacing: isHero ? 5 : 3,
                    lineHeight: 1,
                    textTransform: 'uppercase',
                    textShadow: isOverlay
                        ? '0 2px 16px rgba(0,0,0,0.85), 0 0 1px rgba(0,0,0,1)'
                        : '0 2px 24px rgba(0,0,0,0.45)',
                }}
            >
                GOPOCKET
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span
                    style={{
                        color: '#ffffff',
                        fontSize: line2,
                        fontWeight: 900,
                        letterSpacing: isHero ? 14 : isOverlay ? 10 : 8,
                        lineHeight: 1,
                        textTransform: 'uppercase',
                        textShadow: isOverlay
                            ? '0 2px 16px rgba(0,0,0,0.85), 0 0 1px rgba(0,0,0,1)'
                            : '0 2px 24px rgba(0,0,0,0.45)',
                    }}
                >
                    LIVE
                </span>
                <span
                    style={{
                        width: isHero ? 56 : isOverlay ? 44 : 36,
                        height: isHero ? 6 : 5,
                        background: ACCENT,
                        borderRadius: 2,
                        flexShrink: 0,
                    }}
                />
            </div>
        </div>
    );
}

function MediaPanel({
    media,
    mediaUrl,
    videoUrl,
}: Pick<PublicPostOgModel, 'media' | 'mediaUrl' | 'videoUrl'>) {
    const showImg = Boolean(mediaUrl && (media === 'photo' || media === 'link' || media === 'video'));

    if (showImg && mediaUrl) {
        return (
            <div
                style={{
                    width: OG_W,
                    height: OG_H,
                    display: 'flex',
                    position: 'relative',
                    background: '#0c0618',
                }}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={mediaUrl}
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
                {media === 'video' ? (
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(0,0,0,0.32)',
                            zIndex: 2,
                        }}
                    >
                        <div
                            style={{
                                width: 112,
                                height: 112,
                                borderRadius: 999,
                                background: 'rgba(255,255,255,0.92)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 12px 40px rgba(0,0,0,0.45)',
                            }}
                        >
                            <div
                                style={{
                                    width: 0,
                                    height: 0,
                                    borderTop: '26px solid transparent',
                                    borderBottom: '26px solid transparent',
                                    borderLeft: `42px solid ${BG0}`,
                                    marginLeft: 10,
                                }}
                            />
                        </div>
                    </div>
                ) : null}
            </div>
        );
    }

    if (media === 'video' && videoUrl) {
        return (
            <div
                style={{
                    width: OG_W,
                    height: OG_H,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: `linear-gradient(145deg, ${BG0} 0%, #2d0a1f 50%, ${BG1} 100%)`,
                    position: 'relative',
                }}
            >
                <div
                    style={{
                        width: 120,
                        height: 120,
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.12)',
                        border: `3px solid ${ACCENT}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <div
                        style={{
                            width: 0,
                            height: 0,
                            borderTop: '28px solid transparent',
                            borderBottom: '28px solid transparent',
                            borderLeft: `46px solid ${ACCENT}`,
                            marginLeft: 12,
                        }}
                    />
                </div>
            </div>
        );
    }

    return (
        <div
            style={{
                width: OG_W,
                height: OG_H,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: `linear-gradient(160deg, ${BG0} 0%, #15081f 40%, ${BG1} 100%)`,
                padding: 32,
            }}
        >
            <GpLiveWordmarkWhite variant="hero" />
            <div style={{ color: MUTED, fontSize: 26, marginTop: 22, fontWeight: 600 }}>Publicación</div>
        </div>
    );
}

function HeadlineOverlay({
    headline,
    linkHost,
    showLinkHost,
}: {
    headline: string;
    linkHost: string | null;
    showLinkHost: boolean;
}) {
    const line = headline.trim() ? headline : 'Publicación';
    return (
        <div
            style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 10,
                padding: '32px 40px 36px',
                background: 'linear-gradient(0deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
                fontFamily:
                    "'Noto Sans', ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif",
            }}
        >
            {showLinkHost && linkHost ? (
                <div
                    style={{
                        color: 'rgba(255,255,255,0.5)',
                        fontSize: 18,
                        fontWeight: 600,
                        marginBottom: 8,
                    }}
                >
                    {linkHost}
                </div>
            ) : null}
            <div
                style={{
                    color: '#ffffff',
                    fontSize: 30,
                    fontWeight: 700,
                    lineHeight: 1.25,
                    textShadow: '0 2px 16px rgba(0,0,0,0.85)',
                }}
            >
                {line}
            </div>
        </div>
    );
}

export function PerfilPostOgImage({ model }: { model: PublicPostOgModel }) {
    const split =
        model.media === 'photo' || model.media === 'video' || (model.media === 'link' && Boolean(model.mediaUrl));
    const rawHeadline = model.linkTitle || model.bodyText || 'Publicación';
    const headline = satoriSafeClip(rawHeadline, 160);

    if (split) {
        return (
            <div
                style={{
                    width: OG_W,
                    height: OG_H,
                    position: 'relative',
                    background: '#000',
                    fontFamily:
                        "'Noto Sans', ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif",
                }}
            >
                <MediaPanel media={model.media} mediaUrl={model.mediaUrl} videoUrl={model.videoUrl} />
                <HeadlineOverlay
                    headline={headline}
                    linkHost={model.linkHost}
                    showLinkHost={model.media === 'link'}
                />
            </div>
        );
    }

    return (
        <div
            style={{
                width: OG_W,
                height: OG_H,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                padding: '56px 64px',
                background: `linear-gradient(125deg, ${BG0} 0%, ${BG1} 100%)`,
                fontFamily:
                    "'Noto Sans', ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif",
                boxSizing: 'border-box',
            }}
        >
            <div
                style={{
                    color: '#fff',
                    fontSize: 38,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    maxHeight: 420,
                    overflow: 'hidden',
                }}
            >
                {headline}
            </div>
            {model.linkHost && model.media === 'link' ? (
                <div style={{ color: MUTED, fontSize: 22, marginTop: 20, fontWeight: 600 }}>{model.linkHost}</div>
            ) : null}
        </div>
    );
}
