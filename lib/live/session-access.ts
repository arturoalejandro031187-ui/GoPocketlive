/**
 * Tipos de acceso a sala live (coinciden con checks en /api/token y /api/live/access).
 */
const ALLOWED_ACCESS = new Set(['public', 'code', 'approval', 'invitation']);

export function generateLiveAccessCode(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export function normalizeAccessType(raw: unknown): 'public' | 'code' | 'approval' | 'invitation' {
    const s = typeof raw === 'string' ? raw.toLowerCase().trim() : 'public';
    if (ALLOWED_ACCESS.has(s)) return s as 'public' | 'code' | 'approval' | 'invitation';
    return 'public';
}

/** Campos para insert/update en live_sessions */
export function accessFieldsForSession(accessTypeRaw: unknown): {
    access_type: 'public' | 'code' | 'approval' | 'invitation';
    access_code: string | null;
} {
    const access_type = normalizeAccessType(accessTypeRaw);
    const access_code = access_type === 'code' ? generateLiveAccessCode() : null;
    return { access_type, access_code };
}
