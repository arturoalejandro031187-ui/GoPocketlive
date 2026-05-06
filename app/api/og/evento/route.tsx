import { ImageResponse } from 'next/og';
import { ChannelVideoOgImage } from '@/lib/og/ChannelVideoOgImage';
import { fetchImageAsDataUrlForOg } from '@/lib/og/fetchImageAsDataUrlForOg';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const OG_W = 1200;
const OG_H = 630;

const NOTO_SANS_TTF =
    'https://fonts.gstatic.com/s/notosans/v36/o-0IIpQlx3QUlC5A4PNr5TRA.ttf';

function fallbackOg() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(125deg, #07040f 0%, #1a0b2e 100%)',
                    color: '#fff',
                    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                }}
            >
                <div style={{ fontSize: 42, fontWeight: 700 }}>GoPocket Live</div>
                <div style={{ fontSize: 26, color: 'rgba(255,255,255,0.7)', marginTop: 16 }}>
                    Vista previa no disponible
                </div>
            </div>
        ),
        { width: OG_W, height: OG_H },
    );
}

export async function GET(req: Request) {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
        const res = fallbackOg();
        res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
        return res;
    }

    try {
        const supabase = supabaseAdmin();
        const { data: event } = await supabase
            .from('live_sessions')
            .select('title, thumbnail_url, created_at, host_id')
            .eq('id', id)
            .single();

        if (!event) {
            const res = fallbackOg();
            res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
            return res;
        }

        let authorName = 'Usuario de GoPocket';
        if (event.host_id) {
            const { data: profile } = await supabase
                .from('profiles')
                .select('display_name, nickname, full_name')
                .eq('id', event.host_id)
                .single();
            authorName = profile?.display_name || profile?.nickname || profile?.full_name || authorName;
        }

        const base = new URL(req.url).origin;
        const siteHostname = (() => {
            try {
                return new URL(base).hostname.replace(/^www\./, '');
            } catch {
                return 'live.gopocket.com.mx';
            }
        })();

        const title = event.title?.trim() || 'Evento en GoPocket Live';

        let thumbForRender = event.thumbnail_url?.trim() || null;
        if (thumbForRender && (thumbForRender.startsWith('http://') || thumbForRender.startsWith('https://'))) {
            const inlined = await fetchImageAsDataUrlForOg(thumbForRender);
            if (inlined) thumbForRender = inlined;
        }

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

        const res = new ImageResponse(
            (
                <ChannelVideoOgImage
                    title={title}
                    authorName={authorName}
                    isVideo={true}
                    thumbnailUrl={thumbForRender}
                    siteHostname={siteHostname}
                    bytes={null}
                    createdAtIso={event.created_at}
                />
            ),
            { width: OG_W, height: OG_H, fonts },
        );
        res.headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        return res;
    } catch (e) {
        console.error('[og/evento] ImageResponse', e);
        const res = fallbackOg();
        res.headers.set('Cache-Control', 'public, max-age=120, s-maxage=120');
        return res;
    }
}
