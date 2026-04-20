/** Quita query y fragmento para comparar con `user_video_files.public_url`. */
export function normalizePublicVideoUrl(url: string): string {
    const t = String(url || '').trim();
    if (!t) return '';
    try {
        const u = new URL(t);
        u.search = '';
        u.hash = '';
        return u.toString();
    } catch {
        return t.split('?')[0].split('#')[0];
    }
}
