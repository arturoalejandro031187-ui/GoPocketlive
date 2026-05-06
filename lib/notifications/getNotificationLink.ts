/** Fila de notificación in-app o de negocio (campos opcionales según origen). */
export type NotificationLinkSource = {
    link_to?: string | null;
    link?: string | null;
    kind?: string | null;
    type?: string | null;
    data?: {
        url?: string;
        link?: string;
        conversation_id?: string;
        post_id?: string;
        comment_id?: string;
        session_id?: string;
        live_session_id?: string;
        kind?: string;
    } | null;
};

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function appendPostQuery(path: string, postId: string): string {
    if (!path || path.startsWith('http://') || path.startsWith('https://')) return path;
    if (!POST_UUID_RE.test(postId)) return path;
    if (/[?&]post=/.test(path)) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}post=${encodeURIComponent(postId)}`;
}

/** Si hay `comment_id` en datos y la URL ya lleva `post=`, añade `&comment=`. */
function ensureCommentQueryOnPostLink(path: string, data: Record<string, unknown>): string {
    const cid = typeof data.comment_id === 'string' ? data.comment_id.trim() : '';
    if (!cid || !POST_UUID_RE.test(cid)) return path;
    if (!/[?&]post=/.test(path)) return path;
    if (/[?&]comment=/.test(path)) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}comment=${encodeURIComponent(cid)}`;
}

/** Ajusta enlaces antiguos (p. ej. solo /perfil/nick sin ?post=). */
function enrichDirectLink(
    direct: string,
    kind: string,
    data: Record<string, unknown>
): string {
    const postId = typeof data.post_id === 'string' ? data.post_id.trim() : '';
    if (!postId || !POST_UUID_RE.test(postId)) return direct;

    const postKinds = new Set([
        'social_post_like',
        'social_post_comment',
        'social_comment_like',
        'social_thread_activity',
        'gift_received',
    ]);

    const effectiveKind = kind === 'notification' ? String(data.kind || '') : kind;
    if (effectiveKind && !postKinds.has(effectiveKind)) return direct;

    const d = (direct || '').trim();
    if (!d || d === '#' || d === '/dashboard/publicaciones') {
        return `/?post=${encodeURIComponent(postId)}`;
    }

    if (
        !/[?&]post=/.test(d) &&
        (d.startsWith('/perfil/') || d.startsWith('/comunidad/') || d.startsWith('/negocio/') || d === '/')
    ) {
        return appendPostQuery(d, postId);
    }

    return d;
}

/**
 * URL de destino al pulsar una notificación.
 * Prioridad: `link_to` → `link` (legacy) → `data.url` / `data.link` → conversación DM → live por `session_id`.
 */
export function getNotificationLink(row: NotificationLinkSource): string {
    const d =
        row.data && typeof row.data === 'object' ? (row.data as Record<string, unknown>) : {};

    const kind =
        (typeof d.kind === 'string' && d.kind) ||
        (typeof row.kind === 'string' && row.kind) ||
        (typeof row.type === 'string' && row.type) ||
        '';

    let direct = (row.link_to || row.link || '').trim();
    direct = enrichDirectLink(direct, kind, d);
    direct = ensureCommentQueryOnPostLink(direct, d);
    if (direct && direct !== '#') return direct;

    const followerId = typeof d.follower_id === 'string' ? d.follower_id.trim() : '';
    const effKind = kind === 'notification' ? String(d.kind || '').trim().toLowerCase() : kind.toLowerCase();
    if (followerId && POST_UUID_RE.test(followerId) && effKind === 'social_follow') {
        return `/perfil/${encodeURIComponent(followerId)}`;
    }

    const u = typeof d.url === 'string' ? d.url.trim() : '';
    if (u) return u;
    const lnk = typeof d.link === 'string' ? d.link.trim() : '';
    if (lnk) return lnk;

    const conv = typeof d.conversation_id === 'string' ? d.conversation_id.trim() : '';
    if (conv) return `/mensajes/${conv}`;

    const postId = typeof d.post_id === 'string' ? d.post_id.trim() : '';
    if (postId && POST_UUID_RE.test(postId)) {
        const postKinds = new Set([
            'social_post_like',
            'social_post_comment',
            'social_comment_like',
            'social_thread_activity',
            'gift_received',
        ]);
        const k = kind === 'notification' ? String(d.kind || '') : kind;
        if (!k || postKinds.has(k)) {
            return ensureCommentQueryOnPostLink(`/?post=${encodeURIComponent(postId)}`, d);
        }
    }

    const sessionId =
        (typeof d.session_id === 'string' && d.session_id.trim()) ||
        (typeof d.live_session_id === 'string' && d.live_session_id.trim()) ||
        '';
    if (sessionId && POST_UUID_RE.test(sessionId)) {
        const liveKinds = new Set(['live_started', 'live_notification']);
        const k = kind === 'notification' ? String(d.kind || '') : kind;
        if (!k || liveKinds.has(k)) {
            return `/evento/${encodeURIComponent(sessionId)}`;
        }
    }

    return '';
}
