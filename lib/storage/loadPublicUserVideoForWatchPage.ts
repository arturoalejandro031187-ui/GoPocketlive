import { supabaseAdminLive } from '@/lib/supabase/multi-client';

const FILE_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isAudioMedia(ct: string | null, url: string): boolean {
    const c = (ct || '').toLowerCase();
    if (c.startsWith('audio/')) return true;
    if (/\.(mp3|m4a|aac|wav|flac|opus|ogg)(\?|#|$)/i.test(url) && !/\.ogv(\?|#|$)/i.test(url)) return true;
    return false;
}

export type PublicUserVideoShareRow = {
    id: string;
    userId: string;
    title: string | null;
    description: string | null;
    publicUrl: string;
    thumbnailUrl: string | null;
    isVideo: boolean;
    authorDisplayName: string;
    /** Tamaño del archivo (columna `bytes`) para badge estilo panel. */
    bytes: number | null;
    /** ISO `created_at` para “Hace X días” en la tarjeta OG. */
    createdAt: string | null;
};

/** Lectura pública de un vídeo del almacén (watch + OG). Sin `cache()` de React: evita rarezas en Route Handlers Edge. */
export async function loadPublicUserVideoForWatchPage(fileId: string): Promise<PublicUserVideoShareRow | null> {
    const id = (fileId || '').trim().toLowerCase();
    if (!FILE_UUID_RE.test(id)) return null;

    const admin = supabaseAdminLive();
    const { data: row, error } = await admin
        .from('user_video_files')
        .select('id, user_id, title, description, public_url, thumbnail_url, content_type, visibility, bytes, created_at')
        .eq('id', id)
        .maybeSingle();

    if (error || !row) return null;
    if (String((row as { visibility?: string }).visibility || '').toLowerCase() !== 'public') {
        return null;
    }

    const publicUrl = typeof (row as { public_url?: string }).public_url === 'string' ? (row as { public_url: string }).public_url.trim() : '';
    if (!publicUrl.startsWith('https://')) return null;

    const userId = typeof (row as { user_id?: string }).user_id === 'string' ? (row as { user_id: string }).user_id.trim() : '';
    if (!userId) return null;

    let authorDisplayName = 'Creador';
    const { data: prof } = await admin
        .from('profiles')
        .select('full_name, nickname')
        .eq('id', userId)
        .maybeSingle();
    if (prof) {
        const fn = prof.full_name && String(prof.full_name).trim();
        const nk = prof.nickname && String(prof.nickname).trim();
        authorDisplayName = fn || (nk ? `@${nk.replace(/^@+/, '')}` : authorDisplayName);
    }

    const ct = (row as { content_type?: string | null }).content_type ?? null;
    const isVideo = !isAudioMedia(ct, publicUrl);

    const rawBytes = (row as { bytes?: number | null }).bytes;
    const bytes =
        typeof rawBytes === 'number' && Number.isFinite(rawBytes) && rawBytes > 0 ? Math.round(rawBytes) : null;
    const createdRaw = (row as { created_at?: string | null }).created_at;
    const createdAt =
        typeof createdRaw === 'string' && createdRaw.trim() ? createdRaw.trim() : null;

    return {
        id,
        userId,
        title: typeof (row as { title?: string | null }).title === 'string' ? (row as { title: string | null }).title : null,
        description:
            typeof (row as { description?: string | null }).description === 'string'
                ? (row as { description: string | null }).description
                : null,
        publicUrl,
        thumbnailUrl:
            typeof (row as { thumbnail_url?: string | null }).thumbnail_url === 'string'
                ? (row as { thumbnail_url: string | null }).thumbnail_url?.trim() || null
                : null,
        isVideo,
        authorDisplayName,
        bytes,
        createdAt,
    };
}
