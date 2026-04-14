import { extractFirstUnfurlUrl } from '@/lib/link-preview/extractFirstUnfurlUrl';
import { fetchLinkPreviewForUrl } from '@/lib/link-preview/fetchLinkPreview';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';

type DbLike = {
    from: (t: string) => {
        update: (row: Record<string, unknown>) => {
            eq: (c: string, v: string) => Promise<{ error: { message?: string } | null }>;
        };
    };
};

function isMissingLinkPreviewColumn(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('link_preview') && (m.includes('column') || m.includes('does not exist'));
}

/**
 * Actualiza `social_posts.link_preview` según el texto (mejor esfuerzo; ignora si la columna no existe).
 */
export async function persistSocialPostLinkPreview(
    db: DbLike,
    postId: string,
    bodyText: string | null | undefined,
    options: { skipExternalPreview: boolean }
): Promise<LinkPreviewRecord | null> {
    if (options.skipExternalPreview) {
        const { error } = await db.from('social_posts').update({ link_preview: null }).eq('id', postId);
        if (error && isMissingLinkPreviewColumn(error)) return null;
        return null;
    }
    const u = extractFirstUnfurlUrl(bodyText || '');
    if (!u) {
        const { error } = await db.from('social_posts').update({ link_preview: null }).eq('id', postId);
        if (error && isMissingLinkPreviewColumn(error)) return null;
        return null;
    }
    const preview = await fetchLinkPreviewForUrl(u).catch(() => null);
    const { error } = await db
        .from('social_posts')
        .update({ link_preview: preview as unknown as Record<string, unknown> | null })
        .eq('id', postId);
    if (error && isMissingLinkPreviewColumn(error)) return null;
    return preview;
}
