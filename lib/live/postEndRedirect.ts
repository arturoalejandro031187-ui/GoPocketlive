/**
 * Tras terminar (o colgar como host) una transmisión, volver al estudio web
 * en lugar del listado vacío de `/live`.
 */
export function redirectToLivePreviewAfterEnd(
    session: { id?: string; event_type?: string; title?: string } | null | undefined
) {
    const q = new URLSearchParams();
    if (session?.id) q.set('session_id', session.id);
    if (session?.event_type) q.set('event_type', String(session.event_type));
    const t = typeof session?.title === 'string' ? session.title.trim() : '';
    if (t) q.set('title', t);
    const qs = q.toString();
    if (typeof window !== 'undefined') {
        window.location.href = qs ? `/live/preview?${qs}` : '/live/preview';
    }
}
