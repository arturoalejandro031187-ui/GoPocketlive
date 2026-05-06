import { Metadata, ResolvingMetadata } from 'next';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { resolvePublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';

type Props = {
    params: { id: string };
};

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const id = params.id;
    /** Misma base que `/v/` y perfil: `NEXT_PUBLIC_API_URL` suele apuntar a API interna y rompe `og:image` en redes. */
    const baseUrl = await resolvePublicSiteBaseUrl();

    try {
        const supabase = supabaseAdmin();
        const { data: event } = await supabase
            .from('live_sessions')
            .select('title, description, host_id')
            .eq('id', id)
            .single();

        if (!event) {
            return { title: 'Evento no encontrado' };
        }

        let authorName = '';
        if (event.host_id) {
            const { data: profile } = await supabase
                .from('profiles')
                .select('display_name, nickname, full_name')
                .eq('id', event.host_id)
                .single();
            authorName = profile?.display_name || profile?.nickname || profile?.full_name || '';
        }

        const title = event.title || 'Evento en GoPocket Live';
        const description = event.description?.replace(/<[^>]*>?/gm, '').substring(0, 160) || `Acompaña a ${authorName} en este evento en vivo por GoPocket Live.`;
        const ogImageUrl = `${baseUrl}/api/og/evento?id=${id}`;

        return {
            title,
            description,
            openGraph: {
                title,
                description,
                images: [{ url: ogImageUrl, width: 1200, height: 630 }],
                type: 'website',
            },
            twitter: {
                card: 'summary_large_image',
                title,
                description,
                images: [ogImageUrl],
            },
        };
    } catch (e) {
        return {
            title: 'Evento en GoPocket Live',
        };
    }
}

export default function EventoLayout({ children }: { children: React.ReactNode }) {
    return children;
}
