import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { buildPerfilOpenGraphMetadata } from '@/lib/og/perfilPostMetadata';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';
import PublicProfileClient from '../../PublicProfileClient';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata(props: {
    params: Promise<{ userId: string; postId: string }>;
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
    const { userId, postId } = await props.params;
    const searchParams = await props.searchParams;
    const pid = decodeURIComponent(postId || '').trim().toLowerCase();
    if (!POST_UUID_RE.test(pid)) {
        return { title: 'GoPocket Live' };
    }
    
    const imgIdxRaw = searchParams.imgIdx;
    const imageIndex = typeof imgIdxRaw === 'string' ? parseInt(imgIdxRaw, 10) : undefined;
    
    return buildPerfilOpenGraphMetadata({ profileSlug: userId, postId: pid, imageIndex });
}

/**
 * Enlace para compartir: `/perfil/…/p/{uuid}`.
 * WhatsApp / Threads / Facebook leen `og:*` en esta URL; **no** debe redirigir a `/?post=` si falla
 * la resolución del nick (sigue existiendo el post): la fuente de verdad es `social_posts.user_id`.
 * Si la URL no es la canónica `/perfil/{uuid}/p/…`, redirigimos solo al UUID del autor del post.
 */
export default async function PerfilPostSharePage(props: {
    params: Promise<{ userId: string; postId: string }>;
}) {
    const { userId, postId } = await props.params;
    const pid = decodeURIComponent(postId || '').trim().toLowerCase();
    const raw = decodeURIComponent(userId || '').trim();
    if (!raw) notFound();
    if (!POST_UUID_RE.test(pid)) {
        redirect('/');
    }

    const db = supabaseAdminLive();
    const { data: postRow } = await db.from('social_posts').select('user_id').eq('id', pid).maybeSingle();
    const ownerId =
        postRow && typeof (postRow as { user_id?: string }).user_id === 'string'
            ? (postRow as { user_id: string }).user_id.trim()
            : '';

    if (!ownerId) {
        redirect(`/?post=${encodeURIComponent(pid)}`);
    }

    const ownerProfile = await resolvePublicProfileBySlug(ownerId);
    if (!ownerProfile?.id) {
        redirect(`/?post=${encodeURIComponent(pid)}`);
    }

    const canonicalId = ownerProfile.id;
    const segmentMatchesOwner =
        raw.toLowerCase() === canonicalId.toLowerCase() ||
        (await resolvePublicProfileBySlug(raw))?.id === canonicalId;

    if (!segmentMatchesOwner) {
        redirect(`/perfil/${encodeURIComponent(canonicalId)}/p/${encodeURIComponent(pid)}`);
    }

    if (raw.toLowerCase() !== canonicalId.toLowerCase()) {
        redirect(`/perfil/${encodeURIComponent(canonicalId)}/p/${encodeURIComponent(pid)}`);
    }

    return <PublicProfileClient key={canonicalId} initialProfile={ownerProfile} />;
}
